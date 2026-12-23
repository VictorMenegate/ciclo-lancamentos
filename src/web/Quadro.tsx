import { useEffect, useRef, type ReactNode } from 'react'
import { contagem, curta, situacaoDe, tomDaFolga, type Base, type Resumo } from './contexto.ts'
import { useRota } from './kit/rota.ts'
import { Botao, Palheta } from './kit/ui.tsx'

const Icone = (p: { children: ReactNode }) => <svg className="icone" viewBox="0 0 20 20" aria-hidden="true">{p.children}</svg>
const ITENS = [
  { id: '', rotulo: 'Contagem', icone: <path d="M3 5h9M6 10h9M10 15h7" /> },
  { id: 'setores', rotulo: 'Setores', icone: <path d="M3 17V4h4v13M8.5 17V4h4v13M14 17V4h3.5v13" /> },
  { id: 'lancamentos', rotulo: 'Lançamentos', icone: <path d="M3 5h14M3 10h14M3 15h14" /> },
  { id: 'modelos', rotulo: 'Modelos', icone: <path d="M2 10h4m8 0h4M10 5.5 14.5 10 10 14.5 5.5 10z" /> },
  { id: 'calendario', rotulo: 'Calendário', icone: <path d="M3 5h14v12H3zM3 9h14M7 3v3M13 3v3" /> },
]

/** Quadro de partidas: traz a navegação em todas as telas e, na contagem, todos os lançamentos ativos. */
export function Quadro(p: {
  cheio: boolean; pronto: boolean; ativos: Resumo[]; atual: number | undefined; conta: number
  pessoas: Base['pessoas']; por: string; aoTrocar: (nome: string) => void; aoCriar: () => void
}) {
  const { partes } = useRota()
  const linhas = useRef<HTMLElement>(null)
  useEffect(() => {
    const caixa = linhas.current
    const l = caixa?.querySelector<HTMLElement>('[aria-current]')
    if (caixa && l) caixa.scrollTop = Math.max(0, l.offsetTop + l.offsetHeight - caixa.clientHeight)
  }, [p.atual, p.pronto])
  const proximo = p.ativos.toSorted((a, b) => a.folga - b.folga)[0]
  const secao = partes[0] === 'l' ? '' : partes[0] ?? ''
  return (
    <header className={`quadro ${p.cheio ? 'quadro-cheio' : ''}`}>
      <div className="quadro-barra">
        <a className="marca" href="#/" aria-label="Ciclo de Lançamentos">
          <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 4 28 15H4z" /><path d="M4 17h24L16 28z" opacity=".62" /></svg><span>Ciclo de Lançamentos</span>
        </a>
        <nav aria-label="Principal">{ITENS.map((i) => (
          <a key={i.id} href={`#/${i.id}`} aria-current={secao === i.id ? 'page' : undefined}><Icone>{i.icone}</Icone><span>{i.rotulo}</span>{i.id === 'setores' && p.conta > 0 && <b aria-label={`${p.conta} para agir`}>{p.conta}</b>}</a>
        ))}</nav>
        {!p.cheio && proximo && (
          <a className="proximo" href={`#/l/${proximo.id}`}><Palheta texto={contagem(proximo.faltam)} /><span className="nome">{proximo.nome}</span><span className={`estado estado-${tomDaFolga(proximo.folga)}`}>{situacaoDe(proximo.folga)}</span></a>
        )}
        {p.pessoas.length > 0 && (
          <label className="pessoa" title="Quem assina as ações"><b aria-hidden="true">{p.por.split(' ').map((n) => n[0]).join('').slice(0, 2)}</b>
            <select aria-label="Você" value={p.por} onChange={(e) => p.aoTrocar(e.target.value)}>{p.pessoas.map((x) => <option key={x.id} value={x.nome}>{x.nome}, {x.setor}</option>)}</select>
          </label>
        )}
        {p.cheio && <Botao tipo="ambar" disabled={!p.pronto} onClick={p.aoCriar}><span className="so-largo">Novo lançamento</span><span className="so-estreito">Novo</span></Botao>}
      </div>
      {p.cheio && <>
        <div className="partida partida-topo" aria-hidden="true"><span>Contagem</span><span>Produto</span><span>Fase</span><span>Data</span><span>Previsto</span><span>Situação</span></div>
        <nav ref={linhas} className="partidas" aria-label="Lançamentos ativos">
          {p.ativos.map((l) => (
            <a key={l.id} className="partida" href={`#/l/${l.id}`} aria-current={l.id === p.atual ? 'true' : undefined}>
              <Palheta texto={contagem(l.faltam)} />
              <span className="nome">{l.nome}</span>
              <span className="fase"><span>{l.fases.find((f) => !f.liberadaEm)?.nome}</span>
                <span className="trilha" role="img" aria-label={l.fases.map((f) => `${f.nome}: ${f.feitos} de ${f.dias} dias`).join(', ')}>
                  {l.fases.map((f) => <i key={f.nome} title={f.nome} style={{ flexGrow: f.dias }}><u style={{ width: `${f.dias ? (f.feitos / f.dias) * 100 : 100}%` }} /></i>)}
                </span></span>
              <span className="cel">{curta(l.data)}</span>
              <span className="cel previsto">{curta(l.previsto)}</span>
              <span className={`estado estado-${tomDaFolga(l.folga)}`}>{situacaoDe(l.folga)}</span>
            </a>
          ))}
          {p.pronto && !p.ativos.length && <p className="partidas-vazio">Nenhum lançamento em andamento</p>}
        </nav>
      </>}
    </header>
  )
}
