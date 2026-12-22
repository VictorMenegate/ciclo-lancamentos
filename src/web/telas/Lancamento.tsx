import { useMemo, useState } from 'react'
import { idPortao } from '../../core/grafo.ts'
import { planejar } from '../../core/plano.ts'
import { comSinal, contagem, curta, diasUteis, useApp, type Detalhe, type Resumo } from '../contexto.ts'
import { api, useDados } from '../kit/api.ts'
import { data, dataHora } from '../kit/formato.ts'
import { ir, useRota } from '../kit/rota.ts'
import { Abas, Botao, Cartao, Estado, Selo, Topo, Vazio, tentar } from '../kit/ui.tsx'
import { Cancelar, MudarData, NovoLancamento } from './Dialogos.tsx'
import { Ficha } from './Ficha.tsx'
import { Gantt } from './Gantt.tsx'
import { Item } from './Item.tsx'

/** Painel de contagem regressiva: todos os lançamentos ativos, o mais apertado em evidência. */
function Painel(p: { lista: Resumo[]; atual: number }) {
  return (
    <nav className="painel" aria-label="Lançamentos ativos">
      <div className="painel-topo" aria-hidden="true"><span>Contagem</span><span>Produto</span><span>Fases</span><span>Data</span><span>Previsto</span><span>Folga</span></div>
      {p.lista.map((l) => (
        <a key={l.id} href={`#/l/${l.id}`} aria-current={l.id === p.atual ? 'true' : undefined}>
          <b className="t">{contagem(l.faltam)}</b>
          <span className="nome">{l.nome}</span>
          <span className="trilha" aria-label={l.fases.map((f) => `${f.nome}: ${f.feitos} de ${f.dias} dias`).join(', ')}>
            {l.fases.map((f) => <i key={f.nome} title={f.nome} style={{ flexGrow: f.dias }}><u style={{ width: `${f.dias ? (f.feitos / f.dias) * 100 : 100}%` }} /></i>)}
          </span>
          <span className="cel">{curta(l.data)}</span>
          <span className="cel">{curta(l.previsto)}</span>
          <b className={`folga ${l.folga < 0 ? 'neg' : ''}`} aria-label={`Folga de ${diasUteis(l.folga)}`}>{comSinal(l.folga)}</b>
        </a>
      ))}
    </nav>
  )
}

export function Lancamento({ id, aba }: { id: number | null; aba: string }) {
  const { lista } = useApp()
  const [novo, setNovo] = useState(false)
  const ativos = lista.filter((l) => l.situacao === 'ativo')
  const maisApertado = ativos.toSorted((a, b) => a.folga - b.folga)[0]
  const alvo = id ?? maisApertado?.id
  return (
    <>
      {ativos.length > 0 && <Painel lista={ativos} atual={alvo ?? 0} />}
      {alvo ? <Corpo key={alvo} id={alvo} aba={aba} aoCriar={() => setNovo(true)} /> : (
        <><Topo titulo="Contagem"><Botao tipo="primario" onClick={() => setNovo(true)}>Novo lançamento</Botao></Topo><Vazio>Nenhum lançamento em andamento</Vazio></>
      )}
      {novo && <NovoLancamento aoFechar={() => setNovo(false)} />}
    </>
  )
}

