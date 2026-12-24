import { normalizar } from '../format'
import { mapearPeloCabecalho, parseComMapeamento } from './csvGenerico'
import type { ArquivoCSV, ColunasLembradas, FonteImport, Mapeamento, ResultadoParse } from './tipos'
import { bancoPeloNome, bancosCitados, mesmoNomeDeBanco, SEPARADORES } from './util'

const CHAVE = 'colunas-lembradas'
const LIMITE = 30

const COLUNAS = ['colData', 'colDesc', 'colHistorico', 'colValor', 'colCredito', 'colDebito', 'colCategoria'] as const

const NOME_DE_CARTAO = /fatura|cartao|(?<![a-z])card|credito/
const NOME_DE_CONTA = /extrato|(?<![a-z])conta/
const COLUNA_DE_SALDO = /saldo|balance/
const CELULA_COM_DADO = /\d{3}|:\s*\S/

function cabecalhoDaLinha(linha: string[] = []): string[] {
  const cab = linha.map((c) => normalizar(c))
  while (cab.length && !cab[cab.length - 1]) cab.pop()
  return cab
}

const assinatura = (cabecalho: string[], separador: string) => JSON.stringify([separador, ...cabecalho])

function colunasServem(cabecalho: string[], colunas: ColunasLembradas['colunas']): boolean {
  const { colData, colDesc, colValor, colCredito, colDebito } = colunas
  const doValor = colValor >= 0 ? [colValor] : [colCredito, colDebito].filter((k) => k >= 0)
  return doValor.length > 0 && [colData, colDesc, ...doValor].every((k) => !!cabecalho[k]) && COLUNAS.every((c) => colunas[c] < cabecalho.length)
}

function lembrancaPossivel({ linhas, separador }: ArquivoCSV, map: Mapeamento, banco?: string): ColunasLembradas | undefined {
  const { linhaCabecalho, ...colunas } = map
  const cabecalho = cabecalhoDaLinha(linhas[linhaCabecalho])
  if (cabecalho.some((c) => CELULA_COM_DADO.test(c))) return undefined
  if (mapearPeloCabecalho(linhas)?.linhaCabecalho !== linhaCabecalho || !colunasServem(cabecalho, colunas)) return undefined
  return { cabecalho, separador, banco: banco?.trim() || undefined, colunas }
}

const mesmoCabecalho = (a: ColunasLembradas, b: ColunasLembradas) => assinatura(a.cabecalho, a.separador) === assinatura(b.cabecalho, b.separador)
const mesmaFonte = (a: ColunasLembradas, b: ColunasLembradas) => a.colunas.fonte === b.colunas.fonte

export function lembrarColunas(lembradas: ColunasLembradas[], arquivo: ArquivoCSV, map: Mapeamento, banco?: string, ajustada?: ColunasLembradas): ColunasLembradas[] {
  const nova = lembrancaPossivel(arquivo, map, banco)
  const trocada = (l: ColunasLembradas) => {
    if (nova && mesmoCabecalho(l, nova) && mesmaFonte(l, nova) && mesmoNomeDeBanco(l.banco, nova.banco)) return true
    if (!ajustada || !mesmoCabecalho(l, ajustada) || !mesmaFonte(l, ajustada) || !mesmoNomeDeBanco(l.banco, ajustada.banco)) return false
    const deOutroBanco = !!nova?.banco && !!l.banco && mesmaFonte(l, nova)
    return !deOutroBanco
  }
  const outras = lembradas.filter((l) => !trocada(l))
  return (nova ? [nova, ...outras] : outras).slice(0, LIMITE)
}

function fonteIndicada(cabecalho: string[], nomeArquivo = ''): FonteImport | undefined {
  const nome = normalizar(nomeArquivo)
  const temSaldo = cabecalho.some((c) => COLUNA_DE_SALDO.test(c))
  if (NOME_DE_CARTAO.test(nome)) return temSaldo ? undefined : 'cartao'
  return temSaldo || NOME_DE_CONTA.test(nome) ? 'conta' : undefined
}

