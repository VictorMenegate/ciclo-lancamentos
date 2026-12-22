/** Dia civil em AAAA-MM-DD. As contas usam UTC para o fuso nunca deslocar a data. */
export type Dia = string
export interface Folga { dia: Dia; nome: string }

const MS = 86_400_000
const instante = (d: Dia) => Date.parse(`${d}T00:00:00Z`)
export const somarDias = (d: Dia, n: number): Dia => new Date(instante(d) + n * MS).toISOString().slice(0, 10)
/** Dias corridos de a até b. */
export const diasEntre = (a: Dia, b: Dia) => Math.round((instante(b) - instante(a)) / MS)
export const diaValido = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(instante(d)) && somarDias(d, 0) === d
export const semana = (d: Dia) => new Date(instante(d)).getUTCDay()
export const hojeEm = (agora: Date, fuso = 'America/Sao_Paulo'): Dia => new Intl.DateTimeFormat('en-CA', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora)

/** Domingo de Páscoa no calendário gregoriano (algoritmo de Meeus/Jones/Butcher). */
export function pascoa(ano: number): Dia {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const n = h + l - 7 * m + 114
  return `${ano}-${String(Math.floor(n / 31)).padStart(2, '0')}-${String((n % 31) + 1).padStart(2, '0')}`
}

const FIXOS: [string, string][] = [
  ['01-01', 'Ano-Novo'], ['04-21', 'Tiradentes'], ['05-01', 'Dia do Trabalho'], ['09-07', 'Independência'], ['10-12', 'Nossa Senhora Aparecida'],
  ['11-02', 'Finados'], ['11-15', 'Proclamação da República'], ['11-20', 'Consciência Negra'], ['12-25', 'Natal'],
]
export const feriadosNacionais = (ano: number): Folga[] =>
  [...FIXOS.map(([d, nome]) => ({ dia: `${ano}-${d}`, nome })), { dia: somarDias(pascoa(ano), -2), nome: 'Sexta-feira Santa' }]
    .sort((a, b) => a.dia.localeCompare(b.dia))

export interface Calendario {
  /** Por que o dia não conta, ou null se é útil. */
  parado(d: Dia): string | null
  util(d: Dia): boolean
  /** Dias úteis em [a, b). Negativo quando b vem antes de a. */
  contar(a: Dia, b: Dia): number
}

export function criarCalendario(folgas: Folga[] = []): Calendario {
  const datas = new Map(folgas.map((f) => [f.dia, f.nome]))
  const anos = new Set<number>()
  const parado = (d: Dia) => {
    const s = semana(d)
    if (s === 0) return 'Domingo'
    if (s === 6) return 'Sábado'
    const ano = Number(d.slice(0, 4))
    if (!anos.has(ano)) { anos.add(ano); for (const f of feriadosNacionais(ano)) datas.set(f.dia, f.nome) }
    return datas.get(d) ?? null
  }
  const util = (d: Dia) => parado(d) === null
  return {
    parado, util,
    contar(a, b) {
      if (b < a) return -this.contar(b, a)
      let n = 0
      for (let d = a; d < b; d = somarDias(d, 1)) if (util(d)) n++
      return n
    },
  }
}

/**
 * Régua de dias úteis: o índice 0 é o começo do primeiro dia útil a partir de `hoje`.
 * Uma tarefa que ocupa [i, f) trabalha do dia(i) ao dia(f - 1).
 */
export function criarRegua(cal: Calendario, hoje: Dia) {
  let base = hoje
  while (!cal.util(base)) base = somarDias(base, 1)
  const frente = [base]
  const atras = [base]
  return {
    base,
    dia(i: number): Dia {
      const lista = i < 0 ? atras : frente
      const passo = i < 0 ? -1 : 1
      while (lista.length <= Math.abs(i)) {
        let d = somarDias(lista.at(-1)!, passo)
        while (!cal.util(d)) d = somarDias(d, passo)
        lista.push(d)
      }
      return lista[Math.abs(i)]!
    },
    indice: (d: Dia) => cal.contar(base, d),
  }
}
