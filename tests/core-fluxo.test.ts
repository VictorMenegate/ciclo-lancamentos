import { describe, expect, test } from 'vitest'
import { agir, impedimento, lerExecucao, reavaliar, type Acao, type Reavaliacao } from '../src/core/fluxo.ts'
import { idPortao } from '../src/core/grafo.ts'
import { descreverCondicao, faltas, gtinValido, margem } from '../src/core/regras.ts'
import type { Execucao, Ficha } from '../src/core/tipos.ts'
import { conteudo, execucao, feita, item, vazia } from './apoio.ts'

const HOJE = '2026-03-04'
const faz = (e: Execucao, a: Acao, f: Ficha = vazia): Reavaliacao => {
  const r = agir(e, a, f, HOJE)
  if ('erro' in r) throw new Error(r.erro)
  return r
}
const estado = (e: Execucao) => Object.fromEntries(e.tarefas.map((t) => [t.chave, t.estado]))

describe('regras da ficha', () => {
  test('GTIN pelo dígito verificador', () => {
    expect(['7891000315507', '96385074', '036000291452', '10012345678902'].map(gtinValido)).toEqual([true, true, true, true])
    expect(['7891000315508', '123', '', '789100031550a'].map(gtinValido)).toEqual([false, false, false, false])
  })
  test('margem arredonda para baixo', () => {
    expect(margem({ custo: 6001, preco: 10000 })).toBe(39)
    expect(margem({ custo: 6000, preco: 10000 })).toBe(40)
    expect(margem({ custo: null, preco: 100 })).toBeNull()
    expect(margem({ custo: 10, preco: 0 })).toBeNull()
    expect(margem({ custo: 150, preco: 100 })).toBe(-50)
  })
  test('diz o que falta e quanto', () => {
    const f = { ...vazia, descricao: '  curta  ', fotos: 3, custo: 7000, preco: 10000 }
    expect(faltas([{ campo: 'gtin' }, { campo: 'descricao', minimo: 200 }, { campo: 'fotos', minimo: 5 }, { campo: 'margem', minimo: 40 }, { campo: 'preco' }], f))
      .toEqual(['GTIN', 'Descrição: 5 de 200 caracteres', 'Fotos: 3 de 5', 'Margem bruta: 30% de 40%'])
    expect(faltas([{ campo: 'preco', minimo: 12000 }], f)).toEqual(['Preço: R$ 100,00 de R$ 120,00'])
  })
  test('zero não preenche estoque, mas custo zero vale', () => {
    expect(faltas([{ campo: 'estoque' }, { campo: 'custo' }], { ...vazia, custo: 0 })).toEqual(['Estoque'])
  })
  test('texto da condição', () => {
    expect([{ campo: 'gtin' as const }, { campo: 'margem' as const, minimo: 40 }, { campo: 'pesoG' as const, minimo: 1 }, { campo: 'preco' as const, minimo: 990 }].map(descreverCondicao))
      .toEqual(['GTIN', 'Margem bruta ≥ 40%', 'Peso ≥ 1 g', 'Preço ≥ R$ 9,90'])
  })
})

