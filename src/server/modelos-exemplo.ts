import type { Condicao, Conteudo, FaseModelo, ItemModelo } from '../core/tipos.ts'

export const SETORES = ['Produto', 'Compras', 'Estúdio', 'Conteúdo', 'Fiscal', 'Comercial', 'Logística'] as const
type Setor = (typeof SETORES)[number]
export const setorId = (s: Setor) => SETORES.indexOf(s) + 1

const fase = (chave: string, nome: string, portao: string, setor: Setor): FaseModelo => ({ chave, nome, portao, setor: setorId(setor) })
const item = (chave: string, nome: string, fase: string, setor: Setor, dias: number, deps: string[] = [], regra: Condicao[] = []): ItemModelo =>
  ({ chave, nome, fase, setor: setorId(setor), dias, deps, regra })
const MEDIDAS: Condicao[] = [{ campo: 'pesoG' }, { campo: 'alturaMm' }, { campo: 'larguraMm' }, { campo: 'comprimentoMm' }]

const proprio: Conteudo = {
  fases: [fase('rascunho', 'Rascunho', 'Aprovar projeto', 'Produto'), fase('preparo', 'Preparo', 'Liberar publicação', 'Comercial'), fase('publicacao', 'Publicação', 'Lançar', 'Comercial')],
  itens: [
    item('briefing', 'Briefing', 'rascunho', 'Produto', 2),
    item('prototipo', 'Protótipo', 'rascunho', 'Produto', 5, ['briefing']),
    item('custo', 'Custo fechado', 'rascunho', 'Compras', 2, ['prototipo'], [{ campo: 'custo' }]),
    item('preco', 'Preço de venda', 'rascunho', 'Comercial', 1, ['custo'], [{ campo: 'preco' }, { campo: 'margem', minimo: 40 }]),
    item('lote', 'Primeiro lote', 'preparo', 'Compras', 10),
    item('gtin', 'Código de barras', 'preparo', 'Fiscal', 2, [], [{ campo: 'gtin' }]),
    item('ncm', 'Classificação fiscal', 'preparo', 'Fiscal', 1, [], [{ campo: 'ncm' }]),
    item('embalagem', 'Embalagem', 'preparo', 'Produto', 4, ['gtin']),
    item('medidas', 'Peso e medidas', 'preparo', 'Logística', 1, ['embalagem'], MEDIDAS),
    item('texto', 'Descrição', 'preparo', 'Conteúdo', 3, [], [{ campo: 'descricao', minimo: 200 }]),
    item('fotos', 'Fotos', 'preparo', 'Estúdio', 3, ['lote'], [{ campo: 'fotos', minimo: 5 }]),
    item('video', 'Vídeo curto', 'preparo', 'Estúdio', 2, ['fotos']),
    item('entrada', 'Entrada no estoque', 'preparo', 'Logística', 2, ['lote', 'medidas'], [{ campo: 'estoque', minimo: 1 }]),
    item('cadastro', 'Cadastro na loja', 'publicacao', 'Comercial', 2),
    item('revisao', 'Revisão do anúncio', 'publicacao', 'Conteúdo', 1, ['cadastro']),
    item('mercadao', 'Anúncio no Mercadão', 'publicacao', 'Comercial', 2, ['cadastro']),
    item('campanha', 'Campanha', 'publicacao', 'Conteúdo', 3),
    item('teste', 'Pedido de teste', 'publicacao', 'Logística', 1, ['revisao', 'mercadao']),
  ],
}
const revenda: Conteudo = {
  fases: [fase('compra', 'Compra', 'Fechar pedido', 'Compras'), fase('ficha', 'Ficha', 'Liberar publicação', 'Comercial'), fase('publicacao', 'Publicação', 'Lançar', 'Comercial')],
  itens: [
    item('amostra', 'Amostra avaliada', 'compra', 'Produto', 4),
    item('custo', 'Custo negociado', 'compra', 'Compras', 2, ['amostra'], [{ campo: 'custo' }]),
    item('preco', 'Preço de venda', 'compra', 'Comercial', 1, ['custo'], [{ campo: 'preco' }, { campo: 'margem', minimo: 30 }]),
    item('fiscal', 'Dados fiscais', 'ficha', 'Fiscal', 1, [], [{ campo: 'gtin' }, { campo: 'ncm' }]),
    item('entrega', 'Entrega do fornecedor', 'ficha', 'Compras', 8),
    item('fotos', 'Fotos', 'ficha', 'Estúdio', 2, ['entrega'], [{ campo: 'fotos', minimo: 4 }]),
    item('texto', 'Descrição', 'ficha', 'Conteúdo', 2, [], [{ campo: 'descricao', minimo: 120 }]),
    item('entrada', 'Entrada no estoque', 'ficha', 'Logística', 1, ['entrega', 'fiscal'], [{ campo: 'pesoG' }, { campo: 'estoque', minimo: 1 }]),
    item('cadastro', 'Cadastro na loja', 'publicacao', 'Comercial', 1),
    item('mercadao', 'Anúncio no Mercadão', 'publicacao', 'Comercial', 2, ['cadastro']),
    item('teste', 'Pedido de teste', 'publicacao', 'Logística', 1, ['mercadao']),
  ],
}
const escala: Conteudo = {
  fases: [fase('plano', 'Plano', 'Aprovar volume', 'Produto'), fase('producao', 'Produção', 'Lançar', 'Comercial')],
  itens: [
    item('demanda', 'Previsão de demanda', 'plano', 'Comercial', 2),
    item('fornecedor', 'Segundo fornecedor', 'plano', 'Compras', 4, ['demanda']),
    item('custo', 'Custo em volume', 'plano', 'Compras', 1, ['fornecedor'], [{ campo: 'custo' }, { campo: 'margem', minimo: 50 }]),
    item('lote', 'Lote ampliado', 'producao', 'Compras', 6),
    item('inspecao', 'Inspeção do lote', 'producao', 'Produto', 1, ['lote']),
    item('fotos', 'Fotos novas', 'producao', 'Estúdio', 2, [], [{ campo: 'fotos', minimo: 6 }]),
    item('entrada', 'Entrada no estoque', 'producao', 'Logística', 1, ['inspecao'], [{ campo: 'estoque', minimo: 200 }]),
    item('vitrine', 'Kit na Vitrine', 'producao', 'Comercial', 2, ['fotos']),
    item('campanha', 'Campanha', 'producao', 'Conteúdo', 2, ['fotos']),
  ],
}

