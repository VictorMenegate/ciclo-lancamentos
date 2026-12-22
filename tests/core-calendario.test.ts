import { describe, expect, test } from 'vitest'
import { criarCalendario, criarRegua, diaValido, diasEntre, feriadosNacionais, hojeEm, pascoa, somarDias } from '../src/core/calendario.ts'

describe('datas', () => {
  test('Páscoa em anos conhecidos', () => {
    expect([2000, 2019, 2024, 2025, 2026, 2027, 2038].map(pascoa)).toEqual(['2000-04-23', '2019-04-21', '2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28', '2038-04-25'])
  })
  test('soma atravessa ano e ano bissexto', () => {
    expect(somarDias('2026-12-31', 1)).toBe('2027-01-01')
    expect(somarDias('2028-02-28', 1)).toBe('2028-02-29')
    expect(diasEntre('2026-12-22', '2027-01-08')).toBe(17)
  })
  test('recusa data que não existe', () => {
    expect(['2026-02-30', '2026-13-01', '26-01-01', '2026-02-28'].map(diaValido)).toEqual([false, false, false, true])
  })
  test('o dia é o de São Paulo, não o de UTC', () => {
    expect(hojeEm(new Date('2026-12-23T02:30:00Z'))).toBe('2026-12-22')
    expect(hojeEm(new Date('2026-12-23T03:00:00Z'))).toBe('2026-12-23')
  })
  test('feriados do ano vêm em ordem, com a Sexta-feira Santa', () => {
    const f = feriadosNacionais(2026)
    expect(f).toHaveLength(10)
    expect(f[1]).toEqual({ dia: '2026-04-03', nome: 'Sexta-feira Santa' })
  })
})

describe('dias úteis', () => {
  const cal = criarCalendario([{ dia: '2026-12-24', nome: 'Recesso' }])
  test('explica por que o dia não conta', () => {
    expect(['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28'].map((d) => cal.parado(d))).toEqual(['Recesso', 'Natal', 'Sábado', 'Domingo', null])
  })
  test('conta o começo e não o fim, com sinal', () => {
    expect(cal.contar('2026-12-22', '2026-12-29')).toBe(3)
    expect(cal.contar('2026-12-29', '2026-12-22')).toBe(-3)
    expect(cal.contar('2026-12-26', '2026-12-28')).toBe(0)
  })
  test('a régua começa no próximo dia útil e anda nos dois sentidos', () => {
    const r = criarRegua(cal, '2026-12-24')
    expect([-2, -1, 0, 1, 4].map((i) => r.dia(i))).toEqual(['2026-12-22', '2026-12-23', '2026-12-28', '2026-12-29', '2027-01-04'])
  })
  test('índice e dia são inversos em dia útil', () => {
    const r = criarRegua(cal, '2026-12-22')
    for (let i = -40; i <= 40; i++) expect(r.indice(r.dia(i))).toBe(i)
  })
})
