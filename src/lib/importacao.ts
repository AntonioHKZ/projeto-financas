import { CATEGORIAS_PADRAO, db } from './db'
import { addMes, dataNoMes, diffMes, moeda, normalizar, uid } from './format'
import { recorrenteAtivo } from './mes'
import { ehAssinaturaConhecida, reconhecerCategoria } from './categorizacao'
import { chaveDaLoja, textoSemNumeros } from './descricao'
import { categoriaParaSugestao } from './categorias'
import { bancoDaConta, mesmoBanco } from './visao'
import type { FonteImport, OutraLeitura, TransacaoBruta } from './importadores'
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

export function regraCombina(regra: Regra, descricao: string): boolean {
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

type Correcao = Pick<LinhaRevisao, 'categoriaId' | 'categoriaSugerida' | 'escolha'> & { t: Pick<TransacaoBruta, 'descBase'> }

export function aprenderRegras(linhas: Correcao[], regras: Regra[], idReal: (id?: string) => string | undefined): Regra[] {
  const escolhidas = new Map<string, string>()
  const aprendidas = new Map<string, Regra>()
  for (const l of linhas) {
    if (!l.categoriaId || l.categoriaId === l.categoriaSugerida || l.escolha === 'excecao') continue
    const contem = chaveDaLoja(l.t.descBase)
    const categoriaId = escolhidas.get(contem) ?? idReal(l.categoriaId)
    if (!categoriaId) continue
    const antigas = regras.filter((r) => regraCombina(r, l.t.descBase) && regraDaLoja(r, contem))
    for (const r of antigas) if (r.categoriaId !== categoriaId) aprendidas.set(r.id, { ...r, categoriaId })
    if (escolhidas.has(contem)) continue
    escolhidas.set(contem, categoriaId)
    if (textoSemNumeros(contem).length < 3 || antigas.some((r) => normalizar(r.contem) === contem)) continue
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

interface UltimaVez { data: string; categoriaId: string; porDescricao: Map<string, string> }

function categoriasAnteriores({ lancamentos, categorias }: Pick<Dados, 'lancamentos' | 'categorias'>): Map<string, UltimaVez> {
  const existentes = new Set(categorias.map((c) => c.id))
  const porLoja = new Map<string, UltimaVez>()
  for (const { descricao, categoriaId, data: vencimento, dataOriginal } of lancamentos) {
    if (!categoriaId || !existentes.has(categoriaId)) continue
    const data = dataOriginal ?? vencimento
    const loja = chaveDaLoja(descricao)
    const ultima = porLoja.get(loja)
    if (ultima && ultima.data > data) continue
    const atual = ultima?.data === data ? ultima : { data, categoriaId, porDescricao: new Map<string, string>() }
    const texto = normalizar(descricao)
    if (!atual.porDescricao.has(texto)) atual.porDescricao.set(texto, categoriaId)
    porLoja.set(loja, atual)
  }
  return porLoja
}

export function sugerirCategoria(desc: string, dados: Pick<Dados, 'categorias' | 'regras' | 'lancamentos'>, categoriaBanco?: string, anteriores = categoriasAnteriores(dados)): string | undefined {
  const regra = regraVencedora(dados.regras, desc)
  if (regra && dados.categorias.some((c) => c.id === regra.categoriaId)) return regra.categoriaId
  const anterior = anteriores.get(chaveDaLoja(desc))
  if (anterior) return anterior.porDescricao.get(normalizar(desc)) ?? anterior.categoriaId
  const nome = reconhecerCategoria(desc, categoriaBanco)
  if (!nome) return undefined
  const c = categoriaParaSugestao(nome, dados.categorias)
  return c ? c.id : PREFIXO_NOVA + nome
}

const parecido = (a: number, b: number) => Math.abs(a - b) <= Math.max(a, b) * 0.1

function casar<T>(itens: T[], opcoesDe: (item: T) => string[]): Map<string, T> {
  const donos = new Map<string, T>()
  const encontrar = (item: T, tentadas: Set<string>): boolean => {
    for (const opcao of opcoesDe(item)) {
      if (tentadas.has(opcao)) continue
      tentadas.add(opcao)
      const dono = donos.get(opcao)
      if (dono !== undefined && !encontrar(dono, tentadas)) continue
      donos.set(opcao, item)
      return true
    }
    return false
  }
  for (const item of itens) encontrar(item, new Set())
  return donos
}

interface Importado { lancamento: Lancamento; leitura?: OutraLeitura }

function jaImportados(trans: TransacaoBruta[], lancamentos: Lancamento[]): Map<TransacaoBruta, Importado> {
  const salvos = new Map(lancamentos.filter((l) => l.importHash).map((l) => [l.importHash!, l]))
  const exatos = trans.filter((t) => salvos.has(t.hash))
  const outros = trans.filter((t) => !salvos.has(t.hash))
  const marcasSalvas = new Map([...exatos, ...outros].map((t) => [t, [t, ...(t.outrasLeituras ?? [])].map((o) => o.hash).filter((h) => salvos.has(h))]))
  const donos = casar([...marcasSalvas.keys()], (t) => marcasSalvas.get(t)!)
  const achados = new Map<TransacaoBruta, Importado>(exatos.map((t) => [t, { lancamento: salvos.get(t.hash)! }]))
  for (const [hash, t] of donos) achados.set(t, { lancamento: salvos.get(hash)!, leitura: t.outrasLeituras?.find((o) => o.hash === hash) })
  return achados
}

const chaveSemMes = (descBase: string, valor: number, parcelas: number) => `${normalizar(descBase)}|${valor}|${parcelas}|`
const chaveDaCompra = (descBase: string, valor: number, parcelas: number, primeiroMes: string) => chaveSemMes(descBase, valor, parcelas) + primeiroMes

const MESES_ATE_A_PRIMEIRA_FATURA = 2

function diferencaDaCompra(chave: string, t: TransacaoBruta, o: OutraLeitura): number | undefined {
  const partes = chave.split('|')
  const [valor, parcelas, primeiroMes] = partes.splice(-3)
  if (!o.parcela || partes.join('|') !== normalizar(o.descBase) || Number(parcelas) !== o.parcela.total || Math.abs(Number(valor) - o.valor) > o.parcela.total) return undefined
  const mesDaPrimeira = (mes: string) => addMes(mes, 1 - o.parcela!.n)
  const data = t.data.slice(0, 7)
  const distancia = Math.abs(diffMes(mesDaPrimeira(t.mesCobranca ?? data), primeiroMes))
  const cabeNaData = [data, mesDaPrimeira(data)].some((mes) => {
    const meses = diffMes(mes, primeiroMes)
    return meses >= 0 && meses <= MESES_ATE_A_PRIMEIRA_FATURA
  })
  return distancia === 0 || cabeNaData ? distancia + Math.abs(Number(valor) - o.valor) / (Number(valor) + o.valor) : undefined
}

function barrarComprasSalvas(linhas: LinhaRevisao[], parcelados: Parcelado[]): LinhaRevisao[] {
  const achadas = linhas.filter((l) => l.incluir && l.t.tipo === 'despesa').flatMap((linha) => {
    const compras = parcelados.flatMap((compra) => (linha.t.outrasLeituras ?? []).flatMap((leitura) => {
      const diferenca = compra.importKey ? diferencaDaCompra(compra.importKey, linha.t, leitura) : undefined
      return diferenca === undefined ? [] : [{ compra, leitura, diferenca }]
    })).sort((a, b) => a.diferenca - b.diferenca)
    return compras.length ? [{ linha, compras }] : []
  }).sort((a, b) => a.compras[0].diferenca - b.compras[0].diferenca)
  const avisos = new Map<LinhaRevisao, string>()
  for (const [id, { linha, compras }] of casar(achadas, (a) => a.compras.map((c) => c.compra.id))) {
    const { compra, leitura } = compras.find((c) => c.compra.id === id)!
    avisos.set(linha, avisoDeRepetido('Compra parcelada já cadastrada', linha.t, compra.valorParcela, leitura))
  }
  return linhas.map((l) => (avisos.has(l) ? { ...l, incluir: false, aviso: avisos.get(l) } : l))
}

interface Ocorrencia { mes: string; valor: number; importHash?: string }

function agruparPorNome<T>(itens: T[], ler: (item: T) => Ocorrencia & { nome: string }): Map<string, Ocorrencia[]> {
  const grupos = new Map<string, Ocorrencia[]>()
  for (const item of itens) {
    const { nome, ...ocorrencia } = ler(item)
    const chave = normalizar(nome)
    const grupo = grupos.get(chave)
    if (grupo) grupo.push(ocorrencia)
    else grupos.set(chave, [ocorrencia])
  }
  return grupos
}

function avisoDeRepetido(aviso: string, t: TransacaoBruta, valorSalvo: number, leitura?: OutraLeitura): string {
  const lidoErrado = !!leitura && leitura.valor !== t.valor && leitura.valor === valorSalvo
  return lidoErrado ? `${aviso}, mas com o valor errado (${moeda(valorSalvo)}). Corrija para ${moeda(t.valor)}` : aviso
}

export function analisar(trans: TransacaoBruta[], dados: Dados): LinhaRevisao[] {
  const importados = jaImportados(trans, dados.lancamentos)
  const anteriores = categoriasAnteriores(dados)
  const noArquivo = agruparPorNome(trans, (t) => ({ nome: t.descBase, mes: t.data.slice(0, 7), valor: t.valor }))
  const jaSalvos = agruparPorNome(dados.lancamentos, (l) => ({ nome: l.descricao, mes: (l.dataOriginal ?? l.data).slice(0, 7), valor: l.valor, importHash: l.importHash }))
  const sugestoes = new Map<string, string | undefined>()
  const comprasUsadas = new Set<string>()
  const linhas = trans.map((t): LinhaRevisao => {
    const n = normalizar(t.descBase)
    const textos = JSON.stringify([t.descBase, t.categoriaBanco])
    if (!sugestoes.has(textos)) sugestoes.set(textos, sugerirCategoria(t.descBase, dados, t.categoriaBanco, anteriores))
    const categoriaId = sugestoes.get(textos)
    let incluir = !t.ignorarPadrao
    let aviso = t.ignorarPadrao ? `Ignorado por padrão: ${t.ignorarPadrao}` : undefined
    const parcelaCerta = !!t.parcela && !t.parcelaDuvidosa
    let acao: Acao = parcelaCerta ? 'parcelado' : 'avulso'

    const importado = importados.get(t)
    if (importado) { incluir = false; aviso = avisoDeRepetido('Já importado antes', t, importado.lancamento.valor, importado.leitura) }

    const mes = t.data.slice(0, 7)
    const mesesPossiveis = Array.from({ length: (t.fonte === 'cartao' ? MESES_ATE_A_PRIMEIRA_FATURA : 1) + 1 }, (_, k) => addMes(mes, k))
    const ativo = (r: Recorrente) => mesesPossiveis.some((m) => recorrenteAtivo(r, m))
    const chave = n.split(/[^a-z0-9]+/).find((w) => w.length >= 4) ?? n
    const recJa = dados.recorrentes.find((r) => {
      const rn = normalizar(r.descricao)
      return r.tipo !== 'receita' && (rn.includes(chave) || (rn.length >= 4 && n.includes(rn))) &&
        parecido(r.valor, t.valor) && ativo(r)
    }) ?? dados.recorrentes.find((r) => r.tipo !== 'receita' && ativo(r) &&
      t.outrasLeituras?.some((o) => o.valor === r.valor && normalizar(o.descBase) === normalizar(r.descricao)))
    if (incluir && t.tipo === 'despesa' && !parcelaCerta && recJa) { incluir = false; aviso = avisoDeRepetido(`Já cadastrada como recorrente (“${recJa.descricao}”)`, t, recJa.valor, t.outrasLeituras?.find((o) => o.valor === recJa.valor)) }

    let sugestaoAssinatura = false
    if (t.tipo === 'despesa' && !parcelaCerta && !recJa) {
      const conhecida = ehAssinaturaConhecida(t.descBase)
      const repeteNoArquivo = noArquivo.get(n)!.some((o) => o.mes !== mes && parecido(o.valor, t.valor))
      const repeteAntes = jaSalvos.get(n)?.some((l) => l.importHash !== t.hash && l.mes !== mes && parecido(l.valor, t.valor))
      sugestaoAssinatura = conhecida || repeteNoArquivo || !!repeteAntes
      if (sugestaoAssinatura && incluir) acao = 'assinatura'
    }

    if (t.parcela && incluir) {
      const iguais = dados.parcelados.filter((p) => normalizar(p.descricao) === n && parecido(p.valorParcela, t.valor) && p.parcelas === t.parcela!.total)
      if (iguais.length) {
        comprasUsadas.add((iguais.find((p) => !comprasUsadas.has(p.id)) ?? iguais[0]).id)
        incluir = false
        aviso = 'Compra parcelada já cadastrada'
      }
    }

    if (incluir && t.parcela && t.parcelaDuvidosa && dados.parcelados.some((p) => p.importKey?.startsWith(chaveSemMes(t.descBase, t.valor, t.parcela!.total)))) {
      incluir = false
      aviso = 'Compra parcelada já cadastrada'
    }
    if (incluir && t.parcelaDuvidosa) aviso = `“${t.parcelaDuvidosa}” parece a data da compra, e não uma parcela. Se for parcelada, mude o tipo.`

    return { id: uid(), t, incluir, acao, categoriaId, categoriaSugerida: categoriaId, aviso, sugestaoAssinatura }
  })
  return barrarComprasSalvas(linhas, dados.parcelados.filter((p) => !comprasUsadas.has(p.id)))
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

  const faturaDoCartao = fonte === 'cartao' ? mesFatura : undefined
  const mesCobranca = (t: TransacaoBruta) => faturaDoCartao || t.data.slice(0, 7)

  for (const l of sel) {
    const t = l.t
    const anotarSemCategoria = () => { if (!cat(l.categoriaId)) mesesSemCategoria.push(mesCobranca(t)) }
    if (l.acao === 'parcelado' && t.parcela) {
      const primeiroMes = addMes(mesCobranca(t), -(t.parcela.n - 1))
      const importKey = chaveDaCompra(t.descBase, t.valor, t.parcela.total, primeiroMes)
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
      recorrentes.push({ id: uid(), tipo: 'assinatura', descricao: t.descBase, valor: t.valor, frequencia: 'mensal', dia: faturaDoCartao ? venc : Number(t.data.slice(8, 10)), inicio: mes, categoriaId: cat(l.categoriaId), contaId, pagos: {} })
    } else {
      anotarSemCategoria()
      lancamentos.push({
        id: uid(), tipo: t.tipo, descricao: t.descricao, valor: t.valor,
        data: faturaDoCartao ? dataNoMes(faturaDoCartao, venc) : t.data,
        dataOriginal: faturaDoCartao ? t.data : undefined,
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
