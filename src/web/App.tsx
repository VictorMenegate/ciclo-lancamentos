import { useCallback, useMemo, useState } from 'react'
import { criarCalendario } from '../core/calendario.ts'
import { Ctx, type Base, type Resumo } from './contexto.ts'
import { useDados } from './kit/api.ts'
import { useRota } from './kit/rota.ts'
import { Cabeca, Estado, Vazio } from './kit/ui.tsx'
import { Quadro } from './Quadro.tsx'
import { Calendario } from './telas/Calendario.tsx'
import { Carteira } from './telas/Carteira.tsx'
import { NovoLancamento } from './telas/Dialogos.tsx'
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
  const [novo, setNovo] = useState(false)
  const [a, b, c] = partes
  const inicio = !a || a === 'l'
  const ativos = lista.dados?.filter((l) => l.situacao === 'ativo') ?? []
  const maisApertado = ativos.toSorted((x, y) => x.folga - y.folga)[0]
  const alvo = b && inicio ? Number(b) : maisApertado?.id

  const tela = () => {
    if (inicio) return <Lancamento id={alvo ?? null} aba={c ?? 'linha'} />
    if (a === 'setores') return <Setores />
    if (a === 'lancamentos') return <Carteira />
    if (a === 'modelos') return b ? <Editor key={b} id={Number(b)} /> : <Modelos />
    if (a === 'calendario') return <Calendario />
    return <><Cabeca titulo="Página não encontrada" /><Vazio><a href="#/">Voltar à contagem</a></Vazio></>
  }
  return (
    <div className={`app ${inicio || (a === 'modelos' && b) ? 'app-fixo' : ''}`}>
      <Quadro cheio={inicio} ativos={ativos} atual={alvo} pessoas={base.dados?.pessoas ?? []} por={por} aoTrocar={trocar} aoCriar={() => setNovo(true)} pronto={!!lista.dados}
        conta={ativos.flatMap((l) => l.alertas).filter((x) => !x.espera.length).length} />
      <main>
        <Estado carregando={!base.dados || !lista.dados} erro={base.erro ?? lista.erro}>
          {base.dados && lista.dados && (
            <Ctx value={{ base: base.dados, cal, lista: lista.dados, por, recarregar, criar: () => setNovo(true), setor: (id) => base.dados!.setores.find((s) => s.id === id)?.nome ?? '' }}>
              {tela()}
              {novo && <NovoLancamento aoFechar={() => setNovo(false)} />}
            </Ctx>
          )}
        </Estado>
      </main>
    </div>
  )
}
