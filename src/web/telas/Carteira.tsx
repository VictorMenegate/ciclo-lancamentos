import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { diasEntre, somarDias, type Dia } from '../../core/calendario.ts'
import { Carga, Foguetinho } from '../Arte.tsx'
import { MESES, contagem, curta, plural, progresso, situacaoDe, tomDaFolga, useApp, type Resumo } from '../contexto.ts'
import { data, pct } from '../kit/formato.ts'
import { Botao, type Tom } from '../kit/ui.tsx'

const GRUPOS = [['ativo', 'Em andamento'], ['lancado', 'Lançados'], ['cancelado', 'Cancelados']] as const
/** Mais que isto para trás e as barras de agora ficariam curtas demais; o começo antigo sai pela borda. */
const PASSADO = 150

export function Carteira() {
  const { base, lista, cal, criar } = useApp()
  const fimDe = (l: Resumo): Dia => l.encerradoEm?.slice(0, 10) ?? l.previsto
  const datas = lista.flatMap((l) => [l.criadoEm.slice(0, 10), l.data, fimDe(l)]).concat(base.hoje).sort()
  const limite = somarDias(base.hoje, -PASSADO)
  const inicio = datas[0]! < limite ? limite : datas[0]!
  const total = diasEntre(inicio, datas.at(-1)!) + 8
  const em = (d: Dia) => (diasEntre(inicio, d) / total) * 100
  const meses = Array.from({ length: total }, (_, i) => somarDias(inicio, i)).filter((d) => d.endsWith('-01'))
  const fundo = <>{meses.map((d) => <i key={d} className="e-mes" style={{ left: `${em(d)}%` }} />)}<i className="e-hoje" style={{ left: `${em(base.hoje)}%` }} /></>

  const situacao = (l: Resumo): [string, Tom] => {
    if (l.situacao === 'ativo') return [situacaoDe(l.folga), tomDaFolga(l.folga)]
    if (l.situacao === 'cancelado') return [`Parou em ${pct(progresso(l), 0)}`, 'neutro']
    const d = cal.contar(l.data, l.encerradoEm!.slice(0, 10))
    return [d === 0 ? 'No dia' : `${plural(Math.abs(d), 'dia', 'dias')} ${d > 0 ? 'depois' : 'antes'}`, d > 0 ? 'ruim' : 'neutro']
  }
  const trecho = (de: Dia, ate: Dia): CSSProperties => ({ left: `${em(de)}%`, width: `${Math.max(0, em(ate) - em(de))}%` })

  return (
    <>
      <div className="rotas"><header><h1>Lançamentos</h1><Botao tipo="ambar" onClick={criar}>Novo lançamento</Botao></header>
        <Rotas lista={lista} hoje={base.hoje} em={em} meses={meses} fimDe={fimDe} /></div>
      <div className="carteira">
        <div className="c-linha c-topo" aria-hidden="true"><span>Produto</span><span>Fase</span><span>Data</span><span>Fim</span><span>Situação</span>
          <div className="eixo">{meses.filter((d) => em(d) < 95).map((d) => <span key={d} style={{ left: `${em(d)}%` }}>{MESES[Number(d.slice(5, 7)) - 1]}</span>)}<b style={{ left: `${em(base.hoje)}%` }}>hoje</b></div></div>
        {GRUPOS.map(([s, rotulo]) => {
          const deles = lista.filter((l) => l.situacao === s)
          return deles.length > 0 && (
            <section key={s}><h2>{rotulo}<b>{deles.length}</b></h2>
              {deles.map((l) => {
                const [texto, tom] = situacao(l)
                const fim = fimDe(l)
                const ate = l.situacao === 'ativo' ? base.hoje : fim
                return (
                  <a key={l.id} className={`c-linha c-${s}`} href={`#/l/${l.id}`}>
                    <span className="c-nome"><Carga nome={l.nome} /><span><b>{l.nome}</b><small>{l.sku}{l.sku && ', '}{l.modelo} v{l.versao}</small></span></span>
                    <span className="c-fase">{l.situacao === 'ativo' && <>{l.fases.find((f) => !f.liberadaEm)?.nome} <small>{pct(progresso(l), 0)}</small></>}</span>
                    <span className="c-data" title={`Marcado para ${data(l.data)}`}>{curta(l.data)}</span>
                    <span className="c-data c-real" title={`${l.situacao === 'ativo' ? 'Previsto para' : 'Encerrado em'} ${data(fim)}`}>{curta(fim)}</span>
                    <span className={`c-situacao tom-${tom}`}>{texto}</span>
                    <div className="eixo" role="img" aria-label={`De ${data(l.criadoEm)} a ${data(fim)}, marcado para ${data(l.data)}`}>{fundo}
                      {l.situacao === 'ativo' && <u className="e-resta" style={trecho(ate, fim < l.data ? fim : l.data)} />}
                      <u className="e-feito" style={trecho(l.criadoEm.slice(0, 10), ate)} />
                      {l.situacao !== 'cancelado' && fim > l.data && <u className="e-estouro" style={trecho(l.data, fim)} />}
                      {l.situacao === 'ativo' && fim < l.data && <u className="e-folga" style={trecho(fim, l.data)} />}
                      {l.situacao !== 'cancelado' && l.fases.slice(0, -1).map((f) => <i key={f.nome} className={`e-portao ${f.liberadaEm ? 'aberto' : ''}`} title={`${f.nome}: ${curta(f.liberadaEm ?? f.prazo)}`} style={{ left: `${em(f.liberadaEm ?? f.prazo)}%` }} />)}
                      <i className="e-data" style={{ left: `${em(l.data)}%` }} />
                    </div>
                  </a>
                )
              })}
            </section>
          )
        })}
      </div>
    </>
  )
}

