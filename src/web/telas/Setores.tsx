import type { Alerta } from '../../core/alertas.ts'
import { curta, diasUteis, plural, useApp } from '../contexto.ts'
import { Selo, Topo, type Tom } from '../kit/ui.tsx'

function situacao(a: Alerta): [string, Tom] {
  if (a.gravidade === 'conferir') return ['Conferir ficha', 'ruim']
  if (a.gravidade === 'atrasado') return [`${plural(a.atraso, 'dia', 'dias')} de atraso`, 'ruim']
  if (a.gravidade === 'risco') return [`Vai atrasar ${plural(-a.folga, 'dia', 'dias')}`, 'aviso']
  return ['Sem folga', 'destaque']
}
const link = (a: Alerta) => `#/l/${a.lancamento}?item=${encodeURIComponent(a.chave)}`

export function Setores() {
  const { base, lista, setor } = useApp()
  const alertas = lista.flatMap((l) => l.alertas)
  const grupos = base.setores.map((s) => {
    const dele = alertas.filter((a) => a.setor === s.id)
    return { ...s, agir: dele.filter((a) => !a.espera.length), esperar: dele.filter((a) => a.espera.length), segura: alertas.filter((a) => a.setor !== s.id && a.espera.some((e) => e.setor === s.id)).length }
  }).sort((a, b) => b.agir.length - a.agir.length || b.segura - a.segura || b.esperar.length - a.esperar.length)
  const vez = alertas.filter((a) => !a.espera.length)
  return (
    <>
      <Topo titulo="Setores" sub={vez.length ? `${plural(vez.length, 'item pede', 'itens pedem')} ação agora` : 'Tudo em dia'} />
      <div className="setores">
        {grupos.map((g) => (
          <section key={g.id} className={`cartao setor ${g.agir.length ? 'com-vez' : ''}`}>
            <header><h2>{g.nome}</h2>{g.segura > 0 && <span className="tom-ruim">segura {plural(g.segura, 'item', 'itens')} de outros</span>}</header>
            {!g.agir.length && !g.esperar.length && <p className="mudo">Em dia</p>}
            {g.agir.length > 0 && <ul>{g.agir.map((a) => { const [texto, tom] = situacao(a); return (
              <li key={`${a.lancamento}/${a.chave}`}><a href={link(a)}><b>{a.nome}</b><span>{a.lancamentoNome}</span></a><div><Selo tom={tom}>{texto}</Selo><small>prazo {curta(a.prazo)}</small></div></li>
            ) })}</ul>}
            {g.esperar.length > 0 && <details open={g.agir.length === 0}><summary>{plural(g.esperar.length, 'item esperando', 'itens esperando')} outro setor</summary>
              <ul>{g.esperar.map((a) => { const [texto, tom] = situacao(a); return (
                <li key={`${a.lancamento}/${a.chave}`}><a href={link(a)}><b>{a.nome}</b><span>{a.lancamentoNome}, espera {a.espera.map((e) => `${e.nome} (${setor(e.setor)})`).join(', ')}</span></a><div><Selo tom={tom === 'ruim' ? 'ruim' : 'neutro'}>{texto}</Selo><small title={diasUteis(a.folga)}>prazo {curta(a.prazo)}</small></div></li>
              ) })}</ul></details>}
          </section>
        ))}
      </div>
    </>
  )
}
