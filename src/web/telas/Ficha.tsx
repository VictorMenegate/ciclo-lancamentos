import { useState, type ReactNode } from 'react'
import { lerExecucao } from '../../core/fluxo.ts'
import { descreverCondicao, faltas, gtinValido, margem } from '../../core/regras.ts'
import type { Campo as CampoFicha, Ficha as Dados } from '../../core/tipos.ts'
import { useApp, type Detalhe } from '../contexto.ts'
import { api } from '../kit/api.ts'
import { centavos } from '../kit/formato.ts'
import { Botao, Campo, avisar, tentar } from '../kit/ui.tsx'

type Texto = Record<keyof Dados, string>
const reais = (c: number | null) => c === null ? '' : (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 })
const paraTexto = (f: Dados): Texto => ({
  ...f, pesoG: `${f.pesoG ?? ''}`, alturaMm: `${f.alturaMm ?? ''}`, larguraMm: `${f.larguraMm ?? ''}`, comprimentoMm: `${f.comprimentoMm ?? ''}`,
  custo: reais(f.custo), preco: reais(f.preco), fotos: `${f.fotos}`, estoque: `${f.estoque}`,
})
/** Converte o que foi digitado; `erros` aponta o campo que não vira número. */
function ler(t: Texto): { ficha: Dados; erros: Partial<Record<keyof Dados, string>> } {
  const erros: Partial<Record<keyof Dados, string>> = {}
  const inteiro = (k: keyof Dados, vazio: number | null, min: number) => {
    if (!t[k].trim()) return vazio
    const n = Number(t[k])
    if (Number.isInteger(n) && n >= min) return n
    erros[k] = 'Número inteiro'
    return vazio
  }
  const valor = (k: keyof Dados, min: number) => {
    if (!t[k].trim()) return null
    const n = centavos(t[k])
    if (n !== null && n >= min) return n
    erros[k] = 'Valor em reais'
    return null
  }
  if (!t.nome.trim()) erros.nome = 'Preencha'
  if (t.gtin && !gtinValido(t.gtin.trim())) erros.gtin = 'Dígito não confere'
  if (t.ncm && !/^\d{8}$/.test(t.ncm.trim())) erros.ncm = 'São 8 números'
  const ficha: Dados = {
    nome: t.nome, sku: t.sku, descricao: t.descricao, gtin: erros.gtin ? '' : t.gtin.trim(), ncm: erros.ncm ? '' : t.ncm.trim(),
    pesoG: inteiro('pesoG', null, 1), alturaMm: inteiro('alturaMm', null, 1), larguraMm: inteiro('larguraMm', null, 1), comprimentoMm: inteiro('comprimentoMm', null, 1),
    custo: valor('custo', 0), preco: valor('preco', 1), fotos: inteiro('fotos', 0, 0)!, estoque: inteiro('estoque', 0, 0)!,
  }
  return { ficha, erros }
}

