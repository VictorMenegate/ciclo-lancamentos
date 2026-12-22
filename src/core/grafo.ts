import type { Conteudo, FaseModelo, ItemModelo } from './tipos.ts'

/** De cada nó para os nós de que ele depende. */
export type Grafo = Map<string, string[]>
/** Chaves de item não têm ":", então o nó do portão nunca colide com um item. */
export const idPortao = (fase: string) => `portao:${fase}`

/** Os portões entram como nós: esperam a fase inteira e seguram a fase seguinte. */
export function montarGrafo(fases: Pick<FaseModelo, 'chave'>[], itens: Pick<ItemModelo, 'chave' | 'fase' | 'deps'>[]): Grafo {
  const g: Grafo = new Map()
  fases.forEach((f, i) => {
    const anterior = i > 0 ? [idPortao(fases[i - 1]!.chave)] : []
    const daFase = itens.filter((t) => t.fase === f.chave)
    for (const t of daFase) g.set(t.chave, [...t.deps, ...anterior])
    g.set(idPortao(f.chave), [...daFase.map((t) => t.chave), ...anterior])
  })
  return g
}

export function inverter(g: Grafo): Grafo {
  const r: Grafo = new Map([...g.keys()].map((k) => [k, []]))
  for (const [k, deps] of g) for (const d of new Set(deps)) r.get(d)?.push(k)
  return r
}

/** Ordem em que cada nó vem depois das dependências, ou um ciclo no sentido do trabalho (A, B, A). */
export function ordenar(g: Grafo): { ordem: string[]; ciclo: null } | { ordem: null; ciclo: string[] } {
  const falta = new Map([...g].map(([k, deps]) => [k, new Set(deps.filter((d) => g.has(d))).size]))
  const depois = inverter(g)
  const ordem = [...g.keys()].filter((k) => falta.get(k) === 0)
  for (let i = 0; i < ordem.length; i++) {
    for (const s of depois.get(ordem[i]!)!) {
      const n = falta.get(s)! - 1
      falta.set(s, n)
      if (n === 0) ordem.push(s)
    }
  }
  if (ordem.length === g.size) return { ordem, ciclo: null }
  // Todo nó que sobrou depende de outro que sobrou: andar para trás sempre acaba repetindo.
  const presos = new Set([...g.keys()].filter((k) => falta.get(k)! > 0))
  const visto = new Map<string, number>()
  const caminho: string[] = []
  let atual = [...presos][0]!
  while (!visto.has(atual)) {
    visto.set(atual, caminho.length)
    caminho.push(atual)
    atual = g.get(atual)!.find((d) => presos.has(d))!
  }
  return { ordem: null, ciclo: [atual, ...caminho.slice(visto.get(atual)).reverse()] }
}

/** Tudo que vem depois do nó, direta ou indiretamente. */
export function descendentes(g: Grafo, id: string): Set<string> {
  const depois = inverter(g)
  const fila = [...(depois.get(id) ?? [])]
  const r = new Set<string>()
  for (let k = fila.pop(); k !== undefined; k = fila.pop()) {
    if (r.has(k)) continue
    r.add(k)
    fila.push(...depois.get(k)!)
  }
  return r
}

