import { describe, expect, test } from 'vitest'
import { alertas } from '../src/core/alertas.ts'
import { criarCalendario } from '../src/core/calendario.ts'
import { idPortao } from '../src/core/grafo.ts'
import { iniciarExecucao, planejar, roteiro } from '../src/core/plano.ts'
import type { Execucao } from '../src/core/tipos.ts'
import { conteudo, execucao, feita, item, sorteio, vazia } from './apoio.ts'

const cal = criarCalendario()
// Março de 2026: dia 2 é segunda e não há feriado no mês.
const HOJE = '2026-03-02'
const plano = (exec: Execucao, lancamento: string, hoje = HOJE) => planejar({ exec, lancamento, hoje, cal })

describe('prazos para trás', () => {
  test('corrente simples termina na véspera do lançamento e pula o fim de semana', () => {
    const p = plano(execucao(conteudo([item('a', 2), item('b', 3, ['a'])])), '2026-03-11')
    expect(p.nos.get('b')).toMatchObject({ inicio: '2026-03-06', prazo: '2026-03-10', folga: 2, critico: true })
    expect(p.nos.get('a')).toMatchObject({ inicio: '2026-03-04', prazo: '2026-03-05', cedo: '2026-03-02', projetado: '2026-03-03' })
    expect(p).toMatchObject({ faltam: 7, folga: 2, prontoEm: '2026-03-06', primeiraData: '2026-03-09' })
    expect(p.ligacoes).toEqual([['a', 'b'], ['b', idPortao('f1')]])
  })
  test('ramo curto tem folga e fica fora do caminho crítico', () => {
    const p = plano(execucao(conteudo([item('a', 1), item('longo', 5, ['a']), item('curto', 2, ['a']), item('z', 1, ['longo', 'curto'])])), '2026-03-11')
    expect(p.folga).toBe(0)
    expect(p.nos.get('curto')).toMatchObject({ folga: 3, critico: false })
    expect([...p.nos].filter(([, n]) => n.critico).map(([k]) => k)).toEqual(['a', 'longo', 'z', idPortao('f1')])
  })
  test('dois ramos empatados são ambos críticos', () => {
    const p = plano(execucao(conteudo([item('a', 3), item('b', 3)])), '2026-03-20')
    expect(p.nos.get('a')!.critico && p.nos.get('b')!.critico).toBe(true)
  })
  test('o portão segura a fase seguinte mesmo sem dependência entre os itens', () => {
    const p = plano(execucao(conteudo([item('a', 4), item('b', 1, [], { fase: 'f2' })], ['f1', 'f2'])), '2026-03-09')
    expect(p.nos.get('b')!.cedo).toBe('2026-03-06')
    expect(p.nos.get(idPortao('f1'))).toMatchObject({ prazo: '2026-03-05', critico: true })
  })
  test('lançamento no fim de semana conta até a sexta', () => {
    const exec = execucao(conteudo([item('a', 1)]))
    for (const d of ['2026-03-07', '2026-03-08', '2026-03-09']) expect(plano(exec, d).nos.get('a')!.prazo).toBe('2026-03-06')
  })
  test('folga da loja puxa o prazo para trás', () => {
    const exec = execucao(conteudo([item('a', 2)]))
    const p = planejar({ exec, lancamento: '2026-03-09', hoje: HOJE, cal: criarCalendario([{ dia: '2026-03-05', nome: 'Inventário' }]) })
    expect(p.nos.get('a')).toMatchObject({ inicio: '2026-03-04', prazo: '2026-03-06', folga: 2 })
  })
})

describe('andamento', () => {
  const c = conteudo([item('a', 5), item('b', 2, ['a'])])
  test('desconta os dias úteis já trabalhados', () => {
    const p = plano(execucao(c, { a: { estado: 'andamento', iniciadaEm: '2026-02-26' } }), '2026-03-09')
    expect(p.nos.get('a')).toMatchObject({ projetado: '2026-03-04', folga: 0 })
  })
  test('quem estourou a duração ainda ocupa o dia de hoje', () => {
    const p = plano(execucao(c, { a: { estado: 'andamento', iniciadaEm: '2026-02-02' } }), '2026-03-04')
    expect(p.nos.get('a')!.projetado).toBe(HOJE)
    expect(p.folga).toBe(-1)
  })
  test('atraso empurra a projeção e deixa a folga negativa', () => {
    const p = plano(execucao(c), '2026-03-04')
    expect(p.folga).toBe(-5)
    expect(p.nos.get('a')).toMatchObject({ atrasado: true, prazo: '2026-02-27', projetado: '2026-03-06' })
    expect(p.nos.get('b')).toMatchObject({ atrasado: false, folga: -5 })
    expect(p.primeiraData).toBe('2026-03-11')
  })
  test('prazo que vence hoje ainda não está atrasado', () => {
    expect(plano(execucao(conteudo([item('a', 1)])), '2026-03-03').nos.get('a')).toMatchObject({ prazo: HOJE, atrasado: false, folga: 0 })
  })
  test('data de lançamento no passado', () => {
    const p = plano(execucao(conteudo([item('a', 1)])), '2026-02-27')
    expect(p.faltam).toBe(-1)
    expect(p.folga).toBe(-2)
  })
  test('dispensado não consome dias, mas quem vinha depois passa a esperar o anterior', () => {
    const e = execucao(conteudo([item('a', 3), item('b', 9, ['a']), item('z', 1, ['b'])]), { b: { estado: 'dispensada' } })
    const p = plano(e, '2026-03-20')
    expect(p.nos.get('z')!.cedo).toBe('2026-03-05')
    expect(p.nos.get('b')).toMatchObject({ folga: null, critico: false })
  })
  test('tudo pronto: nada crítico e a folga é o que falta', () => {
    const p = plano(execucao(conteudo([item('a', 1)]), { a: feita() }, ['f1']), '2026-03-06')
    expect(p).toMatchObject({ folga: 4, ligacoes: [] })
    expect([...p.nos.values()].some((n) => n.critico)).toBe(false)
  })
  test('ciclo não passa calado', () => expect(() => plano(execucao(conteudo([item('a', 1, ['b']), item('b', 1, ['a'])])), HOJE)).toThrow(/Ciclo/))
})

