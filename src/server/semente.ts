import { criarCalendario, criarRegua, hojeEm, somarDias } from '../core/calendario.ts'
import { idPortao, montarGrafo, ordenar } from '../core/grafo.ts'
import { iniciarExecucao } from '../core/plano.ts'
import type { Conteudo, Execucao, Ficha } from '../core/tipos.ts'
import type { Db } from './db.ts'
import { MODELOS, SETORES, setorId } from './modelos-exemplo.ts'
import { inserirLancamento, registrar } from './repo.ts'

const PESSOAS = [['Lívia Prado', 'Produto'], ['Nair Coelho', 'Compras'], ['Otto Lemos', 'Estúdio'], ['Bia Sampaio', 'Conteúdo'], ['Rui Tavares', 'Fiscal'], ['Caio Brandt', 'Comercial'], ['Mara Fontes', 'Logística']] as const

/** GTIN com prefixo 2, reservado a uso interno: nunca coincide com um produto de verdade. */
function gtin(n: number) {
  const base = `2${String(n).padStart(11, '0')}`
  const soma = [...base].reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0)
  return base + ((10 - (soma % 10)) % 10)
}

interface Exemplo {
  modelo: number; versao: number
  /** Em dias úteis a partir de hoje. */
  inicio: number; data: number
  /** Quanto o item levou de verdade, quando não foi o previsto. */
  real?: Record<string, number>
  /** Pronto para andar, mas ninguém pegou. */
  parado?: string[]
  ficha: Partial<Ficha> & Pick<Ficha, 'nome' | 'sku'>
  /** Preenchimento pela metade, em itens ainda abertos. */
  parcial?: Partial<Ficha>
  fim?: { situacao: 'lancado' | 'cancelado'; dia: number; texto: string }
}

const TEXTO = 'Papel de 90 g que não marca o verso, costura exposta que abre a 180 graus e capa em tecido. São 160 páginas, com índice, folhas destacáveis no fim e um bolso para papéis soltos. Acompanha marcador de fita e etiqueta para o nome. Feito em lotes pequenos, com tinta à base de água.'
const EXEMPLOS: Exemplo[] = [
  { modelo: 0, versao: 3, inicio: -16, data: 12, real: { texto: 30 }, ficha: { nome: 'Planner semanal Horizonte', sku: 'PLN-HRZ', custo: 2840, preco: 7900 }, parcial: { descricao: TEXTO.slice(0, TEXTO.indexOf(' São 160')) } },
  { modelo: 1, versao: 2, inicio: -9, data: 14, ficha: { nome: 'Caneta-tinteiro Áurea', sku: 'CAN-AUR', custo: 6120, preco: 12900 }, parcial: { descricao: 'Corpo em resina, pena de aço média e conversor incluso.' }, real: { texto: 20 } },
  { modelo: 2, versao: 1, inicio: -13, data: 2, real: { fotos: 20 }, ficha: { nome: 'Caderno pontilhado A5', sku: 'CAD-PA5', custo: 1290, preco: 3990 }, parcial: { fotos: 4 } },
  { modelo: 1, versao: 2, inicio: -2, data: 24, ficha: { nome: 'Kit aquarela 24 cores', sku: 'AQR-024' } },
  { modelo: 0, versao: 3, inicio: -8, data: 40, ficha: { nome: 'Agenda de bolso Trilho', sku: 'AGD-TRI' }, real: { custo: 9 } },
  { modelo: 1, versao: 1, inicio: -44, data: -22, ficha: { nome: 'Marcador dual pincel', sku: 'MRC-DUA', custo: 890, preco: 1990, ncm: '96082000', descricao: 'Ponta pincel de um lado e fina do outro, com tinta à base de água que mistura no papel. Corpo sextavado, que não rola na mesa. Doze cores.' }, fim: { situacao: 'lancado', dia: -22, texto: 'Lançou o produto' } },
  { modelo: 0, versao: 2, inicio: -52, data: -20, real: { lote: 14 }, ficha: { nome: 'Bloco de projetos quadriculado', sku: 'BLC-QUA', custo: 1530, preco: 3400 }, fim: { situacao: 'lancado', dia: -17, texto: 'Lançou o produto' } },
  { modelo: 1, versao: 2, inicio: -30, data: -4, real: { custo: 40 }, ficha: { nome: 'Régua de aço 30 cm', sku: 'REG-A30' }, fim: { situacao: 'cancelado', dia: -12, texto: 'Cancelou o lançamento: fornecedor não fechou o preço' } },
]

/** Faz o checklist andar no ritmo dado até a véspera de hoje. */
function simular(c: Conteudo, x: Exemplo, dia: (i: number) => string): Execucao {
  const e = iniciarExecucao(c)
  const { ordem } = ordenar(montarGrafo(c.fases, c.itens))
  const limite = x.fim ? x.fim.dia : 0
  const fim = new Map<string, number>()
  const tarefas = new Map(e.tarefas.map((t) => [t.chave, t]))
  const deps = montarGrafo(c.fases, c.itens)
  for (const id of ordem!) {
    const de = Math.max(x.inicio, ...deps.get(id)!.map((d) => fim.get(d)!))
    const t = tarefas.get(id)
    if (!t) { fim.set(id, de); continue }
    const parado = x.parado?.includes(id)
    const ate = parado ? Infinity : de + (x.real?.[id] ?? t.dias)
    fim.set(id, ate)
    if (parado || de >= limite) continue
    t.iniciadaEm = dia(de)
    t.estado = ate <= limite ? 'feita' : 'andamento'
    if (ate <= limite) { t.concluidaEm = dia(ate - 1); t.automatica = t.regra.length > 0 }
  }
  for (const f of e.fases) {
    const ate = fim.get(idPortao(f.chave))!
    if (ate <= limite) f.liberadaEm = dia(ate - 1)
  }
  return e
}

