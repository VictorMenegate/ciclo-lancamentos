import { useMemo, useState } from 'react'
import { hojeEm, semana } from '../../core/calendario.ts'
import { idPortao } from '../../core/grafo.ts'
import { planejar } from '../../core/plano.ts'
import { SEMANA, curta, diasUteis, tomDaFolga, useApp, type Detalhe, type Evento } from '../contexto.ts'
import { api, useDados } from '../kit/api.ts'
import { data } from '../kit/formato.ts'
import { ir, useRota } from '../kit/rota.ts'
import { Abas, Botao, Cabeca, Estado, Vazio, tentar } from '../kit/ui.tsx'
import { Cancelar, MudarData } from './Dialogos.tsx'
import { Ficha } from './Ficha.tsx'
import { Gantt } from './Gantt.tsx'
import { Item } from './Item.tsx'

export function Lancamento({ id, aba }: { id: number | null; aba: string }) {
  const { criar } = useApp()
  if (id) return <Corpo key={id} id={id} aba={aba} />
  return <><Cabeca titulo="Contagem" /><Vazio>Nenhum lançamento em andamento. <Botao onClick={criar}>Novo lançamento</Botao></Vazio></>
}

function Corpo({ id, aba }: { id: number; aba: string }) {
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
  return (
    <>
      <div className="assunto">
        <div className="assunto-nome"><h1>{l.ficha.nome}</h1>
          <p>
            {ativo && <b className={`tom-${tomDaFolga(plano.folga)}`}>{plano.folga < 0 ? `Atrasa ${diasUteis(-plano.folga)}` : plano.folga === 0 ? 'Sem folga' : `${diasUteis(plano.folga)} de folga`}</b>}
            {l.situacao === 'lancado' && <b>Lançado em {data(l.encerradoEm!)}</b>}
            {l.situacao === 'cancelado' && <b>Cancelado em {data(l.encerradoEm!)}</b>}
            {ativo && <span>dá para lançar em {data(plano.primeiraData)}</span>}
            <span>{l.modelo} v{l.versao}{ativo && l.versao < l.versaoAtual && `, já existe a v${l.versaoAtual}`}</span>
          </p>
        </div>
        <div className="acoes">
          {ativo && <Botao tipo="fantasma" onClick={() => setDialogo('cancelar')}>Cancelar</Botao>}
          {ativo && <Botao onClick={() => setDialogo('data')}>Mudar data</Botao>}
          {l.situacao === 'cancelado' && <Botao onClick={() => tentar(async () => { await api(`/api/lancamentos/${id}/retomar`, 'POST', { por }); await mudou() }, 'Lançamento retomado')}>Retomar</Botao>}
        </div>
        <Abas atual={aba} aoTrocar={(a) => ir(a === 'linha' ? `/l/${id}` : `/l/${id}/${a}`)} itens={[{ id: 'linha', rotulo: 'Linha do tempo' }, { id: 'ficha', rotulo: 'Ficha' }, { id: 'historico', rotulo: 'Histórico' }]} />
      </div>
      <div className="palco">
        {aba === 'ficha' ? <Ficha key={l.revisao} l={l} aoSalvar={mudou} /> : aba === 'historico' ? <Historico eventos={l.eventos} /> : (
          <div className="linha-do-tempo">
            <Gantt l={l} plano={plano} escolhido={item} aoAbrir={abrir} />
            {ativo && <div className="legenda" aria-hidden="true"><span><i className="q-feita" />Feito</span><span><i className="q-critico" />Crítico</span><span><i className="q-livre" />Com folga</span><span><i className="q-estouro" />Depois do prazo</span><span><i className="q-prazo" />Prazo</span><span><i className="m m-portao" />Portão</span></div>}
          </div>
        )}
        {item && (l.exec.tarefas.some((t) => t.chave === item) || l.exec.fases.some((f) => idPortao(f.chave) === item)) && <Item key={item} l={l} plano={plano} id={item} aoFechar={() => abrir(null)} aoAbrir={abrir} aoMudar={mudou} />}
      </div>
      {dialogo === 'data' && <MudarData l={l} plano={plano} aoFechar={() => setDialogo(null)} aoMudar={mudou} />}
      {dialogo === 'cancelar' && <Cancelar id={id} aoFechar={() => setDialogo(null)} aoMudar={mudou} />}
    </>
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
