import { chaveDaLoja, semIntermediador } from './descricao'
import { normalizar } from './format'
import { NOME_DE_PESSOA, palavrasDaChave, pareceFraseDoBanco, SEM_SIGNIFICADO } from './palavras'
import type { Dados } from './types'

const LETRAS_NO_MINIMO = 3
const LOJAS_NO_MINIMO = 2
const CONCORDANCIA_NO_MINIMO = 0.8

type Historico = Pick<Dados, 'categorias' | 'lancamentos' | 'parcelados' | 'recorrentes' | 'regras'>

const lojaDe = (descricao: string) => chaveDaLoja(semIntermediador(descricao))

function palavrasUteis(chave: string): string[] {
  if (pareceFraseDoBanco(chave)) return []
  return [...new Set(palavrasDaChave(chave))].filter((p) => p.length >= LETRAS_NO_MINIMO && !SEM_SIGNIFICADO.has(p) && !NOME_DE_PESSOA.has(p))
}

function categoriaDeCadaLoja({ categorias, lancamentos, parcelados, recorrentes, regras }: Historico): Map<string, string> {
  const existentes = new Set(categorias.filter((c) => normalizar(c.nome) !== 'outros').map((c) => c.id))
  const porLoja = new Map<string, string>()
  const anotar = (descricao: string, categoriaId?: string) => {
    if (categoriaId && existentes.has(categoriaId)) porLoja.set(lojaDe(descricao), categoriaId)
  }
  const despesas = lancamentos.filter((l) => l.tipo === 'despesa')
  for (const l of [...despesas].sort((a, b) => a.data.localeCompare(b.data))) anotar(l.descricao, l.categoriaId)
  for (const p of parcelados) anotar(p.descricao, p.categoriaId)
  for (const r of recorrentes) if (r.tipo !== 'receita') anotar(r.descricao, r.categoriaId)
  for (const r of regras) anotar(r.contem, r.categoriaId)
  return porLoja
}

export function criarPalpiteiro(historico: Historico): (descricao: string) => string | undefined {
  const lojasPorPalavra = new Map<string, Map<string, number>>()
  for (const [loja, categoriaId] of categoriaDeCadaLoja(historico)) {
    for (const palavra of palavrasUteis(loja)) {
      const lojas = lojasPorPalavra.get(palavra) ?? new Map<string, number>()
      lojas.set(categoriaId, (lojas.get(categoriaId) ?? 0) + 1)
      lojasPorPalavra.set(palavra, lojas)
    }
  }
  const votoDaPalavra = (palavra: string): string | undefined => {
    const lojas = [...(lojasPorPalavra.get(palavra) ?? [])].sort((a, b) => b[1] - a[1])
    const total = lojas.reduce((s, [, n]) => s + n, 0)
    return total >= LOJAS_NO_MINIMO && lojas[0][1] / total >= CONCORDANCIA_NO_MINIMO ? lojas[0][0] : undefined
  }
  return (descricao) => {
    const votos = new Set(palavrasUteis(lojaDe(descricao)).map(votoDaPalavra).filter((v) => !!v))
    return votos.size === 1 ? [...votos][0] : undefined
  }
}