/** Ficha completa, menos o que os itens ainda abertos vão preencher. */
function fichaDe(x: Exemplo, e: Execucao, n: number): Ficha {
  const f: Ficha = {
    descricao: TEXTO, gtin: gtin(n), ncm: '48201000', pesoG: 180 + n * 35, alturaMm: 210, larguraMm: 148, comprimentoMm: 12 + n, custo: 1500, preco: 4500, fotos: 8, estoque: 240, ...x.ficha,
  }
  const abertas = e.tarefas.filter((t) => t.estado !== 'feita')
  const garantidos = new Set(e.tarefas.filter((t) => t.estado === 'feita').flatMap((t) => t.regra.map((r) => r.campo)))
  for (const { campo } of abertas.flatMap((t) => t.regra)) {
    if (campo === 'margem' || campo === 'nome' || garantidos.has(campo)) continue
    if (campo === 'fotos' || campo === 'estoque') f[campo] = 0
    else if (campo === 'descricao' || campo === 'gtin' || campo === 'ncm' || campo === 'sku') f[campo] = ''
    else f[campo] = null
  }
  return { ...f, ...x.parcial }
}

/** Dados fictícios, sempre em volta da data de hoje. Só entra com o banco vazio. */
export function semear(db: Db, agora = new Date()) {
  if (db.get('SELECT 1 FROM setor LIMIT 1')) return
  const hoje = hojeEm(agora)
  db.tx(() => {
    for (const s of SETORES) db.run('INSERT INTO setor (nome) VALUES (?)', s)
    for (const [nome, setor] of PESSOAS) db.run('INSERT INTO pessoa (nome, setor_id) VALUES (?, ?)', nome, setorId(setor))
    const semFolga = criarRegua(criarCalendario(), hoje)
    const folgas = [{ dia: semFolga.dia(9), nome: 'Inventário' }, { dia: semFolga.dia(38), nome: 'Treinamento' }]
    for (const f of folgas) db.run('INSERT INTO folga (dia, nome) VALUES (?, ?)', f.dia, f.nome)
    const { dia } = criarRegua(criarCalendario(folgas), hoje)

    const versoes = MODELOS.map((m) => {
      const { id } = db.run('INSERT INTO modelo (nome, tipo) VALUES (?, ?)', m.nome, m.tipo)
      return m.versoes.map((v, i) => db.run('INSERT INTO modelo_versao (modelo_id, numero, conteudo, nota, por, criada_em) VALUES (?, ?, ?, ?, ?, ?)',
        id, i + 1, JSON.stringify(v.conteudo), v.nota, v.por, `${somarDias(hoje, v.dia)}T13:00:00.000Z`).id)
    })
    const doSetor = new Map(PESSOAS.map(([nome, s]) => [setorId(s), nome]))
    EXEMPLOS.forEach((x, n) => {
      const { conteudo } = MODELOS[x.modelo]!.versoes[x.versao - 1]!
      const exec = simular(conteudo, x, dia)
      const id = inserirLancamento(db, { versaoId: versoes[x.modelo]![x.versao - 1]!, data: dia(x.data), criadoEm: `${dia(x.inicio)}T12:00:00.000Z`, ficha: fichaDe(x, exec, n + 1), exec })
      const eventos = [
        ...exec.tarefas.flatMap((t) => [
          ...(t.iniciadaEm && !t.automatica ? [{ dia: t.iniciadaEm, ordem: 2, por: doSetor.get(t.setor)!, texto: `Começou “${t.nome}”` }] : []),
          ...(t.concluidaEm ? [{ dia: t.concluidaEm, ordem: 3, por: t.automatica ? 'Regra' : doSetor.get(t.setor)!, texto: `Concluiu “${t.nome}”` }] : []),
        ]),
        ...exec.fases.filter((f) => f.liberadaEm && f !== exec.fases.at(-1)).map((f) => ({ dia: f.liberadaEm!, ordem: 4, por: doSetor.get(f.setor)!, texto: `Liberou o portão “${f.portao}”` })),
      ].sort((a, b) => a.dia.localeCompare(b.dia) || a.ordem - b.ordem)
      registrar(db, id, `${dia(x.inicio)}T12:00:00.000Z`, 'Caio Brandt', `Criou o lançamento para ${dia(x.data).split('-').reverse().join('/')}, modelo v${x.versao}`)
      eventos.forEach((e, i) => registrar(db, id, `${e.dia}T${String(12 + e.ordem * 2).padStart(2, '0')}:${String((i * 7) % 60).padStart(2, '0')}:00.000Z`, e.por, e.texto))
      if (x.fim) {
        db.run('UPDATE lancamento SET situacao = ?, encerrado_em = ? WHERE id = ?', x.fim.situacao, dia(x.fim.dia), id)
        registrar(db, id, `${dia(x.fim.dia)}T22:00:00.000Z`, 'Caio Brandt', x.fim.texto)
      }
    })
  })
}