describe('ações', () => {
  const c = conteudo([item('a', 1), item('b', 1, ['a']), item('z', 1, [], { fase: 'f2' })], ['f1', 'f2'])
  test('não começa antes das dependências nem do portão', () => {
    const e = execucao(c)
    expect(impedimento(e, { tipo: 'iniciar', chave: 'b' }, vazia)).toBe('Espera “A”')
    expect(impedimento(e, { tipo: 'concluir', chave: 'z' }, vazia)).toBe('Espera “Portão f1”')
    expect(impedimento(e, { tipo: 'liberar', fase: 'f1' }, vazia)).toBe('Falta “A”, “B”')
  })
  test('concluir sem iniciar registra o mesmo dia', () => {
    expect(faz(execucao(c), { tipo: 'concluir', chave: 'a' }).exec.tarefas[0]).toMatchObject({ estado: 'feita', iniciadaEm: HOJE, concluidaEm: HOJE, automatica: false })
  })
  test('ações repetidas são recusadas', () => {
    const e = execucao(c, { a: feita() }, [])
    expect(impedimento(e, { tipo: 'concluir', chave: 'a' }, vazia)).toBe('O item já foi concluído')
    expect(impedimento(faz(e, { tipo: 'iniciar', chave: 'b' }).exec, { tipo: 'iniciar', chave: 'b' }, vazia)).toBe('O item já começou')
    expect(impedimento(e, { tipo: 'fechar', fase: 'f1' }, vazia)).toBe('O portão ainda está fechado')
    expect(impedimento(e, { tipo: 'reabrir', chave: 'b' }, vazia)).toBe('O item já está aberto')
    expect(impedimento(e, { tipo: 'iniciar', chave: 'nada' }, vazia)).toBe('Item não encontrado')
    expect(impedimento(e, { tipo: 'liberar', fase: 'nada' }, vazia)).toBe('Fase não encontrada')
  })
  test('dispensar pede motivo e é transparente para quem vem depois', () => {
    const d = conteudo([item('a', 1), item('b', 1, ['a']), item('c', 1, ['b'])])
    expect(impedimento(execucao(d), { tipo: 'dispensar', chave: 'b', motivo: ' ' }, vazia)).toBe('Diga o motivo')
    const { exec } = faz(execucao(d), { tipo: 'dispensar', chave: 'b', motivo: 'já existe' })
    expect(lerExecucao(exec).esperando('c')).toEqual(['a'])
    expect(lerExecucao(exec).esperando(idPortao('f1'))).toEqual(['a', 'c'])
  })
  test('reabrir só enquanto ninguém trabalhou em cima', () => {
    const e = execucao(c, { a: feita(), b: { estado: 'andamento', iniciadaEm: HOJE } })
    expect(impedimento(e, { tipo: 'reabrir', chave: 'a' }, vazia)).toBe('“B” já começou')
    const livre = faz(execucao(c, { a: feita() }), { tipo: 'reabrir', chave: 'a' }).exec
    expect(livre.tarefas[0]).toMatchObject({ estado: 'andamento', iniciadaEm: '2026-03-02', concluidaEm: null })
  })
  test('portão liberado impede reabrir; fechar desfaz', () => {
    const e = faz(execucao(c, { a: feita(), b: feita() }), { tipo: 'liberar', fase: 'f1' }).exec
    expect(e.fases[0]!.liberadaEm).toBe(HOJE)
    expect(impedimento(e, { tipo: 'reabrir', chave: 'b' }, vazia)).toBe('O portão “Portão f1” já foi liberado')
    const f = faz(e, { tipo: 'fechar', fase: 'f1' }).exec
    expect(impedimento(f, { tipo: 'reabrir', chave: 'b' }, vazia)).toBeNull()
    const z = faz(e, { tipo: 'iniciar', chave: 'z' }).exec
    expect(impedimento(z, { tipo: 'fechar', fase: 'f1' }, vazia)).toBe('“Z” já começou')
  })
  test('dispensado sem ter começado volta a pendente e perde o motivo', () => {
    const e = faz(execucao(c), { tipo: 'dispensar', chave: 'a', motivo: 'x' }).exec
    expect(faz(e, { tipo: 'reabrir', chave: 'a' }).exec.tarefas[0]).toMatchObject({ estado: 'pendente', motivo: null })
  })
  test('causas chegam à origem da fila, sem repetir o caminho', () => {
    const d = conteudo([item('a', 1), item('x', 1), item('b', 1, ['a']), item('c', 1, ['b', 'a']), item('d', 1, ['c'])])
    const l = lerExecucao(execucao(d))
    expect(l.causas('d')).toEqual(['a'])
    expect(l.causas(idPortao('f1'))).toEqual(['a', 'x'])
    expect(l.causas('a')).toEqual([])
  })
})

