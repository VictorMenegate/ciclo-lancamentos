import { useState } from 'react'
import { comSinal, diasUteis, useApp, type Resumo } from '../contexto.ts'
import { data, pct } from '../kit/formato.ts'
import { ir } from '../kit/rota.ts'
import { Abas, Botao, Cartao, Selo, Tabela, Topo, type Coluna } from '../kit/ui.tsx'
import { NovoLancamento } from './Dialogos.tsx'

const progresso = (l: Resumo) => { const t = l.fases.reduce((s, f) => s + f.dias, 0); return t ? l.fases.reduce((s, f) => s + f.feitos, 0) / t : 0 }

export function Carteira() {
  const { lista, cal } = useApp()
  const [aba, setAba] = useState<Resumo['situacao']>('ativo')
  const [novo, setNovo] = useState(false)
  const de = (s: Resumo['situacao']) => lista.filter((l) => l.situacao === s)
  const produto: Coluna<Resumo> = { titulo: 'Produto', ver: (l) => <><b>{l.nome}</b><small>{l.sku}</small></> }
  const modelo: Coluna<Resumo> = { titulo: 'Modelo', ver: (l) => <>{l.modelo} <span className="mudo">v{l.versao}</span></> }
  const planejado: Coluna<Resumo> = { titulo: 'Planejado', num: true, ver: (l) => data(l.data) }
  const andamento: Coluna<Resumo> = { titulo: 'Feito', num: true, ver: (l) => pct(progresso(l), 0) }
  const colunas: Record<Resumo['situacao'], Coluna<Resumo>[]> = {
    ativo: [produto, modelo, { titulo: 'Fase', ver: (l) => l.fases.find((f) => !f.liberadaEm)?.nome }, andamento, { titulo: 'Lançamento', num: true, ver: (l) => data(l.data) }, { titulo: 'Previsto', num: true, ver: (l) => data(l.previsto) },
      { titulo: 'Folga', num: true, ver: (l) => <Selo tom={l.folga < 0 ? 'ruim' : l.folga === 0 ? 'aviso' : 'bom'}>{comSinal(l.folga)}</Selo> }],
    lancado: [produto, modelo, planejado, { titulo: 'Lançado', num: true, ver: (l) => data(l.encerradoEm!) },
      { titulo: 'Desvio', num: true, ver: (l) => { const d = cal.contar(l.data, l.encerradoEm!); return <Selo tom={d > 0 ? 'ruim' : 'bom'}>{d === 0 ? 'No dia' : `${diasUteis(Math.abs(d))} ${d > 0 ? 'depois' : 'antes'}`}</Selo> } }],
    cancelado: [produto, modelo, planejado, { titulo: 'Cancelado', num: true, ver: (l) => data(l.encerradoEm!) }, andamento],
  }
  return (
    <>
      <Topo titulo="Lançamentos"><Botao tipo="primario" onClick={() => setNovo(true)}>Novo lançamento</Botao></Topo>
      <Abas atual={aba} aoTrocar={setAba} itens={[{ id: 'ativo', rotulo: 'Em andamento', conta: de('ativo').length }, { id: 'lancado', rotulo: 'Lançados', conta: de('lancado').length }, { id: 'cancelado', rotulo: 'Cancelados', conta: de('cancelado').length }]} />
      <Cartao><Tabela linhas={de(aba)} chave={(l) => l.id} colunas={colunas[aba]} aoAbrir={(l) => ir(`/l/${l.id}`)} vazio="Nenhum lançamento" /></Cartao>
      {novo && <NovoLancamento aoFechar={() => setNovo(false)} />}
    </>
  )
}
