import { CATEGORIAS_PADRAO, db } from './db'
import { addMes, dataNoMes, normalizar, uid } from './format'
import { recorrenteAtivo } from './mes'
import { ASSINATURAS_CONHECIDAS, categoriaPorPalavra, contemPalavra, traduzirCategoriaDoBanco } from './categorizacao'
import { chaveDaLoja, textoSemNumeros } from './descricao'
import { bancoDaConta, mesmoBanco } from './visao'
import type { TransacaoBruta, FonteImport } from './importadores'
import type { Categoria, Conta, Dados, Lancamento, Parcelado, Recorrente, Regra } from './types'

export type Acao = 'avulso' | 'parcelado' | 'assinatura'

export interface LinhaRevisao {
  id: string
  t: TransacaoBruta
  incluir: boolean
  acao: Acao
  categoriaId?: string
  categoriaSugerida?: string
  aviso?: string
  sugestaoAssinatura?: boolean
  escolha?: 'manual' | 'propagada' | 'excecao'
}

export const PREFIXO_NOVA = 'nova:'
export const ehNova = (id?: string) => !!id && id.startsWith(PREFIXO_NOVA)

export function categoriasNovasDisponiveis(existentes: Categoria[]): Categoria[] {
  const tem = new Set(existentes.map((c) => normalizar(c.nome)))
  return CATEGORIAS_PADRAO.filter((c) => !tem.has(normalizar(c.nome))).map((c) => ({ ...c, id: PREFIXO_NOVA + c.nome }))
}

function regraCombina(regra: Regra, descricao: string): boolean {
  const contem = normalizar(regra.contem)
  return normalizar(descricao).includes(contem) || textoSemNumeros(descricao).includes(contem)
}

function regraDaLoja(regra: Regra, chave: string): boolean {
  return normalizar(regra.contem) === chave || chaveDaLoja(regra.contem) === chave
}

function regraVencedora(regras: Regra[], descricao: string): Regra | undefined {
  const chave = chaveDaLoja(descricao)
  return regras
    .filter((r) => regraCombina(r, descricao))
    .map((regra) => ({ regra, daLoja: regraDaLoja(regra, chave) }))
    .sort((a, b) => Number(b.daLoja) - Number(a.daLoja) || b.regra.contem.length - a.regra.contem.length)[0]?.regra
}

export function aplicarCategoria(linhas: LinhaRevisao[], id: string, categoriaId?: string): { linhas: LinhaRevisao[]; iguais: number } {
  const alvo = linhas.find((l) => l.id === id)
  if (!alvo) return { linhas, iguais: 0 }
  const soEsta = alvo.escolha === 'propagada' || alvo.escolha === 'excecao'
  const chave = chaveDaLoja(alvo.t.descBase)
  let iguais = 0
  const novas = linhas.map((l): LinhaRevisao => {
    if (l.id === id) return { ...l, categoriaId, escolha: soEsta ? 'excecao' : 'manual' }
    if (soEsta || l.escolha === 'excecao' || chaveDaLoja(l.t.descBase) !== chave) return l
    if (l.categoriaId !== categoriaId) iguais++
    return { ...l, categoriaId, escolha: 'propagada' }
  })
  return { linhas: novas, iguais }
}

export function aprenderRegras(linhas: LinhaRevisao[], regras: Regra[], idReal: (id?: string) => string | undefined): Regra[] {
  const escolhidas = new Map<string, string>()
  const aprendidas = new Map<string, Regra>()
  for (const l of linhas) {
    if (!l.categoriaId || l.categoriaId === l.categoriaSugerida || l.escolha === 'excecao') continue
    const contem = chaveDaLoja(l.t.descBase)
    const categoriaId = escolhidas.get(contem) ?? idReal(l.categoriaId)
    if (textoSemNumeros(contem).length < 3 || !categoriaId) continue
    const antigas = regras.filter((r) => regraCombina(r, l.t.descBase) && regraDaLoja(r, contem))
    for (const r of antigas) if (r.categoriaId !== categoriaId) aprendidas.set(r.id, { ...r, categoriaId })
    if (escolhidas.has(contem)) continue
    escolhidas.set(contem, categoriaId)
    if (antigas.some((r) => normalizar(r.contem) === contem)) continue
    const id = uid()
    aprendidas.set(id, { id, contem, categoriaId })
  }
  return [...aprendidas.values()]
}

export function contarPorMes(meses: string[]): { mes: string; itens: number }[] {
  const contagem = new Map<string, number>()
  for (const mes of meses) contagem.set(mes, (contagem.get(mes) ?? 0) + 1)
  return [...contagem].map(([mes, itens]) => ({ mes, itens })).sort((a, b) => a.mes.localeCompare(b.mes))
}

function categoriasAnteriores({ lancamentos, categorias }: Pick<Dados, 'lancamentos' | 'categorias'>): Map<string, string> {
  const existentes = new Set(categorias.map((c) => c.id))
  const anteriores = new Map<string, string>()
  for (const textoDe of [normalizar, chaveDaLoja]) {
    for (const l of lancamentos) {
      const texto = textoDe(l.descricao)
      if (l.categoriaId && existentes.has(l.categoriaId) && !anteriores.has(texto)) anteriores.set(texto, l.categoriaId)
    }
  }
  return anteriores
}