function Corpo({ id, aba, aoCriar }: { id: number; aba: string; aoCriar: () => void }) {
  const { base, cal, por, recarregar: recarregarLista } = useApp()
  const { dados: l, erro, recarregar } = useDados<Detalhe>(`/api/lancamentos/${id}`)
  const { busca } = useRota()
  const item = busca.get('item')
  const [dialogo, setDialogo] = useState<'data' | 'cancelar' | null>(null)
  const plano = useMemo(() => l && planejar({ exec: l.exec, lancamento: l.data, hoje: base.hoje, cal }), [l, base.hoje, cal])
  if (!l || !plano) return <Estado carregando={!l} erro={erro}>{null}</Estado>

  const mudou = () => Promise.all([recarregar(), recarregarLista()])
  const abrir = (chave: string | null) => ir(`/l/${id}${chave ? `?item=${encodeURIComponent(chave)}` : ''}`)
  const ativo = l.situacao === 'ativo'
  const criticos = l.exec.tarefas.filter((t) => plano.nos.get(t.chave)!.critico).length
  return (
    <>
      <Topo titulo={l.ficha.nome} sub={<span className="linha-flex">
        {l.modelo} v{l.versao}{ativo && l.versao < l.versaoAtual && <Selo>Modelo já está na v{l.versaoAtual}</Selo>}
        {l.situacao === 'lancado' && <Selo tom="bom">Lançado em {data(l.encerradoEm!)}</Selo>}
        {l.situacao === 'cancelado' && <Selo>Cancelado em {data(l.encerradoEm!)}</Selo>}
        {ativo && <Selo tom={plano.folga < 0 ? 'ruim' : plano.folga === 0 ? 'aviso' : 'bom'}>{plano.folga < 0 ? `Atrasa ${diasUteis(-plano.folga)}` : plano.folga === 0 ? 'Sem folga' : `${diasUteis(plano.folga)} de folga`}</Selo>}
      </span>}>
        {ativo && <Botao tipo="fantasma" onClick={() => setDialogo('cancelar')}>Cancelar</Botao>}
        {ativo && <Botao onClick={() => setDialogo('data')}>Mudar data</Botao>}
        {l.situacao === 'cancelado' && <Botao onClick={() => tentar(async () => { await api(`/api/lancamentos/${id}/retomar`, 'POST', { por }); await mudou() }, 'Lançamento retomado')}>Retomar</Botao>}
        <Botao tipo="primario" onClick={aoCriar}>Novo lançamento</Botao>
      </Topo>
      <Abas atual={aba} aoTrocar={(a) => ir(a === 'linha' ? `/l/${id}` : `/l/${id}/${a}`)} itens={[{ id: 'linha', rotulo: 'Linha do tempo' }, { id: 'ficha', rotulo: 'Ficha' }, { id: 'historico', rotulo: 'Histórico' }]} />
      {aba === 'ficha' ? <Ficha key={l.revisao} l={l} aoSalvar={mudou} /> : aba === 'historico' ? (
        <Cartao><ol className="historico">{l.eventos.map((e) => <li key={e.id}><time dateTime={e.em}>{dataHora(e.em)}</time><b className={e.por === 'Regra' ? 'regra' : ''}>{e.por}</b><span>{e.texto}</span></li>)}</ol></Cartao>
      ) : (
        <Cartao className="cartao-gantt" titulo={ativo && criticos ? <>Caminho crítico <span className="mudo">{criticos} {criticos === 1 ? 'item' : 'itens'}, dá para lançar em {data(plano.primeiraData)}</span></> : 'Linha do tempo'}
          acao={ativo && <div className="legenda" aria-hidden="true"><span><i className="q-feita" />Feito</span><span><i className="q-critico" />Crítico</span><span><i className="q-livre" />Com folga</span><span><i className="q-estouro" />Depois do prazo</span><span><i className="q-prazo" />Prazo</span></div>}>
          <Gantt l={l} plano={plano} aoAbrir={abrir} />
        </Cartao>
      )}
      {item && (l.exec.tarefas.some((t) => t.chave === item) || l.exec.fases.some((f) => idPortao(f.chave) === item)) && <Item key={item} l={l} plano={plano} id={item} aoFechar={() => abrir(null)} aoAbrir={abrir} aoMudar={mudou} />}
      {dialogo === 'data' && <MudarData l={l} plano={plano} aoFechar={() => setDialogo(null)} aoMudar={mudou} />}
      {dialogo === 'cancelar' && <Cancelar id={id} aoFechar={() => setDialogo(null)} aoMudar={mudou} />}
    </>
  )
}
