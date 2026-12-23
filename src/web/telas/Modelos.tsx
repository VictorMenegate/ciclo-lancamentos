import { useState } from 'react'
import { TIPOS, plural, useApp, type ModeloResumo } from '../contexto.ts'
import { api, useDados } from '../kit/api.ts'
import { ir } from '../kit/rota.ts'
import { Botao, Cabeca, Campo, Dialogo, Estado, tentar } from '../kit/ui.tsx'

export function Modelos() {
  const { por } = useApp()
  const modelos = useDados<ModeloResumo[]>('/api/modelos')
  const [novo, setNovo] = useState<{ nome: string; tipo: ModeloResumo['tipo']; copiarDe: number } | null>(null)
  const maior = Math.max(1, ...(modelos.dados ?? []).map((m) => m.dias))
  const criar = () => tentar(async () => { const { id } = await api<{ id: number }>('/api/modelos', 'POST', { ...novo, por }); ir(`/modelos/${id}`) }, 'Modelo criado')
  return (
    <>
      <Cabeca titulo="Modelos"><Botao tipo="primario" disabled={!modelos.dados?.length} onClick={() => setNovo({ nome: '', tipo: 'proprio', copiarDe: modelos.dados![0]!.id })}>Novo modelo</Botao></Cabeca>
      <Estado {...modelos}>
        <div className="itinerarios">{modelos.dados?.map((m) => (
          <a key={m.id} className="itinerario" href={`#/modelos/${m.id}`}>
            <div className="i-nome"><h2>{m.nome}</h2><p>{TIPOS[m.tipo]}, v{m.versao}</p></div>
            <ol style={{ marginLeft: `${(1 - m.dias / maior) * 100}%` }}>{m.fases.map((f) => <li key={f}><span>{f}</span></li>)}</ol>
            <p className="i-dias"><b>{m.dias}</b> {m.dias === 1 ? 'dia útil' : 'dias úteis'}</p>
            <p className="i-uso">{plural(m.itens, 'item', 'itens')}<span>{m.emUso ? `${plural(m.emUso, 'lançamento usa', 'lançamentos usam')}` : 'Sem uso agora'}</span></p>
          </a>
        ))}</div>
      </Estado>
      {novo && (
        <Dialogo titulo="Novo modelo" aoFechar={() => setNovo(null)} pe={<><Botao onClick={() => setNovo(null)}>Voltar</Botao><Botao tipo="primario" disabled={!novo.nome.trim()} onClick={criar}>Criar</Botao></>}>
          <Campo rotulo="Nome">{(i) => <input id={i} autoFocus maxLength={40} value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} />}</Campo>
          <Campo rotulo="Tipo">{(i) => <select id={i} value={novo.tipo} onChange={(e) => setNovo({ ...novo, tipo: e.target.value as ModeloResumo['tipo'] })}>{Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Campo>
          <Campo rotulo="Copiar itens de">{(i) => <select id={i} value={novo.copiarDe} onChange={(e) => setNovo({ ...novo, copiarDe: Number(e.target.value) })}>{modelos.dados!.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select>}</Campo>
        </Dialogo>
      )}
    </>
  )
}