const TOPO = 34
const CHAO = 262
/** Cada lançamento sobe do dia em que começou até o dia marcado. O foguete está onde o lançamento está hoje. */
function Rotas({ lista, hoje, em, meses, fimDe }: { lista: Resumo[]; hoje: Dia; em: (d: Dia) => number; meses: Dia[]; fimDe: (l: Resumo) => Dia }) {
  const caixa = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const o = new ResizeObserver(([e]) => setW(e!.contentRect.width))
    o.observe(caixa.current!)
    return () => o.disconnect()
  }, [])
  // Cada um termina numa altura: os nomes no fim das rotas não se atropelam.
  const ordem = lista.toSorted((a, b) => Number(a.situacao === 'ativo') - Number(b.situacao === 'ativo') || a.data.localeCompare(b.data))
  const x = (d: Dia) => (Math.max(0, em(d)) / 100) * w
  const encerrados = ordem.filter((l) => l.situacao !== 'ativo').length
  const rotas = ordem.map((l, i) => {
    const de = x(l.criadoEm.slice(0, 10)), ate = x(l.data), alto = CHAO - TOPO - (l.situacao === 'ativo' ? ((i - encerrados) % 5) * 47 : (i % 4) * 56)
    const ponto = (t: number) => ({ x: de + (ate - de) * (1 - (1 - t) ** 1.5), y: CHAO - alto * t ** 1.25 })
    const parado = l.situacao === 'ativo' ? hoje : fimDe(l)
    const alvo = Math.min(1, Math.max(0, (x(parado) - de) / Math.max(1, ate - de)))
    const agora = l.situacao === 'lancado' ? 1 : 1 - (1 - alvo) ** (1 / 1.5)
    const traco = (a: number, b: number) => Array.from({ length: 25 }, (_, k) => { const p = ponto(a + ((b - a) * k) / 24); return `${k ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}` }).join('')
    const p = ponto(agora), q = ponto(Math.min(1, agora + 0.02)), r = ponto(Math.max(0, agora - 0.02))
    return { l, fim: ponto(1), p, giro: (Math.atan2(q.x - r.x, r.y - q.y) * 180) / Math.PI, feito: traco(0, agora), falta: traco(agora, 1) }
  })
  return (
    <div className="rotas-caixa" ref={caixa}>{w > 0 && <>
      <svg width={w} height="300" aria-hidden="true">
        {meses.map((d) => <path key={d} className="r-mes" d={`M${x(d)} 0V${CHAO}`} />)}
        <path className="r-chao" d={`M0 ${CHAO}H${w}V300H0z`} />
        {meses.filter((d) => x(d) < w - 44).map((d) => <text key={d} x={x(d) + 6} y={CHAO + 24}>{MESES[Number(d.slice(5, 7)) - 1]}</text>)}
        <path className="r-hoje" d={`M${x(hoje)} 0V${CHAO}`} />
        {rotas.map(({ l, feito, falta }) => <g key={l.id} className={`r-${l.situacao} ${l.situacao === 'ativo' && l.folga < 0 ? 'r-atrasa' : ''}`}><path className="r-falta" d={falta} /><path className="r-feito" d={feito} /></g>)}
      </svg>
      <b className="r-dia" style={{ left: x(hoje) }}>hoje</b>
      {rotas.map(({ l, p, giro }) => <span key={l.id} className="r-voa" style={{ left: p.x, top: p.y, rotate: `${giro}deg` }}><Foguetinho cheio={progresso(l)} tom={l.situacao === 'cancelado' ? 'apagado' : 'normal'} /></span>)}
      {rotas.map(({ l, fim }) => {
        const tras = fim.x > w - 170 || (l.situacao !== 'ativo' && Math.abs(x(hoje) - fim.x) < 170)
        return <a key={l.id} className={`r-nome ${tras ? 'tras' : ''} rn-${l.situacao}`} href={`#/l/${l.id}`} style={{ left: fim.x, top: fim.y }}><b>{l.situacao === 'ativo' ? contagem(l.faltam) : curta(l.encerradoEm!)}</b><span>{l.nome}</span></a>
      })}
    </>}</div>
  )
}
