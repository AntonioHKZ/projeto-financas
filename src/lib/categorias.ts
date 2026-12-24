import { CATEGORIAS_PADRAO, db } from './db'
import { normalizar } from './format'
import type { Categoria, Dados, Regra } from './types'

export function categoriaComMesmoNome(nome: string, categorias: Categoria[], ignorarId?: string): Categoria | undefined {
  const n = normalizar(nome)
  return categorias.find((c) => c.id !== ignorarId && normalizar(c.nome) === n)
}

const padraoDeNome = (nome: string) => CATEGORIAS_PADRAO.find((p) => normalizar(p.nome) === normalizar(nome))

const padraoPelaAparencia = (c: Categoria) => (c.origens ? undefined : CATEGORIAS_PADRAO.find((p) => p.emoji === c.emoji && p.cor === c.cor))

export function origensDaCategoria(c: Categoria): string[] {
  const padrao = (padraoDeNome(c.nome) ?? padraoPelaAparencia(c))?.nome
  return [...new Set([...(c.origens ?? []), ...(padrao ? [padrao] : [])])]
}

export function mudancaDeNome(c: Categoria, nome: string): Partial<Categoria> {
  if (padraoDeNome(nome)) return { nome, origens: undefined }
  const origens = origensDaCategoria(c)
  return origens.length ? { nome, origens } : { nome }
}

export function categoriaParaSugestao(nome: string, categorias: Categoria[]): Categoria | undefined {
  return categoriaComMesmoNome(nome, categorias)
    ?? categorias.find((c) => !padraoDeNome(c.nome) && origensDaCategoria(c).includes(nome))
    ?? categorias.find((c) => c.origens?.includes(nome))
}

export function nomeLivre(nome: string, categorias: Categoria[]): string {
  let livre = nome
  for (let k = 2; categoriaComMesmoNome(livre, categorias); k++) livre = `${nome} ${k}`
  return livre
}

export function usoDaCategoria(id: string, dados: Pick<Dados, 'lancamentos' | 'parcelados' | 'recorrentes'>): number {
  return [...dados.lancamentos, ...dados.parcelados, ...dados.recorrentes].filter((x) => x.categoriaId === id).length
}

export interface Repetidas { manter: Categoria; outras: Categoria[] }

export function categoriasRepetidas(dados: Pick<Dados, 'categorias' | 'lancamentos' | 'parcelados' | 'recorrentes'>): Repetidas[] {
  const grupos = new Map<string, Categoria[]>()
  for (const c of dados.categorias) grupos.set(normalizar(c.nome), [...(grupos.get(normalizar(c.nome)) ?? []), c])
  return [...grupos.values()].filter((g) => g.length > 1).map((g) => {
    const [manter, ...outras] = [...g].sort((a, b) => usoDaCategoria(b.id, dados) - usoDaCategoria(a.id, dados))
    return { manter, outras }
  })
}

export function regrasDepoisDeJuntar(regras: Regra[], manterId: string, outrosIds: string[]): { atualizar: Regra[]; apagar: string[] } {
  const textos = new Set(regras.filter((r) => r.categoriaId === manterId).map((r) => normalizar(r.contem)))
  const atualizar: Regra[] = []
  const apagar: string[] = []
  for (const r of regras) {
    if (!outrosIds.includes(r.categoriaId)) continue
    const texto = normalizar(r.contem)
    if (textos.has(texto)) { apagar.push(r.id); continue }
    textos.add(texto)
    atualizar.push({ ...r, categoriaId: manterId })
  }
  return { atualizar, apagar }
}

export async function juntarCategorias(manterId: string, outrosIds: string[]) {
  await db.transaction('rw', [db.categorias, db.lancamentos, db.parcelados, db.recorrentes, db.regras, db.memoria], async () => {
    const manter = await db.categorias.get(manterId)
    if (!manter) throw new Error('A categoria que ficaria não existe mais.')
    const daOutra = (x: { categoriaId?: string }) => !!x.categoriaId && outrosIds.includes(x.categoriaId)
    await db.lancamentos.filter(daOutra).modify({ categoriaId: manterId })
    await db.parcelados.filter(daOutra).modify({ categoriaId: manterId })
    await db.recorrentes.filter(daOutra).modify({ categoriaId: manterId })
    await db.memoria.filter(daOutra).modify({ categoriaId: manterId })
    await db.memoria.filter((m) => !!m.palpitada && outrosIds.includes(m.palpitada)).modify({ palpitada: manterId })
    const { atualizar, apagar } = regrasDepoisDeJuntar(await db.regras.toArray(), manterId, outrosIds)
    await db.regras.bulkPut(atualizar)
    await db.regras.bulkDelete(apagar)
    const outras = (await db.categorias.bulkGet(outrosIds)).filter((c) => !!c)
    const origens = [...new Set([manter, ...outras].flatMap(origensDaCategoria))]
    if (origens.length) await db.categorias.update(manterId, { origens })
    if (!manter.limite) {
      const limite = outras.find((c) => c.limite)?.limite
      if (limite) await db.categorias.update(manterId, { limite })
    }
    await db.categorias.bulkDelete(outrosIds)
  })
}
