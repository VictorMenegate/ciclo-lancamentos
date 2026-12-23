import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ButtonHTMLAttributes, type ReactNode } from 'react'

export type Tom = 'neutro' | 'bom' | 'aviso' | 'ruim' | 'destaque'

/** Repete a consulta de mídia do CSS onde a composição muda de componente, não só de estilo. */
export function useMidia(consulta: string) {
  const ouvir = useCallback((f: () => void) => { const m = matchMedia(consulta); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [consulta])
  return useSyncExternalStore(ouvir, () => matchMedia(consulta).matches)
}
export const ESTREITO = '(max-width: 900px)'

/** Contagem em palhetas, como nos quadros de partidas. */
export const Palheta = (p: { texto: string }) => (
  <span className="palheta" role="img" aria-label={p.texto}>{[...p.texto].map((c, i) => <i key={i} aria-hidden="true">{c}</i>)}</span>
)
export const Cabeca = (p: { titulo: ReactNode; sub?: ReactNode; children?: ReactNode }) => (
  <header className="cabeca"><h1>{p.titulo}</h1>{p.sub && <p>{p.sub}</p>}{p.children && <div className="acoes">{p.children}</div>}</header>
)
export function Botao({ tipo = 'comum', pequeno, className = '', ...r }: ButtonHTMLAttributes<HTMLButtonElement> & { tipo?: 'comum' | 'primario' | 'ambar' | 'perigo' | 'fantasma'; pequeno?: boolean }) {
  return <button type="button" {...r} className={`btn btn-${tipo} ${pequeno ? 'btn-p' : ''} ${className}`} />
}
export const Selo = (p: { tom?: Tom; children: ReactNode }) => <span className={`selo selo-${p.tom ?? 'neutro'}`}>{p.children}</span>
export const Vazio = (p: { children: ReactNode }) => <div className="vazio">{p.children}</div>
export function Estado(p: { carregando: boolean; erro?: string; children: ReactNode }) {
  if (p.erro) return <div className="erro" role="alert">{p.erro}</div>
  if (p.carregando) return <div className="carregando" role="status" aria-label="Carregando"><i /><i /><i /><i /><i /></div>
  return <>{p.children}</>
}
export function Campo(p: { rotulo: string; dica?: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return <div className="campo"><label htmlFor={id}>{p.rotulo}</label>{p.children(id)}{p.dica && <small>{p.dica}</small>}</div>
}
export const Abas = <T extends string>(p: { itens: { id: T; rotulo: string; conta?: number }[]; atual: T; aoTrocar: (id: T) => void }) => (
  <div className="abas" role="tablist">{p.itens.map((i) => (
    <button type="button" role="tab" aria-selected={i.id === p.atual} key={i.id} onClick={() => p.aoTrocar(i.id)}><span data-rotulo={i.rotulo}>{i.rotulo}</span>{i.conta !== undefined && <b>{i.conta}</b>}</button>
  ))}</div>
)
interface Janela { titulo: string; aoFechar: () => void; children: ReactNode; pe?: ReactNode }
const Miolo = (p: Janela) => (
  <><header><h2>{p.titulo}</h2><button type="button" className="fechar" aria-label="Fechar" onClick={p.aoFechar}><svg viewBox="0 0 12 12" aria-hidden="true"><path d="m2 2 8 8M10 2l-8 8" /></svg></button></header><div className="janela-corpo">{p.children}</div>{p.pe && <footer>{p.pe}</footer>}</>
)
export function Dialogo(p: Janela) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal() }, [])
  return (
    <dialog ref={ref} aria-label={p.titulo} onCancel={(e) => { e.preventDefault(); p.aoFechar() }} onMouseDown={(e) => { if (e.target === ref.current) p.aoFechar() }}>
      <div className="janela"><Miolo {...p} /></div>
    </dialog>
  )
}
/** Detalhe ao lado do que foi escolhido. Sem largura para os dois, vira diálogo. */
export function Lateral(p: Janela) {
  return useMidia(ESTREITO) ? <Dialogo {...p} /> : <Encostado {...p} />
}
function Encostado(p: Janela) {
  const ref = useRef<HTMLElement>(null)
  const [antes] = useState(() => document.activeElement)
  useLayoutEffect(() => {
    if (!ref.current!.contains(document.activeElement)) ref.current!.focus({ preventScroll: true })
    return () => { if (antes instanceof HTMLElement) antes.focus({ preventScroll: true }) }
  }, [antes])
  return <aside ref={ref} tabIndex={-1} className="lateral janela" aria-label={p.titulo} onKeyDown={(e) => { if (e.key === 'Escape') p.aoFechar() }}><Miolo {...p} /></aside>
}

type Aviso = { id: number; texto: string; tom: Tom }
let publicar: ((a: Aviso) => void) | undefined
let seq = 0
export const avisar = (texto: string, tom: Tom = 'bom') => publicar?.({ id: ++seq, texto, tom })
/** Roda a ação e mostra o erro da API na tela. Devolve se deu certo. */
export async function tentar(fn: () => Promise<unknown>, ok?: string) {
  try { await fn(); if (ok) avisar(ok); return true } catch (e) { avisar((e as Error).message, 'ruim'); return false }
}
export function Avisos() {
  const [lista, setLista] = useState<Aviso[]>([])
  useEffect(() => {
    publicar = (a) => { setLista((l) => [...l.slice(-3), a]); setTimeout(() => setLista((l) => l.filter((x) => x.id !== a.id)), 4500) }
    return () => { publicar = undefined }
  }, [])
  const caixa = useRef<HTMLDivElement>(null)
  // Um diálogo modal cobre o resto da página: reabrir como popover põe o aviso por cima dele.
  useEffect(() => {
    const c = caixa.current!
    if (c.matches(':popover-open')) c.hidePopover()
    if (lista.length) c.showPopover()
  }, [lista])
  return <div ref={caixa} popover="manual" className="avisos" aria-live="polite">{lista.map((a) => <div key={a.id} className={`aviso aviso-${a.tom}`}>{a.texto}</div>)}</div>
}
