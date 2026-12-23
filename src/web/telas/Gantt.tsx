import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { diasEntre, semana, somarDias, type Dia } from '../../core/calendario.ts'
import { conferir, lerExecucao } from '../../core/fluxo.ts'
import { idPortao } from '../../core/grafo.ts'
import type { Plano } from '../../core/plano.ts'
import type { Fase, Tarefa } from '../../core/tipos.ts'
import { MESES, curta, plural, useApp, type Detalhe } from '../contexto.ts'
import { ESTREITO, useMidia } from '../kit/ui.tsx'

const EIXO = 46
const BARRA = 16

type Linha = { tipo: 'fase'; id: string; fase: Fase; fechada: boolean } | { tipo: 'item'; id: string; t: Tarefa } | { tipo: 'portao'; id: string; fase: Fase }
/** Trecho desenhado, em dias corridos a partir do começo do gráfico; `fim` é exclusivo. */
interface Trecho { de: number; fim: number; prazo: number | null }

export type Marca = 'feita' | 'dispensada' | 'conferir' | 'andamento' | 'livre' | 'espera'
export function marcaDe(t: Tarefa, l: Detalhe, espera: boolean): Marca {
  if (conferir(t, l.ficha)) return 'conferir'
  if (t.estado !== 'pendente') return t.estado
  return espera ? 'espera' : 'livre'
}