const sem = (c: Conteudo, ...chaves: string[]): Conteudo =>
  ({ ...c, itens: c.itens.filter((t) => !chaves.includes(t.chave)).map((t) => ({ ...t, deps: t.deps.filter((d) => !chaves.includes(d)) })) })
const com = (c: Conteudo, chave: string, mudar: Partial<ItemModelo>): Conteudo => ({ ...c, itens: c.itens.map((t) => t.chave === chave ? { ...t, ...mudar } : t) })

export const MODELOS = [
  { nome: 'Produto próprio', tipo: 'proprio', versoes: [
    { conteudo: com(com(sem(proprio, 'video', 'teste'), 'lote', { dias: 8 }), 'texto', { regra: [] }), nota: 'Primeira versão', por: 'Lívia Prado', dia: -190 },
    { conteudo: sem(proprio, 'teste'), nota: 'Vídeo curto e lote com prazo real', por: 'Lívia Prado', dia: -92 },
    { conteudo: proprio, nota: 'Pedido de teste antes de lançar', por: 'Caio Brandt', dia: -8 },
  ] },
  { nome: 'Revenda', tipo: 'revenda', versoes: [
    { conteudo: com(revenda, 'entrega', { dias: 5 }), nota: 'Primeira versão', por: 'Caio Brandt', dia: -180 },
    { conteudo: revenda, nota: 'Fornecedor leva 8 dias, não 5', por: 'Nair Coelho', dia: -60 },
  ] },
  { nome: 'Escala', tipo: 'escala', versoes: [{ conteudo: escala, nota: 'Primeira versão', por: 'Lívia Prado', dia: -120 }] },
] as const satisfies { nome: string; tipo: string; versoes: { conteudo: Conteudo; nota: string; por: string; dia: number }[] }[]
