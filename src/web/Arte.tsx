import { useId, type ReactNode } from 'react'
import type { Resumo } from './contexto.ts'

/** Cores do desenho: as mesmas nos dois temas, porque a peça é a mesma de dia e de noite. */
const C = { claro: '#f7fafc', gelo: '#d5e2eb', aco: '#8fb0c9', azul: '#2b5c83', fundo: '#1c3f5c', grafite: '#1d2126', ferro: '#3a434d', ambar: '#ffb02e', mel: '#d9860c', papel: '#fffaf0' }

export type Produto = 'planner' | 'caneta' | 'caderno' | 'aquarela' | 'agenda' | 'marcador' | 'bloco' | 'regua' | 'caixa'
const PALAVRAS: [RegExp, Produto][] = [
  [/planner|calend/, 'planner'], [/caneta|pena|tinteiro/, 'caneta'], [/caderno|livro|di[áa]rio/, 'caderno'], [/aquarela|tinta|pincel de|guache/, 'aquarela'],
  [/agenda/, 'agenda'], [/marcador|marca.?texto|l[áa]pis|pincel/, 'marcador'], [/bloco|papel|post/, 'bloco'], [/r[ée]gua|esquadro/, 'regua'],
]
/** O desenho sai do nome. Produto que nenhuma palavra reconhece viaja numa caixa. */
export const produtoDe = (nome: string): Produto => PALAVRAS.find(([r]) => r.test(nome.toLowerCase()))?.[1] ?? 'caixa'