export function Gantt({ l, plano, escolhido, aoAbrir }: { l: Detalhe; plano: Plano; escolhido: string | null; aoAbrir: (id: string) => void }) {
  const { base, cal, setor } = useApp()
  const { exec } = l
  const caixa = useRef<HTMLDivElement>(null)
  const hachura = useId()
  const [{ largura, alto }, setCaixa] = useState({ largura: 0, alto: 0 })
  const estreito = useMidia(ESTREITO)
  // Só com a tela travada a caixa tem altura própria; fora disso ela é a altura do próprio gráfico.
  const travada = useMidia('(min-width: 901px) and (min-height: 620px)')
  const LINHA = estreito ? 44 : 30
  const [apontado, setFoco] = useState<string | null>(null)
  const foco = apontado ?? escolhido
  const encerrado = l.situacao !== 'ativo'
  const [fechadas, setFechadas] = useState(() => new Set(encerrado ? [] : exec.fases.filter((f) => f.liberadaEm).map((f) => f.chave)))
  const leitura = useMemo(() => lerExecucao(exec), [exec])

  useLayoutEffect(() => {
    const medir = () => setCaixa({ largura: caixa.current!.clientWidth, alto: caixa.current!.clientHeight })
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

  const rotulo = estreito ? 148 : 288
  const w = Math.max(estreito ? 15 : 13, (largura - rotulo) / dias)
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
  const topo = new Map(linhas.map((r, i) => [r.id, i * LINHA]))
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

  useEffect(() => { if (escolhido && !estreito) caixa.current!.querySelector('.escolhido')?.scrollIntoView({ block: 'nearest' }) }, [escolhido, estreito])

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
  const altura = Math.max(linhas.length * LINHA + 8, travada ? alto - EIXO : 0)
  const colunas = Array.from({ length: dias }, (_, i) => somarDias(inicio, i))
  const passo = w >= 17 ? 1 : 2
  const lanc = x(l.data)
  const criticos = encerrado ? 0 : exec.tarefas.filter((t) => plano.nos.get(t.chave)!.critico).length

  return (
    <div className="gantt" ref={caixa} style={{ gridTemplateColumns: `${rotulo}px ${dias * w}px` }}>
      <div className="gantt-canto">{criticos > 0 && <><i className="q-critico" />{plural(criticos, 'item crítico', 'itens críticos')}</>}</div>
      <svg className="gantt-eixo" width={dias * w} height={EIXO} aria-hidden="true">
        {colunas.map((d, i) => {
          const parado = cal.parado(d)
          const [, m, n] = d.split('-')
          return (
            <g key={d}>
              {parado && <rect className={semana(d) % 6 ? 'dia-feriado' : 'dia-parado'} x={i * w} y="22" width={w + 0.5} height="24" />}
              {(n === '01' || i === 0) && (i > 0 || Number(n) < 27) && <text className="mes" x={i * w + 3} y="15">{MESES[Number(m) - 1]}</text>}
              {d === base.hoje && !encerrado && <rect className="hoje-fundo" x={(i + 0.5) * w - 11} y="25" width="22" height="18" rx="2" />}
              {(d === base.hoje || (i % passo === 0 && (passo === 1 || Math.abs(diasEntre(d, base.hoje)) > 1))) && <text className={`numero ${d === base.hoje && !encerrado ? 'hoje' : ''}`} x={(i + 0.5) * w} y="38">{Number(n)}</text>}
            </g>
          )
        })}
        <g className="lancamento"><line x1={lanc * w} x2={lanc * w} y1="2" y2={EIXO} /><path d={`M${lanc * w},2h52l-5,9l5,9h-52z`} /><text x={lanc * w + 6} y="15.5">{curta(l.data)}</text></g>
      </svg>
      <ul className="gantt-nomes" style={{ ['--linha-alta' as string]: `${LINHA}px` }}>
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
            <li key={r.id} className={`${foco === r.id ? 'foco' : ''} ${escolhido === r.id ? 'escolhido' : ''} ${marca === 'dispensada' ? 'riscado' : ''}`}>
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
        {colunas.map((d, i) => { const parado = cal.parado(d); return parado && <rect key={d} className={semana(d) % 6 ? 'dia-feriado' : 'dia-parado'} x={i * w} y="0" width={w + 0.5} height={altura}><title>{parado}</title></rect> })}
        {!encerrado && <rect className="faixa-hoje" x={x(base.hoje) * w} y="0" width={w} height={altura} />}
        {linhas.map((r) => r.tipo === 'fase' && <rect key={r.id} className="faixa-fase" x="0" y={topo.get(r.id)} width={dias * w} height={LINHA} />)}
        {foco && topo.has(foco) && <rect className="faixa-foco" x="0" y={topo.get(foco)} width={dias * w} height={LINHA} />}
        <g className="lancamento"><line x1={lanc * w} x2={lanc * w} y1="0" y2={altura} /></g>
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
            return <g key={r.id}><rect className={r.fase.liberadaEm ? 'b-feita' : 'b-livre'} x={de} y={y + 4} width={fim - de} height={BARRA - 8} rx="1" /><path className={`losango ${r.fase.liberadaEm ? 'aberto' : ''}`} d={`M${fim},${y}l8,8l-8,8l-8,-8z`} /></g>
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
            return <g key={r.id} className="alvo" {...ponteiro}>{titulo}{prazo}{marco}<path className={`losango ${r.fase.liberadaEm ? 'aberto' : critico ? 'critico' : ''}`} d={`M${cx},${y}l8,8l-8,8l-8,-8z`} /></g>
          }
          const classe = r.t.estado === 'feita' ? 'b-feita' : r.t.estado === 'dispensada' ? 'b-dispensada' : `${critico ? 'b-critico' : 'b-livre'} ${r.t.estado === 'pendente' ? 'b-pendente' : ''}`
          const estouro = t.prazo !== null && t.prazo < t.fim ? Math.max(t.prazo, t.de) : null
          return (
            <g key={r.id} className="alvo" {...ponteiro}>
              {titulo}{prazo}
              <rect className={classe} x={t.de * w + 1} y={y + 0.5} width={Math.max((t.fim - t.de) * w - 2, 4)} height={BARRA - 1} rx="3" />
              {estouro !== null && <rect fill={`url(#${hachura})`} x={estouro * w + 1} y={y + 0.5} width={(t.fim - estouro) * w - 2} height={BARRA - 1} rx="3" />}
              {marco}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
