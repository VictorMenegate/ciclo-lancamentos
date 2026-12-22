import { useState } from 'react'
import { feriadosNacionais, semana, somarDias } from '../../core/calendario.ts'
import { useApp } from '../contexto.ts'
import { api } from '../kit/api.ts'
import { data } from '../kit/formato.ts'
import { ir } from '../kit/rota.ts'
import { Botao, Campo, Cartao, Selo, Topo, tentar } from '../kit/ui.tsx'

const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

export function Calendario() {
  const { base, cal, lista, recarregar } = useApp()
  const [f, setF] = useState({ dia: '', nome: '' })
  const ano = Number(base.hoje.slice(0, 4))
  const mes = Number(base.hoje.slice(5, 7)) - 1
  const meses = Array.from({ length: 6 }, (_, i) => `${ano + Math.floor((mes + i) / 12)}-${String(((mes + i) % 12) + 1).padStart(2, '0')}`)
  const lancamentos = new Map(lista.filter((l) => l.situacao === 'ativo').map((l) => [l.data, l]))
  const limite = somarDias(base.hoje, 366)
  const paradas = [...[ano, ano + 1].flatMap(feriadosNacionais).map((x) => ({ ...x, loja: false })), ...base.folgas.map((x) => ({ ...x, loja: true }))]
    .filter((x) => x.dia >= base.hoje && x.dia <= limite && (x.loja || ![0, 6].includes(semana(x.dia)))).sort((a, b) => a.dia.localeCompare(b.dia))
  const incluir = () => tentar(async () => { await api('/api/folgas', 'POST', f); setF({ dia: '', nome: '' }); await recarregar() }, 'Prazos recalculados')
  const tirar = (dia: string) => tentar(async () => { await api(`/api/folgas/${dia}`, 'DELETE'); await recarregar() }, 'Prazos recalculados')
  return (
    <>
      <Topo titulo="Calendário" sub="Dias que contam para os prazos" />
      <div className="calendario">
        <Cartao><div className="meses">{meses.map((m) => {
          const dias = Array.from({ length: new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)), 0)).getUTCDate() }, (_, i) => `${m}-${String(i + 1).padStart(2, '0')}`)
          return (
            <section key={m}><h3>{new Date(`${m}-15T12:00:00Z`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</h3>
              <div className="mes-grade">{[...'DSTQQSS'].map((s, i) => <b key={i} aria-hidden="true">{s}</b>)}{dias.map((d, i) => {
                const parado = cal.parado(d)
                const l = lancamentos.get(d)
                const classe = [d === base.hoje && 'hoje', parado && ([0, 6].includes(semana(d)) ? 'fds' : 'parado')].filter(Boolean).join(' ')
                const estilo = i === 0 ? { gridColumnStart: semana(d) + 1 } : undefined
                return l ? <button key={d} type="button" className={`${classe} lanca`} style={estilo} title={l.nome} aria-label={`${data(d)}: ${l.nome}`} onClick={() => ir(`/l/${l.id}`)}>{i + 1}</button>
                  : <span key={d} className={classe} style={estilo} title={parado ?? undefined}>{i + 1}</span>
              })}</div>
            </section>
          )
        })}</div>
          <div className="legenda"><span><i className="q-lanca" />Lançamento</span><span><i className="q-parado" />Feriado ou folga</span></div>
        </Cartao>
        <Cartao titulo="Dias parados">
          <form className="folga-nova" onSubmit={(e) => { e.preventDefault(); void incluir() }}>
            <Campo rotulo="Dia">{(i) => <input id={i} type="date" required min={base.hoje} value={f.dia} onChange={(e) => setF({ ...f, dia: e.target.value })} />}</Campo>
            <Campo rotulo="Nome">{(i) => <input id={i} required maxLength={40} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />}</Campo>
            <Botao type="submit">Incluir</Botao>
          </form>
          <ul className="paradas">{paradas.map((p) => <li key={p.dia}><span><b>{data(p.dia)}</b><small className="mudo">{SEMANA[semana(p.dia)]}</small></span><span className="cresce">{p.nome}</span>{p.loja ? <><Selo tom="destaque">Loja</Selo><Botao pequeno tipo="fantasma" aria-label={`Tirar ${p.nome}`} onClick={() => tirar(p.dia)}>×</Botao></> : <span className="mudo">Nacional</span>}</li>)}</ul>
        </Cartao>
      </div>
    </>
  )
}
