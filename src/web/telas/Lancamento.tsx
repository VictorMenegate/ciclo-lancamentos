import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { hojeEm, semana } from '../../core/calendario.ts'
import { idPortao } from '../../core/grafo.ts'
import { planejar } from '../../core/plano.ts'
import { Coifa, Foguete, Paisagem, ceuDe, estagiosDe } from '../Arte.tsx'
import { SEMANA, contagem, curta, diasUteis, situacaoDe, tomDaFolga, useApp, type Detalhe, type Evento, type Resumo } from '../contexto.ts'
import { api, useDados } from '../kit/api.ts'
import { data } from '../kit/formato.ts'
import { ir, useRota } from '../kit/rota.ts'
import { Abas, Botao, Estado, Palheta, tentar } from '../kit/ui.tsx'
import { Cancelar, MudarData } from './Dialogos.tsx'
import { Ficha } from './Ficha.tsx'
import { Gantt } from './Gantt.tsx'
import { Item } from './Item.tsx'

/** Plataforma sem foguete. */
export const Vago = (p: { titulo: string; children?: ReactNode }) => (
  <div className="cena vago ceu-longe"><Paisagem /><div className="cena-texto"><h1>{p.titulo}</h1>{p.children}</div>
    <svg className="plataforma" viewBox="0 0 276 360" aria-hidden="true"><path d="M34 34 70 66 34 98 70 130 34 162 70 194 34 226 70 258 34 290 70 322M70 34 34 66 70 98 34 130 70 162 34 194 70 226 34 258 70 290 34 322" fill="none" stroke="#3a434d" strokeWidth="4" /><path d="M30 28h7v306h-7zM67 28h7v306h-7zM26 24h52v9H26zM74 122h52v12H74zM74 206h52v12H74z" fill="#1d2126" /><path d="M10 338h262l14 22H-4z" fill="#1d2126" /><path d="M130 330V60q10-40 50-56 40 16 50 56v270z" fill="none" stroke="#1d2126" strokeWidth="2.500" strokeDasharray="7 7" /></svg></div>
)

export function Lancamento({ id, aba }: { id: number | null; aba: string }) {
  const { criar } = useApp()
  if (id) return <Corpo key={id} id={id} aba={aba} />
  return <Vago titulo="Plataforma livre"><Botao tipo="primario" onClick={criar}>Novo lançamento</Botao></Vago>
}

/** Todos os lançamentos ativos, como num quadro de partidas. */
function Partidas({ atual }: { atual: number }) {
  const { lista, criar } = useApp()
  const caixa = useRef<HTMLElement>(null)
  const ativos = lista.filter((l) => l.situacao === 'ativo')
  useEffect(() => {
    const l = caixa.current!.querySelector<HTMLElement>('[aria-current]')
    if (l) caixa.current!.scrollTo({ top: l.offsetTop + l.offsetHeight - caixa.current!.clientHeight, left: l.offsetLeft - 16 })
  }, [atual])
  return (
    <div className="partidas">
      <header><h2>Partidas</h2><Botao tipo="ambar" onClick={criar}>Novo lançamento</Botao></header>
      <nav ref={caixa} aria-label="Lançamentos ativos">{ativos.map((l) => (
        <a key={l.id} className="partida" href={`#/l/${l.id}`} aria-current={l.id === atual ? 'true' : undefined}>
          <Palheta texto={contagem(l.faltam)} /><span className="nome">{l.nome}</span><time dateTime={l.data}>{curta(l.data)}</time>
          <p><span className={`estado estado-${tomDaFolga(l.folga)}`}>{situacaoDe(l.folga)}</span>{l.previsto !== l.data && <span className="previsto">previsto {curta(l.previsto)}</span>}</p>
        </a>
      ))}{!ativos.length && <p>Nenhum lançamento em andamento</p>}</nav>
    </div>
  )
}

