import { beforeEach, describe, expect, test } from 'vitest'
import { criarCalendario } from '../src/core/calendario.ts'
import { reavaliar } from '../src/core/fluxo.ts'
import { validarConteudo } from '../src/core/grafo.ts'
import { planejar } from '../src/core/plano.ts'
import type { Conteudo } from '../src/core/tipos.ts'
import { createApp } from '../src/server/app.ts'
import { abrirNode } from '../src/server/db-node.ts'
import type { Db } from '../src/server/db.ts'
import { MODELOS } from '../src/server/modelos-exemplo.ts'
import { lerLancamento, type Lancamento, type Versao } from '../src/server/repo.ts'
import { criarTabelas, semear } from '../src/server/schema.ts'

const AGORA = new Date('2026-03-04T15:00:00Z')
let db: Db
let app: ReturnType<typeof createApp>
beforeEach(() => {
  db = abrirNode()
  criarTabelas(db)
  semear(db, AGORA)
  app = createApp(db, () => AGORA)
})
async function pede<T = { erro: string }>(metodo: string, url: string, corpo?: unknown) {
  const r = await app.request(`/api${url}`, { method: metodo, ...(corpo ? { body: JSON.stringify(corpo), headers: { 'content-type': 'application/json' } } : {}) })
  return { status: r.status, corpo: (r.status === 204 ? null : await r.json()) as T }
}
type Detalhe = Lancamento & { eventos: { por: string; texto: string }[] }
const ver = async (id: number) => (await pede<Detalhe>('GET', `/lancamentos/${id}`)).corpo
const age = (id: number, acao: object) => pede('POST', `/lancamentos/${id}/acoes`, { por: 'Ana', ...acao })
const por = 'Ana'

describe('semente', () => {
  test.each(['2026-01-01', '2026-03-04', '2026-04-05', '2026-12-22', '2026-12-26', '2028-02-29'])('é coerente em %s', (dia) => {
    const b = abrirNode()
    criarTabelas(b)
    semear(b, new Date(`${dia}T15:00:00Z`))
    for (const { id } of b.all<{ id: number }>('SELECT id FROM lancamento')) {
      const l = lerLancamento(b, id)
      expect(reavaliar(l.exec, l.ficha, dia).exec).toEqual(l.exec)
      expect(planejar({ exec: l.exec, lancamento: l.data, hoje: dia, cal: criarCalendario() }).nos.size).toBe(l.exec.tarefas.length + l.exec.fases.length)
    }
    const antes = b.all('SELECT * FROM lancamento').length
    semear(b)
    expect(b.all('SELECT * FROM lancamento')).toHaveLength(antes)
  })
  test('modelos passam na validação', () => {
    for (const v of MODELOS.flatMap((m) => m.versoes.map((x) => x.conteudo))) expect(validarConteudo(v)).toEqual([])
  })
})

