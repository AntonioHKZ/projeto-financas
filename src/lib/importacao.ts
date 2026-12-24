import { CATEGORIAS_PADRAO, db } from './db'
import { addMes, dataNoMes, diffMes, moeda, normalizar, uid } from './format'
import { recorrenteAtivo } from './mes'
import { ehAssinaturaConhecida, reconhecerCategoria } from './categorizacao'
import { chaveDaLoja, textoSemNumeros } from './descricao'
import { categoriaParaSugestao } from './categorias'
import { nomeGenerico } from './palavras'
import { criarPalpiteiro } from './palpite'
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
  palpite?: boolean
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
    if (l.id === id) return { ...l, categoriaId, palpite: false, escolha: soEsta ? 'excecao' : 'manual' }
    if (soEsta || l.escolha === 'excecao' || chaveDaLoja(l.t.descBase) !== chave) return l
    if (l.categoriaId !== categoriaId) iguais++
    return { ...l, categoriaId, palpite: false, escolha: 'propagada' }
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

function categoriaJaEscolhida(desc: string, dados: Pick<Dados, 'categorias' | 'regras'>, anteriores: Map<string, UltimaVez>): string | undefined {
  const regra = regraVencedora(dados.regras, desc)
  if (regra && dados.categorias.some((c) => c.id === regra.categoriaId)) return regra.categoriaId
  const anterior = anteriores.get(chaveDaLoja(desc))
  return anterior && (anterior.porDescricao.get(normalizar(desc)) ?? anterior.categoriaId)
}