function Corpo({ id, aba }: { id: number; aba: string }) {
  const { base, cal, por, lista, recarregar: recarregarLista } = useApp()
  const { dados: l, erro, recarregar } = useDados<Detalhe>(`/api/lancamentos/${id}`)
  const { busca } = useRota()
  const item = busca.get('item')
  const [dialogo, setDialogo] = useState<'data' | 'cancelar' | null>(null)
  const plano = useMemo(() => l && planejar({ exec: l.exec, lancamento: l.data, hoje: base.hoje, cal }), [l, base.hoje, cal])
  const resumo = lista.find((x) => x.id === id)
  if (!l || !plano || !resumo) return <Estado carregando={!l && !erro} erro={erro}>{null}</Estado>

  const mudou = () => Promise.all([recarregar(), recarregarLista()])
  const abrir = (chave: string | null) => ir(`/l/${id}${chave ? `?item=${encodeURIComponent(chave)}` : ''}`)
  const ativo = l.situacao === 'ativo'
  const abas = <Abas atual={aba} aoTrocar={(a) => ir(a === 'linha' ? `/l/${id}` : `/l/${id}/${a}`)} itens={[{ id: 'linha', rotulo: 'Linha do tempo' }, { id: 'ficha', rotulo: 'Ficha' }, { id: 'historico', rotulo: 'Histórico' }]} />
  const acoes = <div className="acoes">
    {ativo && <Botao tipo="fantasma" onClick={() => setDialogo('cancelar')}>Cancelar</Botao>}
    {ativo && <Botao onClick={() => setDialogo('data')}>Mudar data</Botao>}
    {l.situacao === 'cancelado' && <Botao tipo="primario" onClick={() => tentar(async () => { await api(`/api/lancamentos/${id}/retomar`, 'POST', { por }); await mudou() }, 'Lançamento retomado')}>Retomar</Botao>}
  </div>
  const texto = <Texto l={l} resumo={resumo} folga={plano.folga} primeira={plano.primeiraData} />
  return (
    <>
      {aba === 'linha' ? <>
        <div className={`cena ceu-${ceuDe(resumo)}`}><Paisagem solo={l.situacao !== 'lancado'} />{texto}
          <Foguete nome={l.ficha.nome} estagios={estagiosDe(resumo)} estado={l.situacao} atrasa={ativo && plano.folga < 0} rotulos />
          <Partidas atual={id} />
        </div>
        <div className="assunto">{abas}{ativo && <div className="legenda" aria-hidden="true"><span><i className="q-feita" />Feito</span><span><i className="q-critico" />Crítico</span><span><i className="q-livre" />Com folga</span><span><i className="q-estouro" />Depois do prazo</span><span><i className="q-prazo" />Prazo</span></div>}{acoes}</div>
        <div className="palco">
          <Gantt l={l} plano={plano} escolhido={item} aoAbrir={abrir} />
          {item && (l.exec.tarefas.some((t) => t.chave === item) || l.exec.fases.some((f) => idPortao(f.chave) === item)) && <Item key={item} l={l} plano={plano} id={item} aoFechar={() => abrir(null)} aoAbrir={abrir} aoMudar={mudou} />}
        </div>
      </> : (
        <div className="voo">
          <div className={`cena cena-pe ceu-${ceuDe(resumo)}`}><Paisagem solo={aba !== 'ficha' && l.situacao !== 'lancado'} />{texto}
            {aba === 'ficha' ? <Coifa nome={l.ficha.nome} /> : <Foguete nome={l.ficha.nome} estagios={estagiosDe(resumo)} estado={l.situacao} atrasa={ativo && plano.folga < 0} />}
          </div>
          <div className="voo-corpo"><div className="assunto">{abas}{acoes}</div>
            {aba === 'ficha' ? <Ficha key={l.revisao} l={l} aoSalvar={mudou} /> : <Historico eventos={l.eventos} />}</div>
        </div>
      )}
      {dialogo === 'data' && <MudarData l={l} plano={plano} aoFechar={() => setDialogo(null)} aoMudar={mudou} />}
      {dialogo === 'cancelar' && <Cancelar id={id} aoFechar={() => setDialogo(null)} aoMudar={mudou} />}
    </>
  )
}

/** Nome, contagem e situação, por cima do céu. */
function Texto({ l, resumo, folga, primeira }: { l: Detalhe; resumo: Resumo; folga: number; primeira: string }) {
  const ativo = l.situacao === 'ativo'
  const versao = `${l.modelo} v${l.versao}${ativo && l.versao < l.versaoAtual ? `, já existe a v${l.versaoAtual}` : ''}`
  return (
    <div className="cena-texto">
      <h1>{l.ficha.nome}</h1>
      <Palheta grande texto={ativo ? contagem(resumo.faltam) : curta(l.encerradoEm!)} />
      <p>
        {ativo && <b className={`carimbo carimbo-${tomDaFolga(folga)}`}>{folga < 0 ? `Atrasa ${diasUteis(-folga)}` : folga === 0 ? 'Sem folga' : `${diasUteis(folga)} de folga`}</b>}
        {!ativo && <b className="carimbo">{l.situacao === 'lancado' ? 'Lançado' : 'Cancelado'}</b>}
        <span><b>{ativo ? `Marcado para ${data(l.data)}` : `Era para ${data(l.data)}`}</b>{ativo && <span>Dá para lançar em {data(primeira)}</span>}<span>{versao}</span></span>
      </p>
    </div>
  )
}

function Historico({ eventos }: { eventos: Evento[] }) {
  const dias = new Map<string, Evento[]>()
  for (const e of eventos) { const dia = hojeEm(new Date(e.em)); dias.set(dia, [...(dias.get(dia) ?? []), e]) }
  return (
    <div className="historico">{[...dias].map(([dia, doDia]) => (
      <section key={dia}><h2><b>{curta(dia)}</b>{SEMANA[semana(dia)]}</h2>
        <ol>{doDia.map((e) => <li key={e.id}><time dateTime={e.em}>{new Date(e.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })}</time><span>{e.texto}</span><b className={e.por === 'Regra' ? 'regra' : ''}>{e.por}</b></li>)}</ol>
      </section>
    ))}</div>
  )
}
