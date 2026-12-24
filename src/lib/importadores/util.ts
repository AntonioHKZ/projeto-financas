import { addMes, normalizar } from '../format'
import type { TransacaoBruta } from './tipos'

export function decodificar(buf: ArrayBuffer): string {
  const utf8 = new TextDecoder('utf-8').decode(buf)
  if (!utf8.includes('�')) return utf8
  return new TextDecoder('windows-1252').decode(buf)
}

export const SEPARADORES = [';', '\t', ',']

export function detectarSeparador(texto: string): string {
  const amostra = texto.split(/\r?\n/).slice(0, 8).join('\n')
  const conta = (c: string) => amostra.split(c).length - 1
  for (const c of SEPARADORES.slice(0, 2)) if (conta(c) > 0 && conta(c) >= conta(',') / 2) return c
  return ','
}

export function lerCSV(texto: string): string[][] {
  const t = texto.replace(/^﻿/, '')
  const sep = detectarSeparador(t)
  const linhas: string[][] = []
  let campo = '', linha: string[] = [], aspas = false
  for (let i = 0; i < t.length; i++) {
    const ch = t[i]
    if (aspas) {
      if (ch === '"' && t[i + 1] === '"') { campo += '"'; i++ }
      else if (ch === '"') aspas = false
      else campo += ch
    } else if (ch === '"') aspas = true
    else if (ch === sep) { linha.push(campo); campo = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && t[i + 1] === '\n') i++
      linha.push(campo); campo = ''
      if (linha.some((c) => c.trim() !== '')) linhas.push(linha)
      linha = []
    } else campo += ch
  }
  linha.push(campo)
  if (linha.some((c) => c.trim() !== '')) linhas.push(linha)
  return linhas
}

const PONTO_DE_MILHAR = /^[+-]?[1-9]\d{0,2}(\.\d{3})+$/

export function valorNum(s: string): number {
  return lerValor(s, true)
}

export function valorComPontoDecimal(s: string): number {
  return lerValor(s, false)
}

function soServeComPontoDecimal(s: string): boolean {
  const digitos = (s ?? '').replace(/[^\d.,+-]/g, '')
  return /\.\d+$/.test(digitos) && !PONTO_DE_MILHAR.test(digitos.replace(/^[+-]+/, '')) && Number.isFinite(valorComPontoDecimal(s))
}

const temVirgulaDecimal = (s: string) => /,\d{1,2}\D*$/.test(s)

export function leitorDeValores(valores: string[]): (s: string) => number {
  if (valores.some(temVirgulaDecimal) || !valores.some(soServeComPontoDecimal)) return valorNum
  return (s) => {
    const v = valorComPontoDecimal(s)
    return Number.isFinite(v) ? v : valorNum(s)
  }
}

function lerValor(s: string, aceitaPontoDeMilhar: boolean): number {
  let t = (s ?? '').trim().replace(/R\$|\s/gi, '')
  if (!t) return NaN
  let neg = false
  if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1) }
  if (/[dD]$/.test(t)) { neg = true; t = t.slice(0, -1) }
  t = t.replace(/[cC]$/, '')
  if (!/^[+-]?[\d.,]+$/.test(t)) return NaN
  let n: number
  if (aceitaPontoDeMilhar && PONTO_DE_MILHAR.test(t)) n = Number(t.replace(/\./g, ''))
  else if (/,\d{1,2}$/.test(t)) n = Number(t.replace(/\./g, '').replace(',', '.'))
  else n = Number(t.replace(/,/g, ''))
  return neg ? -Math.abs(n) : n
}