export function sugerirCategoria(desc: string, dados: Pick<Dados, 'categorias' | 'regras' | 'lancamentos'>, categoriaBanco?: string, anteriores = categoriasAnteriores(dados)): string | undefined {
  const escolhida = categoriaJaEscolhida(desc, dados, anteriores)
  if (escolhida) return escolhida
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

interface Ocorrencia { mes: string; data: string; valor: number; importHash?: string }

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

function mesmaRecorrente(r: Recorrente, t: TransacaoBruta): boolean {
  const n = normalizar(t.descBase)
  const rn = normalizar(r.descricao)
  const chave = n.split(/[^a-z0-9]+/).find((w) => w.length >= 4) ?? n
  const mesesPossiveis = Array.from({ length: (t.fonte === 'cartao' ? MESES_ATE_A_PRIMEIRA_FATURA : 1) + 1 }, (_, k) => addMes(t.data.slice(0, 7), k))
  if (r.tipo === 'receita' || !mesesPossiveis.some((m) => recorrenteAtivo(r, m))) return false
  const peloNome = (rn.includes(chave) || (rn.length >= 4 && n.includes(rn))) && parecido(r.valor, t.valor)
  return peloNome || !!t.outrasLeituras?.some((o) => o.valor === r.valor && normalizar(o.descBase) === rn)
}

function casarGenericas(candidatas: Map<TransacaoBruta, Recorrente[]>): Map<TransacaoBruta, Recorrente> {
  const distancia = (t: TransacaoBruta, r: Recorrente) =>
    (normalizar(t.descBase) === normalizar(r.descricao) ? 0 : 1) + Math.abs(t.valor - r.valor) / (t.valor + r.valor)
  const opcoes = [...candidatas].filter(([, rs]) => rs.length > 0).map(([t, rs]) => {
    const ordenadas = [...rs].sort((a, b) => distancia(t, a) - distancia(t, b))
    return { t, ordenadas, melhor: distancia(t, ordenadas[0]) }
  }).sort((a, b) => a.melhor - b.melhor)
  const vaga = (t: TransacaoBruta, r: Recorrente) => `${r.id}|${t.data.slice(0, 7)}`
  const donos = casar(opcoes, (o) => o.ordenadas.map((r) => vaga(o.t, r)))
  return new Map([...donos].map(([chave, o]) => [o.t, o.ordenadas.find((r) => vaga(o.t, r) === chave)!]))
}

const podeSerReajuste = (a: number, b: number) => Math.abs(a - b) <= Math.max(a, b) * 0.5

function cobraUmaVezPorMes(datas: string[]): boolean {
  const meses = datas.map((d) => d.slice(0, 7)).sort()
  return datas.length <= diffMes(meses[0], meses[meses.length - 1]) + 1
}

function cobrancaTipica<T>(cobrancas: T[], mesDaCobranca: (c: T) => string, valor: (c: T) => number): T {
  const vezes = (c: T) => cobrancas.filter((o) => valor(o) === valor(c)).length
  return [...cobrancas].sort((a, b) => vezes(b) - vezes(a) || mesDaCobranca(b).localeCompare(mesDaCobranca(a)))[0]
}

function separarCobrancas<T>(cobrancas: T[], mesDaCobranca: (c: T) => string, valor: (c: T) => number): { inicio: string; tipica: T; extras: T[] } {
  const tipica = cobrancaTipica(cobrancas, mesDaCobranca, valor)
  const diferenca = (c: T) => Math.abs(valor(c) - valor(tipica))
  const regulares = cobrancas.filter((c) => podeSerReajuste(valor(c), valor(tipica))).sort((a, b) => diferenca(a) - diferenca(b))
  const meses = regulares.map(mesDaCobranca).sort()
  const [inicio, fim] = [meses[0], meses[meses.length - 1]]
  const daAssinatura = new Set(casar(regulares, (c) => {
    const mes = mesDaCobranca(c)
    const vizinhos = parecido(valor(c), valor(tipica)) ? [addMes(mes, -1), addMes(mes, 1)] : []
    return [mes, ...vizinhos].filter((m) => m >= inicio && m <= fim)
  }).values())
  return { inicio, tipica, extras: cobrancas.filter((c) => !daAssinatura.has(c)) }
}

export function analisar(trans: TransacaoBruta[], dados: Dados): LinhaRevisao[] {
  const importados = jaImportados(trans, dados.lancamentos)
  const anteriores = categoriasAnteriores(dados)
  const noArquivo = agruparPorNome(trans, (t) => ({ nome: t.descBase, mes: t.data.slice(0, 7), data: t.data, valor: t.valor }))
  const jaSalvos = agruparPorNome(dados.lancamentos, (l) => ({ nome: l.descricao, mes: (l.dataOriginal ?? l.data).slice(0, 7), data: l.dataOriginal ?? l.data, valor: l.valor, importHash: l.importHash }))
  const sugestoes = new Map<string, { categoriaId?: string; palpite: boolean }>()
  const comprasUsadas = new Set<string>()
  const marcasDoArquivo = new Set<string | undefined>(trans.flatMap((t) => [t.hash, ...(t.outrasLeituras ?? []).map((o) => o.hash)]))
  const palpitar = criarPalpiteiro(dados)
  const sugerir = (t: TransacaoBruta) => {
    const nome = reconhecerCategoria(t.descBase, t.categoriaBanco)
    const podePalpitar = t.tipo === 'despesa' && (!nome || nome === 'Outros') && !categoriaJaEscolhida(t.descBase, dados, anteriores)
    const palpite = podePalpitar ? palpitar(t.descBase) : undefined
    return { categoriaId: palpite ?? sugerirCategoria(t.descBase, dados, t.categoriaBanco, anteriores), palpite: !!palpite }
  }
  const ehParcelaCerta = (t: TransacaoBruta) => !!t.parcela && !t.parcelaDuvidosa
  const candidatas = new Map(trans
    .filter((t) => t.tipo === 'despesa' && !ehParcelaCerta(t))
    .map((t) => [t, dados.recorrentes.filter((r) => mesmaRecorrente(r, t))]))
  const comNomeProprio = (t: TransacaoBruta) => candidatas.get(t)?.find((r) => !nomeGenerico(r.descricao))
  const genericas = casarGenericas(new Map([...candidatas].filter(([t]) => !t.ignorarPadrao && !importados.has(t) && !comNomeProprio(t))))
  const linhas = trans.map((t): LinhaRevisao => {
    const n = normalizar(t.descBase)
    const textos = JSON.stringify([t.descBase, t.categoriaBanco, t.tipo])
    if (!sugestoes.has(textos)) sugestoes.set(textos, sugerir(t))
    const { categoriaId, palpite } = sugestoes.get(textos)!
    let incluir = !t.ignorarPadrao
    let aviso = t.ignorarPadrao ? `Ignorado por padrão: ${t.ignorarPadrao}` : undefined
    const parcelaCerta = ehParcelaCerta(t)
    let acao: Acao = parcelaCerta ? 'parcelado' : 'avulso'

    const importado = importados.get(t)
    if (importado) { incluir = false; aviso = avisoDeRepetido('Já importado antes', t, importado.lancamento.valor, importado.leitura) }

    const mes = t.data.slice(0, 7)
    const parecidas = candidatas.get(t) ?? []
    const recJa = comNomeProprio(t) ?? genericas.get(t)
    if (incluir && recJa) { incluir = false; aviso = avisoDeRepetido(`Já cadastrada como recorrente (“${recJa.descricao}”)`, t, recJa.valor, t.outrasLeituras?.find((o) => o.valor === recJa.valor)) }

    let sugestaoAssinatura = false
    if (t.tipo === 'despesa' && !parcelaCerta && !parecidas.length) {
      const conhecida = ehAssinaturaConhecida(t.descBase)
      const iguais = [...noArquivo.get(n)!, ...(jaSalvos.get(n) ?? []).filter((l) => !marcasDoArquivo.has(l.importHash))].filter((o) => parecido(o.valor, t.valor))
      const repeteTodoMes = iguais.some((o) => o.mes !== mes) && cobraUmaVezPorMes(iguais.map((o) => o.data))
      sugestaoAssinatura = conhecida || (!nomeGenerico(t.descBase) && repeteTodoMes)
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
    if (incluir && parecidas.length) aviso = `Parecida com a recorrente “${parecidas[0].descricao}”, que já tem uma compra neste mês. Confira.`
    if (incluir && t.parcelaDuvidosa) aviso = `“${t.parcelaDuvidosa}” parece a data da compra, e não uma parcela. Se for parcelada, mude o tipo.`

    return { id: uid(), t, incluir, acao, categoriaId, categoriaSugerida: categoriaId, aviso, sugestaoAssinatura, palpite }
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

  const assinaturas = new Map<string, LinhaRevisao[]>()
  for (const l of sel) {
    if (l.acao !== 'assinatura') continue
    const nome = normalizar(l.t.descBase)
    assinaturas.set(nome, [...(assinaturas.get(nome) ?? []), l])
  }
  const extras = new Set<LinhaRevisao>()
  for (const linhasDaLoja of assinaturas.values()) {
    const { inicio, tipica, extras: sobras } = separarCobrancas(linhasDaLoja, (l) => mesCobranca(l.t), (l) => l.t.valor)
    for (const l of sobras) extras.add(l)
    const { t, categoriaId } = tipica
    if (!cat(categoriaId)) mesesSemCategoria.push(inicio)
    recorrentes.push({ id: uid(), tipo: 'assinatura', descricao: t.descBase, valor: t.valor, frequencia: 'mensal', dia: faturaDoCartao ? venc : Number(t.data.slice(8, 10)), inicio, categoriaId: cat(categoriaId), contaId, pagos: {} })
  }

  for (const l of sel) {
    if (l.acao === 'assinatura' && !extras.has(l)) continue
    const t = l.t
    const anotarSemCategoria = () => { if (!cat(l.categoriaId)) mesesSemCategoria.push(mesCobranca(t)) }
    if (l.acao === 'parcelado' && t.parcela) {
      const primeiroMes = addMes(mesCobranca(t), -(t.parcela.n - 1))
      const importKey = chaveDaCompra(t.descBase, t.valor, t.parcela.total, primeiroMes)
      if (chavesParc.has(importKey)) continue
      chavesParc.add(importKey)
      anotarSemCategoria()
      parcelados.push({ id: uid(), descricao: t.descBase, valorParcela: t.valor, parcelas: t.parcela.total, primeiroMes, categoriaId: cat(l.categoriaId), contaId, pagos: {}, importKey })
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