export function Ficha({ l, aoSalvar }: { l: Detalhe; aoSalvar: () => Promise<unknown> }) {
  const { por, setor } = useApp()
  const [t, setT] = useState(() => paraTexto(l.ficha))
  const { ficha, erros } = ler(t)
  const ativo = l.situacao === 'ativo'
  const m = margem(ficha)
  const sujo = JSON.stringify(t) !== JSON.stringify(paraTexto(l.ficha))
  const { aberta, esperando, nome } = lerExecucao(l.exec)
  const nomes = (cs: string[]) => cs.map(nome).join(', ')
  const salvar = () => tentar(async () => {
    const r = await api<{ concluidas: string[]; reabertas: string[] }>(`/api/lancamentos/${l.id}/ficha`, 'PUT', { revisao: l.revisao, ficha, por })
    await aoSalvar()
    avisar(r.concluidas.length ? `Ficha salva. Concluiu ${nomes(r.concluidas)}` : 'Ficha salva')
    if (r.reabertas.length) avisar(`Reabriu ${nomes(r.reabertas)}`, 'aviso')
  })
  const campo = (k: keyof Dados, rotulo: string, extra: { modo?: 'numeric' | 'decimal'; max?: number } = {}) => (
    <Campo rotulo={rotulo}>{(i) => <><input id={i} disabled={!ativo} inputMode={extra.modo} maxLength={extra.max ?? 12} aria-invalid={!!erros[k]} value={t[k]} onChange={(e) => setT({ ...t, [k]: e.target.value })} />{erros[k] && <small className="tom-aviso">{erros[k]}</small>}</>}</Campo>
  )
  const regras = l.exec.tarefas.filter((x) => x.regra.length && x.estado !== 'dispensada')
  const prontas = regras.filter((x) => !faltas(x.regra, ficha).length).length
  const conclui = (campos: CampoFicha[]) => regras.filter((x) => campos.includes(x.regra[0]!.campo)).map((x) => {
    const falta = faltas(x.regra, ficha)
    const antes = esperando(x.chave)
    const feita = !aberta(x.chave)
    return (
      <li key={x.chave}>
        <i className={`m m-${falta.length ? feita ? 'conferir' : 'espera' : 'feita'}`} aria-hidden="true" />
        <div><a href={`#/l/${l.id}?item=${x.chave}`}>{x.nome}</a> <small>{setor(x.setor)}</small>
          <p>{falta.length ? `Falta ${falta.join(', ')}` : x.regra.map(descreverCondicao).join(', ')}</p>
          {!feita && !falta.length && <p className="tom-aviso">{antes.length ? `Conclui depois de ${nomes(antes)}` : 'Conclui ao salvar'}</p>}
        </div>
      </li>
    )
  })
  const bloco = (titulo: string, campos: CampoFicha[], conteudo: ReactNode) => (
    <section className="bloco"><h2>{titulo}</h2><div className="bloco-campos">{conteudo}</div><ul className="regras">{conclui(campos)}</ul></section>
  )
  return (
    <form className="ficha" onSubmit={(e) => { e.preventDefault(); void salvar() }}>
      {bloco('Produto', ['nome', 'sku', 'descricao'], <>
        <div className="f2">{campo('nome', 'Nome', { max: 80 })}{campo('sku', 'SKU', { max: 30 })}</div>
        <Campo rotulo="Descrição">{(i) => <><textarea id={i} disabled={!ativo} rows={4} maxLength={5000} value={t.descricao} onChange={(e) => setT({ ...t, descricao: e.target.value })} /><small>{t.descricao.trim().length} caracteres</small></>}</Campo>
      </>)}
      {bloco('Fiscal', ['gtin', 'ncm'], <div className="f2">{campo('gtin', 'GTIN', { modo: 'numeric', max: 14 })}{campo('ncm', 'NCM', { modo: 'numeric', max: 8 })}</div>)}
      {bloco('Embalado', ['pesoG', 'alturaMm', 'larguraMm', 'comprimentoMm'], <div className="f4">{campo('pesoG', 'Peso (g)', { modo: 'numeric' })}{campo('alturaMm', 'Altura (mm)', { modo: 'numeric' })}{campo('larguraMm', 'Largura (mm)', { modo: 'numeric' })}{campo('comprimentoMm', 'Compr. (mm)', { modo: 'numeric' })}</div>)}
      {bloco('Preço', ['custo', 'preco', 'margem'], <div className="f3">{campo('custo', 'Custo (R$)', { modo: 'decimal' })}{campo('preco', 'Preço (R$)', { modo: 'decimal' })}<p className="margem">Margem bruta<b>{m === null ? 'sem dados' : `${m}%`}</b></p></div>)}
      {bloco('Venda', ['fotos', 'estoque'], <div className="f2 f2-igual">{campo('fotos', 'Fotos', { modo: 'numeric' })}{campo('estoque', 'Estoque', { modo: 'numeric' })}</div>)}
      <div className="ficha-pe"><div className="cumpridos"><b>{prontas}<small>/{regras.length}</small></b><span className="cubos" aria-hidden="true">{regras.map((x, i) => <i key={x.chave} className={i < prontas ? 'ok' : ''} />)}</span><p>itens cumpridos pela ficha</p></div>{ativo && <Botao type="submit" tipo="primario" disabled={!sujo || Object.keys(erros).length > 0}>Salvar ficha</Botao>}</div>
    </form>
  )
}