export function sugerirCategoria(desc: string, dados: Pick<Dados, 'categorias' | 'regras' | 'lancamentos'>, categoriaBanco?: string, anteriores = categoriasAnteriores(dados)): string | undefined {
  const regra = regraVencedora(dados.regras, desc)
  if (regra && dados.categorias.some((c) => c.id === regra.categoriaId)) return regra.categoriaId
  const anterior = anteriores.get(normalizar(desc)) ?? anteriores.get(chaveDaLoja(desc))
  if (anterior) return anterior
  const nome = categoriaPorPalavra(desc) ?? traduzirCategoriaDoBanco(categoriaBanco)
  if (!nome) return undefined
  const c = dados.categorias.find((c) => normalizar(c.nome) === normalizar(nome))
  return c ? c.id : PREFIXO_NOVA + nome
}

const parecido = (a: number, b: number) => Math.abs(a - b) <= Math.max(a, b) * 0.1

export function analisar(trans: TransacaoBruta[], dados: Dados): LinhaRevisao[] {
  const hashes = new Set(dados.lancamentos.map((l) => l.importHash).filter(Boolean))
  const anteriores = categoriasAnteriores(dados)
  return trans.map((t) => {
    const n = normalizar(t.descBase)
    const categoriaId = sugerirCategoria(t.descBase, dados, t.categoriaBanco, anteriores)
    let incluir = !t.ignorarPadrao
    let aviso = t.ignorarPadrao ? `Ignorado por padrão: ${t.ignorarPadrao}` : undefined
    let acao: Acao = t.parcela ? 'parcelado' : 'avulso'

    if (hashes.has(t.hash)) { incluir = false; aviso = 'Já importado antes' }

    const mes = t.data.slice(0, 7)
    const chave = n.split(/[^a-z0-9]+/).find((w) => w.length >= 4) ?? n
    const recJa = dados.recorrentes.find((r) => {
      const rn = normalizar(r.descricao)
      return r.tipo !== 'receita' && (rn.includes(chave) || (rn.length >= 4 && n.includes(rn))) &&
        parecido(r.valor, t.valor) && (recorrenteAtivo(r, mes) || recorrenteAtivo(r, addMes(mes, 1)))
    })
    if (incluir && t.tipo === 'despesa' && !t.parcela && recJa) { incluir = false; aviso = `Já cadastrada como recorrente (“${recJa.descricao}”)` }

    let sugestaoAssinatura = false
    if (t.tipo === 'despesa' && !t.parcela && !recJa) {
      const conhecida = ASSINATURAS_CONHECIDAS.some((p) => contemPalavra(n, p))
      const repeteNoArquivo = trans.some((o) => o !== t && normalizar(o.descBase) === n && o.data.slice(0, 7) !== mes && parecido(o.valor, t.valor))
      const repeteAntes = dados.lancamentos.some((l) => l.importHash !== t.hash && normalizar(l.descricao) === n &&
        !(l.dataOriginal ?? l.data).startsWith(mes) && parecido(l.valor, t.valor))
      sugestaoAssinatura = conhecida || repeteNoArquivo || repeteAntes
      if (sugestaoAssinatura && incluir) acao = 'assinatura'
    }

    if (t.parcela && incluir) {
      const existe = dados.parcelados.some((p) => normalizar(p.descricao) === n && parecido(p.valorParcela, t.valor) && p.parcelas === t.parcela!.total)
      if (existe) { incluir = false; aviso = 'Compra parcelada já cadastrada' }
    }

    return { id: uid(), t, incluir, acao, categoriaId, categoriaSugerida: categoriaId, aviso, sugestaoAssinatura }
  })
}

const COR_BANCO: Record<string, string> = {
  'Nubank': '#820ad1', 'Inter': '#ff7a00', 'Itaú': '#ec7000', 'Bradesco': '#cc092f', 'Santander': '#ec0000',
  'C6 Bank': '#242424', 'Banco do Brasil': '#f8d117', 'Caixa': '#005ca9', 'PicPay': '#21c25e', 'Mercado Pago': '#00b1ea',
}

export function contaDestino(fonte: FonteImport, contas: Conta[], banco?: string): { contaId: string } | { nova: Conta } {
  const tipo = fonte === 'cartao' ? 'cartao' : 'conta'
  const doTipo = contas.filter((c) => c.tipo === tipo)
  if (banco) {
    const achada = doTipo.find((c) => mesmoBanco(bancoDaConta(c), banco))
    if (achada) return { contaId: achada.id }
  } else if (doTipo.length) return { contaId: doTipo[0].id }
  const nome = banco ? `${banco} ${fonte === 'cartao' ? 'Cartão' : 'Conta'}` : fonte === 'cartao' ? 'Cartão de crédito' : 'Conta corrente'
  return { nova: { id: uid(), nome, tipo, banco, cor: (banco && COR_BANCO[banco]) || '#64748b', diaVencimento: fonte === 'cartao' ? 10 : undefined } }
}

