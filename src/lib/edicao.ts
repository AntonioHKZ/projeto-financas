import { categoriaPorPalavra, PALAVRAS } from './categorizacao'
import { db } from './db'
import { chaveDaLoja } from './descricao'
import { aprenderRegras, regraCombina } from './importacao'
import { hojeISO } from './format'
import { lembrar } from './memoria'
import { extrairParcela } from './importadores/util'
import { NOME_DE_PESSOA, OPERACAO, palavrasDaChave, pareceFraseDoBanco, TIPO_DE_LUGAR } from './palavras'
import type { EntityTable } from 'dexie'
import type { Dados, Regra } from './types'

interface ItemComCategoria { id: string; descricao: string; categoriaId?: string }
type TabelaDeItens = 'lancamentos' | 'parcelados' | 'recorrentes'
type DadosDaEdicao = Pick<Dados, TabelaDeItens | 'categorias' | 'regras'>

const MINIMO_DE_LETRAS = 4

function soPalavrasGenericas(chave: string): boolean {
  return palavrasDaChave(chave).every((p) => OPERACAO.test(p) || TIPO_DE_LUGAR.has(p))
}

function pareceNomeDePessoa(chave: string): boolean {
  return NOME_DE_PESSOA.has(palavrasDaChave(chave)[0])
}

function lojaConhecida(chave: string): boolean {
  return chave.includes(' ') || (!chave.includes('*') && !!categoriaPorPalavra(chave))
}

function pegaOutraLojaConhecida(chave: string): boolean {
  const categoria = categoriaPorPalavra(chave)
  return Object.entries(PALAVRAS).some(([nome, termos]) => nome !== categoria && termos.some((t) => t !== chave && t.includes(chave)))
}

function pegaItemDeOutraLoja(chave: string, categoriaId: string, dados: DadosDaEdicao): boolean {
  const regra: Regra = { id: '', contem: chave, categoriaId }
  return [...dados.lancamentos, ...dados.parcelados, ...dados.recorrentes].some((i) =>
    !!i.categoriaId && i.categoriaId !== categoriaId && regraCombina(regra, i.descricao) && chaveDaLoja(nomeNoBanco(i.descricao)) !== chave)
}

const nomeNoBanco = (descricao: string) => extrairParcela(descricao, true).base

export function regrasDaEdicao(anterior: ItemComCategoria | undefined, item: ItemComCategoria, dados: DadosDaEdicao): Regra[] {
  const { categoriaId } = item
  if (!anterior || !categoriaId || categoriaId === anterior.categoriaId || !dados.categorias.some((c) => c.id === categoriaId)) return []
  const descBase = nomeNoBanco(anterior.descricao)
  const chave = chaveDaLoja(descBase)
  if (soPalavrasGenericas(chave)) return []
  const aprendidas = aprenderRegras([{ t: { descBase }, categoriaId, categoriaSugerida: anterior.categoriaId }], dados.regras, (id) => id)
  const podeCriar = chave.replace(/[^a-z]/g, '').length >= MINIMO_DE_LETRAS && !pareceFraseDoBanco(chave) && !pareceNomeDePessoa(chave) && lojaConhecida(chave) &&
    !pegaOutraLojaConhecida(chave) && !pegaItemDeOutraLoja(chave, categoriaId, dados)
  return podeCriar ? aprendidas : aprendidas.filter((r) => dados.regras.some((antiga) => antiga.id === r.id))
}

export interface Aprendizado { loja: string; categoria: string }

export async function salvarItem<T extends TabelaDeItens>(tabela: T, item: Dados[T][number]): Promise<Aprendizado | undefined> {
  const itens = db[tabela] as unknown as EntityTable<ItemComCategoria, 'id'>
  return db.transaction('rw', [db.lancamentos, db.parcelados, db.recorrentes, db.categorias, db.regras, db.memoria], async () => {
    const anterior = await itens.get(item.id)
    await itens.put(item)
    const mudouCategoria = !!item.categoriaId && item.categoriaId !== anterior?.categoriaId
    const ehDespesa = (item as { tipo?: string }).tipo !== 'receita'
    if (mudouCategoria && ehDespesa) {
      const lembranca = { descricao: nomeNoBanco(anterior?.descricao ?? item.descricao), categoriaId: item.categoriaId!, origem: 'voce' as const, data: hojeISO() }
      await db.memoria.bulkPut(lembrar(await db.memoria.toArray(), [lembranca]))
    }
    if (!anterior || !item.categoriaId || item.categoriaId === anterior.categoriaId) return undefined
    const [lancamentos, parcelados, recorrentes, categorias, regras] = await Promise.all([
      db.lancamentos.toArray(), db.parcelados.toArray(), db.recorrentes.toArray(), db.categorias.toArray(), db.regras.toArray(),
    ])
    const aprendidas = regrasDaEdicao(anterior, item, { lancamentos, parcelados, recorrentes, categorias, regras })
    if (!aprendidas.length) return undefined
    await db.regras.bulkPut(aprendidas)
    return { loja: nomeNoBanco(anterior.descricao), categoria: categorias.find((c) => c.id === item.categoriaId)!.nome }
  })
}

export function avisoDaEdicao(salvo: string, aprendizado?: Aprendizado): string {
  return aprendizado ? `${salvo} Nas próximas importações, “${aprendizado.loja}” já virá em ${aprendizado.categoria}.` : salvo
}
