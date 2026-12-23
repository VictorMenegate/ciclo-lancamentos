import { useMemo, useState } from 'react'
import { comparar, descendentes, validarConteudo, type Diferenca } from '../../core/grafo.ts'
import { roteiro } from '../../core/plano.ts'
import { descreverCondicao } from '../../core/regras.ts'
import { CAMPOS, type Campo as CampoFicha, type Conteudo, type FaseModelo, type ItemModelo } from '../../core/tipos.ts'
import type { Versao } from '../../server/repo.ts'
import { FogueteDeitado } from '../Arte.tsx'
import { TIPOS, plural, useApp, type ModeloResumo } from '../contexto.ts'
import { api, useDados } from '../kit/api.ts'
import { centavos, data } from '../kit/formato.ts'
import { Botao, Campo, Dialogo, ESTREITO, Estado, Lateral, Selo, tentar, useMidia } from '../kit/ui.tsx'

const COR = { proprio: 'ambar', revenda: 'claro', escala: 'aco' } as const
interface Modelo { id: number; nome: string; tipo: ModeloResumo['tipo']; versoes: Versao[] }
const chaveNova = (prefixo: string, usadas: string[]) => { let n = 1; while (usadas.includes(`${prefixo}-${n}`)) n++; return `${prefixo}-${n}` }

export function Editor({ id }: { id: number }) {
  const m = useDados<Modelo>(`/api/modelos/${id}`)
  return <Estado carregando={!m.dados} erro={m.erro}>{m.dados && <Edicao key={m.dados.versoes[0]!.numero} m={m.dados} aoPublicar={m.recarregar} />}</Estado>
}