describe('lançamentos', () => {
  test('lista com folga, fases e alertas; encerrado não alerta', async () => {
    const { corpo } = await pede<{ id: number; nome: string; situacao: string; folga: number; alertas: unknown[]; fases: { dias: number; feitos: number }[] }[]>('GET', '/lancamentos')
    expect(corpo).toHaveLength(8)
    const p = corpo.find((l) => l.id === 1)!
    expect(p).toMatchObject({ nome: 'Planner semanal Horizonte', folga: -2 })
    expect(p.fases[0]).toMatchObject({ dias: 10, feitos: 10 })
    expect(p.alertas.length).toBeGreaterThan(0)
    for (const l of corpo.filter((x) => x.situacao !== 'ativo')) expect(l.alertas).toEqual([])
  })
  test('cria pela versão mais nova do modelo e copia os itens', async () => {
    const { status, corpo } = await pede<{ id: number }>('POST', '/lancamentos', { nome: 'Lápis 6B', sku: 'LAP-6B', modeloId: 1, data: '2026-05-04', por })
    expect(status).toBe(201)
    const l = await ver(corpo.id)
    expect(l).toMatchObject({ versao: 3, versaoAtual: 3, situacao: 'ativo', data: '2026-05-04' })
    expect(l.exec.tarefas).toHaveLength(18)
    expect(l.exec.tarefas.find((t) => t.chave === 'entrada')!.deps).toEqual(['lote', 'medidas'])
  })
  test('recusa entrada ruim', async () => {
    const novo = { nome: 'X', modeloId: 1, data: '2026-05-04', por }
    expect((await pede('POST', '/lancamentos', { ...novo, data: '2026-02-30' })).status).toBe(400)
    expect((await pede('POST', '/lancamentos', { ...novo, nome: ' ' })).status).toBe(400)
    expect((await pede('POST', '/lancamentos', { ...novo, data: '2026-03-04' })).status).toBe(422)
    expect((await pede('POST', '/lancamentos', { ...novo, modeloId: 99 })).status).toBe(404)
    expect((await pede('POST', '/lancamentos', { ...novo, sku: 'PLN-HRZ' }))).toMatchObject({ status: 409, corpo: { erro: 'SKU já usado em “Planner semanal Horizonte”' } })
    expect((await pede('GET', '/lancamentos/999')).status).toBe(404)
    expect((await pede('GET', '/lancamentos/abc')).status).toBe(400)
    expect((await app.request('/api/lancamentos', { method: 'POST', body: '{' })).status).toBe(400)
    expect((await pede('GET', '/nada')).status).toBe(404)
  })
  test('muda a data com motivo e registra', async () => {
    expect((await pede('PUT', '/lancamentos/1/data', { data: '2026-04-30', motivo: '', por })).status).toBe(400)
    expect((await pede('PUT', '/lancamentos/1/data', { data: '2026-03-01', motivo: 'x', por })).status).toBe(422)
    expect((await pede('PUT', '/lancamentos/1/data', { data: '2026-04-30', motivo: 'lote atrasou', por })).status).toBe(200)
    const l = await ver(1)
    expect(l.data).toBe('2026-04-30')
    expect(l.eventos[0]).toMatchObject({ por, texto: expect.stringContaining('para 30/04/2026: lote atrasou') })
  })
  test('cancelado congela até retomar', async () => {
    expect((await pede('POST', '/lancamentos/1/retomar', { por })).status).toBe(409)
    expect((await pede('POST', '/lancamentos/1/cancelar', { motivo: 'sem verba', por })).status).toBe(200)
    expect(await age(1, { tipo: 'concluir', chave: 'lote' })).toMatchObject({ status: 409, corpo: { erro: 'O lançamento está cancelado' } })
    expect((await pede('POST', '/lancamentos/1/retomar', { por })).status).toBe(200)
    expect((await age(1, { tipo: 'concluir', chave: 'lote' })).status).toBe(200)
  })
})

