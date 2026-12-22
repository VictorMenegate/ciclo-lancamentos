import type { Dia } from './calendario.ts'

export const CAMPOS = {
  nome: { rotulo: 'Nome', tipo: 'texto' },
  sku: { rotulo: 'SKU', tipo: 'texto' },
  descricao: { rotulo: 'Descrição', tipo: 'texto' },
  gtin: { rotulo: 'GTIN', tipo: 'texto' },
  ncm: { rotulo: 'NCM', tipo: 'texto' },
  pesoG: { rotulo: 'Peso', tipo: 'numero', unidade: 'g' },
  alturaMm: { rotulo: 'Altura', tipo: 'numero', unidade: 'mm' },
  larguraMm: { rotulo: 'Largura', tipo: 'numero', unidade: 'mm' },
  comprimentoMm: { rotulo: 'Comprimento', tipo: 'numero', unidade: 'mm' },
  custo: { rotulo: 'Custo', tipo: 'dinheiro' },
  preco: { rotulo: 'Preço', tipo: 'dinheiro' },
  margem: { rotulo: 'Margem bruta', tipo: 'percentual', unidade: '%' },
  fotos: { rotulo: 'Fotos', tipo: 'numero' },
  estoque: { rotulo: 'Estoque', tipo: 'numero' },
} as const
export type Campo = keyof typeof CAMPOS
/** `margem` é calculada: entra nas regras, mas não é gravada. */
export interface Ficha {
  nome: string; sku: string; descricao: string; gtin: string; ncm: string
  pesoG: number | null; alturaMm: number | null; larguraMm: number | null; comprimentoMm: number | null
  custo: number | null; preco: number | null; fotos: number; estoque: number
}
/** Sem `minimo`, basta o campo estar preenchido. Em texto, o mínimo é de caracteres. */
export interface Condicao { campo: Campo; minimo?: number }

export interface ItemModelo {
  chave: string; nome: string; fase: string; setor: number; dias: number
  deps: string[]
  /** Vazia: conclusão manual. Com condições: conclui sozinha quando todas valem. */
  regra: Condicao[]
}
/** Toda fase termina num portão. O da última fase é o próprio lançamento. */
export interface FaseModelo { chave: string; nome: string; portao: string; setor: number }
export interface Conteudo { fases: FaseModelo[]; itens: ItemModelo[] }

export type EstadoTarefa = 'pendente' | 'andamento' | 'feita' | 'dispensada'
export interface Tarefa extends ItemModelo {
  estado: EstadoTarefa
  iniciadaEm: Dia | null
  concluidaEm: Dia | null
  automatica: boolean
  motivo: string | null
}
export interface Fase extends FaseModelo { liberadaEm: Dia | null }
export interface Execucao { fases: Fase[]; tarefas: Tarefa[] }
