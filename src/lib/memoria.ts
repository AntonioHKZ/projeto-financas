import { chaveDaLoja, semIntermediador } from './descricao'
import { nomeGenerico, pareceFraseDoBanco } from './palavras'
import type { Dados, LojaLembrada, OrigemDaMemoria } from './types'

export interface Lembranca { descricao: string; categoriaId: string; origem: OrigemDaMemoria; data: string; palpitada?: string }

const FORCA: Record<OrigemDaMemoria, number> = { palpite: 0, app: 1, voce: 2 }

export const lojaDe = (descricao: string) => chaveDaLoja(semIntermediador(descricao))

function valeLembrar(loja: string): boolean {
  return loja.replace(/[^a-z]/g, '').length >= 3 && !nomeGenerico(loja) && !pareceFraseDoBanco(loja)
}

function somar(antes: LojaLembrada | undefined, loja: string, l: Lembranca): LojaLembrada {
  const nova: LojaLembrada = { loja, categoriaId: l.categoriaId, origem: l.origem, vezes: 1, ultima: l.data, palpitada: l.palpitada ?? antes?.palpitada }
  if (!antes) return nova
  const ultima = antes.ultima > l.data ? antes.ultima : l.data
  if (antes.categoriaId === l.categoriaId) return { ...nova, ultima, vezes: antes.vezes + 1, origem: FORCA[l.origem] > FORCA[antes.origem] ? l.origem : antes.origem }
  return FORCA[l.origem] >= FORCA[antes.origem] ? { ...nova, ultima } : antes
}

export function lembrar(memoria: LojaLembrada[], lembrancas: Lembranca[]): LojaLembrada[] {
  const atual = new Map(memoria.map((m) => [m.loja, m]))
  const mudou = new Map<string, LojaLembrada>()
  for (const l of lembrancas) {
    const loja = lojaDe(l.descricao)
    if (!valeLembrar(loja)) continue
    const depois = somar(mudou.get(loja) ?? atual.get(loja), loja, l)
    if (depois !== atual.get(loja)) mudou.set(loja, depois)
  }
  return [...mudou.values()]
}

export function memoriaInicial(d: Partial<Pick<Dados, 'lancamentos' | 'parcelados' | 'recorrentes' | 'regras'>>): LojaLembrada[] {
  const lembrancas: Lembranca[] = []
  const anotar = (descricao: string, categoriaId: string | undefined, data: string, origem: OrigemDaMemoria = 'app') => {
    if (categoriaId) lembrancas.push({ descricao, categoriaId, origem, data })
  }
  const despesas = (d.lancamentos ?? []).filter((l) => l.tipo === 'despesa')
  for (const l of [...despesas].sort((a, b) => a.data.localeCompare(b.data))) anotar(l.descricao, l.categoriaId, l.data)
  for (const p of d.parcelados ?? []) anotar(p.descricao, p.categoriaId, `${p.primeiroMes}-01`)
  for (const r of d.recorrentes ?? []) if (r.tipo !== 'receita') anotar(r.descricao, r.categoriaId, `${r.inicio}-01`)
  for (const r of d.regras ?? []) anotar(r.contem, r.categoriaId, '', 'voce')
  return lembrar([], lembrancas)
}

export function placarDosPalpites(memoria: LojaLembrada[], categoriaId?: string): { certos: number; errados: number } {
  const palpitadas = memoria.filter((m) => m.palpitada && (!categoriaId || m.palpitada === categoriaId))
  const certos = palpitadas.filter((m) => m.categoriaId === m.palpitada).length
  return { certos, errados: palpitadas.length - certos }
}