function Edicao({ m, aoPublicar }: { m: Modelo; aoPublicar: () => Promise<void> }) {
  const { por, base, recarregar } = useApp()
  const atual = m.versoes[0]!
  const [c, setC] = useState<Conteudo>(atual.conteudo)
  const [item, setItem] = useState<string | null>(null)
  const [nota, setNota] = useState<string | null>(null)
  const estreito = useMidia(ESTREITO)
  const erros = useMemo(() => validarConteudo(c), [c])
  const r = useMemo(() => roteiro(c), [c])
  const passo = r.total > 60 ? 20 : r.total > 24 ? 10 : 5
  const dif = useMemo(() => comparar(atual.conteudo, c), [atual, c])
  const mudou = dif.novos.length + dif.removidos.length + dif.mudados.length > 0
  // Chave de item removido não volta a ser usada: na comparação ela pareceria o item antigo.
  const usadas = [...m.versoes.flatMap((v) => [...v.conteudo.itens, ...v.conteudo.fases]), ...c.itens, ...c.fases].map((x) => x.chave)

  const mudarItem = (chave: string, p: Partial<ItemModelo>) => setC((a) => ({ ...a, itens: a.itens.map((t) => t.chave === chave ? { ...t, ...p } : t) }))
  const mudarFase = (chave: string, p: Partial<FaseModelo>) => setC((a) => ({ ...a, fases: a.fases.map((f) => f.chave === chave ? { ...f, ...p } : f) }))
  const remover = (chave: string) => { setItem(null); setC((a) => ({ ...a, itens: a.itens.filter((t) => t.chave !== chave).map((t) => t.deps.includes(chave) ? { ...t, deps: t.deps.filter((d) => d !== chave) } : t) })) }
  const novoItem = (fase: string) => { const chave = chaveNova('item', usadas); setC((a) => ({ ...a, itens: [...a.itens, { chave, nome: '', fase, setor: a.fases.find((f) => f.chave === fase)!.setor, dias: 1, deps: [], regra: [] }] })); setItem(chave) }
  const moverFase = (i: number, d: number) => setC((a) => { const fases = [...a.fases]; const [f] = fases.splice(i, 1); fases.splice(i + d, 0, f!); return { ...a, fases } })
  const publicar = () => tentar(async () => { await api(`/api/modelos/${m.id}/versoes`, 'POST', { base: atual.numero, nota, conteudo: c, por }); setNota(null); await Promise.all([aoPublicar(), recarregar()]) }, `v${atual.numero + 1} publicada`)
  const setores = base.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)

  return (
    <>
      <div className="prancheta prancheta-editor">
        <header>
          <p className="projeto-dias"><b>{r.total || '?'}</b><span>dias úteis</span></p>
          <div><a href="#/modelos">Modelos</a><h1>{m.nome}</h1><p>{TIPOS[m.tipo]}, v{atual.numero}</p></div>
          <div className="acoes">{mudou && <Botao tipo="fantasma" onClick={() => setC(atual.conteudo)}>Descartar</Botao>}
            <Botao tipo="ambar" disabled={!mudou || erros.length > 0} onClick={() => setNota('')}>Publicar v{atual.numero + 1}</Botao></div>
        </header>
        <FogueteDeitado cor={COR[m.tipo]} aoIr={(chave) => document.getElementById(`fase-${chave}`)?.scrollIntoView({ block: 'start' })} fases={c.fases.map((f) => ({ chave: f.chave, nome: f.nome, peso: 3 + c.itens.filter((t) => t.fase === f.chave).reduce((s, t) => s + (t.dias || 0), 0) }))} />
      </div>
      {erros.length > 0 && <ul className="erro erros" role="alert">{erros.map((e) => <li key={e}>{e}</li>)}</ul>}
      <div className="palco">
        <div className="editor" style={{ ['--cinco' as string]: `${500 / Math.max(r.total, 5)}%` }}>
          <div className="editor-linha editor-topo" aria-hidden="true"><span>Item</span><span>Setor</span><span>Dias</span><span className="regua">{r.total > 0 && Array.from({ length: Math.floor(r.total / passo) + 1 }, (_, i) => i * passo).map((d) => <i key={d} style={{ right: `${(d / r.total) * 100}%` }}>{d ? `T−${d}` : 'T'}</i>)}</span><span /></div>
          {c.fases.map((f, i) => (
            <section key={f.chave} id={`fase-${f.chave}`}>
              <div className="editor-fase">
                <input aria-label="Nome da fase" maxLength={40} value={f.nome} onChange={(e) => mudarFase(f.chave, { nome: e.target.value })} />
                <Botao pequeno tipo="fantasma" aria-label={`Subir ${f.nome}`} disabled={i === 0} onClick={() => moverFase(i, -1)}>↑</Botao>
                <Botao pequeno tipo="fantasma" aria-label={`Descer ${f.nome}`} disabled={i === c.fases.length - 1} onClick={() => moverFase(i, 1)}>↓</Botao>
                <Botao pequeno onClick={() => novoItem(f.chave)}>Novo item</Botao>
                {!c.itens.some((t) => t.fase === f.chave) && <Botao pequeno tipo="perigo" onClick={() => setC((a) => ({ ...a, fases: a.fases.filter((x) => x.chave !== f.chave) }))}>Excluir fase</Botao>}
              </div>
              {c.itens.filter((t) => t.fase === f.chave).map((t) => {
                const p = r.itens.get(t.chave)
                const aviso = [t.deps.length && `depois de ${t.deps.map((d) => c.itens.find((x) => x.chave === d)?.nome || 'item sem nome').join(', ')}`, t.regra.length && `ficha: ${t.regra.map(descreverCondicao).join(', ')}`].filter(Boolean).join('; ')
                return (
                  <div key={t.chave} className={`editor-linha ${item === t.chave ? 'escolhido' : ''}`}>
                    <div><input aria-label="Nome do item" maxLength={60} placeholder="Nome do item" value={t.nome} onChange={(e) => mudarItem(t.chave, { nome: e.target.value })} />{aviso && <small title={aviso}>{aviso}</small>}</div>
                    <select aria-label={`Setor de ${t.nome}`} value={t.setor} onChange={(e) => mudarItem(t.chave, { setor: Number(e.target.value) })}>{setores}</select>
                    <input aria-label={`Dias de ${t.nome}`} type="number" min="1" max="90" value={t.dias || ''} onChange={(e) => mudarItem(t.chave, { dias: Math.trunc(Number(e.target.value)) })} />
                    <span className="regua">{p && r.total > 0 && <u className={p.critico ? 'critico' : ''} title={`T−${p.de} a T−${p.ate}`} style={{ left: `${(1 - p.de / r.total) * 100}%`, width: `${((p.de - p.ate) / r.total) * 100}%` }} />}</span>
                    <Botao pequeno aria-pressed={item === t.chave} onClick={() => setItem(t.chave)}>Editar</Botao>
                  </div>
                )
              })}
              <div className="editor-linha editor-portao"><div><i className="m m-portao" aria-hidden="true" /><input aria-label="Nome do portão" maxLength={40} value={f.portao} onChange={(e) => mudarFase(f.chave, { portao: e.target.value })} /></div><select aria-label="Setor do portão" value={f.setor} onChange={(e) => mudarFase(f.chave, { setor: Number(e.target.value) })}>{setores}</select></div>
            </section>
          ))}
          {c.fases.length < 8 && <div className="editor-pe"><Botao onClick={() => { const chave = chaveNova('fase', usadas); setC((a) => ({ ...a, fases: [...a.fases, { chave, nome: 'Nova fase', portao: 'Aprovar', setor: base.setores[0]!.id }] })) }}>Nova fase</Botao></div>}
        </div>
        {(estreito || !item) && <section className="lateral versoes-lado"><h2>Versões</h2>
        <ol className="versoes">{m.versoes.map((v, i) => {
          const anterior = m.versoes[i + 1]
          return (
            <li key={v.id}><Selo tom={i === 0 ? 'destaque' : 'neutro'}>v{v.numero}</Selo>
              <div><b>{v.nota}</b><small className="mudo">{v.por}, {data(v.criadaEm)}{v.emUso > 0 && `, ${plural(v.emUso, 'lançamento em andamento', 'lançamentos em andamento')}`}</small>{anterior && <Mudancas d={comparar(anterior.conteudo, v.conteudo)} />}</div>
              {i > 0 && <Botao pequeno onClick={() => setC(v.conteudo)}>Voltar a esta</Botao>}
            </li>
          )
        })}</ol>
        </section>}
        {item && c.itens.some((t) => t.chave === item) && <EditarItem key={item} c={c} t={c.itens.find((t) => t.chave === item)!} aoMudar={(p) => mudarItem(item, p)} aoRemover={() => remover(item)} aoFechar={() => setItem(null)} setores={setores} />}
      </div>
      {nota !== null && (
        <Dialogo titulo={`Publicar v${atual.numero + 1}`} aoFechar={() => setNota(null)} pe={<><Botao onClick={() => setNota(null)}>Voltar</Botao><Botao tipo="primario" disabled={!nota.trim()} onClick={publicar}>Publicar</Botao></>}>
          <Mudancas d={dif} />
          <Campo rotulo="O que mudou" dica="Vale para os próximos lançamentos. Os que já começaram seguem na versão deles.">{(i) => <input id={i} autoFocus maxLength={200} value={nota} onChange={(e) => setNota(e.target.value)} />}</Campo>
        </Dialogo>
      )}
    </>
  )
}

