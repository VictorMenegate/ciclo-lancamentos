import { criarRegua, type Calendario, type Dia } from './calendario.ts'
import { lerExecucao } from './fluxo.ts'
import { idPortao, inverter, ordenar } from './grafo.ts'
import type { Conteudo, Execucao, Tarefa } from './tipos.ts'

export interface NoPlano {
  /** Último dia para começar e para terminar sem empurrar o lançamento. */
  inicio: Dia
  prazo: Dia
  /** Primeiro dia possível e fim projetado, saindo de hoje. */
  cedo: Dia
  projetado: Dia
  /** Dias úteis de sobra; negativo é atraso que chega ao lançamento. Null quando já terminou. */
  folga: number | null
  critico: boolean
  atrasado: boolean
}
export interface Plano {
  nos: Map<string, NoPlano>
  /** Ligações do caminho crítico, na ordem [antes, depois]. */
  ligacoes: [string, string][]
  /** Dias úteis de hoje até o lançamento. */
  faltam: number
  folga: number
  /** Dia em que o trabalho termina no ritmo previsto. */
  prontoEm: Dia
  /** Primeiro dia útil em que daria para lançar. */
  primeiraData: Dia
}

/**
 * Método do caminho crítico em dias úteis. A ida parte de hoje, com o que falta de cada tarefa;
 * a volta parte da data de lançamento e dá o prazo de cada uma. A folga é a diferença.
 */
export function planejar(p: { exec: Execucao; lancamento: Dia; hoje: Dia; cal: Calendario }): Plano {
  const { exec, cal } = p
  const { grafo, tarefas, aberta } = lerExecucao(exec)
  const { ordem, ciclo } = ordenar(grafo)
  if (!ordem) throw new Error(`Ciclo de dependências: ${ciclo.join(' → ')}`)
  const regua = criarRegua(cal, p.hoje)
  const T = regua.indice(p.lancamento)

  const restante = (t: Tarefa | undefined) => {
    if (!t || t.estado === 'feita' || t.estado === 'dispensada') return 0
    // Começou e passou do previsto: ainda falta ao menos o dia de hoje.
    return t.estado === 'andamento' ? Math.max(1, t.dias - cal.contar(t.iniciadaEm!, regua.base)) : t.dias
  }
  const cedoInicio = new Map<string, number>()
  const cedoFim = new Map<string, number>()
  for (const id of ordem) {
    const t = tarefas.get(id)
    const encerrado = t ? t.estado === 'feita' : !aberta(id)
    const es = encerrado ? 0 : Math.max(0, ...grafo.get(id)!.map((d) => cedoFim.get(d)!))
    cedoInicio.set(id, es)
    cedoFim.set(id, es + restante(t))
  }
  const depois = inverter(grafo)
  const tardeInicio = new Map<string, number>()
  const tardeFim = new Map<string, number>()
  for (const id of ordem.toReversed()) {
    const t = tarefas.get(id)
    const lf = Math.min(T, ...depois.get(id)!.map((s) => tardeInicio.get(s)!))
    tardeFim.set(id, lf)
    tardeInicio.set(id, lf - (t && t.estado !== 'dispensada' ? t.dias : 0))
  }

  const abertos = ordem.filter(aberta)
  const sobra = (id: string) => tardeFim.get(id)! - cedoFim.get(id)!
  const fim = Math.max(0, ...abertos.map((id) => cedoFim.get(id)!))
  const folga = T - fim
  const nos = new Map(ordem.map((id): [string, NoPlano] => {
    const lf = tardeFim.get(id)!
    const ls = tardeInicio.get(id)!
    const ef = cedoFim.get(id)!
    const prazo = regua.dia(lf - 1)
    const vivo = aberta(id)
    return [id, {
      inicio: ls === lf ? prazo : regua.dia(ls), prazo,
      cedo: regua.dia(cedoInicio.get(id)!), projetado: regua.dia(Math.max(ef - 1, 0)),
      folga: vivo ? sobra(id) : null, critico: vivo && sobra(id) === folga, atrasado: vivo && prazo < p.hoje,
    }]
  }))
  const critico = (id: string) => nos.get(id)!.critico
  const ligacoes = abertos.filter(critico).flatMap((id) =>
    grafo.get(id)!.filter((d) => critico(d) && cedoFim.get(d) === cedoInicio.get(id)).map((d): [string, string] => [d, id]))
  return { nos, ligacoes, faltam: T, folga, prontoEm: regua.dia(fim - 1), primeiraData: regua.dia(fim) }
}

/** Execução zerada de um modelo: nada começou, nenhum portão aberto. */
export const iniciarExecucao = (c: Conteudo): Execucao => ({
  fases: c.fases.map((f) => ({ ...f, liberadaEm: null })),
  tarefas: c.itens.map((t) => ({ ...t, estado: 'pendente', iniciadaEm: null, concluidaEm: null, automatica: false, motivo: null })),
})

export interface Roteiro { total: number; itens: Map<string, { de: number; ate: number; critico: boolean }> }
/** Posição de cada item em dias úteis antes do lançamento (de > ate; ate = 0 termina na véspera). */
export function roteiro(c: Conteudo): Roteiro {
  const { grafo } = lerExecucao(iniciarExecucao(c))
  const { ordem } = ordenar(grafo)
  if (!ordem) return { total: 0, itens: new Map() }
  const dias = new Map(c.itens.map((t) => [t.chave, t.dias]))
  const depois = inverter(grafo)
  const ida = new Map<string, number>()
  for (const id of ordem) ida.set(id, Math.max(0, ...grafo.get(id)!.map((d) => ida.get(d) ?? 0)) + (dias.get(id) ?? 0))
  const volta = new Map<string, number>()
  for (const id of ordem.toReversed()) volta.set(id, Math.max(0, ...depois.get(id)!.map((s) => volta.get(s)!)) + (dias.get(id) ?? 0))
  const total = Math.max(0, ...ida.values())
  return {
    total,
    itens: new Map(c.itens.map((t) => {
      const de = volta.get(t.chave)!
      return [t.chave, { de, ate: de - t.dias, critico: ida.get(t.chave)! + de - t.dias === total }]
    })),
  }
}

/** Nó do portão final, que é o lançamento. */
export const idFinal = (e: { fases: { chave: string }[] }) => idPortao(e.fases.at(-1)!.chave)