test('sorteio: folga confere com a busca exaustiva do maior caminho', () => {
  const r = sorteio(42)
  for (let k = 0; k < 200; k++) {
    const n = 2 + r(8)
    const itens = Array.from({ length: n }, (_, i) => item(`i${i}`, 1 + r(6), Array.from({ length: i }, (_, j) => `i${j}`).filter(() => r(3) === 0)))
    const de = new Map(itens.map((t) => [t.chave, t]))
    const ate = (c: string): number => de.get(c)!.dias + Math.max(0, ...de.get(c)!.deps.map(ate))
    const depois = (c: string): number => Math.max(0, ...itens.filter((t) => t.deps.includes(c)).map((t) => t.dias + depois(t.chave)))
    const maior = Math.max(...itens.map((t) => ate(t.chave)))
    const p = plano(execucao(conteudo(itens)), '2026-04-30')
    expect(p.folga).toBe(p.faltam - maior)
    for (const t of itens) {
      const passa = ate(t.chave) + depois(t.chave)
      expect(p.nos.get(t.chave)!.folga).toBe(p.faltam - passa)
      expect(p.nos.get(t.chave)!.critico).toBe(passa === maior)
    }
    // Começar a corrente no último dia possível fecha exatamente na véspera.
    expect(roteiro(conteudo(itens)).total).toBe(maior)
  }
})

test('roteiro do modelo em dias antes do lançamento', () => {
  const r = roteiro(conteudo([item('a', 2), item('b', 1), item('c', 3, [], { fase: 'f2' })], ['f1', 'f2']))
  expect(r.total).toBe(5)
  expect(r.itens.get('a')).toEqual({ de: 5, ate: 3, critico: true })
  expect(r.itens.get('b')).toEqual({ de: 4, ate: 3, critico: false })
  expect(r.itens.get('c')).toEqual({ de: 3, ate: 0, critico: true })
  expect(roteiro(conteudo([item('a', 1, ['b']), item('b', 1, ['a'])])).total).toBe(0)
})

describe('alertas por setor', () => {
  const c = conteudo([item('a', 3, [], { setor: 2 }), item('b', 2, ['a'], { setor: 3 }), item('livre', 1, [], { setor: 4 })])
  const curso = (exec: Execucao, data: string) => ({ id: 1, nome: 'X', data, exec, ficha: vazia })
  test('item bloqueado aponta quem está segurando, não o próprio setor', () => {
    const l = alertas(curso(iniciarExecucao(c), '2026-03-05'), HOJE, cal)
    expect(l.find((x) => x.chave === 'b')).toMatchObject({ gravidade: 'risco', setor: 3, espera: [{ chave: 'a', setor: 2 }] })
    expect(l.find((x) => x.chave === 'a')!.espera).toEqual([])
    expect(l.some((x) => x.chave === 'livre')).toBe(false)
  })
  test('conta os dias úteis de atraso', () => {
    const l = alertas(curso(iniciarExecucao(c), '2026-03-02'), HOJE, cal)
    expect(l.find((x) => x.chave === 'a')).toMatchObject({ gravidade: 'atrasado', prazo: '2026-02-25', atraso: 3 })
  })
  test('sem folga vira aviso só para quem pode agir', () => {
    const l = alertas(curso(iniciarExecucao(c), '2026-03-09'), HOJE, cal)
    expect(l.map((x) => [x.chave, x.gravidade])).toEqual([['a', 'limite']])
  })
  test('portão parado cobra o setor do portão', () => {
    const e = execucao(conteudo([item('a', 1), item('b', 2, [], { fase: 'f2' })], ['f1', 'f2']), { a: feita() })
    const l = alertas(curso(e, '2026-03-03'), HOJE, cal)
    expect(l.find((x) => x.portao && !x.espera.length)).toMatchObject({ nome: 'Portão f1', setor: 9 })
    expect(l.find((x) => x.chave === 'b')!.espera.map((x) => x.nome)).toEqual(['Portão f1'])
  })
})