describe('checklist', () => {
  test('respeita dependência, portão e estado', async () => {
    expect(await age(1, { tipo: 'iniciar', chave: 'video' })).toMatchObject({ status: 409, corpo: { erro: 'Espera “Fotos”' } })
    expect((await age(1, { tipo: 'liberar', fase: 'preparo' })).status).toBe(409)
    expect((await age(1, { tipo: 'concluir', chave: 'lote' })).status).toBe(200)
    expect((await age(1, { tipo: 'concluir', chave: 'lote' })).status).toBe(409)
    expect((await age(1, { tipo: 'explodir', chave: 'lote' })).status).toBe(400)
    expect((await age(1, { tipo: 'dispensar', chave: 'video' })).status).toBe(400)
  })
  test('ficha completa conclui o item e grava quem foi', async () => {
    const l = await ver(1)
    const medidas = { pesoG: 300, alturaMm: 210, larguraMm: 150, comprimentoMm: 20 }
    const r = await pede<{ revisao: number; concluidas: string[] }>('PUT', '/lancamentos/1/ficha', { revisao: l.revisao, ficha: { ...l.ficha, ...medidas }, por })
    expect(r).toMatchObject({ status: 200, corpo: { revisao: 2, concluidas: ['medidas'] } })
    const d = await ver(1)
    expect(d.exec.tarefas.find((t) => t.chave === 'medidas')).toMatchObject({ estado: 'feita', automatica: true, concluidaEm: '2026-03-04' })
    expect(d.eventos.slice(0, 2).map((e) => [e.por, e.texto])).toEqual([['Regra', 'Concluiu “Peso e medidas”'], ['Ana', 'Alterou a ficha: Peso, Altura, Largura, Comprimento']])
    const volta = await pede<{ reabertas: string[] }>('PUT', '/lancamentos/1/ficha', { revisao: 2, ficha: { ...l.ficha, ...medidas, pesoG: null }, por })
    expect(volta.corpo.reabertas).toEqual(['medidas'])
  })
  test('ficha salva por outra pessoa não é sobrescrita', async () => {
    const { ficha } = await ver(1)
    expect((await pede('PUT', '/lancamentos/1/ficha', { revisao: 1, ficha: { ...ficha, fotos: 1 }, por })).status).toBe(200)
    expect((await pede('PUT', '/lancamentos/1/ficha', { revisao: 1, ficha: { ...ficha, fotos: 2 }, por })).status).toBe(409)
    expect((await ver(1)).ficha.fotos).toBe(1)
  })
  test('ficha recusa GTIN com dígito errado, NCM curto e GTIN de outro produto', async () => {
    const { ficha } = await ver(1)
    const outro = (await ver(6)).ficha.gtin
    expect((await pede('PUT', '/lancamentos/1/ficha', { revisao: 1, ficha: { ...ficha, gtin: '7891000315508' }, por })).corpo.erro).toContain('dígito verificador')
    expect((await pede('PUT', '/lancamentos/1/ficha', { revisao: 1, ficha: { ...ficha, ncm: '4820' }, por })).status).toBe(400)
    expect((await pede('PUT', '/lancamentos/1/ficha', { revisao: 1, ficha: { ...ficha, gtin: outro }, por })).status).toBe(409)
  })
  test('duração muda só em item aberto', async () => {
    expect((await pede('PUT', '/lancamentos/1/tarefas/video/dias', { dias: 4, por })).status).toBe(200)
    expect((await ver(1)).exec.tarefas.find((t) => t.chave === 'video')!.dias).toBe(4)
    expect((await pede('PUT', '/lancamentos/1/tarefas/briefing/dias', { dias: 4, por })).status).toBe(409)
    expect((await pede('PUT', '/lancamentos/1/tarefas/video/dias', { dias: 0, por })).status).toBe(400)
    expect((await pede('PUT', '/lancamentos/1/tarefas/nada/dias', { dias: 2, por })).status).toBe(404)
  })
  test('do preparo ao lançamento, ponta a ponta', async () => {
    const l = await ver(1)
    await age(1, { tipo: 'concluir', chave: 'lote' })
    const ficha = { ...l.ficha, pesoG: 300, alturaMm: 210, larguraMm: 150, comprimentoMm: 20, fotos: 6, estoque: 50, descricao: 'a'.repeat(200) }
    await pede('PUT', '/lancamentos/1/ficha', { revisao: 1, ficha, por })
    await age(1, { tipo: 'dispensar', chave: 'video', motivo: 'sem verba' })
    expect((await age(1, { tipo: 'liberar', fase: 'preparo' })).status).toBe(200)
    expect((await age(1, { tipo: 'reabrir', chave: 'lote' })).corpo.erro).toContain('já foi liberado')
    for (const chave of ['cadastro', 'revisao', 'mercadao', 'campanha', 'teste']) expect((await age(1, { tipo: 'concluir', chave })).status).toBe(200)
    expect((await age(1, { tipo: 'liberar', fase: 'publicacao' })).status).toBe(200)
    const fim = await ver(1)
    expect(fim).toMatchObject({ situacao: 'lancado', encerradoEm: '2026-03-04' })
    expect(fim.eventos[0]!.texto).toBe('Lançou o produto')
    expect((await age(1, { tipo: 'fechar', fase: 'publicacao' })).corpo.erro).toBe('O produto já foi lançado')
  })
})