export function parseData(s: string): string | undefined {
  const t = (s ?? '').trim()
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[1]}-${m[2]}-${m[3]}`
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})\b/)
  if (!m) return undefined
  const d = Number(m[1]), mo = Number(m[2])
  if (d < 1 || d > 31 || mo < 1 || mo > 12) return undefined
  const y = m[3].length === 2 ? `20${m[3]}` : m[3]
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

const RE_PARCELA = /\s*-?\s*(?:parcela|parc\.?)\s*(\d{1,3})\s*(?:\/|de)\s*(\d{1,3})\s*$/i
const RE_PARCELA_CURTA = /\s+(\d{1,2})\/(\d{1,2})\s*$/

export function extrairParcela(desc: string, curto = false): { base: string; parcela?: { n: number; total: number } } {
  for (const re of curto ? [RE_PARCELA, RE_PARCELA_CURTA] : [RE_PARCELA]) {
    const m = desc.match(re)
    if (!m) continue
    const n = Number(m[1]), total = Number(m[2])
    if (n >= 1 && total >= 2 && n <= total) return { base: desc.slice(0, m.index).trim(), parcela: { n, total } }
  }
  return { base: desc.trim() }
}

const DIAS_ATE_O_BANCO_LANCAR = 5
const DATA_CURTA = /\s(\d{2})\/(\d{2})\s*$/

function dataNoFim(t: TransacaoBruta): { texto: string; dias: number } | undefined {
  if (RE_PARCELA.test(t.descricao)) return undefined
  const m = t.descricao.match(DATA_CURTA)
  if (!m) return undefined
  const [dia, mes] = [Number(m[1]), Number(m[2])]
  const lancada = Date.parse(t.data)
  const ano = Number(t.data.slice(0, 4))
  const dias = [ano, ano - 1]
    .map((a) => new Date(Date.UTC(a, mes - 1, dia)))
    .filter((d) => d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia)
    .map((d) => (lancada - d.getTime()) / 86_400_000)
    .find((d) => d >= 0)
  return { texto: m[0].trim(), dias: dias ?? Infinity }
}

export function marcarParcelasDuvidosas(transacoes: TransacaoBruta[]): TransacaoBruta[] {
  const finais = new Map(transacoes.filter((t) => t.tipo === 'despesa').flatMap((t) => { const fim = dataNoFim(t); return fim ? [[t, fim] as const] : [] }))
  const perto = (dias: number) => dias <= DIAS_ATE_O_BANCO_LANCAR
  const provasDeData = [...finais].filter(([t, fim]) => !t.parcela && perto(fim.dias)).length
  const arquivoTrazParcelas = [...finais].some(([t, fim]) => !!t.parcela && !perto(fim.dias))
  const arquivoTrazDatas = provasDeData > (arquivoTrazParcelas ? 1 : 0)
  const diasQueCoincidem = new Set([...finais].filter(([, fim]) => fim.dias === 0).map(([t]) => t.data)).size
  return transacoes.map((t) => {
    const fim = finais.get(t)
    if (!t.parcela || !fim) return t
    const pareceData = arquivoTrazDatas ? perto(fim.dias) : fim.dias === 0 && !arquivoTrazParcelas && (t.parcela.n > 1 || diasQueCoincidem > 1)
    return pareceData ? { ...t, parcelaDuvidosa: fim.texto } : t
  })
}

export function limparDescConta(desc: string): string {
  const d = desc.trim().replace(/\s+/g, ' ')
  const pix = d.match(/^(?:Transfer[eê]ncia )?(enviada|recebida|enviado|recebido)(?: pelo| via)? Pix - ([^-]+)/i)
    ?? d.match(/^Pix (enviado|recebido)(?: -|:)? ([^-]+)/i)
  if (pix) return `Pix ${/^envi/i.test(pix[1]) ? 'enviado' : 'recebido'} - ${pix[2].trim()}`
  return d
    .replace(/^Compra no d[eé]bito(?: via NuPay)? - /i, '')
    .replace(/^Compra no cr[eé]dito - /i, '')
    .replace(/^Pagamento de boleto efetuado - /i, 'Boleto - ')
    .trim()
}

const PAGAMENTO_DE_FATURA = /pagamento (de |da )?fatura|pagamento recebido|pgto\.? fatura|pag fatura|pagto cartao/i
const INVESTIMENTO = /aplica[cç][aã]o|resgate|rdb|cdb|caixinha|poupan[cç]a|dinheiro guardado|dinheiro resgatado|invest/i
const HISTORICO_DE_COMPRA = /compra|pix/i

export function motivoIgnorar(desc: string, fonte: 'cartao' | 'conta', tipo: 'despesa' | 'receita', historico = ''): string | undefined {
  if (PAGAMENTO_DE_FATURA.test(historico) || PAGAMENTO_DE_FATURA.test(desc)) return 'pagamento da fatura'
  if (fonte === 'conta' && INVESTIMENTO.test(HISTORICO_DE_COMPRA.test(historico) ? historico : `${historico} ${desc}`))
    return 'movimentação para investimento/caixinha'
  if (fonte === 'cartao' && tipo === 'receita') return 'crédito/estorno'
  return undefined
}

export function limparCategoriaBanco(c?: string): string | undefined {
  const t = (c ?? '').trim().replace(/\s+/g, ' ')
  return /[a-zA-ZÀ-ÿ]{2}/.test(t) && !/^(n\/?a|sem categoria)$/i.test(t) ? t : undefined
}

export function hashTexto(s: string): string {
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

export function contador() {
  const vistos = new Map<string, number>()
  return (chave: string) => {
    const n = (vistos.get(chave) ?? 0) + 1
    vistos.set(chave, n)
    return n === 1 ? chave : `${chave}#${n}`
  }
}

