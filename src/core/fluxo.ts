import type { Dia } from './calendario.ts'
import { descendentes, idPortao, montarGrafo } from './grafo.ts'
import { faltas } from './regras.ts'
import type { Execucao, Ficha, Tarefa } from './tipos.ts'

export type Acao =
  | { tipo: 'iniciar' | 'concluir' | 'reabrir'; chave: string }
  | { tipo: 'dispensar'; chave: string; motivo: string }
  | { tipo: 'liberar' | 'fechar'; fase: string }

/** Consultas sobre o andamento. Serve à API e às telas. */
export function lerExecucao(e: Execucao) {
  const grafo = montarGrafo(e.fases, e.tarefas)
  const tarefas = new Map(e.tarefas.map((t) => [t.chave, t]))
  const portoes = new Map(e.fases.map((f) => [idPortao(f.chave), f]))
  const memo = new Map<string, string[]>()
  const aberta = (id: string) => {
    const t = tarefas.get(id)
    return t ? t.estado === 'pendente' || t.estado === 'andamento' : !portoes.get(id)?.liberadaEm
  }
  /**
   * Nós abertos que seguram este. Uma tarefa dispensada é transparente: quem dependia dela
   * passa a esperar o que ela esperava.
   */
  const esperando = (id: string): string[] => {
    const pronto = memo.get(id)
    if (pronto) return pronto
    const r = [...new Set((grafo.get(id) ?? []).flatMap((d) => aberta(d) ? [d] : tarefas.get(d)?.estado === 'dispensada' ? esperando(d) : []))]
    memo.set(id, r)
    return r
  }
  /** Os primeiros da fila: abertos, sem nada antes, e que travam este nó. */
  const causas = (id: string): string[] => {
    const r = new Set<string>()
    const visto = new Set<string>()
    const fila = [...esperando(id)]
    for (let k = fila.pop(); k !== undefined; k = fila.pop()) {
      if (visto.has(k)) continue
      visto.add(k)
      const antes = esperando(k)
      if (antes.length) fila.push(...antes)
      else r.add(k)
    }
    return [...grafo.keys()].filter((k) => r.has(k))
  }
  return { grafo, tarefas, portoes, aberta, esperando, causas, nome: (id: string) => tarefas.get(id)?.nome ?? portoes.get(id)?.portao ?? id }
}

/** Concluída pela regra, mas a ficha mudou depois e já não a cumpre. */
export const conferir = (t: Tarefa, ficha: Ficha) => t.estado === 'feita' && t.regra.length > 0 && faltas(t.regra, ficha).length > 0

/**
 * Voltar atrás só vale se ninguém trabalhou em cima. O que a regra concluiu sozinha
 * não é trabalho de ninguém: volta junto.
 */
function recolher(e: Execucao, id: string): { erro: string } | { voltam: Set<string> } {
  const { grafo, tarefas, portoes, nome } = lerExecucao(e)
  const voltam = new Set<string>()
  for (const d of descendentes(grafo, id)) {
    if (portoes.get(d)?.liberadaEm) return { erro: `O portão “${nome(d)}” já foi liberado` }
    const t = tarefas.get(d)
    if (!t) continue
    if (t.estado === 'andamento' || (t.estado === 'feita' && !t.automatica)) return { erro: `“${t.nome}” já começou` }
    if (t.estado === 'feita') voltam.add(d)
  }
  return { voltam }
}

/** Motivo para a ação não ser possível agora, ou null. */
export function impedimento(e: Execucao, acao: Acao, ficha: Ficha): string | null {
  const { esperando, nome, tarefas } = lerExecucao(e)
  const lista = (ids: string[]) => ids.map((i) => `“${nome(i)}”`).join(', ')
  if ('fase' in acao) {
    const i = e.fases.findIndex((f) => f.chave === acao.fase)
    const fase = e.fases[i]
    if (!fase) return 'Fase não encontrada'
    const id = idPortao(fase.chave)
    if (acao.tipo === 'fechar') {
      if (!fase.liberadaEm) return 'O portão ainda está fechado'
      const r = recolher(e, id)
      return 'erro' in r ? r.erro : null
    }
    if (fase.liberadaEm) return 'O portão já foi liberado'
    const falta = esperando(id)
    if (falta.length) return `Falta ${lista(falta)}`
    const ate = new Set(e.fases.slice(0, i + 1).map((f) => f.chave))
    const rever = e.tarefas.filter((t) => ate.has(t.fase) && conferir(t, ficha))
    return rever.length ? `A ficha deixou de cumprir ${lista(rever.map((t) => t.chave))}` : null
  }
  const t = tarefas.get(acao.chave)
  if (!t) return 'Item não encontrado'
  const aberta = t.estado === 'pendente' || t.estado === 'andamento'
  if (acao.tipo === 'reabrir') {
    if (aberta) return 'O item já está aberto'
    if (t.estado === 'feita' && t.regra.length && !faltas(t.regra, ficha).length) return 'A ficha cumpre a regra; mude a ficha para reabrir'
    const r = recolher(e, t.chave)
    return 'erro' in r ? r.erro : null
  }
  if (!aberta) return t.estado === 'feita' ? 'O item já foi concluído' : 'O item foi dispensado'
  if (acao.tipo === 'dispensar') return acao.motivo.trim() ? null : 'Diga o motivo'
  if (acao.tipo === 'iniciar' && t.estado === 'andamento') return 'O item já começou'
  const antes = esperando(t.chave)
  if (antes.length) return `Espera ${lista(antes)}`
  if (acao.tipo === 'concluir') {
    const f = faltas(t.regra, ficha)
    if (f.length) return `Falta na ficha: ${f.join(', ')}`
  }
  return null
}

