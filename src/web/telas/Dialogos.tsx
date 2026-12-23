import { useMemo, useState } from 'react'
import { diaValido, somarDias } from '../../core/calendario.ts'
import { iniciarExecucao, planejar, type Plano } from '../../core/plano.ts'
import type { Versao } from '../../server/repo.ts'
import { Foguete, Paisagem, ceuDe } from '../Arte.tsx'
import { contagem, diasUteis, plural, useApp, type Detalhe, type ModeloResumo } from '../contexto.ts'
import { api, useDados } from '../kit/api.ts'
import { data } from '../kit/formato.ts'
import { ir } from '../kit/rota.ts'
import { Botao, Campo, Dialogo, Palheta, tentar } from '../kit/ui.tsx'

/** Diz se a data cabe e oferece a primeira que caberia. */
function Cabe({ plano, aoUsar }: { plano: Plano; aoUsar: (d: string) => void }) {
  const atrasados = [...plano.nos.values()].filter((n) => n.atrasado).length
  return (
    <div className={`cabe ${plano.folga < 0 ? 'nao' : ''}`} role="status">
      <b>{plano.folga < 0 ? `Faltam ${diasUteis(-plano.folga)}` : plano.folga === 0 ? 'Cabe, sem folga' : `Cabe, com ${diasUteis(plano.folga)} de folga`}</b>
      <span>{plano.folga < 0 ? <>Primeira data possível: {data(plano.primeiraData)}{atrasados > 0 && `. ${plural(atrasados, 'item já nasceria atrasado', 'itens já nasceriam atrasados')}`}</> : `Trabalho pronto em ${data(plano.prontoEm)}`}</span>
      {plano.folga < 0 && <Botao pequeno onClick={() => aoUsar(plano.primeiraData)}>Usar {data(plano.primeiraData).slice(0, 5)}</Botao>}
    </div>
  )
}

/** A plataforma enquanto se escolhe a data: contagem, céu e carga mudam junto. */
const Previa = (p: { nome: string; faltam: number | null; fases: string[]; atrasa: boolean }) => (
  <div className={`cena previa ceu-${ceuDe({ situacao: 'ativo', faltam: p.faltam ?? 99 })}`}><Paisagem />
    <Palheta grande texto={p.faltam === null ? 'T−??' : contagem(p.faltam)} />
    <Foguete nome={p.nome} atrasa={p.atrasa} estagios={p.fases.map((nome) => ({ nome, dias: 1, feitos: 0, liberada: false }))} /></div>
)

