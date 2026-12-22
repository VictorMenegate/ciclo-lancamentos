import { useCallback, useMemo, useState } from 'react'
import { criarCalendario } from '../core/calendario.ts'
import { Ctx, type Base, type Resumo } from './contexto.ts'
import { useDados } from './kit/api.ts'
import { useRota } from './kit/rota.ts'
import { Casca, Estado, Vazio } from './kit/ui.tsx'
import { Calendario } from './telas/Calendario.tsx'
import { Carteira } from './telas/Carteira.tsx'
import { Editor } from './telas/Editor.tsx'
import { Lancamento } from './telas/Lancamento.tsx'
import { Modelos } from './telas/Modelos.tsx'
import { Setores } from './telas/Setores.tsx'

const LEMBRAR = 'ciclo.pessoa'
const lembrada = () => { try { return localStorage.getItem(LEMBRAR) } catch { return null } }

export function App() {
  const base = useDados<Base>('/api/base')
  const lista = useDados<Resumo[]>('/api/lancamentos')
  const [pessoa, setPessoa] = useState(lembrada)
  const { partes } = useRota()
  const cal = useMemo(() => criarCalendario(base.dados?.folgas), [base.dados])
  const { recarregar: rb } = base
  const { recarregar: rl } = lista
  const recarregar = useCallback(() => Promise.all([rb(), rl()]), [rb, rl])
  const por = base.dados?.pessoas.find((p) => p.nome === pessoa)?.nome ?? base.dados?.pessoas[0]?.nome ?? ''
  const trocar = (nome: string) => { setPessoa(nome); try { localStorage.setItem(LEMBRAR, nome) } catch { /* sem armazenamento, vale só nesta visita */ } }
  const comSetor = lista.dados?.flatMap((l) => l.alertas).filter((a) => !a.espera.length).length

  const tela = () => {
    const [a, b, c] = partes
    if (!a || a === 'l') return <Lancamento id={b ? Number(b) : null} aba={c ?? 'linha'} />
    if (a === 'setores') return <Setores />
    if (a === 'lancamentos') return <Carteira />
    if (a === 'modelos') return b ? <Editor key={b} id={Number(b)} /> : <Modelos />
    if (a === 'calendario') return <Calendario />
    return <><h1>Página não encontrada</h1><Vazio><a href="#/">Voltar ao início</a></Vazio></>
  }
  return (
    <Casca nome="Ciclo de Lançamentos"
      itens={[
        { para: partes[0] === 'l' ? `/l/${partes[1]}` : '/', rotulo: 'Contagem' }, { para: '/setores', rotulo: 'Setores', conta: comSetor },
        { para: '/lancamentos', rotulo: 'Lançamentos' }, { para: '/modelos', rotulo: 'Modelos' }, { para: '/calendario', rotulo: 'Calendário' },
      ]}
      rodape={base.dados && <label className="pessoa">Você<select value={por} onChange={(e) => trocar(e.target.value)}>{base.dados.pessoas.map((p) => <option key={p.id} value={p.nome}>{p.nome}, {p.setor}</option>)}</select></label>}>
      <Estado carregando={!base.dados || !lista.dados} erro={base.erro ?? lista.erro}>
        {base.dados && lista.dados && (
          <Ctx value={{ base: base.dados, cal, lista: lista.dados, por, recarregar, setor: (id) => base.dados!.setores.find((s) => s.id === id)?.nome ?? '' }}>{tela()}</Ctx>
        )}
      </Estado>
    </Casca>
  )
}
