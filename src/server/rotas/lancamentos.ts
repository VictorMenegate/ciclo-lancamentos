import { Hono } from 'hono'
import { alertas } from '../../core/alertas.ts'
import { hojeEm, type Dia } from '../../core/calendario.ts'
import { agir, reavaliar, type Acao, type Reavaliacao } from '../../core/fluxo.ts'
import { idPortao } from '../../core/grafo.ts'
import { iniciarExecucao, planejar } from '../../core/plano.ts'
import { CAMPOS, type Execucao, type Ficha } from '../../core/tipos.ts'
import type { Contexto } from '../app.ts'
import { ErroDeRegra } from '../erros.ts'
import { CAMPOS_FICHA, gravarExecucao, inserirLancamento, lerCalendario, lerLancamento, lerVersoes, registrar, type Lancamento } from '../repo.ts'
import { zAcao, zData, zDuracao, zId, zMotivo, zNovo, zPor, zSalvarFicha } from '../validacao.ts'

const br = (d: Dia) => d.split('-').reverse().join('/')
const VERBO = { iniciar: 'Começou', concluir: 'Concluiu', reabrir: 'Reabriu', dispensar: 'Dispensou', liberar: 'Liberou o portão', fechar: 'Fechou o portão' } as const

export function rotasDeLancamentos({ db, agora }: Contexto) {
  const r = new Hono()
  const hoje = () => hojeEm(agora())
  const ativo = (id: number) => {
    const l = lerLancamento(db, id)
    if (l.situacao !== 'ativo') throw new ErroDeRegra(l.situacao === 'lancado' ? 'O produto já foi lançado' : 'O lançamento está cancelado', 409)
    return l
  }
  const nomes = (e: Execucao, chaves: string[]) => chaves.map((c) => `“${e.tarefas.find((t) => t.chave === c)!.nome}”`).join(', ')
  const aplicar = (l: Lancamento, m: Reavaliacao) => {
    gravarExecucao(db, l.id, l.exec, m.exec)
    const em = agora().toISOString()
    if (m.reabertas.length) registrar(db, l.id, em, 'Regra', `Reabriu ${nomes(l.exec, m.reabertas)}`)
    if (m.concluidas.length) registrar(db, l.id, em, 'Regra', `Concluiu ${nomes(l.exec, m.concluidas)}`)
  }
  const skuLivre = (f: Pick<Ficha, 'sku' | 'gtin'>, exceto: number) => {
    for (const campo of ['sku', 'gtin'] as const) {
      const dono = f[campo] && db.get<{ nome: string }>(`SELECT nome FROM ficha WHERE ${campo} = ? AND lancamento_id <> ?`, f[campo], exceto)
      if (dono) throw new ErroDeRegra(`${CAMPOS[campo].rotulo} já usado em “${dono.nome}”`, 409)
    }
  }

  r.get('/', (c) => {
    const cal = lerCalendario(db)
    const dia = hoje()
    const lista = db.all<{ id: number }>('SELECT id FROM lancamento ORDER BY data, id').map(({ id }) => {
      const l = lerLancamento(db, id)
      const { exec, ficha, ...resto } = l
      const plano = planejar({ exec, lancamento: l.data, hoje: dia, cal })
      const dias = (so: (t: Execucao['tarefas'][number]) => boolean) => exec.tarefas.filter((t) => t.estado !== 'dispensada' && so(t)).reduce((s, t) => s + t.dias, 0)
      return {
        ...resto, nome: ficha.nome, sku: ficha.sku, faltam: plano.faltam, folga: plano.folga, previsto: plano.primeiraData,
        fases: exec.fases.map((f) => ({
          nome: f.nome, liberadaEm: f.liberadaEm, prazo: plano.nos.get(idPortao(f.chave))!.prazo,
          dias: dias((t) => t.fase === f.chave), feitos: dias((t) => t.fase === f.chave && t.estado === 'feita'),
        })),
        alertas: l.situacao === 'ativo' ? alertas({ id, nome: ficha.nome, data: l.data, exec, ficha }, dia, cal, plano) : [],
      }
    })
    return c.json(lista)
  })

  r.post('/', async (c) => {
    const p = zNovo.parse(await c.req.json())
    if (p.data <= hoje()) throw new ErroDeRegra('Escolha uma data futura')
    const versao = lerVersoes(db, p.modeloId)[0]
    if (!versao) throw new ErroDeRegra('Modelo não encontrado', 404)
    skuLivre({ sku: p.sku, gtin: '' }, 0)
    const ficha: Ficha = { nome: p.nome, sku: p.sku, descricao: '', gtin: '', ncm: '', pesoG: null, alturaMm: null, larguraMm: null, comprimentoMm: null, custo: null, preco: null, fotos: 0, estoque: 0 }
    const exec = iniciarExecucao(versao.conteudo)
    const id = db.tx(() => {
      const novo = inserirLancamento(db, { versaoId: versao.id, data: p.data, criadoEm: agora().toISOString(), ficha, exec })
      registrar(db, novo, agora().toISOString(), p.por, `Criou o lançamento para ${br(p.data)}, modelo v${versao.numero}`)
      aplicar(lerLancamento(db, novo), reavaliar(exec, ficha, hoje()))
      return novo
    })
    return c.json({ id }, 201)
  })

  r.get('/:id', (c) => {
    const l = lerLancamento(db, zId.parse(c.req.param('id')))
    return c.json({ ...l, eventos: db.all('SELECT id, em, por, texto FROM evento WHERE lancamento_id = ? ORDER BY id DESC LIMIT 200', l.id) })
  })

  r.post('/:id/acoes', async (c) => {
    const { por, ...acao } = zAcao.parse(await c.req.json())
    const l = ativo(zId.parse(c.req.param('id')))
    const m = agir(l.exec, acao as Acao, l.ficha, hoje())
    if ('erro' in m) throw new ErroDeRegra(m.erro, 409)
    const nome = 'fase' in acao ? l.exec.fases.find((f) => f.chave === acao.fase)!.portao : l.exec.tarefas.find((t) => t.chave === acao.chave)!.nome
    const lancou = acao.tipo === 'liberar' && acao.fase === l.exec.fases.at(-1)!.chave
    db.tx(() => {
      registrar(db, l.id, agora().toISOString(), por, lancou ? 'Lançou o produto' : `${VERBO[acao.tipo]} “${nome}”${'motivo' in acao ? `: ${acao.motivo}` : ''}`)
      aplicar(l, m)
      if (lancou) db.run(`UPDATE lancamento SET situacao = 'lancado', encerrado_em = ? WHERE id = ?`, hoje(), l.id)
    })
    return c.json({ concluidas: m.concluidas, reabertas: m.reabertas })
  })

  r.put('/:id/tarefas/:chave/dias', async (c) => {
    const { dias, por } = zDuracao.parse(await c.req.json())
    const l = ativo(zId.parse(c.req.param('id')))
    const t = l.exec.tarefas.find((x) => x.chave === c.req.param('chave'))
    if (!t) throw new ErroDeRegra('Item não encontrado', 404)
    if (t.estado === 'feita' || t.estado === 'dispensada') throw new ErroDeRegra('O item já está encerrado', 409)
    if (t.dias !== dias) db.tx(() => {
      gravarExecucao(db, l.id, l.exec, { ...l.exec, tarefas: l.exec.tarefas.map((x) => x === t ? { ...t, dias } : x) })
      registrar(db, l.id, agora().toISOString(), por, `Mudou a duração de “${t.nome}” de ${t.dias} para ${dias} dias`)
    })
    return c.json({ dias })
  })

  r.put('/:id/ficha', async (c) => {
    const { ficha, revisao, por } = zSalvarFicha.parse(await c.req.json())
    const l = ativo(zId.parse(c.req.param('id')))
    if (l.revisao !== revisao) throw new ErroDeRegra('Outra pessoa salvou a ficha antes. Recarregue para ver a versão atual', 409)
    skuLivre(ficha, l.id)
    const mudou = CAMPOS_FICHA.filter((k) => l.ficha[k] !== ficha[k])
    if (!mudou.length) return c.json({ revisao, concluidas: [], reabertas: [] })
    const m = reavaliar(l.exec, ficha, hoje())
    db.tx(() => {
      db.run(`UPDATE ficha SET revisao = revisao + 1, ${CAMPOS_FICHA.map((k) => `${k} = ?`).join(', ')} WHERE lancamento_id = ?`, ...CAMPOS_FICHA.map((k) => ficha[k]), l.id)
      registrar(db, l.id, agora().toISOString(), por, `Alterou a ficha: ${mudou.map((k) => CAMPOS[k].rotulo).join(', ')}`)
      aplicar(l, m)
    })
    return c.json({ revisao: revisao + 1, concluidas: m.concluidas, reabertas: m.reabertas })
  })

  r.put('/:id/data', async (c) => {
    const p = zData.parse(await c.req.json())
    const l = ativo(zId.parse(c.req.param('id')))
    if (p.data <= hoje()) throw new ErroDeRegra('Escolha uma data futura')
    if (p.data === l.data) throw new ErroDeRegra('A data é a mesma')
    db.tx(() => {
      db.run('UPDATE lancamento SET data = ? WHERE id = ?', p.data, l.id)
      registrar(db, l.id, agora().toISOString(), p.por, `Mudou o lançamento de ${br(l.data)} para ${br(p.data)}: ${p.motivo}`)
    })
    return c.json({ data: p.data })
  })

  r.post('/:id/cancelar', async (c) => {
    const p = zMotivo.parse(await c.req.json())
    const l = ativo(zId.parse(c.req.param('id')))
    db.tx(() => {
      db.run(`UPDATE lancamento SET situacao = 'cancelado', encerrado_em = ? WHERE id = ?`, hoje(), l.id)
      registrar(db, l.id, agora().toISOString(), p.por, `Cancelou o lançamento: ${p.motivo}`)
    })
    return c.json({ situacao: 'cancelado' })
  })

  r.post('/:id/retomar', async (c) => {
    const p = zPor.parse(await c.req.json())
    const l = lerLancamento(db, zId.parse(c.req.param('id')))
    if (l.situacao !== 'cancelado') throw new ErroDeRegra('Só dá para retomar um lançamento cancelado', 409)
    db.tx(() => {
      db.run(`UPDATE lancamento SET situacao = 'ativo', encerrado_em = NULL WHERE id = ?`, l.id)
      registrar(db, l.id, agora().toISOString(), p.por, 'Retomou o lançamento')
    })
    return c.json({ situacao: 'ativo' })
  })
  return r
}
