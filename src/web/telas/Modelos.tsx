import { useState } from 'react'
import { TIPOS, diasUteis, plural, useApp, type ModeloResumo } from '../contexto.ts'
import { api, useDados } from '../kit/api.ts'
import { ir } from '../kit/rota.ts'
import { Botao, Campo, Dialogo, Estado, Selo, Topo, tentar } from '../kit/ui.tsx'

export function Modelos() {
  const { por } = useApp()
  const modelos = useDados<ModeloResumo[]>('/api/modelos')
  const [novo, setNovo] = useState<{ nome: string; tipo: ModeloResumo['tipo']; copiarDe: number } | null>(null)
  const criar = () => tentar(async () => { const { id } = await api<{ id: number }>('/api/modelos', 'POST', { ...novo, por }); ir(`/modelos/${id}`) }, 'Modelo criado')
  return (
    <>
      <Topo titulo="Modelos"><Botao tipo="primario" disabled={!modelos.dados?.length} onClick={() => setNovo({ nome: '', tipo: 'proprio', copiarDe: modelos.dados![0]!.id })}>Novo modelo</Botao></Topo>
      <Estado {...modelos}>
        <div className="grade g3">{modelos.dados?.map((m) => (
          <a key={m.id} className="cartao modelo" href={`#/modelos/${m.id}`}>
            <div className="linha-flex"><h2 className="cresce">{m.nome}</h2><Selo>v{m.versao}</Selo></div>
            <ol>{m.fases.map((f) => <li key={f}>{f}</li>)}</ol>
            <p className="mudo">{TIPOS[m.tipo]}, {plural(m.itens, 'item', 'itens')}, {diasUteis(m.dias)}</p>
            <p className="mudo">{m.emUso ? `${plural(m.emUso, 'lançamento usa', 'lançamentos usam')}` : 'Sem uso agora'}</p>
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
