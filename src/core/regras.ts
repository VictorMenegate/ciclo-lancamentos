import { CAMPOS, type Condicao, type Ficha } from './tipos.ts'

/** Dígito verificador de GTIN-8, 12, 13 ou 14: pesos 3 e 1 da direita para a esquerda. */
export function gtinValido(g: string): boolean {
  if (!/^(\d{8}|\d{12,14})$/.test(g)) return false
  const soma = [...g].reverse().reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0)
  return soma % 10 === 0
}

/** Margem bruta em pontos percentuais, arredondada para baixo para nunca aprovar por arredondamento. */
export function margem(f: Pick<Ficha, 'custo' | 'preco'>): number | null {
  if (f.custo === null || !f.preco) return null
  return Math.floor(((f.preco - f.custo) * 100) / f.preco)
}

const reais = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ')

/** O que ainda falta para a regra valer, em texto curto. Vazia: cumprida. */
export function faltas(regra: Condicao[], ficha: Ficha): string[] {
  return regra.flatMap(({ campo, minimo }) => {
    const def = CAMPOS[campo]
    const v = campo === 'margem' ? margem(ficha) : ficha[campo]
    if (typeof v === 'string') {
      const n = v.trim().length
      if (!n) return [def.rotulo]
      return minimo !== undefined && n < minimo ? [`${def.rotulo}: ${n} de ${minimo} caracteres`] : []
    }
    if (minimo === undefined) return v === null || (v === 0 && campo !== 'custo' && campo !== 'margem') ? [def.rotulo] : []
    if (v !== null && v >= minimo) return []
    const f = (n: number) => def.tipo === 'dinheiro' ? reais(n) : def.tipo === 'percentual' ? `${n}%` : `${n}`
    return [v === null ? def.rotulo : `${def.rotulo}: ${f(v)} de ${f(minimo)}`]
  })
}

export function descreverCondicao({ campo, minimo }: Condicao): string {
  const def = CAMPOS[campo]
  if (minimo === undefined) return def.rotulo
  if (def.tipo === 'dinheiro') return `${def.rotulo} ≥ ${reais(minimo)}`
  return `${def.rotulo} ≥ ${minimo}${def.tipo === 'texto' ? ' caracteres' : def.tipo === 'percentual' ? '%' : 'unidade' in def ? ` ${def.unidade}` : ''}`
}