export function mesFaturaSugerido(ts: TransacaoBruta[], nomeArquivo?: string): string | undefined {
  const m = nomeArquivo?.match(/(20\d{2})-(\d{2})-(\d{2})/)
  if (m) return `${m[1]}-${m[2]}`
  const datas = ts.filter((t) => t.tipo === 'despesa').map((t) => t.data).sort()
  return datas.length ? addMes(datas[datas.length - 1].slice(0, 7), 1) : undefined
}

export const BANCO_PELO_CODIGO: Record<string, string> = {
  '001': 'Banco do Brasil', '033': 'Santander', '077': 'Inter', '104': 'Caixa', '208': 'BTG', '237': 'Bradesco',
  '260': 'Nubank', '290': 'PagBank', '323': 'Mercado Pago', '336': 'C6 Bank', '341': 'Itaú', '380': 'PicPay',
  '102': 'XP', '748': 'Sicredi', '756': 'Sicoob', '212': 'Banco Original', '655': 'Neon', '422': 'Safra',
}

const BANCOS: [RegExp, string][] = [
  [/nubank|\bnu_|^nu[_-]/i, 'Nubank'],
  [/\binter\b|bancointer/i, 'Inter'],
  [/ita[uú]/i, 'Itaú'],
  [/bradesco/i, 'Bradesco'],
  [/santander/i, 'Santander'],
  [/\bc6\b|c6bank/i, 'C6 Bank'],
  [/banco ?do ?brasil|\bbb\b/i, 'Banco do Brasil'],
  [/caixa/i, 'Caixa'],
  [/picpay/i, 'PicPay'],
  [/mercado ?pago/i, 'Mercado Pago'],
  [/\bxp\b|xpinvest/i, 'XP'],
  [/btg/i, 'BTG'],
]

export function bancoPeloNome(texto?: string): string | undefined {
  if (!texto) return undefined
  return BANCOS.find(([re]) => re.test(texto))?.[1]
}

const OUTROS_BANCOS = [...Object.values(BANCO_PELO_CODIGO).filter((banco) => !bancoPeloNome(banco)), 'Banrisul', 'Cresol', 'Banestes', 'Sofisa', 'Daycoval', 'BRB', 'Ailos', 'Unicred', 'Agibank', 'Digio', 'Will Bank']

export function bancosCitados(texto = ''): string[] {
  const palavras = normalizar(texto).replace(/[^a-z0-9]+/g, ' ')
  const conhecidos = BANCOS.filter(([re]) => re.test(texto) || re.test(palavras)).map(([, banco]) => banco)
  return [...conhecidos, ...OUTROS_BANCOS.filter((banco) => ` ${palavras} `.includes(` ${normalizar(banco).replace('banco ', '')} `))]
}

export const slug = (s?: string) => (s ? normalizar(s).replace(/[^a-z0-9]+/g, '') : 'csv')

export function mesmoNomeDeBanco(a?: string, b?: string): boolean {
  return slug(bancoPeloNome(a) ?? a) === slug(bancoPeloNome(b) ?? b)
}