describe('modelos', () => {
  const versoes = async (id: number) => (await pede<{ versoes: Versao[] }>('GET', `/modelos/${id}`)).corpo.versoes
  const mexer = (c: Conteudo): Conteudo => ({ ...c, itens: c.itens.map((t) => t.chave === 'lote' ? { ...t, dias: 20, nome: 'Lote piloto' } : t) })
  test('nova versão não mexe em lançamento que já começou', async () => {
    const antes = await ver(1)
    const [atual] = await versoes(1)
    const r = await pede('POST', '/modelos/1/versoes', { base: 3, nota: 'Lote maior', conteudo: mexer(atual!.conteudo), por })
    expect(r).toMatchObject({ status: 201, corpo: { numero: 4 } })
    const depois = await ver(1)
    expect(depois.exec).toEqual(antes.exec)
    expect(depois).toMatchObject({ versao: 3, versaoAtual: 4 })
    const { corpo } = await pede<{ id: number }>('POST', '/lancamentos', { nome: 'Novo', modeloId: 1, data: '2026-06-01', por })
    expect((await ver(corpo.id)).exec.tarefas.find((t) => t.chave === 'lote')).toMatchObject({ dias: 20, nome: 'Lote piloto' })
  })
  test('recusa ciclo, base velha, setor inexistente e versão sem mudança', async () => {
    const [atual] = await versoes(1)
    const c = atual!.conteudo
    const ciclo = { ...c, itens: c.itens.map((t) => t.chave === 'briefing' ? { ...t, deps: ['preco'] } : t) }
    const r = await pede('POST', '/modelos/1/versoes', { base: 3, nota: 'x', conteudo: ciclo, por })
    expect(r.status).toBe(422)
    expect(r.corpo.erro).toMatch(/^Ciclo: .*Briefing → Protótipo/)
    expect((await pede('POST', '/modelos/1/versoes', { base: 2, nota: 'x', conteudo: mexer(c), por })).status).toBe(409)
    expect((await pede('POST', '/modelos/1/versoes', { base: 3, nota: 'x', conteudo: c, por })).status).toBe(422)
    expect((await pede('POST', '/modelos/1/versoes', { base: 3, nota: 'x', conteudo: { ...c, itens: c.itens.map((t) => ({ ...t, setor: 77 })) }, por })).status).toBe(422)
    expect((await pede('POST', '/modelos/1/versoes', { base: 3, nota: 'x', conteudo: { fases: 1 }, por })).status).toBe(400)
    expect(await versoes(1)).toHaveLength(3)
  })
  test('o banco recusa alterar ou apagar versão publicada', () => {
    expect(() => db.run('UPDATE modelo_versao SET nota = ? WHERE id = 1', 'x')).toThrow(/não muda/)
    expect(() => db.run('DELETE FROM modelo_versao WHERE id = 1')).toThrow(/não se apaga/)
  })
  test('copia um modelo; nome repetido é recusado', async () => {
    const r = await pede<{ id: number }>('POST', '/modelos', { nome: 'Edição limitada', tipo: 'proprio', copiarDe: 2, por })
    expect(r.status).toBe(201)
    expect(await versoes(r.corpo.id)).toMatchObject([{ numero: 1, nota: 'Cópia de Revenda v2' }])
    expect((await pede('POST', '/modelos', { nome: 'revenda', tipo: 'revenda', copiarDe: 2, por })).status).toBe(409)
    expect((await pede('GET', '/modelos/50')).status).toBe(404)
    expect((await pede<unknown[]>('GET', '/modelos')).corpo).toHaveLength(4)
  })
})

test('folga da loja muda a conta; feriado e fim de semana são recusados', async () => {
  const folga = async () => (await pede<{ id: number; folga: number }[]>('GET', '/lancamentos')).corpo.find((l) => l.id === 1)!.folga
  const antes = await folga()
  expect((await pede('POST', '/folgas', { dia: '2026-03-06', nome: 'Reforma' })).status).toBe(201)
  expect(await folga()).toBe(antes - 1)
  expect((await pede('POST', '/folgas', { dia: '2026-03-06', nome: 'Outra' })).corpo.erro).toContain('Reforma')
  expect((await pede('POST', '/folgas', { dia: '2026-03-07', nome: 'X' })).corpo.erro).toContain('Sábado')
  expect((await pede('DELETE', '/folgas/2026-03-06')).status).toBe(204)
  expect((await pede('DELETE', '/folgas/2026-03-06')).status).toBe(404)
  expect(await folga()).toBe(antes)
  expect((await pede<{ setores: unknown[]; hoje: string }>('GET', '/base')).corpo).toMatchObject({ hoje: '2026-03-04' })
})