/** Problemas que impedem publicar o modelo. Lista vazia garante que o grafo com portões não tem ciclo. */
export function validarConteudo({ fases, itens }: Conteudo): string[] {
  const erros: string[] = []
  const repetidas = (l: string[]) => [...new Set(l.filter((x, i) => l.indexOf(x) !== i))]
  if (!fases.length) erros.push('Crie ao menos uma fase')
  for (const c of repetidas(fases.map((f) => f.chave))) erros.push(`Fase repetida: ${c}`)
  for (const c of repetidas(itens.map((t) => t.chave))) erros.push(`Item repetido: ${c}`)
  for (const n of repetidas(itens.map((t) => t.nome.trim().toLowerCase()))) if (n) erros.push(`Dois itens se chamam “${itens.find((t) => t.nome.trim().toLowerCase() === n)!.nome.trim()}”`)
  const ordemFase = new Map(fases.map((f, i) => [f.chave, i]))
  const porChave = new Map(itens.map((t) => [t.chave, t]))
  for (const f of fases) {
    if (!f.nome.trim() || !f.portao.trim()) erros.push('Toda fase precisa de nome e portão')
    if (!itens.some((t) => t.fase === f.chave)) erros.push(`A fase “${f.nome}” está vazia`)
  }
  for (const t of itens) {
    if (!t.nome.trim()) erros.push('Há item sem nome')
    if (!Number.isInteger(t.dias) || t.dias < 1 || t.dias > 90) erros.push(`“${t.nome}”: use de 1 a 90 dias`)
    if (!ordemFase.has(t.fase)) { erros.push(`“${t.nome}” está numa fase que não existe`); continue }
    if (new Set(t.deps).size !== t.deps.length) erros.push(`“${t.nome}” repete uma dependência`)
    for (const d of t.deps) {
      const alvo = porChave.get(d)
      if (d === t.chave) erros.push(`“${t.nome}” depende de si mesmo`)
      else if (!alvo) erros.push(`“${t.nome}” depende de um item que não existe`)
      else if ((ordemFase.get(alvo.fase) ?? 0) > ordemFase.get(t.fase)!) erros.push(`“${t.nome}” não pode esperar “${alvo.nome}”, que é de uma fase posterior`)
    }
  }
  const semProprio = new Map(itens.map((t) => [t.chave, t.deps.filter((d) => d !== t.chave)]))
  const { ciclo } = ordenar(semProprio)
  if (ciclo) erros.push(`Ciclo: ${ciclo.map((c) => porChave.get(c)!.nome).join(' → ')}`)
  return erros
}

export interface Diferenca { novos: string[]; removidos: string[]; mudados: { nome: string; em: string[] }[] }
/** O que muda de uma versão para outra. A chave é a identidade do item; o nome pode mudar. */
export function comparar(antes: Conteudo, depois: Conteudo): Diferenca {
  const a = new Map(antes.itens.map((t) => [t.chave, t]))
  const d = new Map(depois.itens.map((t) => [t.chave, t]))
  const igual = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y)
  const mudados: Diferenca['mudados'] = []
  for (const t of depois.itens) {
    const v = a.get(t.chave)
    if (!v) continue
    const em: string[] = []
    if (v.nome !== t.nome) em.push(`era “${v.nome}”`)
    if (v.dias !== t.dias) em.push(`${v.dias} → ${t.dias} dias`)
    if (v.fase !== t.fase) em.push('fase')
    if (v.setor !== t.setor) em.push('setor')
    if (!igual([...v.deps].sort(), [...t.deps].sort())) em.push('dependências')
    if (!igual(v.regra, t.regra)) em.push('regra')
    if (em.length) mudados.push({ nome: t.nome, em })
  }
  const fa = new Map(antes.fases.map((f) => [f.chave, f]))
  for (const f of depois.fases) if (fa.has(f.chave) && !igual(fa.get(f.chave), f)) mudados.push({ nome: f.nome, em: ['fase ou portão'] })
  const fd = new Set(depois.fases.map((f) => f.chave))
  if (!igual(antes.fases.map((f) => f.chave).filter((c) => fd.has(c)), depois.fases.map((f) => f.chave).filter((c) => fa.has(c)))) mudados.push({ nome: 'Fases', em: ['ordem'] })
  return {
    novos: [...depois.fases.filter((f) => !fa.has(f.chave)), ...depois.itens.filter((t) => !a.has(t.chave))].map((t) => t.nome),
    removidos: [...antes.fases.filter((f) => !fd.has(f.chave)), ...antes.itens.filter((t) => !d.has(t.chave))].map((t) => t.nome),
    mudados,
  }
}