export function MudarData({ l, plano, aoFechar, aoMudar }: { l: Detalhe; plano: Plano; aoFechar: () => void; aoMudar: () => Promise<unknown> }) {
  const { base, cal, por } = useApp()
  const [dia, setDia] = useState(plano.folga < 0 ? plano.primeiraData : l.data)
  const [motivo, setMotivo] = useState('')
  const valido = diaValido(dia) && dia > base.hoje && dia < somarDias(base.hoje, 1100)
  const novo = useMemo(() => valido ? planejar({ exec: l.exec, lancamento: dia, hoje: base.hoje, cal }) : null, [valido, dia, l, base.hoje, cal])
  const salvar = () => tentar(async () => { await api(`/api/lancamentos/${l.id}/data`, 'PUT', { data: dia, motivo, por }); await aoMudar(); aoFechar() }, 'Data alterada')
  return (
    <Dialogo titulo="Mudar data" arte={<Previa nome={l.ficha.nome} faltam={valido ? cal.contar(base.hoje, dia) : null} fases={l.exec.fases.map((f) => f.nome)} atrasa={!!novo && novo.folga < 0} />} aoFechar={aoFechar} pe={<><Botao onClick={aoFechar}>Voltar</Botao><Botao tipo="primario" disabled={!valido || !motivo.trim() || dia === l.data} onClick={salvar}>Salvar</Botao></>}>
      <Campo rotulo="Lançamento" dica={`Hoje está em ${data(l.data)}`}>{(i) => <input id={i} type="date" min={somarDias(base.hoje, 1)} value={dia} onChange={(e) => setDia(e.target.value)} />}</Campo>
      {novo && <Cabe plano={novo} aoUsar={setDia} />}
      <Campo rotulo="Motivo">{(i) => <input id={i} maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
    </Dialogo>
  )
}

export function Cancelar({ id, aoFechar, aoMudar }: { id: number; aoFechar: () => void; aoMudar: () => Promise<unknown> }) {
  const { por } = useApp()
  const [motivo, setMotivo] = useState('')
  return (
    <Dialogo titulo="Cancelar lançamento" aoFechar={aoFechar} pe={<><Botao onClick={aoFechar}>Voltar</Botao><Botao tipo="perigo" disabled={!motivo.trim()} onClick={() => tentar(async () => { await api(`/api/lancamentos/${id}/cancelar`, 'POST', { motivo, por }); await aoMudar(); aoFechar() }, 'Lançamento cancelado')}>Cancelar lançamento</Botao></>}>
      <Campo rotulo="Motivo" dica="Dá para retomar depois.">{(i) => <input id={i} maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
    </Dialogo>
  )
}

export function NovoLancamento({ aoFechar }: { aoFechar: () => void }) {
  const { base, cal, por, recarregar } = useApp()
  const modelos = useDados<ModeloResumo[]>('/api/modelos')
  const [f, setF] = useState({ nome: '', sku: '', modeloId: 1, data: somarDias(base.hoje, 60) })
  const modelo = useDados<{ versoes: Versao[] }>(`/api/modelos/${f.modeloId}`)
  const versao = modelo.carregando ? undefined : modelo.dados?.versoes[0]
  const valido = diaValido(f.data) && f.data > base.hoje && f.data < somarDias(base.hoje, 1100)
  const plano = useMemo(() => versao && valido ? planejar({ exec: iniciarExecucao(versao.conteudo), lancamento: f.data, hoje: base.hoje, cal }) : null, [versao, valido, f.data, base.hoje, cal])
  const criar = () => tentar(async () => {
    const { id } = await api<{ id: number }>('/api/lancamentos', 'POST', { ...f, por })
    await recarregar()
    aoFechar()
    ir(`/l/${id}`)
  }, 'Lançamento criado')
  return (
    <Dialogo titulo="Novo lançamento" arte={<Previa nome={f.nome} faltam={valido ? cal.contar(base.hoje, f.data) : null} fases={versao?.conteudo.fases.map((x) => x.nome) ?? ['']} atrasa={!!plano && plano.folga < 0} />} aoFechar={aoFechar} pe={<><Botao onClick={aoFechar}>Voltar</Botao><Botao tipo="primario" disabled={!f.nome.trim() || !valido || !versao} onClick={criar}>Criar</Botao></>}>
      <Campo rotulo="Produto">{(i) => <input id={i} autoFocus maxLength={80} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />}</Campo>
      <div className="f2 f2-igual">
        <Campo rotulo="SKU">{(i) => <input id={i} maxLength={30} value={f.sku} onChange={(e) => setF({ ...f, sku: e.target.value.toUpperCase() })} />}</Campo>
        <Campo rotulo="Lançamento">{(i) => <input id={i} type="date" min={somarDias(base.hoje, 1)} value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} />}</Campo>
      </div>
      <fieldset className="modelos-escolha"><legend>Modelo</legend>{modelos.dados?.map((m) => (
        <label key={m.id}><input type="radio" name="modelo" checked={f.modeloId === m.id} onChange={() => setF({ ...f, modeloId: m.id })} /><span><b>{m.nome}</b><small>v{m.versao}, {m.itens} itens, {diasUteis(m.dias)}</small></span></label>
      ))}</fieldset>
      {plano && <Cabe plano={plano} aoUsar={(d) => setF({ ...f, data: d })} />}
    </Dialogo>
  )
}
