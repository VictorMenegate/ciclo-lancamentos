import type { CSSProperties } from 'react'
import { diasEntre, somarDias, type Dia } from '../../core/calendario.ts'
import { MESES, curta, plural, situacaoDe, tomDaFolga, useApp, type Resumo } from '../contexto.ts'
import { data, pct } from '../kit/formato.ts'
import { Botao, Cabeca, type Tom } from '../kit/ui.tsx'

const progresso = (l: Resumo) => { const t = l.fases.reduce((s, f) => s + f.dias, 0); return t ? l.fases.reduce((s, f) => s + f.feitos, 0) / t : 0 }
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
      <Cabeca titulo="Lançamentos"><Botao tipo="primario" onClick={criar}>Novo lançamento</Botao></Cabeca>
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
                    <span className="c-nome"><b>{l.nome}</b><small>{l.sku}{l.sku && ', '}{l.modelo} v{l.versao}</small></span>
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
