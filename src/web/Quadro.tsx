import type { ReactNode } from 'react'
import { contagem, situacaoDe, tomDaFolga, type Base, type Resumo } from './contexto.ts'
import { useRota } from './kit/rota.ts'
import { Palheta } from './kit/ui.tsx'

const Icone = (p: { children: ReactNode }) => <svg className="icone" viewBox="0 0 20 20" aria-hidden="true">{p.children}</svg>
const ITENS = [
  { id: '', rotulo: 'Contagem', icone: <path d="M7 14V8c0-3 1.5-5 3-6 1.5 1 3 3 3 6v6zM7 10l-3 4v2l3-2M13 10l3 4v2l-3-2M10 15v3" /> },
  { id: 'setores', rotulo: 'Setores', icone: <path d="M2 17V8q8-7 16 0v9M6 17v-6h8v6" /> },
  { id: 'lancamentos', rotulo: 'Lançamentos', icone: <path d="M2 17C10 17 15 12 16 3M12.5 6 16 3l2.5 3.5" /> },
  { id: 'modelos', rotulo: 'Modelos', icone: <path d="M2 7h10q4 0 6 3-2 3-6 3H2zM6 7v6M10 7v6" /> },
  { id: 'calendario', rotulo: 'Calendário', icone: <path d="M3 5h14v12H3zM3 9h14M7 3v3M13 3v3" /> },
]

export const Marca = () => (
  <svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="16" fill="#ffb02e" /><path d="M11 17 6 23v4l5-3zM21 17l5 6v4l-5-3z" fill="#2b5c83" /><path d="M11 25V14q0-7 5-11 5 4 5 11v11z" fill="#fff" /><path d="M11 18h10v7H11z" fill="#2b5c83" /><circle cx="16" cy="12.5" r="2.5" fill="#1d2126" /><path d="M13 25h6l1 4h-8z" fill="#1d2126" /></svg>
)

/** Barra do quadro, em todas as telas. Fora da contagem, mostra o lançamento mais apertado. */
export function Quadro(p: { cheio: boolean; ativos: Resumo[]; conta: number; pessoas: Base['pessoas']; por: string; aoTrocar: (nome: string) => void }) {
  const { partes } = useRota()
  const proximo = p.ativos.toSorted((a, b) => a.folga - b.folga)[0]
  const secao = partes[0] === 'l' ? '' : partes[0] ?? ''
  return (
    <header className="quadro">
      <a className="marca" href="#/" aria-label="Ciclo de Lançamentos"><Marca /><span>Ciclo de Lançamentos</span></a>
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
    </header>
  )
}
