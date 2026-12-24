import { categoriaPorPalavra, PALAVRAS } from './categorizacao'
import { db } from './db'
import { chaveDaLoja } from './descricao'
import { aprenderRegras, regraCombina } from './importacao'
import { extrairParcela } from './importadores/util'
import type { EntityTable } from 'dexie'
import type { Dados, Regra } from './types'

interface ItemComCategoria { id: string; descricao: string; categoriaId?: string }
type TabelaDeItens = 'lancamentos' | 'parcelados' | 'recorrentes'
type DadosDaEdicao = Pick<Dados, TabelaDeItens | 'categorias' | 'regras'>

const palavras = (texto: string) => new Set(texto.trim().split(/\s+/))

const LIGACAO = palavras('a as o os e de da do das dos em no na nos nas com para por via ao')
const OPERACAO = new RegExp(`^(${[
  'pix', 'ted', 'doc', 'tev', 'tef', 'transf.*', 'pag(o|a|to|tos|amentos?)?', 'pgtos?', 'quitac.*', 'liquida(cao|coes|d[oa]s?)', 'baixas?', 'compras?', 'vendas?',
  'cart(ao|oes)', 'tar', 'tarifas?', 'taxas?', 'juros?', 'mora', 'multas?', 'iof', 'encargos?', 'anuidades?', 'cred', 'creditos?', 'creditad[oa]s?',
  'deb', 'debitos?', 'debitad[oa]s?', 'ajustes?', 'acertos?', 'rend', 'rendimentos?', 'saques?', 'retiradas?', 'dep', 'depositos?', 'depositad[oa]s?',
  'boletos?', 'titulos?', 'cobrancas?', 'convenios?', 'sispag', 'envios?', 'enviad[oa]s?', 'recebid[oa]s?', 'recebimentos?', 'estornos?', 'estornad[oa]s?',
  'reembolsos?', 'devoluc.*', 'devolvid[oa]s?', 'resgates?', 'aplic', 'aplicac.*', 'investimentos?', 'poupancas?', 'emprestimos?', 'financiamentos?',
  'parcelas?', 'parcelamentos?', 'parcelad[oa]s?', 'faturas?', 'saldos?', 'contas?', 'lancamentos?', 'operac.*', 'movimentac.*', 'recargas?', 'cashback', 'nupay', 'qr',
  'automatic[oa]s?', 'eletronic[oa]s?', '(efetu|efetiv|realiz|aprov|autoriz|process|agend|program|confirm)ad[oa]s?', 'despesas?', 'receitas?',
].join('|')})$`)
const TIPO_DE_LUGAR = palavras(`
  loja lojas mercado mercados supermercado supermercados hipermercado minimercado mini mercearia atacadista atacarejo atacado hortifruti sacolao quitanda
  acougue peixaria feira restaurante restaurantes lanchonete lanches lanche padaria panificadora panificador panificacao pao confeitaria doceria pastelaria churrascaria hamburgueria
  pizzaria pizza burger cafe cafeteria sorveteria sorvete acai sushi temaki marmitaria marmita espetinho cantina bistro galeto grill bar boteco pub balada
  posto auto autoposto combustivel combustiveis gasolina etanol estacionamento pedagio metro onibus taxi oficina borracharia pecas autopecas lava jato rapido
  ipva iptu licenciamento farmacia farmacias drogaria drogarias hospital clinica laboratorio dentista odonto odontologia psicologo psicologa medico medica
  fisioterapia otica oticas academia crossfit pilates barbearia salao cabeleireiro papelaria livraria cinema ingresso teatro museu show boliche karaoke
  hotel pousada hostel viagem curso cursos escola escolar colegio faculdade universidade mensalidade aluguel condominio imobiliaria seguro outros diversos servico servicos energia eletrica luz
  agua gas internet telefone celular casa diarista faxina lavanderia residencial salario proventos remuneracao adiantamento folha decimo terceiro presente`)
const NOME_DE_PESSOA = palavras(`
  adriana adriano alessandra alessandro alex alexandre alice aline amanda ana anderson andre andrea andreia angela antonia antonio arthur artur augusto
  beatriz bernardo bianca bruna bruno caio camila carla carlos carolina cecilia celia cesar claudia claudio cristiane cristina daniel daniela danilo davi
  debora denise diego diogo douglas edson eduarda eduardo elaine eliane elisangela emanuel enzo erica erika fabiana fabiano fabio felipe fernanda fernando
  flavia flavio francisca francisco gabriel gabriela geraldo giovana giovanna guilherme gustavo heitor helena henrique hugo igor isabel isabela isabella
  ivan jaqueline jessica joana joao joaquim jorge jose josefa juliana juliano julia julio karina kelly larissa laura leandro leonardo leticia lorena luan
  lucas lucia luciana luciano luis luiz luiza manuela marcela marcelo marcia marcio marcos maria mariana marina mario marta mateus matheus mauricio mauro
  mayara miguel milena monica natalia nathalia nicolas otavio paula paulo pedro priscila rafael rafaela raimundo raquel raul regina renan renata renato
  ricardo roberta roberto rodrigo rogerio rosa rosana samuel sandra sebastiao sergio silvia simone sonia sophia sofia tatiana tatiane thais thiago tiago
  valeria vanessa vera vicente victor vitor vinicius vitoria viviane wagner wellington wesley william yasmin`)
const MINIMO_DE_LETRAS = 4

const palavrasDaChave = (chave: string) => chave.split(/[^a-z&]+/).filter((p) => p.length > 1 && !LIGACAO.has(p))

function soPalavrasGenericas(chave: string): boolean {
  return palavrasDaChave(chave).every((p) => OPERACAO.test(p) || TIPO_DE_LUGAR.has(p))
}

function pareceFraseDoBanco(chave: string): boolean {
  return palavrasDaChave(chave).some((p) => OPERACAO.test(p))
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
  return db.transaction('rw', [db.lancamentos, db.parcelados, db.recorrentes, db.categorias, db.regras], async () => {
    const anterior = await itens.get(item.id)
    await itens.put(item)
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
