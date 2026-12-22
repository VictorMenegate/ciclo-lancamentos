import type { Calendario, Dia } from './calendario.ts'
import { conferir, lerExecucao } from './fluxo.ts'
import { planejar, type Plano } from './plano.ts'
import type { Execucao, Ficha } from './tipos.ts'

export interface EmCurso { id: number; nome: string; data: Dia; exec: Execucao; ficha: Ficha }
export type Gravidade = 'conferir' | 'atrasado' | 'risco' | 'limite'
export interface Alerta {
  lancamento: number; lancamentoNome: string
  chave: string; nome: string; setor: number; portao: boolean
  gravidade: Gravidade
  prazo: Dia
  /** Dias úteis já passados do prazo. */
  atraso: number
  folga: number
  critico: boolean
  /** Quem está segurando. Vazio: a vez é do próprio setor. */
  espera: { chave: string; nome: string; setor: number }[]
}

const PESO: Record<Gravidade, number> = { conferir: 0, atrasado: 1, risco: 2, limite: 3 }

/**
 * Tudo que passou do prazo, vai passar ou está no último dia de folga. Um item bloqueado não é
 * culpa do setor dono: ele aparece com os itens que realmente estão segurando a fila.
 */
export function alertas(l: EmCurso, hoje: Dia, cal: Calendario, plano: Plano = planejar({ exec: l.exec, lancamento: l.data, hoje, cal })): Alerta[] {
  const { grafo, tarefas, portoes, aberta, causas, nome } = lerExecucao(l.exec)
  const setor = (id: string) => (tarefas.get(id) ?? portoes.get(id))!.setor
  const r: Alerta[] = []
  for (const id of grafo.keys()) {
    const no = plano.nos.get(id)!
    const t = tarefas.get(id)
    const rever = !!t && conferir(t, l.ficha)
    if (!aberta(id) && !rever) continue
    const folga = no.folga ?? 0
    const gravidade: Gravidade | null = rever ? 'conferir' : no.atrasado ? 'atrasado' : folga < 0 ? 'risco' : folga === 0 && !causas(id).length ? 'limite' : null
    if (!gravidade) continue
    // Só acusa quem está sem folga; os outros também seguram a fila, mas não são a causa do atraso.
    const origem = rever ? [] : causas(id)
    const culpados = origem.filter((c) => (plano.nos.get(c)!.folga ?? 0) < 0)
    r.push({
      lancamento: l.id, lancamentoNome: l.nome, chave: id, nome: nome(id), setor: setor(id), portao: !t, gravidade,
      prazo: no.prazo, atraso: no.atrasado ? cal.contar(no.prazo, hoje) : 0, folga, critico: no.critico,
      espera: (culpados.length ? culpados : origem).map((c) => ({ chave: c, nome: nome(c), setor: setor(c) })),
    })
  }
  return r.sort((a, b) => PESO[a.gravidade] - PESO[b.gravidade] || a.folga - b.folga || a.prazo.localeCompare(b.prazo))
}