function podeSerDoBanco(texto: string, banco: string): boolean {
  const citados = bancosCitados(texto)
  const nomes = bancosCitados(banco)
  return !citados.length || (nomes.length ? nomes.some((nome) => citados.includes(nome)) : normalizar(texto).includes(normalizar(banco)))
}

function bancoServe(banco: string | undefined, nomeArquivo: string | undefined, titulo: string): boolean {
  if (!banco) return !bancosCitados(nomeArquivo).length
  return podeSerDoBanco(nomeArquivo ?? '', banco) && podeSerDoBanco(titulo, banco)
}

const maioriaDespesa = ({ transacoes }: ResultadoParse) => transacoes.filter((t) => t.tipo === 'despesa').length * 2 > transacoes.length

interface Reconhecimento { lembrada: ColunasLembradas; mapeamento: Mapeamento; banco?: string; resultado?: ResultadoParse }

export function reconhecerColunas({ linhas, separador, nomeArquivo }: ArquivoCSV, lembradas: ColunasLembradas[]): Reconhecimento | undefined {
  const linhaCabecalho = mapearPeloCabecalho(linhas)?.linhaCabecalho
  if (linhaCabecalho === undefined) return undefined
  const cabecalho = cabecalhoDaLinha(linhas[linhaCabecalho])
  const candidatas = lembradas.filter((l) => assinatura(l.cabecalho, l.separador) === assinatura(cabecalho, separador))
  if (!candidatas.length) return undefined
  const titulo = linhas.slice(0, linhaCabecalho).flat().join(' ')
  const fonte = fonteIndicada(cabecalho, nomeArquivo)
  const doBanco = candidatas.filter((l) => bancoServe(l.banco, nomeArquivo, titulo))
  const seguras = doBanco.filter((l) => l.colunas.fonte === fonte)
  const lembrada = seguras[0] ?? doBanco[0] ?? candidatas.find((l) => l.colunas.fonte === fonte) ?? candidatas[0]
  const outraFonte = fonte && fonte !== lembrada.colunas.fonte ? { fonte, inverter: false } : {}
  const mapeamento = { ...lembrada.colunas, ...outraFonte, linhaCabecalho }
  const banco = doBanco.includes(lembrada) ? lembrada.banco : bancoPeloNome(nomeArquivo)
  const resultado = parseComMapeamento(linhas, mapeamento, nomeArquivo, banco)
  if (!resultado.transacoes.length) return undefined
  return { lembrada, mapeamento, banco, resultado: seguras.length === 1 && maioriaDespesa(resultado) ? resultado : undefined }
}

function lembrancaValida(l: any): l is ColunasLembradas {
  return !!l && Array.isArray(l.cabecalho) && l.cabecalho.every((c: unknown) => typeof c === 'string') &&
    SEPARADORES.includes(l.separador) && (l.banco === undefined || typeof l.banco === 'string') &&
    !!l.colunas && ['cartao', 'conta'].includes(l.colunas.fonte) && typeof l.colunas.inverter === 'boolean' &&
    COLUNAS.every((c) => Number.isInteger(l.colunas[c]) && l.colunas[c] >= -1) && colunasServem(l.cabecalho, l.colunas) && !!mapearPeloCabecalho([l.cabecalho])
}

export function lerColunasLembradas(): ColunasLembradas[] {
  try {
    const salvas = JSON.parse(localStorage.getItem(CHAVE) ?? '[]')
    return Array.isArray(salvas) ? salvas.filter(lembrancaValida).slice(0, LIMITE) : []
  } catch { return [] }
}

export function gravarColunasLembradas(lembradas: ColunasLembradas[]) {
  try { localStorage.setItem(CHAVE, JSON.stringify(lembradas)) } catch {}
}

export function esquecerColunas() {
  try { localStorage.removeItem(CHAVE) } catch {}
}
