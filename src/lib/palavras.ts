import { CIDADES } from './descricao'
import { normalizar } from './format'

const palavras = (texto: string) => new Set(texto.trim().split(/\s+/))

const LIGACAO = palavras('a as o os e de da do das dos em no na nos nas com para por via ao')
export const OPERACAO = new RegExp(`^(${[
  'pix', 'ted', 'doc', 'tev', 'tef', 'transf.*', 'pag(o|a|to|tos|amentos?)?', 'pgtos?', 'quitac.*', 'liquida(cao|coes|d[oa]s?)', 'baixas?', 'compras?', 'vendas?',
  'cart(ao|oes)', 'tar', 'tarifas?', 'taxas?', 'juros?', 'mora', 'multas?', 'iof', 'encargos?', 'anuidades?', 'cred', 'creditos?', 'creditad[oa]s?',
  'deb', 'debitos?', 'debitad[oa]s?', 'ajustes?', 'acertos?', 'rend', 'rendimentos?', 'saques?', 'retiradas?', 'dep', 'depositos?', 'depositad[oa]s?',
  'boletos?', 'titulos?', 'cobrancas?', 'convenios?', 'sispag', 'envios?', 'enviad[oa]s?', 'recebid[oa]s?', 'recebimentos?', 'estornos?', 'estornad[oa]s?',
  'reembolsos?', 'devoluc.*', 'devolvid[oa]s?', 'resgates?', 'aplic', 'aplicac.*', 'investimentos?', 'poupancas?', 'emprestimos?', 'financiamentos?',
  'parcelas?', 'parcelamentos?', 'parcelad[oa]s?', 'faturas?', 'saldos?', 'contas?', 'lancamentos?', 'operac.*', 'movimentac.*', 'recargas?', 'cashback', 'nupay', 'qr',
  'automatic[oa]s?', 'eletronic[oa]s?', '(efetu|efetiv|realiz|aprov|autoriz|process|agend|program|confirm)ad[oa]s?', 'despesas?', 'receitas?',
].join('|')})$`)
export const TIPO_DE_LUGAR = palavras(`
  loja lojas mercado mercados supermercado supermercados hipermercado minimercado mini mercearia atacadista atacarejo atacado hortifruti sacolao quitanda
  acougue peixaria feira restaurante restaurantes lanchonete lanches lanche padaria panificadora panificador panificacao pao confeitaria doceria pastelaria churrascaria hamburgueria
  pizzaria pizza burger cafe cafeteria sorveteria sorvete acai sushi temaki marmitaria marmita espetinho cantina bistro galeto grill bar boteco pub balada
  posto auto autoposto combustivel combustiveis gasolina etanol estacionamento pedagio metro onibus taxi oficina borracharia pecas autopecas lava jato rapido
  ipva iptu licenciamento farmacia farmacias drogaria drogarias hospital clinica laboratorio dentista odonto odontologia psicologo psicologa medico medica
  fisioterapia otica oticas academia crossfit pilates barbearia salao cabeleireiro papelaria livraria cinema ingresso teatro museu show boliche karaoke
  hotel pousada hostel viagem curso cursos escola escolar colegio faculdade universidade mensalidade aluguel condominio imobiliaria seguro outros diversos servico servicos energia eletrica luz
  agua gas internet telefone celular casa diarista faxina lavanderia residencial salario proventos remuneracao adiantamento folha decimo terceiro presente`)
export const NOME_DE_PESSOA = palavras(`
  adriana adriano alessandra alessandro alex alexandre alice aline amanda ana anderson andre andrea andreia angela antonia antonio arthur artur augusto
  beatriz bernardo bianca bruna bruno caio camila carla carlos carolina cecilia celia cesar claudia claudio cristiane cristina daniel daniela danilo davi
  debora denise diego diogo douglas edson eduarda eduardo elaine eliane elisangela emanuel enzo erica erika fabiana fabiano fabio felipe fernanda fernando
  flavia flavio francisca francisco gabriel gabriela geraldo giovana giovanna guilherme gustavo heitor helena henrique hugo igor isabel isabela isabella
  ivan jaqueline jessica joana joao joaquim jorge jose josefa juliana juliano julia julio karina kelly larissa laura leandro leonardo leticia lorena luan
  lucas lucia luciana luciano luis luiz luiza manuela marcela marcelo marcia marcio marcos maria mariana marina mario marta mateus matheus mauricio mauro
  mayara miguel milena monica natalia nathalia nicolas otavio paula paulo pedro priscila rafael rafaela raimundo raquel raul regina renan renata renato
  ricardo roberta roberto rodrigo rogerio rosa rosana samuel sandra sebastiao sergio silvia simone sonia sophia sofia tatiana tatiane thais thiago tiago
  valeria vanessa vera vicente victor vitor vinicius vitoria viviane wagner wellington wesley william yasmin`)

export const palavrasDaChave = (chave: string) => chave.split(/[^a-z&]+/).filter((p) => p.length > 1 && !LIGACAO.has(p))

export function pareceFraseDoBanco(chave: string): boolean {
  return palavrasDaChave(chave).some((p) => OPERACAO.test(p))
}

export function nomeGenerico(descricao: string): boolean {
  const partes = palavrasDaChave(normalizar(descricao))
  return partes.length > 0 && partes.every((p) => p === 'vista' || OPERACAO.test(p))
}

export const SEM_SIGNIFICADO = palavras(`${CIDADES.join(' ')}
  silva santos oliveira souza sousa lima pereira ferreira costa rodrigues almeida nascimento alves araujo ribeiro carvalho gomes martins rocha dias barbosa
  moreira nunes marques machado mendes freitas cardoso ramos goncalves teixeira santana borges moura campos batista vieira monteiro lopes fernandes correia
  correa melo castro cavalcanti cunha pinto reis miranda andrade barros pires moraes morais azevedo coelho duarte fonseca nogueira macedo filho junior neto irmaos
  real central express prime popular nacional internacional gourmet delivery premium plus top super mega max mini ponto espaco casas club clube
  app digital digitais pay point world house king master gold vip ideal unica unico primeira universal global moderna moderno
  paulista carioca mineira mineiro baiana baiano gaucha gaucho americana americano estrela sol lua flor vila parque praca jardim alto

  loja lojas casa comercio comercial empresa grupo ltda eireli mei epp cia brasil bra com net www online shop store center centro shopping filial matriz
  outros diversos servico servicos produtos novo nova novos bom boa sao santo santa dom dona sul norte leste oeste rio cidade bairro avenida rua`)