const trocar = (e: Execucao, chaves: Set<string>, mudar: (t: Tarefa) => Partial<Tarefa>): Execucao =>
  ({ ...e, tarefas: e.tarefas.map((t) => chaves.has(t.chave) ? { ...t, ...mudar(t) } : t) })
const pendente = { estado: 'pendente', iniciadaEm: null, concluidaEm: null, automatica: false, motivo: null } as const

export interface Reavaliacao { exec: Execucao; concluidas: string[]; reabertas: string[] }
/**
 * Acerta as tarefas com regra ao estado da ficha. Reabre o que deixou de valer (se nada foi feito
 * em cima; senão fica para conferir) e conclui o que passou a valer, em cascata.
 */
export function reavaliar(inicial: Execucao, ficha: Ficha, hoje: Dia): Reavaliacao {
  let exec = inicial
  const reabertas: string[] = []
  const concluidas: string[] = []
  for (const { chave } of inicial.tarefas) {
    const t = exec.tarefas.find((x) => x.chave === chave)!
    if (!conferir(t, ficha)) continue
    const r = recolher(exec, chave)
    if ('erro' in r) continue
    exec = trocar(trocar(exec, r.voltam, () => pendente), new Set([chave]), () => ({ estado: 'andamento', concluidaEm: null, automatica: false }))
    reabertas.push(chave)
  }
  for (;;) {
    const { esperando } = lerExecucao(exec)
    const agora = exec.tarefas.filter((t) => (t.estado === 'pendente' || t.estado === 'andamento') && t.regra.length > 0 && !faltas(t.regra, ficha).length && !esperando(t.chave).length)
    if (!agora.length) break
    exec = trocar(exec, new Set(agora.map((t) => t.chave)), (t) => ({ estado: 'feita', iniciadaEm: t.iniciadaEm ?? hoje, concluidaEm: hoje, automatica: true }))
    concluidas.push(...agora.map((t) => t.chave))
  }
  // Recolhida e concluída de novo na mesma passada: não mudou, então não é notícia.
  const antes = new Map(inicial.tarefas.map((t) => [t.chave, t]))
  exec = { ...exec, tarefas: exec.tarefas.map((t) => { const a = antes.get(t.chave)!; return a.estado === 'feita' && t.estado === 'feita' ? a : t }) }
  return { exec, reabertas: reabertas.filter((c) => exec.tarefas.find((t) => t.chave === c)!.estado !== 'feita'), concluidas: concluidas.filter((c) => antes.get(c)!.estado !== 'feita') }
}

/** Aplica a ação e as conclusões automáticas que ela destrava. */
export function agir(e: Execucao, acao: Acao, ficha: Ficha, hoje: Dia): { erro: string } | Reavaliacao {
  const erro = impedimento(e, acao, ficha)
  if (erro) return { erro }
  let exec: Execucao
  if ('fase' in acao && acao.tipo === 'liberar') exec = { ...e, fases: e.fases.map((f) => f.chave === acao.fase ? { ...f, liberadaEm: hoje } : f) }
  else if ('fase' in acao) {
    const r = recolher(e, idPortao(acao.fase)) as { voltam: Set<string> }
    exec = trocar({ ...e, fases: e.fases.map((f) => f.chave === acao.fase ? { ...f, liberadaEm: null } : f) }, r.voltam, () => pendente)
  } else {
    const alvo = new Set([acao.chave])
    switch (acao.tipo) {
      case 'iniciar': exec = trocar(e, alvo, () => ({ estado: 'andamento', iniciadaEm: hoje })); break
      case 'concluir': exec = trocar(e, alvo, (t) => ({ estado: 'feita', iniciadaEm: t.iniciadaEm ?? hoje, concluidaEm: hoje, automatica: false })); break
      case 'dispensar': exec = trocar(e, alvo, () => ({ estado: 'dispensada', concluidaEm: hoje, automatica: false, motivo: acao.motivo.trim() })); break
      case 'reabrir': {
        const r = recolher(e, acao.chave) as { voltam: Set<string> }
        exec = trocar(trocar(e, r.voltam, () => pendente), alvo, (t) => t.estado === 'dispensada' && !t.iniciadaEm ? pendente : { estado: 'andamento', concluidaEm: null, automatica: false, motivo: null })
      }
    }
  }
  return reavaliar(exec, ficha, hoje)
}
