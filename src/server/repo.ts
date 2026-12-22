import type { Dia, Folga } from '../core/calendario.ts'
import { criarCalendario } from '../core/calendario.ts'
import type { Conteudo, Execucao, Ficha, Tarefa } from '../core/tipos.ts'
import type { Db } from './db.ts'
import { ErroDeRegra } from './erros.ts'

export type Situacao = 'ativo' | 'lancado' | 'cancelado'
export interface Lancamento {
  id: number; data: Dia; situacao: Situacao; criadoEm: string; encerradoEm: string | null
  modeloId: number; modelo: string; versao: number; versaoAtual: number
  revisao: number; ficha: Ficha; exec: Execucao
}
export const CAMPOS_FICHA = ['nome', 'sku', 'descricao', 'gtin', 'ncm', 'pesoG', 'alturaMm', 'larguraMm', 'comprimentoMm', 'custo', 'preco', 'fotos', 'estoque'] as const satisfies (keyof Ficha)[]

export const lerFolgas = (db: Db) => db.all<Folga>('SELECT dia, nome FROM folga ORDER BY dia')
export const lerCalendario = (db: Db) => criarCalendario(lerFolgas(db))

export function lerLancamento(db: Db, id: number): Lancamento {
  const l = db.get<Omit<Lancamento, 'ficha' | 'exec' | 'revisao'>>(`
    SELECT l.id, l.data, l.situacao, l.criado_em AS criadoEm, l.encerrado_em AS encerradoEm, m.id AS modeloId, m.nome AS modelo, v.numero AS versao,
      (SELECT MAX(numero) FROM modelo_versao WHERE modelo_id = m.id) AS versaoAtual
    FROM lancamento l JOIN modelo_versao v ON v.id = l.versao_id JOIN modelo m ON m.id = v.modelo_id WHERE l.id = ?`, id)
  if (!l) throw new ErroDeRegra('Lançamento não encontrado', 404)
  const { revisao, ...ficha } = db.get<Ficha & { revisao: number }>(`SELECT revisao, ${CAMPOS_FICHA.join(', ')} FROM ficha WHERE lancamento_id = ?`, id)!
  const deps = new Map<string, string[]>()
  for (const d of db.all<{ tarefa: string; depende_de: string }>('SELECT tarefa, depende_de FROM dependencia WHERE lancamento_id = ? ORDER BY rowid', id)) {
    deps.set(d.tarefa, [...(deps.get(d.tarefa) ?? []), d.depende_de])
  }
  type Linha = Omit<Tarefa, 'deps' | 'regra' | 'automatica'> & { regra: string; automatica: number }
  return {
    ...l, revisao, ficha: { ...ficha },
    exec: {
      fases: db.all('SELECT chave, nome, portao, setor_id AS setor, liberada_em AS liberadaEm FROM fase WHERE lancamento_id = ? ORDER BY ordem', id),
      tarefas: db.all<Linha>(`SELECT chave, nome, fase, setor_id AS setor, dias, regra, estado, iniciada_em AS iniciadaEm, concluida_em AS concluidaEm, automatica, motivo
        FROM tarefa WHERE lancamento_id = ? ORDER BY ordem`, id)
        .map((t) => ({ ...t, deps: deps.get(t.chave) ?? [], regra: JSON.parse(t.regra), automatica: t.automatica === 1 })),
    },
  }
}

export function inserirLancamento(db: Db, p: { versaoId: number; data: Dia; criadoEm: string; ficha: Ficha; exec: Execucao }): number {
  return db.tx(() => {
    const { id } = db.run('INSERT INTO lancamento (versao_id, data, criado_em) VALUES (?, ?, ?)', p.versaoId, p.data, p.criadoEm)
    db.run(`INSERT INTO ficha (lancamento_id, ${CAMPOS_FICHA.join(', ')}) VALUES (?${', ?'.repeat(CAMPOS_FICHA.length)})`, id, ...CAMPOS_FICHA.map((c) => p.ficha[c]))
    p.exec.fases.forEach((f, i) => db.run('INSERT INTO fase (lancamento_id, chave, ordem, nome, portao, setor_id, liberada_em) VALUES (?, ?, ?, ?, ?, ?, ?)', id, f.chave, i, f.nome, f.portao, f.setor, f.liberadaEm))
    p.exec.tarefas.forEach((t, i) => db.run(`INSERT INTO tarefa (lancamento_id, chave, ordem, fase, nome, setor_id, dias, regra, estado, iniciada_em, concluida_em, automatica, motivo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, id, t.chave, i, t.fase, t.nome, t.setor, t.dias, JSON.stringify(t.regra), t.estado, t.iniciadaEm, t.concluidaEm, Number(t.automatica), t.motivo))
    for (const t of p.exec.tarefas) for (const d of t.deps) db.run('INSERT INTO dependencia (lancamento_id, tarefa, depende_de) VALUES (?, ?, ?)', id, t.chave, d)
    return id
  })
}

/** Grava só o andamento que mudou; a estrutura copiada do modelo fica como está. */
export function gravarExecucao(db: Db, id: number, antes: Execucao, depois: Execucao) {
  db.tx(() => {
    depois.fases.forEach((f, i) => {
      if (f.liberadaEm !== antes.fases[i]!.liberadaEm) db.run('UPDATE fase SET liberada_em = ? WHERE lancamento_id = ? AND chave = ?', f.liberadaEm, id, f.chave)
    })
    depois.tarefas.forEach((t, i) => {
      if (t !== antes.tarefas[i]) {
        db.run('UPDATE tarefa SET dias = ?, estado = ?, iniciada_em = ?, concluida_em = ?, automatica = ?, motivo = ? WHERE lancamento_id = ? AND chave = ?',
          t.dias, t.estado, t.iniciadaEm, t.concluidaEm, Number(t.automatica), t.motivo, id, t.chave)
      }
    })
  })
}

export const registrar = (db: Db, id: number, em: string, por: string, texto: string) =>
  db.run('INSERT INTO evento (lancamento_id, em, por, texto) VALUES (?, ?, ?, ?)', id, em, por, texto)

export interface Versao { id: number; numero: number; nota: string; por: string; criadaEm: string; conteudo: Conteudo; emUso: number }
export const lerVersoes = (db: Db, modelo: number) =>
  db.all<Omit<Versao, 'conteudo'> & { conteudo: string }>(`
    SELECT v.id, v.numero, v.nota, v.por, v.criada_em AS criadaEm, v.conteudo, (SELECT COUNT(*) FROM lancamento l WHERE l.versao_id = v.id AND l.situacao = 'ativo') AS emUso
    FROM modelo_versao v WHERE v.modelo_id = ? ORDER BY v.numero DESC`, modelo).map((v): Versao => ({ ...v, conteudo: JSON.parse(v.conteudo) }))