const PRODUTOS: Record<Produto, ReactNode> = {
  planner: <>
    <path d="M8 24h84v62H8z" fill={C.fundo} /><path d="M8 20h84v60H8z" fill={C.papel} /><path d="M8 20h84v15H8z" fill={C.azul} />
    <path d="M22 35v45M34 35v45M46 35v45M58 35v45M70 35v45M81 35v45M8 50h84M8 65h84" stroke={C.aco} strokeWidth="1.4" />
    <path d="M23 51h22v6H23zM47 66h22v6H47zM59 38h10v6H59z" fill={C.ambar} /><path d="M71 51h9v6h-9zM10 66h11v6H10z" fill={C.azul} />
    {[16, 30, 44, 58, 72, 84].map((x) => <path key={x} d={`M${x} 25v-9a3 3 0 0 1 6 0v9`} fill="none" stroke={C.grafite} strokeWidth="2.4" />)}
  </>,
  caneta: <g transform="rotate(42 50 50)">
    <path d="M41 -4h18v52H41z" fill={C.azul} /><path d="M53 -4h6v52h-6z" fill={C.fundo} /><path d="M41 -4q9 -9 18 0z" fill={C.grafite} />
    <path d="M56 0h4v28q-2 4-4 0z" fill={C.ambar} /><path d="M40 44h20v7H40z" fill={C.ambar} /><path d="M43 51h14l-2 17H45z" fill={C.grafite} /><path d="M43 68h14c1 14-4 24-7 36c-3-12-8-22-7-36z" fill={C.gelo} /><path d="M50 68h7c1 14-4 24-7 36z" fill={C.aco} /><circle cx="50" cy="80" r="2.6" fill={C.grafite} /><path d="M50 82v20" stroke={C.grafite} strokeWidth="1.3" />
  </g>,
  caderno: <>
    <path d="M26 12h54v80H26z" fill={C.fundo} /><path d="M22 8h54v80H22z" fill={C.ambar} /><path d="M22 8h10v80H22z" fill={C.mel} />
    {[24, 34, 44, 54, 64, 74].map((y) => [40, 49, 58].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.5" fill={C.grafite} />))}
    <path d="M66 8h4v80h-4z" fill={C.grafite} /><path d="M48 88h5v10l-2.5-3-2.5 3z" fill={C.azul} />
  </>,
  aquarela: <>
    <path d="M6 22h88v18H6z" fill={C.aco} /><path d="M10 26h80v14H10z" fill={C.gelo} /><path d="M6 40h88v42q0 4-4 4H10q-4 0-4-4z" fill={C.grafite} />
    {['#ffd23f', '#ff9f1c', '#e86a92', '#8e5aa8', '#3f6fb5', '#2aa7a1', '#4c9f50', '#a5c84b', '#7a4b2a', '#f7fafc'].map((cor, i) => <g key={cor}><rect x={11 + (i % 5) * 16} y={45 + Math.floor(i / 5) * 19} width="13" height="15" rx="1.5" fill={cor} /><rect x={11 + (i % 5) * 16} y={56 + Math.floor(i / 5) * 19} width="13" height="4" fill="#0002" /></g>)}
    <path d="M20 34 72 6l3 5-52 28z" fill={C.azul} /><path d="m72 6 8-4 3 5-8 4z" fill={C.ambar} /><path d="M80 2q8-3 12-1-2 5-9 6z" fill={C.grafite} />
  </>,
  agenda: <>
    <path d="M30 18h48v72H30z" fill={C.grafite} /><path d="M27 15h48v70H27z" fill={C.papel} /><path d="M24 12h48v72H24z" fill={C.azul} /><path d="M24 12h8v72h-8z" fill={C.fundo} />
    <path d="M40 24h24v16H40z" fill={C.papel} /><path d="M44 30h16M44 35h10" stroke={C.azul} strokeWidth="2" /><path d="M32 62q12-14 20-4t20-6" fill="none" stroke={C.ambar} strokeWidth="4" /><path d="M62 84h6v13l-3-3-3 3z" fill={C.ambar} />
  </>,
  marcador: <g transform="rotate(38 50 50)">
    <path d="M40 18h20v64H40z" fill={C.papel} /><path d="M53 18h7v64h-7z" fill={C.gelo} /><path d="M40 2h20v24H40zM40 70h20v18H40z" fill={C.azul} /><path d="M53 2h7v24h-7zM53 70h7v18h-7z" fill={C.fundo} />
    <path d="M44 88h12l-3 8h-6zM44 2h12l-2-9h-8z" fill={C.grafite} /><path d="M47 96h6l-3 9zM46 -7h8l-4-6z" fill={C.ambar} />
  </g>,
  bloco: <>
    <path d="M22 16h62v76H22z" fill={C.fundo} /><path d="M18 12h62v76H18z" fill={C.papel} /><path d="M18 12h62v13H18z" fill={C.ambar} />
    <path d="M28 25v63M38 25v63M48 25v63M58 25v63M68 25v63M18 35h62M18 45h62M18 55h62M18 65h62M18 75h62" stroke={C.aco} strokeWidth="1.2" /><path d="M28 75V55h20V45h20v30z" fill="none" stroke={C.azul} strokeWidth="3" /><path d="M80 88H66l14-14z" fill={C.gelo} />
  </>,
  regua: <g transform="rotate(-38 50 50)">
    <path d="M-8 42h116v24H-8z" fill={C.fundo} /><path d="M-8 38h116v22H-8z" fill={C.gelo} /><path d="M-8 52h116v8H-8z" fill={C.aco} />
    {Array.from({ length: 19 }, (_, i) => <path key={i} d={`M${-3 + i * 6} 38v${i % 5 ? 6 : 11}`} stroke={C.grafite} strokeWidth="1.6" />)}<circle cx="100" cy="54" r="3" fill={C.grafite} />
  </g>,
  caixa: <>
    <path d="M50 8 92 28v44L50 94 8 72V28z" fill={C.ambar} /><path d="M50 50 92 28v44L50 94z" fill={C.mel} /><path d="M50 8 92 28 50 50 8 28z" fill="#ffd083" /><path d="m29 18 42 21v14l9-5V34L38 13z" fill={C.papel} />
  </>,
}
export const Carga = (p: { nome: string; className?: string }) => <svg className={`carga ${p.className ?? ''}`} viewBox="-6 -8 112 114" aria-hidden="true">{PRODUTOS[produtoDe(p.nome)]}</svg>

export type Ceu = 'perto' | 'longe' | 'alto' | 'cinza'
/** O céu amanhece quando faltam 20 dias úteis ou menos. */
export const ceuDe = (l: Pick<Resumo, 'situacao' | 'faltam'>): Ceu => l.situacao === 'cancelado' ? 'cinza' : l.situacao === 'lancado' ? 'alto' : l.faltam > 20 ? 'longe' : 'perto'

const Nuvem = (p: { x: number; y: number; e?: number }) => <path className="nuvem" transform={`translate(${p.x} ${p.y}) scale(${p.e ?? 1})`} d="M0 40h150a19 19 0 0 0 0-38 24 24 0 0 0-14 4A36 36 0 0 0 70-6 26 26 0 0 0 28 8 17 17 0 0 0 0 40z" />
export const Paisagem = ({ solo = true }: { solo?: boolean }) => (
  <svg className="paisagem" viewBox="0 0 1360 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <circle className="sol" cx="705" cy="205" r="176" />
    <Nuvem x={500} y={74} e={0.62} /><Nuvem x={842} y={150} e={0.8} /><Nuvem x={1130} y={60} /><Nuvem x={90} y={40} e={0.7} />
    {solo && <><path className="serra-longe" d="M0 300 120 262l90 22 160-52 130 48 120-30 150 40 170-56 140 46 130-34 150 50v110H0z" /><path className="serra" d="M0 322q190-34 400-8t440-4 520 10v80H0z" /></>}
  </svg>
)

export interface Estagio { nome: string; dias: number; feitos: number; liberada: boolean }
export const estagiosDe = (l: Resumo): Estagio[] => l.fases.map((f) => ({ nome: f.nome, dias: f.dias, feitos: f.feitos, liberada: !!f.liberadaEm }))
const cheioDe = (e: Estagio) => e.dias ? e.feitos / e.dias : e.liberada ? 1 : 0

const BASE = 296
const ALTURA = 164
/**
 * O lançamento desenhado: cada fase é um estágio que se enche com o que foi feito, cada portão é um braço da torre,
 * que recolhe quando alguém libera. O produto vai na coifa.
 */
export function Foguete(p: { nome: string; estagios: Estagio[]; estado?: 'ativo' | 'lancado' | 'cancelado'; atrasa?: boolean; rotulos?: boolean; className?: string }) {
  const id = useId()
  const voando = p.estado === 'lancado'
  const n = p.estagios.length
  // Parte igual para todos e parte pelo tamanho: fase curta continua visível.
  const soma = p.estagios.reduce((s, e) => s + e.dias, 0) || 1
  let y = BASE
  const partes = p.estagios.map((e) => { const h = ALTURA * (0.6 / n + 0.4 * (soma > 1 ? e.dias / soma : 1 / n)); y -= h; return { ...e, y, h } })
  const topo = y
  return (
    <svg className={`foguete foguete-${p.estado ?? 'ativo'} ${p.className ?? ''}`} viewBox={`0 0 ${p.rotulos ? 404 : 276} ${voando ? 410 : 360}`} preserveAspectRatio="xMidYMax" role="img" aria-label={p.estagios.map((e) => `${e.nome}: ${Math.round(cheioDe(e) * 100)}%${e.liberada ? ', portão liberado' : ''}`).join('; ')}>
      <defs><clipPath id={`${id}c`}><path d={`M128 ${topo}h104v${BASE - topo}H128z`} /></clipPath></defs>
      {!voando && <g className="torre">
        <path d="M34 34 70 66 34 98 70 130 34 162 70 194 34 226 70 258 34 290 70 322M70 34 34 66 70 98 34 130 70 162 34 194 70 226 34 258 70 290 34 322" fill="none" stroke={C.ferro} strokeWidth="4" />
        <path d="M30 28h7v306h-7zM67 28h7v306h-7zM26 24h52v9H26z" fill={C.grafite} /><path d="M50 4h4v22h-4z" fill={C.grafite} /><circle className={p.atrasa ? 'farol' : ''} cx="52" cy="6" r="6" fill={p.atrasa ? '#cf3027' : C.ferro} />
        {partes.map((e) => <g key={e.nome} className="braco" style={{ transform: e.liberada ? `translate(74px, ${e.y}px) rotate(-62deg)` : `translate(74px, ${e.y}px)` }}><path d="M-4-6h56v12H-4z" fill={C.grafite} /><path d="M50-10h8v20h-8z" fill={e.liberada ? C.azul : C.ambar} stroke={C.grafite} strokeWidth="2.5" /></g>)}
      </g>}
      {voando && <g className="chama"><path d="M136 312h88c10 30-22 34-44 90c-22-56-54-60-44-90z" fill={C.mel} /><path d="M148 312h64c6 22-16 26-32 62c-16-36-38-40-32-62z" fill={C.ambar} /><path d="M162 312h36c2 14-10 16-18 34c-8-18-20-20-18-34z" fill={C.papel} /></g>}
      <path d="M130 226 88 292v32l42-28z" fill={C.azul} /><path d="M230 226l42 66v32l-42-28z" fill={C.fundo} />
      <path d="M150 296h60l10 24h-80z" fill={C.grafite} /><path d="M192 296h18l10 24h-20z" fill="#0b0e11" />
      <g clipPath={`url(#${id}c)`}>
        {partes.map((e) => <g key={e.nome}><path d={`M128 ${e.y}h104v${e.h}H128z`} fill={C.claro} /><rect className="cheio" x="128" width="104" y={e.y + e.h * (1 - cheioDe(e))} height={e.h * cheioDe(e)} fill={C.azul} />{cheioDe(e) > 0 && cheioDe(e) < 1 && <path d={`M128 ${e.y + e.h * (1 - cheioDe(e))}h104`} stroke={C.aco} strokeWidth="3" />}<path d={`M128 ${e.y + e.h - 2}h104`} stroke={C.grafite} strokeWidth="5" /></g>)}
        <path d={`M200 ${topo}h32v${BASE - topo}h-32z`} fill="#0a2338" opacity=".2" /><path d={`M136 ${topo}h9v${BASE - topo}h-9z`} fill="#fff" opacity=".28" />
      </g>
      <path d="M174 232h12v84h-12z" fill={C.ambar} /><path d="M181 232h5v84h-5z" fill={C.mel} />
      <path d={`M122 ${topo}C122 82 146 30 180 4c34 26 58 78 58 ${topo - 4}z`} fill={C.claro} /><path d={`M206 ${topo}C208 82 200 36 180 4c34 26 58 78 58 ${topo - 4}z`} fill={C.gelo} />
      <path d="M156 27q11-14 24-23 13 9 24 23-24 9-48 0z" fill={C.azul} /><path d="M193 30q-4-15-13-26 13 9 24 23-5 2-11 3z" fill={C.fundo} />
      <path d={`M122 ${topo - 13}h116v13H122z`} fill={C.papel} />{Array.from({ length: 9 }, (_, i) => <path key={i} d={`M${122 + i * 13} ${topo - 13 + (i % 2) * 6.5}h12v6.5h-12z`} fill={C.grafite} />)}
      <circle cx="180" cy="76" r="37" fill={C.grafite} /><circle cx="180" cy="76" r="32" fill={C.aco} /><path d="M157 98a32 32 0 0 1 0-44z" fill="#fff" opacity=".35" />
      <svg x="156" y="52" width="48" height="48" viewBox="-6 -8 112 114">{PRODUTOS[produtoDe(p.nome)]}</svg>
      {!voando && <><path d="M96 332h170v8H96z" fill={C.ferro} /><path d="M10 338h262l14 22H-4z" fill={C.grafite} /><path d="M120 318h10v18h-10zM230 318h10v18h-10z" fill={C.grafite} /></>}
      {p.rotulos && partes.map((e) => { const m = e.y + e.h / 2; return <g key={e.nome} className="rotulo"><path className="etiqueta" d={`M262 ${m - 12}h136v24H262z`} /><path d={`M226 ${m}h36`} stroke={C.grafite} strokeWidth="1.5" /><circle cx="226" cy={m} r="3.5" fill={C.grafite} /><text x="270" y={m + 5}><tspan className="r-fase">{e.nome.length > 13 ? `${e.nome.slice(0, 12)}…` : e.nome}</tspan> <tspan dx="4">{Math.round(cheioDe(e) * 100)}%</tspan></text></g> })}
    </svg>
  )
}

/** Foguete pequeno, para marcar uma data ou uma posição. */
export const Foguetinho = (p: { cheio?: number; tom?: 'normal' | 'apagado'; className?: string }) => {
  const c = Math.min(1, Math.max(0, p.cheio ?? 0))
  return (
    <svg className={`foguetinho ${p.tom === 'apagado' ? 'apagado' : ''} ${p.className ?? ''}`} viewBox="0 0 40 84" aria-hidden="true">
      <path d="M10 50 1 68v10l9-7zM30 50l9 18v10l-9-7z" fill={C.azul} /><path d="M14 72h12l3 9H11z" fill={C.grafite} />
      <path d="M9 74V28Q10 11 20 1q10 10 11 27v46z" fill={C.claro} /><path d={`M9 ${74 - 44 * c}h22V74H9z`} fill={C.azul} /><path d="M24 74V6l-4-5q10 10 11 27v46z" fill="#0a2338" opacity=".2" />
      <circle cx="20" cy="25" r="6.5" fill={C.grafite} /><circle cx="20" cy="25" r="4" fill={C.ambar} /><path d="M9 38h22v3H9zM9 72h22v3H9z" fill={C.grafite} />
    </svg>
  )
}

/** Coifa aberta com o produto dentro: a carga que a ficha descreve. */
export const Coifa = ({ nome }: { nome: string }) => (
  <svg className="coifa" viewBox="0 0 400 400" preserveAspectRatio="xMidYMax" aria-hidden="true">
    <ellipse className="halo" cx="200" cy="190" rx="150" ry="150" />
    <g transform="rotate(-17 96 330)"><path d="M92 330C88 200 104 96 190 26V330z" fill={C.claro} /><path d="M160 330C158 214 164 116 190 26V330z" fill={C.aco} /><path d="M128 84q28-38 62-58v44q-34 22-62 14z" fill={C.azul} /></g>
    <g transform="rotate(17 304 330)"><path d="M308 330C312 200 296 96 210 26V330z" fill={C.gelo} /><path d="M240 330C242 214 236 116 210 26V330z" fill={C.aco} /><path d="M272 84q-28-38-62-58v44q34 22 62 14z" fill={C.fundo} /></g>
    <ellipse cx="200" cy="316" rx="88" ry="14" fill="#0b0e11" opacity=".22" />
    <svg x="102" y="124" width="196" height="200" viewBox="-6 -8 112 114">{PRODUTOS[produtoDe(nome)]}</svg>
    <path d="M124 314h152l14 24H110z" fill={C.ferro} /><path d="M88 336h224v64H88z" fill={C.claro} /><path d="M252 336h60v64h-60z" fill={C.gelo} />
    {Array.from({ length: 14 }, (_, i) => <path key={i} d={`M${88 + i * 16} ${336 + (i % 2) * 9}h16v9h-16z`} fill={C.grafite} />)}<path d="M88 382h224v18H88z" fill={C.azul} /><path d="M252 382h60v18h-60z" fill={C.fundo} />
  </svg>
)

/** Modelo como planta: um foguete deitado, com um estágio por fase. */
export function FogueteDeitado(p: { fases: { chave: string; nome: string; peso: number }[]; cor?: 'ambar' | 'claro' | 'aco'; aoIr?: (chave: string) => void }) {
  return (
    <div className={`deitado deitado-${p.cor ?? 'ambar'}`}>
      <svg className="cauda" viewBox="0 0 70 100" preserveAspectRatio="none" aria-hidden="true"><path d="M8 30h20v40H8L0 82V18z" fill={C.grafite} /><path d="M70 14H48L18-8h22zM70 86H48l-30 22h22z" className="d-aleta" /><path d="M26 14h44v72H26z" className="d-corpo" /><path d="M26 62h44v24H26z" fill="#0a2338" opacity=".2" /><path d="M18 44h52v12H18z" fill={C.grafite} /></svg>
      <ol>{p.fases.map((f) => <li key={f.chave} style={{ flexGrow: f.peso }}>{p.aoIr ? <button type="button" onClick={() => p.aoIr!(f.chave)}>{f.nome || 'Fase'}</button> : <span>{f.nome}</span>}</li>)}</ol>
      <svg className="bico" viewBox="0 0 130 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 8c60 2 104 20 130 42c-26 22-70 40-130 42z" fill={C.claro} /><path d="M0 66c60 0 104-6 130-16c-26 22-70 40-130 42z" fill={C.gelo} /><path d="M98 26q20 10 32 24-12 14-32 24 8-24 0-48z" fill={C.azul} /><path d="M0 8h12v84H0z" fill={C.grafite} /><circle cx="50" cy="50" r="20" fill={C.grafite} /><circle cx="50" cy="50" r="14" fill={C.aco} /></svg>
    </div>
  )
}

/** Hangar de um setor. Porta aberta e acesa: é a vez dele. As caixas são os itens de outros que ele segura. */
export function Hangar({ porta, numero, caixas }: { porta: 'aberta' | 'meia' | 'fechada'; numero: number; caixas: number }) {
  return (
    <svg className={`hangar hangar-${porta}`} viewBox="0 0 200 236" role="img" aria-label={porta === 'aberta' ? `${numero} para agir` : porta === 'meia' ? `${numero} esperando` : 'Nada pendente'}>
      <path className="h-telhado" d="M0 236V66Q100-24 200 66v170z" /><path className="h-aba" d="M0 80V62Q100-28 200 62v18Q100-10 0 80z" />
      <path className="h-vao" d="M16 236V116Q100 62 184 116v120z" />
      {porta === 'aberta' && <><path d="M16 116Q100 62 184 116v10Q100 72 16 126z" fill="#0a2338" opacity=".18" /><path d="M16 236V122l20-8v122zM184 236V122l-20-8v122z" className="h-folha" /></>}
      {porta !== 'aberta' && Array.from({ length: 9 }, (_, i) => <path key={i} d={`M16 ${118 + i * 14}h168`} className="h-chapa" />)}
      <text x="100" y={porta === 'aberta' && caixas > 5 ? 184 : porta === 'aberta' && caixas ? 198 : 206} className={`h-numero ${caixas > 5 ? 'h-menor' : ''}`}>{numero}</text>
      {porta === 'aberta' && Array.from({ length: Math.min(caixas, 8) }, (_, i) => { const base = Math.min(caixas, 5); const x = i < 5 ? 100 - base * 12.5 + i * 25 : 100 - 37.5 + (i - 5) * 25; const y = i < 5 ? 213 : 191; return <g key={i} transform={`translate(${x} ${y})`}><path d="M0 0h23v22H0z" fill={C.azul} /><path d="M15 0h8v22h-8z" fill={C.fundo} /><path d="M9 0h5v9H9z" fill={C.gelo} /></g> })}
    </svg>
  )
}
