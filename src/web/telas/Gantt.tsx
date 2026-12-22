import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { diasEntre, somarDias, type Dia } from '../../core/calendario.ts'
import { conferir, lerExecucao } from '../../core/fluxo.ts'
import { idPortao } from '../../core/grafo.ts'
import type { Plano } from '../../core/plano.ts'
import type { Fase, Tarefa } from '../../core/tipos.ts'
import { curta, useApp, type Detalhe } from '../contexto.ts'

const LINHA = 26
const EIXO = 40
const BARRA = 14
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

type Linha = { tipo: 'fase'; id: string; fase: Fase; fechada: boolean } | { tipo: 'item'; id: string; t: Tarefa } | { tipo: 'portao'; id: string; fase: Fase }
/** Trecho desenhado, em dias corridos a partir do começo do gráfico; `fim` é exclusivo. */
interface Trecho { de: number; fim: number; prazo: number | null }

export type Marca = 'feita' | 'dispensada' | 'conferir' | 'andamento' | 'livre' | 'espera'
export function marcaDe(t: Tarefa, l: Detalhe, espera: boolean): Marca {
  if (conferir(t, l.ficha)) return 'conferir'
  if (t.estado !== 'pendente') return t.estado
  return espera ? 'espera' : 'livre'
}

export function Gantt({ l, plano, aoAbrir }: { l: Detalhe; plano: Plano; aoAbrir: (id: string) => void }) {
  const { base, cal, setor } = useApp()
  const { exec } = l
  const caixa = useRef<HTMLDivElement>(null)
  const hachura = useId()
  const [largura, setLargura] = useState(0)
  const [foco, setFoco] = useState<string | null>(null)
  const encerrado = l.situacao !== 'ativo'
  const [fechadas, setFechadas] = useState(() => new Set(encerrado ? [] : exec.fases.filter((f) => f.liberadaEm).map((f) => f.chave)))
  const leitura = useMemo(() => lerExecucao(exec), [exec])

  useLayoutEffect(() => {
    const medir = () => setLargura(caixa.current!.clientWidth)
    medir()
    const o = new ResizeObserver(medir)
    o.observe(caixa.current!)
    return () => o.disconnect()
  }, [])

  const { inicio, dias } = useMemo(() => {
    const datas: Dia[] = [l.data, l.criadoEm.slice(0, 10)]
    for (const t of exec.tarefas) { if (t.iniciadaEm) datas.push(t.iniciadaEm); if (t.concluidaEm) datas.push(t.concluidaEm) }
    if (encerrado) datas.push(l.encerradoEm!)
    else { datas.push(base.hoje, plano.prontoEm); for (const n of plano.nos.values()) if (n.folga !== null) datas.push(n.projetado, n.prazo) }
    datas.sort()
    const inicio = somarDias(datas[0]!, -1)
    return { inicio, dias: diasEntre(inicio, datas.at(-1)!) + 4 }
  }, [l, exec, plano, base.hoje, encerrado])

  const rotulo = largura < 620 ? 136 : 256
  const w = Math.max(largura < 620 ? 15 : 13, (largura - rotulo) / dias)
  const x = (d: Dia) => diasEntre(inicio, d)
  const linhas: Linha[] = exec.fases.flatMap((fase): Linha[] => {
    const fechada = fechadas.has(fase.chave)
    return [
      { tipo: 'fase', id: `fase:${fase.chave}`, fase, fechada },
      ...(fechada ? [] : [
        ...exec.tarefas.filter((t) => t.fase === fase.chave).map((t): Linha => ({ tipo: 'item', id: t.chave, t })),
        { tipo: 'portao' as const, id: idPortao(fase.chave), fase },
      ]),
    ]
  })
  const topo = new Map(linhas.map((r, i) => [r.id, EIXO + i * LINHA]))
  const meio = (id: string) => topo.get(id)! + LINHA / 2

  const trecho = (id: string): Trecho | null => {
    const t = leitura.tarefas.get(id)
    const n = plano.nos.get(id)!
    if (!t) {
      const f = leitura.portoes.get(id)!
      if (f.liberadaEm) return { de: x(f.liberadaEm) + 1, fim: x(f.liberadaEm) + 1, prazo: null }
      if (encerrado) return null
      return { de: x(n.projetado) + 1, fim: x(n.projetado) + 1, prazo: x(n.prazo) + 1 }
    }
    if (t.concluidaEm) return { de: x(t.iniciadaEm ?? t.concluidaEm), fim: x(t.concluidaEm) + 1, prazo: null }
    if (encerrado) return t.iniciadaEm ? { de: x(t.iniciadaEm), fim: x(l.encerradoEm!) + 1, prazo: null } : null
    return { de: x(t.iniciadaEm ?? n.cedo), fim: x(n.projetado) + 1, prazo: x(n.prazo) + 1 }
  }

  // Na tela estreita o gráfico rola: abre com hoje à vista.
  const pronto = largura > 0
  useEffect(() => { if (pronto && !encerrado) caixa.current!.scrollLeft = (diasEntre(inicio, base.hoje) - 2) * w }, [pronto, inicio])

  const seta = (de: string, para: string, classe: string) => {
    const a = topo.has(de) && trecho(de)
    const b = topo.has(para) && trecho(para)
    if (!a || !b) return null
    const daqui = a.fim * w - (leitura.portoes.has(de) ? 0 : 6)
    const ate = b.de * w - (leitura.portoes.has(para) ? 7 : 0)
    const sinal = meio(para) > meio(de) ? 1 : -1
    return <path key={`${de}>${para}`} className={`seta ${classe}`} d={`M${daqui},${meio(de) + sinal * (BARRA / 2)}V${meio(para)}H${Math.max(ate, daqui)}`} />
  }
  const vizinhas: [string, string][] = foco && leitura.grafo.has(foco)
    ? [...leitura.grafo.get(foco)!.map((d): [string, string] => [d, foco]), ...[...leitura.grafo].filter(([, d]) => d.includes(foco)).map(([k]): [string, string] => [foco, k])]
    : []
  const altura = EIXO + linhas.length * LINHA + 6
  const colunas = Array.from({ length: dias }, (_, i) => somarDias(inicio, i))
  const passo = w >= 17 ? 1 : 2
  const lanc = x(l.data)

  return (
    <div className="gantt" ref={caixa} style={{ gridTemplateColumns: `${rotulo}px ${dias * w}px` }}>
      <ul className="gantt-nomes" style={{ paddingTop: EIXO }}>
        {linhas.map((r) => {
          if (r.tipo === 'fase') {
            const daFase = exec.tarefas.filter((t) => t.fase === r.fase.chave)
            return (
              <li key={r.id} className="g-fase"><button type="button" aria-expanded={!r.fechada} onClick={() => setFechadas((s) => { const n = new Set(s); if (!n.delete(r.fase.chave)) n.add(r.fase.chave); return n })}>
                <svg className="dobra" viewBox="0 0 10 10" aria-hidden="true"><path d="M3 1.5 7 5 3 8.5" /></svg>{r.fase.nome}<small>{daFase.filter((t) => !leitura.aberta(t.chave)).length}/{daFase.length}</small>
              </button></li>
            )
          }
          const marca = r.tipo === 'item' ? marcaDe(r.t, l, leitura.esperando(r.id).length > 0) : null
          return (
            <li key={r.id} className={`${foco === r.id ? 'foco' : ''} ${marca === 'dispensada' ? 'riscado' : ''}`}>
              <button type="button" onClick={() => aoAbrir(r.id)} onPointerEnter={() => setFoco(r.id)} onPointerLeave={() => setFoco(null)} onFocus={() => setFoco(r.id)} onBlur={() => setFoco(null)}>
                <i className={marca ? `m m-${marca}` : `m m-portao ${r.tipo === 'portao' && r.fase.liberadaEm ? 'aberto' : ''}`} aria-hidden="true" />
                <span>{r.tipo === 'item' ? r.t.nome : r.fase.portao}</span><small>{setor(r.tipo === 'item' ? r.t.setor : r.fase.setor)}</small>
              </button>
            </li>
          )
        })}
      </ul>
      <svg width={dias * w} height={altura} role="img" aria-label={`Linha do tempo de ${l.ficha.nome}`}>
        <defs><pattern id={hachura} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" className="h-fundo" /><rect width="2" height="5" className="h-risco" /></pattern></defs>
        {colunas.map((d, i) => {
          const parado = cal.parado(d)
          const [, m, n] = d.split('-')
          const feriado = parado && parado !== 'Sábado' && parado !== 'Domingo'
          return (
            <g key={d}>
              {parado && <rect className={feriado ? 'dia-feriado' : 'dia-parado'} x={i * w} y={EIXO - 16} width={w + 0.5} height={altura}><title>{parado}</title></rect>}
              {(n === '01' || i === 0) && (i > 0 || Number(n) < 27) && <text className="mes" x={i * w + 3} y="14">{MES[Number(m) - 1]}</text>}
              {(d === base.hoje || (i % passo === 0 && (passo === 1 || Math.abs(diasEntre(d, base.hoje)) > 1))) && <text className={`numero ${d === base.hoje ? 'hoje' : ''}`} x={(i + 0.5) * w} y={EIXO - 6}>{Number(n)}</text>}
            </g>
          )
        })}
        {!encerrado && <rect className="faixa-hoje" x={x(base.hoje) * w} y={EIXO - 1} width={w} height={altura} />}
        {linhas.map((r) => r.tipo === 'fase' && <rect key={r.id} className="faixa-fase" x="0" y={topo.get(r.id)} width={dias * w} height={LINHA} />)}
        {foco && topo.has(foco) && <rect className="faixa-foco" x="0" y={topo.get(foco)} width={dias * w} height={LINHA} />}
        <g className="lancamento">
          <line x1={lanc * w} x2={lanc * w} y1="4" y2={altura} />
          <path d={`M${lanc * w},4h${46}l-5,7l5,7h${-46}z`} /><text x={lanc * w + 6} y="15">{curta(l.data)}</text>
        </g>
        {!encerrado && plano.ligacoes.map(([a, b]) => seta(a, b, 'critica'))}
        {vizinhas.map(([a, b]) => seta(a, b, 'vizinha'))}
        {linhas.map((r) => {
          const y = topo.get(r.id)! + (LINHA - BARRA) / 2
          if (r.tipo === 'fase') {
            if (!r.fechada) return null
            const ts = exec.tarefas.filter((t) => t.fase === r.fase.chave).map((t) => trecho(t.chave)).filter((t) => t !== null)
            if (!ts.length) return null
            const de = Math.min(...ts.map((t) => t.de)) * w
            const fim = Math.max(...ts.map((t) => t.fim)) * w
            return <g key={r.id}><rect className={r.fase.liberadaEm ? 'b-feita' : 'b-livre'} x={de} y={y + 4} width={fim - de} height={BARRA - 8} rx="3" /><path className={`losango ${r.fase.liberadaEm ? 'aberto' : ''}`} d={`M${fim},${y}l7,7l-7,7l-7,-7z`} /></g>
          }
          const t = trecho(r.id)
          if (!t) return null
          const no = plano.nos.get(r.id)!
          const critico = no.critico && !encerrado
          const ponteiro = { onClick: () => aoAbrir(r.id), onPointerEnter: () => setFoco(r.id), onPointerLeave: () => setFoco(null) }
          const nome = r.tipo === 'item' ? r.t.nome : r.fase.portao
          const titulo = <title>{t.prazo === null ? nome : `${nome}: prazo ${curta(no.prazo)}, previsto ${curta(no.projetado)}`}</title>
          const prazo = t.prazo !== null && t.prazo > t.fim && <path className="espera" d={`M${t.fim * w + (r.tipo === 'portao' ? 8 : 2)},${y + BARRA / 2}H${t.prazo * w}`} />
          const marco = t.prazo !== null && <line className="prazo" x1={t.prazo * w} x2={t.prazo * w} y1={y - 3} y2={y + BARRA + 3} />
          if (r.tipo === 'portao') {
            const cx = t.fim * w
            return <g key={r.id} className="alvo" {...ponteiro}>{titulo}{prazo}{marco}<path className={`losango ${r.fase.liberadaEm ? 'aberto' : critico ? 'critico' : ''}`} d={`M${cx},${y}l7,7l-7,7l-7,-7z`} /></g>
          }
          const classe = r.t.estado === 'feita' ? 'b-feita' : r.t.estado === 'dispensada' ? 'b-dispensada' : `${critico ? 'b-critico' : 'b-livre'} ${r.t.estado === 'pendente' ? 'b-pendente' : ''}`
          const estouro = t.prazo !== null && t.prazo < t.fim ? Math.max(t.prazo, t.de) : null
          return (
            <g key={r.id} className="alvo" {...ponteiro}>
              {titulo}{prazo}
              <rect className={classe} x={t.de * w + 1} y={y + 0.5} width={Math.max((t.fim - t.de) * w - 2, 4)} height={BARRA - 1} rx="4" />
              {estouro !== null && <rect fill={`url(#${hachura})`} x={estouro * w + 1} y={y + 0.5} width={(t.fim - estouro) * w - 2} height={BARRA - 1} rx="4" />}
              {marco}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
