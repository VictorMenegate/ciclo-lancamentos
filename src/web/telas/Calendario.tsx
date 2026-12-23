import { useState } from 'react'
import { feriadosNacionais, semana, somarDias } from '../../core/calendario.ts'
import { Foguetinho } from '../Arte.tsx'
import { SEMANA, contagem, progresso, useApp } from '../contexto.ts'
import { api } from '../kit/api.ts'
import { data } from '../kit/formato.ts'
import { Botao, Campo, tentar } from '../kit/ui.tsx'

/** 31 dias começando num sábado ocupam até a 37ª coluna. */
const COLUNAS = 37

/** Largura de um nome, em colunas de dia. */
const NOME = 7
/** Escolhe o lado e a altura do nome de cada foguete, para um não cobrir o outro. */
function lugares(colunas: number[]) {
  const ocupado = colunas.flatMap((c) => [0, 1].map((faixa) => ({ faixa, de: c, ate: c })))
  return colunas.map((coluna) => {
    const opcoes = [0, 1].flatMap((faixa) => [{ faixa, tras: false, de: coluna + 1, ate: coluna + NOME }, { faixa, tras: true, de: coluna - NOME, ate: coluna - 1 }])
    const livre = opcoes.find((o) => o.de >= 1 && o.ate <= COLUNAS && !ocupado.some((x) => x.faixa === o.faixa && x.de <= o.ate && x.ate >= o.de)) ?? opcoes[coluna > COLUNAS / 2 ? 1 : 0]!
    ocupado.push(livre)
    return { coluna, tras: livre.tras, faixa: livre.faixa }
  })
}

export function Calendario() {
  const { base, cal, lista, recarregar } = useApp()
  const [f, setF] = useState({ dia: '', nome: '' })
  const ano = Number(base.hoje.slice(0, 4))
  const mes = Number(base.hoje.slice(5, 7)) - 1
  const meses = Array.from({ length: 6 }, (_, i) => `${ano + Math.floor((mes + i) / 12)}-${String(((mes + i) % 12) + 1).padStart(2, '0')}`)
  const ativos = lista.filter((l) => l.situacao === 'ativo').sort((a, b) => a.data.localeCompare(b.data))
  const limite = somarDias(base.hoje, 366)
  const paradas = [...[ano, ano + 1].flatMap(feriadosNacionais).map((x) => ({ ...x, loja: false })), ...base.folgas.map((x) => ({ ...x, loja: true }))]
    .filter((x) => x.dia >= base.hoje && x.dia <= limite && (x.loja || ![0, 6].includes(semana(x.dia)))).sort((a, b) => a.dia.localeCompare(b.dia))
  const incluir = () => tentar(async () => { await api('/api/folgas', 'POST', f); setF({ dia: '', nome: '' }); await recarregar() }, 'Prazos recalculados')
  const tirar = (dia: string) => tentar(async () => { await api(`/api/folgas/${dia}`, 'DELETE'); await recarregar() }, 'Prazos recalculados')
  return (
      <div className="calendario">
        <h1 className="oculto">Calendário</h1>
        <div className="planejador">
          {meses.map((m, faixa) => {
            const dias = Array.from({ length: new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)), 0)).getUTCDate() }, (_, i) => `${m}-${String(i + 1).padStart(2, '0')}`)
            const vazias = semana(dias[0]!)
            const doMes = ativos.filter((l) => l.data.startsWith(m))
            return (
              <section key={m} className={`p-mes p-mes-${faixa + 1}`}>
                <h2>{new Date(`${m}-15T12:00:00Z`).toLocaleDateString('pt-BR', { month: 'long', timeZone: 'UTC' })}<small>{m.slice(0, 4)}</small></h2>
                <div className="p-dias">
                  {dias.map((d, i) => {
                    const parado = cal.parado(d)
                    const classe = [d === base.hoje && 'hoje', parado && ([0, 6].includes(semana(d)) ? 'fds' : 'parado'), doMes.some((l) => l.data === d) && 'lanca'].filter(Boolean).join(' ')
                    return <span key={d} className={classe} style={{ ['--col' as string]: vazias + i + 1, ['--col7' as string]: ((vazias + i) % 7) + 1 }} title={parado ?? undefined}>{i + 1}</span>
                  })}
                  {lugares(doMes.map((l) => vazias + Number(l.data.slice(8)))).map(({ coluna, tras, faixa: linha }, i) => {
                    const l = doMes[i]!
                    return <a key={l.id} className={`p-partida ${tras ? 'tras' : ''}`} href={`#/l/${l.id}`} style={{ ['--col' as string]: coluna, ['--desce' as string]: linha }}><Foguetinho cheio={progresso(l)} /><span><b>{contagem(l.faltam)}</b><i>{l.data.slice(8)}/{l.data.slice(5, 7)}</i><em>{l.nome}</em></span></a>
                  })}
                </div>
              </section>
            )
          })}
        </div>
        <section className="paradas"><h2><b>{paradas.length}</b>dias parados</h2>
          <form onSubmit={(e) => { e.preventDefault(); void incluir() }}>
            <Campo rotulo="Dia">{(i) => <input id={i} type="date" required min={base.hoje} value={f.dia} onChange={(e) => setF({ ...f, dia: e.target.value })} />}</Campo>
            <Campo rotulo="Nome">{(i) => <input id={i} required maxLength={40} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />}</Campo>
            <Botao type="submit" tipo="ambar">Incluir</Botao>
          </form>
          <ul>{paradas.map((p) => <li key={p.dia}><time dateTime={p.dia}>{data(p.dia)}</time><span><b>{p.nome}</b><small>{SEMANA[semana(p.dia)]}, {p.loja ? 'da loja' : 'nacional'}</small></span>{p.loja && <Botao pequeno aria-label={`Tirar ${p.nome}`} onClick={() => tirar(p.dia)}>Tirar</Botao>}</li>)}</ul>
        </section>
      </div>
  )
}
