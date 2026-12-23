import { useState } from 'react'
import { impedimento, lerExecucao, type Acao } from '../../core/fluxo.ts'
import type { Plano } from '../../core/plano.ts'
import { descreverCondicao, faltas } from '../../core/regras.ts'
import { comSinal, useApp, type Detalhe } from '../contexto.ts'
import { api } from '../kit/api.ts'
import { data } from '../kit/formato.ts'
import { Botao, Campo, Lateral, Selo, avisar, tentar, type Tom } from '../kit/ui.tsx'
import { marcaDe, type Marca } from './Gantt.tsx'

const SELO: Record<Marca, [string, Tom]> = {
  feita: ['Feito', 'bom'], dispensada: ['Dispensado', 'neutro'], conferir: ['Conferir a ficha', 'ruim'], andamento: ['Em andamento', 'aviso'], livre: ['Pode começar', 'destaque'], espera: ['Esperando', 'neutro'],
}

export function Item({ l, plano, id, aoFechar, aoAbrir, aoMudar }: { l: Detalhe; plano: Plano; id: string; aoFechar: () => void; aoAbrir: (id: string) => void; aoMudar: () => Promise<unknown> }) {
  const { por, setor } = useApp()
  const leitura = lerExecucao(l.exec)
  const t = leitura.tarefas.get(id)
  const fase = leitura.portoes.get(id)
  const no = plano.nos.get(id)!
  const [dias, setDias] = useState(String(t?.dias ?? ''))
  const [motivo, setMotivo] = useState<string | null>(null)
  const ativo = l.situacao === 'ativo'
  const esperando = leitura.esperando(id)
  const depois = [...leitura.grafo].filter(([, d]) => d.includes(id)).map(([k]) => k)
  const aberta = leitura.aberta(id)

  const agir = (acao: Acao) => tentar(async () => {
    const r = await api<{ concluidas: string[] }>(`/api/lancamentos/${l.id}/acoes`, 'POST', { ...acao, por })
    await aoMudar()
    if (r.concluidas.length) avisar(`A ficha concluiu ${r.concluidas.map((c) => leitura.nome(c)).join(', ')}`)
    setMotivo(null)
  })
  const botao = (acao: Acao, rotulo: string, tipo: 'primario' | 'comum' = 'comum') => {
    const nao = impedimento(l.exec, acao, l.ficha)
    return <Botao tipo={tipo} disabled={nao !== null} title={nao ?? undefined} onClick={() => agir(acao)}>{rotulo}</Botao>
  }
  const nos = (ids: string[]) => <ul className="nos">{ids.map((k) => (
    <li key={k}><button type="button" onClick={() => aoAbrir(k)}><i className={leitura.tarefas.has(k) ? `m m-${marcaDe(leitura.tarefas.get(k)!, l, leitura.esperando(k).length > 0)}` : `m m-portao ${leitura.aberta(k) ? '' : 'aberto'}`} aria-hidden="true" />{leitura.nome(k)}</button></li>
  ))}</ul>
  const selo = t ? SELO[marcaDe(t, l, esperando.length > 0)] : aberta ? esperando.length ? SELO.espera : ['Pronto para liberar', 'destaque'] as const : ['Liberado', 'bom'] as const
  const ultima = fase === l.exec.fases.at(-1)
  const reabrir = t && !aberta ? impedimento(l.exec, { tipo: 'reabrir', chave: id }, l.ficha) : null
  const fechar = fase && !aberta ? impedimento(l.exec, { tipo: 'fechar', fase: fase.chave }, l.ficha) : null
  const porRegra = !!t?.regra.length

  return (
    <Lateral titulo={leitura.nome(id)} aoFechar={aoFechar} pe={ativo && (t ? (
      motivo !== null ? <><Botao onClick={() => setMotivo(null)}>Voltar</Botao><Botao tipo="primario" disabled={!motivo.trim()} onClick={() => agir({ tipo: 'dispensar', chave: id, motivo })}>Dispensar</Botao></>
        : aberta ? <><Botao tipo="fantasma" onClick={() => setMotivo('')}>Dispensar</Botao>{t.estado === 'pendente' && botao({ tipo: 'iniciar', chave: id }, 'Começar', porRegra ? 'primario' : 'comum')}{porRegra ? <a className="btn btn-comum" href={`#/l/${l.id}/ficha`}>Abrir ficha</a> : botao({ tipo: 'concluir', chave: id }, 'Concluir', 'primario')}</>
          : botao({ tipo: 'reabrir', chave: id }, 'Reabrir')
    ) : aberta ? botao({ tipo: 'liberar', fase: fase!.chave }, ultima ? 'Lançar produto' : 'Liberar portão', 'primario') : botao({ tipo: 'fechar', fase: fase!.chave }, 'Fechar portão'))}>
      <div className="linha-flex"><Selo tom={selo[1]}>{selo[0]}</Selo><Selo>{setor(t?.setor ?? fase!.setor)}</Selo>{ativo && no.critico && <Selo>Caminho crítico</Selo>}{ativo && no.atrasado && <Selo tom="ruim">Atrasado</Selo>}</div>
      <div className={`placa ${aberta && ativo ? no.folga! < 0 ? 'placa-ruim' : no.critico ? 'placa-critica' : '' : ''}`}>
        {aberta && ativo && <p className="placa-folga"><b>{comSinal(no.folga!)}</b><span>{Math.abs(no.folga!) === 1 ? 'dia' : 'dias'} de folga</span></p>}
        <dl className="fatos">
          {aberta && ativo ? <div><dt>Previsto</dt><dd>{data(no.projetado)}</dd></div> : <>
            {t?.iniciadaEm && <div><dt>Começou</dt><dd>{data(t.iniciadaEm)}</dd></div>}
            {(t?.concluidaEm ?? fase?.liberadaEm) && <div><dt>{t ? 'Encerrou' : 'Liberado'}</dt><dd>{data((t?.concluidaEm ?? fase?.liberadaEm)!)}</dd></div>}
          </>}
          <div><dt>Prazo</dt><dd>{data(no.prazo)}</dd></div>
        </dl>
      </div>
      {t?.motivo && <p>Dispensado: {t.motivo}</p>}
      {motivo !== null && <Campo rotulo="Por que dispensar?">{(i) => <input id={i} autoFocus maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>}
      {porRegra && <section><h3>Conclui com a ficha</h3><ul className="condicoes">{t.regra.map((c) => { const f = faltas([c], l.ficha); return <li key={c.campo} className={f.length ? '' : 'ok'}>{f[0] ?? descreverCondicao(c)}</li> })}</ul></section>}
      {ativo && t && aberta && motivo === null && (
        <form className="duracao" onSubmit={(e) => { e.preventDefault(); void tentar(async () => { await api(`/api/lancamentos/${l.id}/tarefas/${id}/dias`, 'PUT', { dias: Number(dias), por }); await aoMudar() }, 'Duração salva') }}>
          <Campo rotulo="Duração em dias úteis">{(i) => <input id={i} type="number" min="1" max="90" required value={dias} onChange={(e) => setDias(e.target.value)} />}</Campo>
          <Botao type="submit" disabled={Number(dias) === t.dias}>Salvar</Botao>
        </form>
      )}
      <div className="vizinhos">
        {leitura.grafo.get(id)!.length > 0 && <section><h3>Depois de</h3>{nos(leitura.grafo.get(id)!)}</section>}
        {depois.length > 0 && <section><h3>Destrava</h3>{nos(depois)}</section>}
      </div>
      {ativo && (reabrir ?? fechar) && <p className="mudo">{reabrir ?? fechar}</p>}
      {ativo && aberta && esperando.length > 0 && <p className="mudo">Começa em {data(no.cedo)}, se nada mudar.</p>}
    </Lateral>
  )
}
