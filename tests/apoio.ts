import type { Conteudo, Execucao, Ficha, ItemModelo, Tarefa } from '../src/core/tipos.ts'
import { iniciarExecucao } from '../src/core/plano.ts'

export const vazia: Ficha = { nome: 'Caderno', sku: '', descricao: '', gtin: '', ncm: '', pesoG: null, alturaMm: null, larguraMm: null, comprimentoMm: null, custo: null, preco: null, fotos: 0, estoque: 0 }
export const item = (chave: string, dias: number, deps: string[] = [], extra: Partial<ItemModelo> = {}): ItemModelo =>
  ({ chave, nome: chave.toUpperCase(), fase: 'f1', setor: 1, dias, deps, regra: [], ...extra })
export const conteudo = (itens: ItemModelo[], fases = ['f1']): Conteudo =>
  ({ fases: fases.map((c) => ({ chave: c, nome: `Fase ${c}`, portao: `Portão ${c}`, setor: 9 })), itens })
export function execucao(c: Conteudo, mudar: Record<string, Partial<Tarefa>> = {}, liberadas: string[] = []): Execucao {
  const e = iniciarExecucao(c)
  return {
    fases: e.fases.map((f) => liberadas.includes(f.chave) ? { ...f, liberadaEm: '2026-03-02' } : f),
    tarefas: e.tarefas.map((t) => ({ ...t, ...mudar[t.chave] })),
  }
}
export const feita = (automatica = false): Partial<Tarefa> => ({ estado: 'feita', iniciadaEm: '2026-03-02', concluidaEm: '2026-03-02', automatica })
/** Sorteio com semente fixa: a falha se repete. */
export function sorteio(semente: number) {
  let s = semente
  return (n: number) => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor((s / 2147483648) * n) }
}