const Mudancas = ({ d }: { d: Diferenca }) => (
  <ul className="mudancas">
    {d.novos.map((n) => <li key={`n${n}`} className="nova">+ {n || 'item sem nome'}</li>)}
    {d.removidos.map((n) => <li key={`r${n}`} className="mudo"><s>{n}</s></li>)}
    {d.mudados.map((x, i) => <li key={`m${i}`}>{x.nome}: {x.em.join(', ')}</li>)}
  </ul>
)

function EditarItem({ c, t, aoMudar, aoRemover, aoFechar, setores }: { c: Conteudo; t: ItemModelo; aoMudar: (p: Partial<ItemModelo>) => void; aoRemover: () => void; aoFechar: () => void; setores: React.ReactNode }) {
  const ordem = c.fases.map((f) => f.chave)
  const proibidos = descendentes(new Map(c.itens.map((x) => [x.chave, x.deps])), t.chave)
  const possiveis = c.itens.filter((x) => x.chave !== t.chave && ordem.indexOf(x.fase) <= ordem.indexOf(t.fase))
  const livres = (Object.keys(CAMPOS) as CampoFicha[]).filter((k) => !t.regra.some((r) => r.campo === k))
  const [minimos, setMinimos] = useState<Partial<Record<CampoFicha, string>>>({})
  const mostrar = (k: CampoFicha, v?: number) => minimos[k] ?? (v === undefined ? '' : CAMPOS[k].tipo === 'dinheiro' ? (v / 100).toFixed(2).replace('.', ',') : String(v))
  const mudarMinimo = (k: CampoFicha, texto: string) => {
    setMinimos({ ...minimos, [k]: texto })
    const n = CAMPOS[k].tipo === 'dinheiro' ? centavos(texto) : /^\d+$/.test(texto.trim()) ? Number(texto) : null
    aoMudar({ regra: t.regra.map((r) => r.campo === k ? (n ? { campo: k, minimo: n } : { campo: k }) : r) })
  }
  return (
    <Lateral titulo={t.nome || 'Novo item'} aoFechar={aoFechar} pe={<><Botao tipo="perigo" onClick={aoRemover}>Excluir item</Botao><span className="cresce" /><Botao tipo="primario" onClick={aoFechar}>Pronto</Botao></>}>
      <div className="f2">
        <Campo rotulo="Nome">{(i) => <input id={i} autoFocus maxLength={60} value={t.nome} onChange={(e) => aoMudar({ nome: e.target.value })} />}</Campo>
        <Campo rotulo="Dias úteis">{(i) => <input id={i} type="number" min="1" max="90" value={t.dias || ''} onChange={(e) => aoMudar({ dias: Math.trunc(Number(e.target.value)) })} />}</Campo>
      </div>
      <div className="f2 f2-igual">
        <Campo rotulo="Setor">{(i) => <select id={i} value={t.setor} onChange={(e) => aoMudar({ setor: Number(e.target.value) })}>{setores}</select>}</Campo>
        <Campo rotulo="Fase">{(i) => <select id={i} value={t.fase} onChange={(e) => aoMudar({ fase: e.target.value })}>{c.fases.map((f) => <option key={f.chave} value={f.chave}>{f.nome}</option>)}</select>}</Campo>
      </div>
      <fieldset className="deps"><legend>Começa depois de</legend>
        {possiveis.map((x) => {
          const ciclo = proibidos.has(x.chave)
          const marcada = t.deps.includes(x.chave)
          return <label key={x.chave} className={ciclo && !marcada ? 'fora' : ''} title={ciclo ? `${x.nome} já espera este item` : undefined}><input type="checkbox" checked={marcada} disabled={ciclo && !marcada} onChange={() => aoMudar({ deps: marcada ? t.deps.filter((d) => d !== x.chave) : [...t.deps, x.chave] })} />{x.nome || 'Item sem nome'}</label>
        })}
        {!possiveis.length && <span className="mudo">Nenhum item antes deste</span>}
      </fieldset>
      <fieldset className="regra-edicao"><legend>Conclui sozinho quando a ficha tiver</legend>
        {t.regra.map((r) => (
          <div key={r.campo}><b>{CAMPOS[r.campo].rotulo}</b><label>mínimo<input inputMode="decimal" placeholder="qualquer" value={mostrar(r.campo, r.minimo)} onChange={(e) => mudarMinimo(r.campo, e.target.value)} />{CAMPOS[r.campo].tipo === 'texto' ? 'caracteres' : CAMPOS[r.campo].tipo === 'dinheiro' ? 'reais' : 'unidade' in CAMPOS[r.campo] ? (CAMPOS[r.campo] as { unidade: string }).unidade : ''}</label>
            <Botao pequeno tipo="fantasma" aria-label={`Tirar ${CAMPOS[r.campo].rotulo}`} onClick={() => aoMudar({ regra: t.regra.filter((x) => x !== r) })}>×</Botao></div>
        ))}
        <select aria-label="Adicionar condição" value="" onChange={(e) => aoMudar({ regra: [...t.regra, { campo: e.target.value as CampoFicha }] })}><option value="" disabled>{t.regra.length ? 'Mais uma condição' : 'Conclusão manual'}</option>{livres.map((k) => <option key={k} value={k}>{CAMPOS[k].rotulo}</option>)}</select>
      </fieldset>
    </Lateral>
  )
}
