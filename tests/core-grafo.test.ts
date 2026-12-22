import { describe, expect, test } from 'vitest'
import { comparar, descendentes, idPortao, montarGrafo, ordenar, validarConteudo } from '../src/core/grafo.ts'
import { conteudo, item, sorteio } from './apoio.ts'

const g = (o: Record<string, string[]>) => new Map(Object.entries(o))

describe('ordem e ciclo', () => {
  test('cada nó sai depois das dependências', () => {
    const { ordem } = ordenar(g({ c: ['a', 'b'], b: ['a'], a: [], d: ['c'] }))
    expect(ordem).toEqual(['a', 'b', 'c', 'd'])
  })
  test('devolve o ciclo no sentido do trabalho, sem os nós que só esperam por ele', () => {
    const { ciclo } = ordenar(g({ inicio: [], b: ['a', 'inicio'], c: ['b'], a: ['c'], fim: ['c'] }))
    expect(ciclo).toHaveLength(4)
    expect(ciclo![0]).toBe(ciclo![3])
    const arestas = new Set(['a>b', 'b>c', 'c>a'])
    for (let i = 0; i < 3; i++) expect(arestas.has(`${ciclo![i]}>${ciclo![i + 1]}`)).toBe(true)
  })
  test('laço em si mesmo é ciclo', () => expect(ordenar(g({ a: ['a'] })).ciclo).toEqual(['a', 'a']))
  test('dependência repetida não trava a ordem', () => expect(ordenar(g({ a: [], b: ['a', 'a'] })).ordem).toEqual(['a', 'b']))
  test('corrente longa não estoura a pilha', () => {
    const n = 20_000
    const m = new Map(Array.from({ length: n }, (_, i) => [`${i}`, i ? [`${i - 1}`] : []]))
    expect(ordenar(m).ordem).toHaveLength(n)
    m.set('0', [`${n - 1}`])
    expect(ordenar(m).ciclo).toHaveLength(n + 1)
  })
  test('sorteio: grafo só com arestas para trás nunca tem ciclo; fechar a volta sempre tem', () => {
    const r = sorteio(7)
    for (let k = 0; k < 200; k++) {
      const n = 3 + r(12)
      const m = new Map(Array.from({ length: n }, (_, i): [string, string[]] => [`${i}`, Array.from({ length: i }, (_, j) => `${j}`).filter(() => r(3) === 0)]))
      const { ordem } = ordenar(m)
      expect(ordem).not.toBeNull()
      for (const [x, deps] of m) for (const d of deps) expect(ordem!.indexOf(d)).toBeLessThan(ordem!.indexOf(x))
      const depois = [...descendentes(m, '0')]
      if (depois.length) {
        m.get('0')!.push(depois[r(depois.length)]!)
        expect(ordenar(m).ciclo).not.toBeNull()
      }
    }
  })
})

test('o portão espera a fase inteira e segura a seguinte', () => {
  const c = conteudo([item('a', 1), item('b', 1), item('c', 1, ['a'], { fase: 'f2' })], ['f1', 'f2'])
  const m = montarGrafo(c.fases, c.itens)
  expect(m.get(idPortao('f1'))).toEqual(['a', 'b'])
  expect(m.get('c')).toEqual(['a', idPortao('f1')])
  expect([...descendentes(m, 'b')].sort()).toEqual(['c', idPortao('f1'), idPortao('f2')].sort())
})

describe('validação do modelo', () => {
  test('modelo correto passa', () => expect(validarConteudo(conteudo([item('a', 1), item('b', 2, ['a'])]))).toEqual([]))
  test('mostra o ciclo pelos nomes', () => {
    const e = validarConteudo(conteudo([item('a', 1, ['b']), item('b', 1, ['a'])]))
    expect(e).toHaveLength(1)
    expect(e[0]).toMatch(/^Ciclo: (A → B → A|B → A → B)$/)
  })
  test('dependência de fase posterior é apontada, porque o portão fecharia o ciclo', () => {
    const e = validarConteudo(conteudo([item('a', 1, ['b']), item('b', 1, [], { fase: 'f2' })], ['f1', 'f2']))
    expect(e).toEqual(['“A” não pode esperar “B”, que é de uma fase posterior'])
  })
  test('junta os demais problemas', () => {
    const e = validarConteudo(conteudo([item('a', 0, ['a', 'x', 'x']), item('b', 1, [], { nome: 'a' }), item('b', 1, [], { fase: 'zz', nome: ' ' })], ['f1', 'f2']))
    for (const t of ['Item repetido: b', 'Dois itens se chamam', '“Fase f2” está vazia', 'use de 1 a 90', 'depende de si mesmo', 'não existe', 'repete uma dependência', 'sem nome', 'fase que não existe']) expect(e.join('\n')).toContain(t)
    expect(validarConteudo({ fases: [], itens: [] })).toEqual(['Crie ao menos uma fase'])
  })
  test('o que passa na validação nunca tem ciclo com os portões', () => {
    const r = sorteio(3)
    let validos = 0
    for (let k = 0; k < 400; k++) {
      const n = 2 + r(6)
      const itens = Array.from({ length: n }, (_, i) => item(`i${i}`, 1, Array.from({ length: n }, (_, j) => `i${j}`).filter((_, j) => j !== i && r(6) === 0), { fase: i < n / 2 ? 'f1' : 'f2' }))
      const c = conteudo(itens, ['f1', 'f2'])
      if (validarConteudo(c).length) continue
      validos++
      expect(ordenar(montarGrafo(c.fases, c.itens)).ciclo).toBeNull()
    }
    expect(validos).toBeGreaterThan(20)
  })
})

test('comparação segue a chave, não o nome', () => {
  const antes = conteudo([item('a', 1), item('b', 3, ['a']), item('c', 1)])
  const depois = conteudo([item('a', 1, [], { nome: 'Outro' }), item('b', 5, [], { regra: [{ campo: 'gtin' }] }), item('d', 1)])
  expect(comparar(antes, depois)).toEqual({
    novos: ['D'], removidos: ['C'],
    mudados: [{ nome: 'Outro', em: ['era “A”'] }, { nome: 'B', em: ['3 → 5 dias', 'dependências', 'regra'] }],
  })
  expect(comparar(antes, structuredClone(antes))).toEqual({ novos: [], removidos: [], mudados: [] })
  const duas = conteudo([item('a', 1), item('b', 1, [], { fase: 'f2' })], ['f1', 'f2'])
  expect(comparar(duas, { ...duas, fases: duas.fases.toReversed() }).mudados).toEqual([{ nome: 'Fases', em: ['ordem'] }])
})
