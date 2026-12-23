import { createContext, useContext } from 'react'
import type { Alerta } from '../core/alertas.ts'
import type { Calendario, Dia, Folga } from '../core/calendario.ts'
import type { Lancamento, Situacao } from '../server/repo.ts'

export interface Base { hoje: Dia; folgas: Folga[]; setores: { id: number; nome: string }[]; pessoas: { id: number; nome: string; setor: string }[] }
export interface Resumo {
  id: number; nome: string; sku: string; data: Dia; situacao: Situacao; criadoEm: string; encerradoEm: string | null
  modeloId: number; modelo: string; versao: number; versaoAtual: number
  faltam: number; folga: number; /** Primeiro dia em que dá para lançar no ritmo atual. */
  previsto: Dia
  fases: { nome: string; liberadaEm: Dia | null; prazo: Dia; dias: number; feitos: number }[]
  alertas: Alerta[]
}
export interface Evento { id: number; em: string; por: string; texto: string }
export type Detalhe = Lancamento & { eventos: Evento[] }
export interface ModeloResumo { id: number; nome: string; tipo: 'proprio' | 'revenda' | 'escala'; versao: number; fases: string[]; itens: number; dias: number; emUso: number }
export const TIPOS = { proprio: 'Próprio', revenda: 'Revenda', escala: 'Escala' } as const

export interface Contexto {
  base: Base; cal: Calendario; lista: Resumo[]
  /** Quem assina as ações. */
  por: string
  setor: (id: number) => string
  recarregar: () => Promise<unknown>
  /** Abre o diálogo de novo lançamento. */
  criar: () => void
}
export const Ctx = createContext<Contexto | null>(null)
export const useApp = () => useContext(Ctx)!

export const curta = (d: Dia) => d.slice(5).split('-').reverse().join('/')
export const plural = (n: number, um: string, varios: string) => `${n} ${Math.abs(n) === 1 ? um : varios}`
export const diasUteis = (n: number) => plural(n, 'dia útil', 'dias úteis')
export const comSinal = (n: number) => n < 0 ? `−${-n}` : n > 0 ? `+${n}` : '0'
/** Contagem regressiva: T−12 antes, T+3 depois da data. */
export const contagem = (n: number) => `T${n >= 0 ? '−' : '+'}${String(Math.abs(n)).padStart(2, '0')}`
/** Situação em poucas palavras, como a última coluna de um quadro de partidas. */
export const situacaoDe = (folga: number) => folga < 0 ? `Atrasa ${plural(-folga, 'dia', 'dias')}` : folga === 0 ? 'Sem folga' : `${plural(folga, 'dia', 'dias')} de folga`
export const tomDaFolga = (folga: number) => folga < 0 ? 'ruim' : folga === 0 ? 'aviso' : 'neutro'
export const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
export const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
/** Parte do trabalho já feita, de 0 a 1. */
export const progresso = (l: Resumo) => { const t = l.fases.reduce((s, f) => s + f.dias, 0); return t ? l.fases.reduce((s, f) => s + f.feitos, 0) / t : 0 }
