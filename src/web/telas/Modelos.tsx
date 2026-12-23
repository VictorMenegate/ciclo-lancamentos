import { useState } from 'react'
import { FogueteDeitado } from '../Arte.tsx'
import { TIPOS, plural, useApp, type ModeloResumo } from '../contexto.ts'
import { api, useDados } from '../kit/api.ts'
import { ir } from '../kit/rota.ts'
import { Botao, Campo, Dialogo, Estado, tentar } from '../kit/ui.tsx'

const COR = { proprio: 'ambar', revenda: 'claro', escala: 'aco' } as const

export function Modelos() {
  const { por } = useApp()
  const modelos = useDados<ModeloResumo[]>('/api/modelos')
  const [novo, setNovo] = useState<{ nome: string; tipo: ModeloResumo['tipo']; copiarDe: number } | null>(null)
  const maior = Math.max(1, ...(modelos.dados ?? []).map((m) => m.dias))
  const criar = () => tentar(async () => { const { id } = await api<{ id: number }>('/api/modelos', 'POST', { ...novo, por }); ir(`/modelos/${id}`) }, 'Modelo criado')
  return (
    <>
      <div className="prancheta">
      <header><h1>Modelos</h1><Botao tipo="ambar" disabled={!modelos.dados?.length} onClick={() => setNovo({ nome: '', tipo: 'proprio', copiarDe: modelos.dados![0]!.id })}>Novo modelo</Botao></header>
      <Estado {...modelos}>
        {modelos.dados?.map((m) => (
          <a key={m.id} className="projeto" href={`#/modelos/${m.id}`}>
            <p className="projeto-dias"><b>{m.dias}</b><span>{m.dias === 1 ? 'dia útil' : 'dias úteis'}</span></p>
            <div className="projeto-corpo">
              <div className="projeto-nome"><h2>{m.nome}</h2><p>{TIPOS[m.tipo]}, v{m.versao}</p><p>{plural(m.itens, 'item', 'itens')}</p><p>{m.emUso ? plural(m.emUso, 'lançamento usa', 'lançamentos usam') : 'Sem uso agora'}</p></div>
              <div className="projeto-foguete" style={{ ['--parte' as string]: `${Math.max(46, (m.dias / maior) * 100)}%` }}><FogueteDeitado cor={COR[m.tipo]} fases={m.fases.map((f) => ({ chave: f, nome: f, peso: 1 }))} /></div>
            </div>
          </a>
        ))}
      </Estado>
      </div>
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
