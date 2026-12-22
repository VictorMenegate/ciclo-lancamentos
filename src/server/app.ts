import { Hono } from 'hono'
import { hojeEm } from '../core/calendario.ts'
import type { Db } from './db.ts'
import { ErroDeRegra, tratarErros } from './erros.ts'
import { lerCalendario, lerFolgas } from './repo.ts'
import { rotasDeLancamentos } from './rotas/lancamentos.ts'
import { rotasDeModelos } from './rotas/modelos.ts'
import { zFolga } from './validacao.ts'

export interface Contexto { db: Db; agora: () => Date }

export function createApp(db: Db, agora: () => Date = () => new Date()) {
  const app = new Hono()
  tratarErros(app)
  app.get('/api/base', (c) => c.json({
    hoje: hojeEm(agora()), folgas: lerFolgas(db),
    setores: db.all('SELECT id, nome FROM setor ORDER BY id'),
    pessoas: db.all('SELECT p.id, p.nome, s.nome AS setor FROM pessoa p JOIN setor s ON s.id = p.setor_id ORDER BY p.id'),
  }))
  app.post('/api/folgas', async (c) => {
    const { dia, nome } = zFolga.parse(await c.req.json())
    const motivo = lerCalendario(db).parado(dia)
    if (motivo) throw new ErroDeRegra(`Esse dia já não conta: ${motivo}`, 409)
    db.run('INSERT INTO folga (dia, nome) VALUES (?, ?)', dia, nome)
    return c.json({ dia, nome }, 201)
  })
  app.delete('/api/folgas/:dia', (c) => {
    if (!db.run('DELETE FROM folga WHERE dia = ?', c.req.param('dia')).mudou) throw new ErroDeRegra('Folga não encontrada', 404)
    return c.body(null, 204)
  })
  app.route('/api/lancamentos', rotasDeLancamentos({ db, agora }))
  app.route('/api/modelos', rotasDeModelos({ db, agora }))
  return app
}
