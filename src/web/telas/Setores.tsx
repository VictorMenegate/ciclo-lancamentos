import type { Alerta } from '../../core/alertas.ts'
import { curta, plural, useApp } from '../contexto.ts'
import { Cabeca, type Tom } from '../kit/ui.tsx'

function situacao(a: Alerta): [string, Tom] {
  if (a.gravidade === 'conferir') return ['Conferir ficha', 'aviso']
  if (a.gravidade === 'atrasado') return [`${plural(a.atraso, 'dia', 'dias')} de atraso`, 'ruim']
  if (a.gravidade === 'risco') return [`Vai atrasar ${plural(-a.folga, 'dia', 'dias')}`, 'ruim']
  return ['Sem folga', 'aviso']
}

export function Setores() {
  const { base, lista, setor } = useApp()
  const alertas = lista.flatMap((l) => l.alertas)
  const portoes = base.setores.map((s) => {
    const dele = alertas.filter((a) => a.setor === s.id)
    return { ...s, agir: dele.filter((a) => !a.espera.length), esperar: dele.filter((a) => a.espera.length), segura: alertas.filter((a) => a.setor !== s.id && a.espera.some((e) => e.setor === s.id)).length }
  }).sort((a, b) => b.agir.length - a.agir.length || b.segura - a.segura || b.esperar.length - a.esperar.length)
  const vez = alertas.filter((a) => !a.espera.length)
  const item = (a: Alerta) => {
    const [texto, tom] = situacao(a)
    return (
      <li key={`${a.lancamento}/${a.chave}`}><a href={`#/l/${a.lancamento}?item=${encodeURIComponent(a.chave)}`}>
        <b>{a.nome}</b><span>{a.lancamentoNome}</span>
        <span className={`tom-${tom}`}>{texto}</span><span>Prazo <time dateTime={a.prazo}>{curta(a.prazo)}</time></span>
        {a.espera.length > 0 && <span className="segurado">Espera {a.espera.map((e) => `${e.nome} (${setor(e.setor)})`).join(', ')}</span>}
      </a></li>
    )
  }
  return (
    <>
      <Cabeca titulo="Setores" sub={vez.length ? `${plural(vez.length, 'item pede', 'itens pedem')} ação agora` : 'Tudo em dia'} />
      <div className="portoes" style={{ gridTemplateColumns: portoes.map((p) => p.agir.length || p.esperar.length ? 'minmax(172px, 1fr)' : 'minmax(120px, .6fr)').join(' ') }}>
        {portoes.map((p) => (
          <section key={p.id} className={`portao ${p.agir.length ? 'com-vez' : p.esperar.length ? '' : 'em-dia'}`}>
            <header><h2>{p.nome}</h2><b aria-label={`${p.agir.length} para agir`}>{p.agir.length}</b>
              <p>{p.segura ? `segura ${plural(p.segura, 'item', 'itens')} de outros` : p.agir.length ? 'para agir' : p.esperar.length ? 'esperando outros' : 'em dia'}</p></header>
            {p.agir.length > 0 && <ul>{p.agir.map(item)}</ul>}
            {p.esperar.length > 0 && <details open><summary>{p.esperar.length} esperando</summary><ul>{p.esperar.map(item)}</ul></details>}
          </section>
        ))}
      </div>
    </>
  )
}
