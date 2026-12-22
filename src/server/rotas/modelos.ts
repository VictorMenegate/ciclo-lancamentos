import { Hono } from 'hono'
import { comparar, validarConteudo } from '../../core/grafo.ts'
import { roteiro } from '../../core/plano.ts'
import type { Contexto } from '../app.ts'
import { ErroDeRegra } from '../erros.ts'
import { lerVersoes } from '../repo.ts'
import { zId, zNovoModelo, zPublicar } from '../validacao.ts'

interface Modelo { id: number; nome: string; tipo: 'proprio' | 'revenda' | 'escala' }

export function rotasDeModelos({ db, agora }: Contexto) {
  const r = new Hono()
  const ler = (id: number) => {
    const m = db.get<Modelo>('SELECT id, nome, tipo FROM modelo WHERE id = ?', id)
    if (!m) throw new ErroDeRegra('Modelo não encontrado', 404)
    return { ...m, versoes: lerVersoes(db, id) }
  }
  const publicar = (modelo: number, numero: number, conteudo: unknown, nota: string, por: string) =>
    db.run('INSERT INTO modelo_versao (modelo_id, numero, conteudo, nota, por, criada_em) VALUES (?, ?, ?, ?, ?, ?)', modelo, numero, JSON.stringify(conteudo), nota, por, agora().toISOString())

  r.get('/', (c) => c.json(db.all<Modelo>('SELECT id, nome, tipo FROM modelo ORDER BY id').map((m) => {
    const versoes = lerVersoes(db, m.id)
    const atual = versoes[0]!
    return { ...m, versao: atual.numero, fases: atual.conteudo.fases.map((f) => f.nome), itens: atual.conteudo.itens.length, dias: roteiro(atual.conteudo).total, emUso: versoes.reduce((s, v) => s + v.emUso, 0) }
  })))
  r.get('/:id', (c) => c.json(ler(zId.parse(c.req.param('id')))))

  r.post('/', async (c) => {
    const p = zNovoModelo.parse(await c.req.json())
    const origem = ler(p.copiarDe)
    if (db.get('SELECT 1 FROM modelo WHERE nome = ? COLLATE NOCASE', p.nome)) throw new ErroDeRegra('Já existe um modelo com esse nome', 409)
    const id = db.tx(() => {
      const novo = db.run('INSERT INTO modelo (nome, tipo) VALUES (?, ?)', p.nome, p.tipo).id
      publicar(novo, 1, origem.versoes[0]!.conteudo, `Cópia de ${origem.nome} v${origem.versoes[0]!.numero}`, p.por)
      return novo
    })
    return c.json({ id }, 201)
  })

  r.post('/:id/versoes', async (c) => {
    const p = zPublicar.parse(await c.req.json())
    const m = ler(zId.parse(c.req.param('id')))
    const atual = m.versoes[0]!
    if (atual.numero !== p.base) throw new ErroDeRegra(`O modelo já está na v${atual.numero}. Recarregue antes de publicar`, 409)
    const erros = validarConteudo(p.conteudo)
    if (erros.length) throw new ErroDeRegra(erros.join('; '))
    const setores = new Set(db.all<{ id: number }>('SELECT id FROM setor').map((s) => s.id))
    if ([...p.conteudo.itens, ...p.conteudo.fases].some((x) => !setores.has(x.setor))) throw new ErroDeRegra('Setor não encontrado')
    const dif = comparar(atual.conteudo, p.conteudo)
    if (!dif.novos.length && !dif.removidos.length && !dif.mudados.length) throw new ErroDeRegra('Nada mudou em relação à versão atual')
    publicar(m.id, p.base + 1, p.conteudo, p.nota, p.por)
    return c.json({ numero: p.base + 1 }, 201)
  })
  return r
}