export interface ResumoImport {
  avulsos: number; parcelados: number; assinaturas: number; regras: number
  categoriasCriadas: string[]
  semCategoria: { mes: string; itens: number }[]
  mesPrincipal?: string
}

export async function salvarImportacao(linhas: LinhaRevisao[], opts: { fonte: FonteImport; contaId: string; contaNova?: Conta; mesFatura?: string; dados: Dados }): Promise<ResumoImport> {
  const { fonte, contaId, contaNova, mesFatura, dados } = opts
  const criarConta = !!contaNova && contaNova.id === contaId
  const conta = contaNova?.id === contaId ? contaNova : dados.contas.find((c) => c.id === contaId)
  const venc = conta?.diaVencimento ?? 10
  const sel = linhas.filter((l) => l.incluir)

  const novas: Categoria[] = []
  const idReal = new Map<string, string>()
  for (const l of sel) {
    if (!ehNova(l.categoriaId) || idReal.has(l.categoriaId!)) continue
    const nome = l.categoriaId!.slice(PREFIXO_NOVA.length)
    const padrao = CATEGORIAS_PADRAO.find((c) => c.nome === nome)
    const c: Categoria = { emoji: '🏷️', cor: '#64748b', ...padrao, nome, id: uid() }
    novas.push(c)
    idReal.set(l.categoriaId!, c.id)
  }
  const cat = (id?: string) => (id && idReal.get(id)) || (ehNova(id) ? undefined : id)

  const lancamentos: Lancamento[] = []
  const parcelados: Parcelado[] = []
  const recorrentes: Recorrente[] = []
  const mesesSemCategoria: string[] = []
  const chavesParc = new Set(dados.parcelados.map((p) => p.importKey).filter(Boolean))

  const mesCobranca = (t: TransacaoBruta) => (fonte === 'cartao' && mesFatura ? mesFatura : t.data.slice(0, 7))

  for (const l of sel) {
    const t = l.t
    const anotarSemCategoria = () => { if (!cat(l.categoriaId)) mesesSemCategoria.push(mesCobranca(t)) }
    if (l.acao === 'parcelado' && t.parcela) {
      const primeiroMes = addMes(mesCobranca(t), -(t.parcela.n - 1))
      const importKey = `${normalizar(t.descBase)}|${t.valor}|${t.parcela.total}|${primeiroMes}`
      if (chavesParc.has(importKey)) continue
      chavesParc.add(importKey)
      anotarSemCategoria()
      parcelados.push({ id: uid(), descricao: t.descBase, valorParcela: t.valor, parcelas: t.parcela.total, primeiroMes, categoriaId: cat(l.categoriaId), contaId, pagos: {}, importKey })
    } else if (l.acao === 'assinatura') {
      const n = normalizar(t.descBase)
      const mes = mesCobranca(t)
      const ja = recorrentes.find((r) => normalizar(r.descricao) === n)
      if (ja) { if (mes < ja.inicio) ja.inicio = mes; continue }
      anotarSemCategoria()
      recorrentes.push({ id: uid(), tipo: 'assinatura', descricao: t.descBase, valor: t.valor, frequencia: 'mensal', dia: Number(t.data.slice(8, 10)), inicio: mes, categoriaId: cat(l.categoriaId), contaId, pagos: {} })
    } else {
      const cartao = fonte === 'cartao' && mesFatura
      anotarSemCategoria()
      lancamentos.push({
        id: uid(), tipo: t.tipo, descricao: t.descricao, valor: t.valor,
        data: cartao ? dataNoMes(mesFatura!, venc) : t.data,
        dataOriginal: cartao ? t.data : undefined,
        categoriaId: cat(l.categoriaId), contaId, importHash: t.hash,
      })
    }
  }

  const regras = aprenderRegras(sel, dados.regras, cat)

  await db.transaction('rw', [db.contas, db.categorias, db.lancamentos, db.parcelados, db.recorrentes, db.regras], async () => {
    if (criarConta) await db.contas.add(contaNova!)
    if (novas.length) await db.categorias.bulkAdd(novas)
    if (lancamentos.length) await db.lancamentos.bulkAdd(lancamentos)
    if (parcelados.length) await db.parcelados.bulkAdd(parcelados)
    if (recorrentes.length) await db.recorrentes.bulkAdd(recorrentes)
    if (regras.length) await db.regras.bulkPut(regras)
  })
  const meses = new Map<string, number>()
  for (const l of lancamentos) meses.set(l.data.slice(0, 7), (meses.get(l.data.slice(0, 7)) ?? 0) + 1)
  const mesPrincipal = [...meses.entries()].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0]?.[0] ?? (fonte === 'cartao' ? mesFatura : undefined)
  return {
    avulsos: lancamentos.length, parcelados: parcelados.length, assinaturas: recorrentes.length, regras: regras.length,
    categoriasCriadas: novas.map((c) => `${c.emoji} ${c.nome}`),
    semCategoria: contarPorMes(mesesSemCategoria),
    mesPrincipal,
  }
}
