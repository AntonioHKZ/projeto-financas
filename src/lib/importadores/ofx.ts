import { arred, normalizar, paraCentavos } from '../format'
import type { FonteImport, ResultadoParse, TransacaoBruta } from './tipos'
import { BANCO_PELO_CODIGO, bancoPeloNome, contador, extrairParcela, hashTexto, limparDescConta, marcarParcelasDuvidosas, mesFaturaSugerido, motivoIgnorar, slug, valorComPontoDecimal } from './util'

function tag(bloco: string, nome: string): string | undefined {
  const m = bloco.match(new RegExp(`<${nome}>([^<\\r\\n]*)`, 'i'))
  return m?.[1].trim() || undefined
}

export function ehOFX(texto: string) {
  return /<OFX>|OFXHEADER/i.test(texto)
}

export function parseOFX(texto: string, nomeArquivo?: string): ResultadoParse {
  const cartao = /<CREDITCARDMSGSRSV1>|<CCSTMTRS>/i.test(texto)
  const fonte: FonteImport = cartao ? 'cartao' : 'conta'
  const codigo = tag(texto, 'BANKID')?.replace(/^0+(?=\d{3}$)/, '').padStart(3, '0')
  const banco = (codigo && BANCO_PELO_CODIGO[codigo]) || bancoPeloNome(tag(texto, 'ORG')) || bancoPeloNome(nomeArquivo)
  const prefixo = banco === 'Nubank' ? `nu-${fonte}` : `${slug(banco ?? 'ofx')}-${fonte}`

  const blocos = texto.split(/<STMTTRN>/i).slice(1).map((b) => b.split(/<\/STMTTRN>/i)[0])
  const unico = contador()
  const transacoes: TransacaoBruta[] = []
  for (const b of blocos) {
    const dt = tag(b, 'DTPOSTED') ?? ''
    const v = valorComPontoDecimal(tag(b, 'TRNAMT') ?? '')
    const memo = tag(b, 'MEMO') || tag(b, 'NAME') || ''
    const fitid = tag(b, 'FITID')
    if (!/^\d{8}/.test(dt) || !Number.isFinite(v) || v === 0) continue
    const data = `${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6, 8)}`
    const desc = cartao ? memo.trim() : limparDescConta(memo)
    const { base, parcela } = extrairParcela(desc, cartao)
    const tipo = v < 0 ? 'despesa' : 'receita'
    transacoes.push({
      fonte, data, descricao: desc, descBase: base, valor: paraCentavos(Math.abs(v)), tipo,
      parcela: tipo === 'despesa' ? parcela : undefined,
      hash: `${prefixo}:` + (fitid || unico(`${data}|${arred(v)}|${hashTexto(normalizar(memo))}`)),
      ignorarPadrao: motivoIgnorar(memo, fonte, tipo),
    })
  }
  return {
    formato: `OFX · ${cartao ? 'fatura do cartão' : 'extrato da conta'}${banco ? ` ${banco}` : ''}`,
    banco, fonte, transacoes: marcarParcelasDuvidosas(transacoes),
    mesFatura: cartao ? mesFaturaSugerido(transacoes, nomeArquivo) : undefined,
  }
}
