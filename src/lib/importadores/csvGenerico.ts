import { arred, normalizar, paraCentavos } from '../format'
import type { FonteImport, Mapeamento, OutraLeitura, ResultadoParse, TransacaoBruta } from './tipos'
import { contador, extrairParcela, hashTexto, leitorDeValores, limparCategoriaBanco, limparDescConta, marcarParcelasDuvidosas, mesFaturaSugerido, motivoIgnorar, parseData, slug, valorComPontoDecimal, valorNum } from './util'

const RE = {
  data: /^(data|date|dt)\b|data (de |do |da )?(lancamento|compra|movimento|transacao|mov)/,
  valor: /^(valor|amount|value|quantia|montante)\b|valor ?\(?r\$\)?/,
  credito: /^(credito|entrada|entradas|receita)s?\b/,
  debito: /^(debito|saida|saidas|despesa)s?\b/,
  descricao: /descri/,
  historico: /historico/,
  desc: /descri|historico|title|titulo|estabelecimento|memo|detalhe|lancamento|transacao|nome|favorecido/,
  ignorar: /saldo|balance|categoria|category|parcela$|cotacao|dolar|us\$/,
  categoria: /^(categoria|category|ramo|segmento)( |$)|ramo de atividade|tipo de (gasto|despesa|estabelecimento)/,
}

function acharColuna(cab: string[], re: RegExp, usados: Set<number>): number {
  const i = cab.findIndex((c, k) => !usados.has(k) && re.test(c) && !RE.ignorar.test(c))
  if (i >= 0) usados.add(i)
  return i
}

function acharTexto(cab: string[], usados: Set<number>): { colDesc: number; colHistorico: number } {
  const colDescricao = acharColuna(cab, RE.descricao, new Set(usados))
  const colHistorico = acharColuna(cab, RE.historico, new Set([...usados, colDescricao]))
  if (colDescricao < 0 || colHistorico < 0) return { colDesc: acharColuna(cab, RE.desc, usados), colHistorico: -1 }
  usados.add(colDescricao).add(colHistorico)
  return { colDesc: colDescricao, colHistorico }
}

export const LINHAS_ATE_O_CABECALHO = 15

export function mapearPeloCabecalho(linhas: string[][]): Omit<Mapeamento, 'fonte' | 'inverter'> | undefined {
  for (let i = 0; i < Math.min(LINHAS_ATE_O_CABECALHO, linhas.length); i++) {
    const cab = linhas[i].map((c) => normalizar(c))
    const usados = new Set<number>()
    const colData = acharColuna(cab, RE.data, usados)
    const colValor = acharColuna(cab, RE.valor, usados)
    const colCredito = colValor < 0 ? acharColuna(cab, RE.credito, usados) : -1
    const colDebito = colValor < 0 ? acharColuna(cab, RE.debito, usados) : -1
    const { colDesc, colHistorico } = acharTexto(cab, usados)
    if (colData >= 0 && colDesc >= 0 && (colValor >= 0 || (colCredito >= 0 && colDebito >= 0)))
      return { linhaCabecalho: i, colData, colDesc, colHistorico, colValor, colCredito, colDebito, colCategoria: cab.findIndex((c, k) => !usados.has(k) && RE.categoria.test(c)) }
  }
  return undefined
}

function mapearPeloConteudo(linhas: string[][]): Omit<Mapeamento, 'fonte' | 'inverter'> {
  const amostra = linhas.slice(0, 40)
  const nCols = Math.max(...amostra.map((l) => l.length))
  const taxa = (k: number, f: (s: string) => boolean) => amostra.filter((l) => f(l[k] ?? '')).length / amostra.length
  let colData = -1, colValor = -1, colDesc = -1, melhorTexto = 0
  for (let k = 0; k < nCols; k++) {
    if (colData < 0 && taxa(k, (s) => !!parseData(s)) > 0.6) { colData = k; continue }
    if (colValor < 0 && taxa(k, (s) => Number.isFinite(valorNum(s))) > 0.6) { colValor = k; continue }
    const texto = amostra.reduce((s, l) => s + ((l[k] ?? '').replace(/[\d\s.,/-]/g, '').length), 0)
    if (texto > melhorTexto) { melhorTexto = texto; colDesc = k }
  }
  const primeiraValida = linhas.findIndex((l) => colData >= 0 && parseData(l[colData] ?? ''))
  return { linhaCabecalho: primeiraValida - 1, colData, colDesc, colHistorico: -1, colValor, colCredito: -1, colDebito: -1, colCategoria: -1 }
}