describe('conclusão automática', () => {
  const comGtin = { ...vazia, gtin: '7891000315507' }
  const c = conteudo([
    item('a', 1), item('gtin', 1, ['a'], { regra: [{ campo: 'gtin' }] }), item('fotos', 1, ['gtin'], { regra: [{ campo: 'fotos', minimo: 2 }] }),
    item('m', 1, ['fotos']), item('z', 1, [], { fase: 'f2', regra: [{ campo: 'nome' }] }),
  ], ['f1', 'f2'])
  test('item com regra não aceita conclusão à mão', () => {
    expect(impedimento(execucao(c, { a: feita() }), { tipo: 'concluir', chave: 'gtin' }, vazia)).toBe('Falta na ficha: GTIN')
  })
  test('ficha pronta não fura a fila; conclui em cascata quando destrava', () => {
    const f = { ...comGtin, fotos: 2 }
    expect(reavaliar(execucao(c), f, HOJE).concluidas).toEqual([])
    const r = faz(execucao(c), { tipo: 'concluir', chave: 'a' }, f)
    expect(r.concluidas).toEqual(['gtin', 'fotos'])
    expect(r.exec.tarefas[1]).toMatchObject({ automatica: true, concluidaEm: HOJE })
  })
  test('abrir o portão conclui o que já estava pronto na fase seguinte, e fechar recolhe', () => {
    const e = execucao(c, { a: feita(), gtin: feita(true), fotos: feita(true), m: feita() })
    const f = { ...comGtin, fotos: 2 }
    const r = faz(e, { tipo: 'liberar', fase: 'f1' }, f)
    expect(r.concluidas).toEqual(['z'])
    expect(estado(faz(r.exec, { tipo: 'fechar', fase: 'f1' }, f).exec).z).toBe('pendente')
  })
  test('ficha que piora reabre o item e recolhe os automáticos seguintes', () => {
    const e = execucao(c, { a: feita(), gtin: feita(true), fotos: feita(true) })
    const r = reavaliar(e, { ...vazia, fotos: 2 }, HOJE)
    expect(r.reabertas).toEqual(['gtin'])
    expect(estado(r.exec)).toMatchObject({ gtin: 'andamento', fotos: 'pendente' })
    expect(estado(reavaliar(r.exec, { ...comGtin, fotos: 2 }, HOJE).exec)).toMatchObject({ gtin: 'feita', fotos: 'feita' })
  })
  test('com trabalho feito em cima, fica para conferir e trava o portão', () => {
    const e = execucao(c, { a: feita(), gtin: feita(true), fotos: feita(true), m: feita() })
    const piorou = { ...vazia, fotos: 2 }
    const r = reavaliar(e, piorou, HOJE)
    expect(r.reabertas).toEqual([])
    expect(r.exec).toEqual(e)
    expect(impedimento(e, { tipo: 'liberar', fase: 'f1' }, piorou)).toBe('A ficha deixou de cumprir “GTIN”')
  })
  test('reabrir à mão recolhe os automáticos, que voltam sozinhos depois', () => {
    const f = { ...comGtin, fotos: 2 }
    const e = execucao(c, { a: feita(), gtin: feita(true), fotos: feita(true) })
    const r = faz(e, { tipo: 'reabrir', chave: 'a' }, f)
    expect(estado(r.exec)).toMatchObject({ a: 'andamento', gtin: 'pendente', fotos: 'pendente' })
    expect(estado(faz(r.exec, { tipo: 'concluir', chave: 'a' }, f).exec)).toMatchObject({ gtin: 'feita', fotos: 'feita', m: 'pendente' })
    expect(impedimento(e, { tipo: 'reabrir', chave: 'gtin' }, f)).toContain('mude a ficha')
  })
  test('reavaliar de novo não muda nada', () => {
    const f = { ...comGtin, fotos: 2 }
    const um = reavaliar(execucao(c, { a: feita() }), f, HOJE)
    expect(reavaliar(um.exec, f, '2026-03-20')).toEqual({ exec: um.exec, concluidas: [], reabertas: [] })
  })
})