export function sugerirMapeamento(linhas: string[][], nomeArquivo?: string): Mapeamento {
  const base = mapearPeloCabecalho(linhas) ?? mapearPeloConteudo(linhas)
  const dados = linhas.slice(base.linhaCabecalho + 1)
  let fonte: FonteImport = 'conta'
  if (/fatura|cartao|cartão|card|credito|crédito/i.test(nomeArquivo ?? '')) fonte = 'cartao'
  else if (base.colValor >= 0) {
    const vals = dados.map((l) => valorNum(l[base.colValor] ?? '')).filter(Number.isFinite)
    if (vals.length && vals.filter((v) => v > 0).length / vals.length > 0.75) fonte = 'cartao'
  }
  return { ...base, fonte, inverter: false }
}

function lembrar<T>(calcular: (texto: string) => T): (texto: string) => T {
  const prontos = new Map<string, T>()
  return (texto) => {
    if (!prontos.has(texto)) prontos.set(texto, calcular(texto))
    return prontos.get(texto)!
  }
}

export function parseComMapeamento(linhas: string[][], map: Mapeamento, nomeArquivo?: string, banco?: string): ResultadoParse {
  const prefixo = `${slug(banco)}-${map.fonte}`
  const transacoes: TransacaoBruta[] = []
  const contadores = new Map<string, ReturnType<typeof contador>>()
  const nCols = linhas.reduce((n, l) => Math.max(n, l.length), 0)
  const cabecalho = linhas[map.linhaCabecalho] ?? []
  const colunasDeValor = map.colValor >= 0 ? [map.colValor] : [map.colCredito, map.colDebito]
  const colunasSemTexto = [map.colData, map.colValor, map.colCredito, map.colDebito, map.colCategoria]
  const colunasDeTexto = Array.from({ length: nCols }, (_, k) => k)
    .filter((k) => k === map.colDesc || (!colunasSemTexto.includes(k) && !RE.categoria.test(normalizar(cabecalho[k] ?? ''))))
  const celula = (l: string[], k: number) => (l[k] ?? '').trim()
  const valido = (v: number) => Number.isFinite(v) && v !== 0

  const valorDaLinha = (l: string[], ler: (s: string) => number): number => {
    let v: number
    if (map.colValor >= 0) {
      v = ler(celula(l, map.colValor))
      if (map.fonte === 'cartao') v = -v
    } else {
      const c = ler(celula(l, map.colCredito)), d = ler(celula(l, map.colDebito))
      v = (Number.isFinite(c) ? Math.abs(c) : 0) - (Number.isFinite(d) ? Math.abs(d) : 0)
    }
    return map.inverter ? -v : v
  }

  const comData = linhas.slice(map.linhaCabecalho + 1)
    .flatMap((l) => { const data = parseData(celula(l, map.colData)); return data ? [{ l, data }] : [] })
  const valores = comData.flatMap(({ l }) => colunasDeValor.map((k) => celula(l, k)))
  const lerValor = leitorDeValores(valores)
  const modos: [string, (s: string) => number][] = [['milhar', valorNum]]
  if (valores.some((s) => !Object.is(valorNum(s), valorComPontoDecimal(s)))) modos.push(['decimal', valorComPontoDecimal])

  const marcar = (leitura: string, data: string, v: number, texto: string): string => {
    const unico = contadores.get(leitura) ?? contador()
    contadores.set(leitura, unico)
    return `${prefixo}:` + unico(`${data}|${arred(v)}|${marcaDoTexto(texto)}`)
  }

  const marcaDoTexto = lembrar((texto: string) => hashTexto(normalizar(texto)))
  const interpretar = lembrar((texto: string) => {
    const descricao = map.fonte === 'conta' ? limparDescConta(texto) : texto.replace(/\s+/g, ' ')
    return { descricao, ...extrairParcela(descricao, map.fonte === 'cartao') }
  })

  const lerDeOutrasFormas = (l: string[], data: string): OutraLeitura[] => {
    const historico = celula(l, map.colHistorico)
    const leituras = new Map<string, OutraLeitura>()
    const anotar = (leitura: string, v: number, texto: string) => {
      if (!texto) return
      const { base, parcela } = interpretar(texto)
      const hash = marcar(leitura, data, v, texto)
      leituras.set(hash, { hash, descBase: base, valor: paraCentavos(Math.abs(v)), parcela: v < 0 ? parcela : undefined })
    }
    for (const [modo, ler] of modos) {
      const v = valorDaLinha(l, ler)
      if (!valido(v)) continue
      for (const k of colunasDeTexto) {
        anotar(`${modo} ${k}`, v, celula(l, k))
        if (map.colHistorico >= 0 && k !== map.colHistorico) anotar(`${modo} ${k} ou histórico`, v, celula(l, k) || historico)
      }
    }
    return [...leituras.values()]
  }

  for (const { l, data } of comData) {
    const outrasLeituras = lerDeOutrasFormas(l, data)
    const historico = celula(l, map.colHistorico)
    const bruto = celula(l, map.colDesc) || historico
    const v = valorDaLinha(l, lerValor)
    if (!bruto || !valido(v)) continue
    const { descricao, base, parcela } = interpretar(bruto)
    const tipo = v < 0 ? 'despesa' : 'receita'
    const hash = marcar('principal', data, v, bruto)
    transacoes.push({
      fonte: map.fonte, data, descricao, descBase: base, valor: paraCentavos(Math.abs(v)), tipo,
      parcela: tipo === 'despesa' ? parcela ?? interpretar(historico).parcela : undefined,
      hash,
      ignorarPadrao: motivoIgnorar(bruto, map.fonte, tipo, historico),
      categoriaBanco: limparCategoriaBanco(map.colCategoria >= 0 ? l[map.colCategoria] : undefined),
      outrasLeituras: outrasLeituras.filter((o) => o.hash !== hash),
    })
  }
  const mesFatura = map.fonte === 'cartao' ? mesFaturaSugerido(transacoes, nomeArquivo) : undefined
  for (const t of transacoes) t.mesCobranca = mesFatura ?? t.data.slice(0, 7)
  return {
    formato: `CSV · ${map.fonte === 'cartao' ? 'fatura do cartão' : 'extrato da conta'}${banco ? ` ${banco}` : ''}`,
    banco, fonte: map.fonte, transacoes: marcarParcelasDuvidosas(transacoes),
    mesFatura,
  }
}

export function comMarcasDoMapeamento(r: ResultadoParse, linhas: string[][], nomeArquivo?: string): ResultadoParse {
  const map = { ...sugerirMapeamento(linhas, nomeArquivo), fonte: r.fonte }
  const chave = (t: TransacaoBruta) => JSON.stringify([t.data, t.valor, t.tipo, normalizar(t.descricao)])
  const leituras = [undefined, r.banco].map((banco) => {
    const porChave = new Map<string, TransacaoBruta[]>()
    for (const t of parseComMapeamento(linhas, map, nomeArquivo, banco).transacoes) porChave.set(chave(t), [...(porChave.get(chave(t)) ?? []), t])
    return porChave
  })
  const transacoes = r.transacoes.map((t): TransacaoBruta => {
    const iguais = leituras.flatMap((porChave) => porChave.get(chave(t))?.shift() ?? [])
    const outrasLeituras = iguais.flatMap(({ hash, descBase, valor, parcela, outrasLeituras = [] }) => [{ hash, descBase, valor, parcela }, ...outrasLeituras])
    return { ...t, mesCobranca: iguais[0]?.mesCobranca, outrasLeituras }
  })
  return { ...r, transacoes }
}
