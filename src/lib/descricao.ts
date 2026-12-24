import { normalizar } from './format'

const FRASE_DO_BANCO = /^compra(?: (?:no|com|de|em|cartao|debito|credito|mastercard|visa|elo|maestro|nacional|internacional|a vista|aprovada))+\s*[-:]?\s+/
const INTERMEDIADOR = /^(?:mercado ?pago|mp|pag|pagseguro|pagbank|ebn|ebanx|dl|paypal|sumup|stone|ton|izettle|cielo|getnet|picpay|asaas|infinitepay)\s*\*\s*(?=\S{2})/
const IFOOD = /^(?:ifd|ifood)\s*\*\s*(?=\S{2})/

export const CIDADES = [
  'sao paulo', 'rio de janeiro', 'belo horizonte', 'brasilia', 'salvador', 'fortaleza', 'curitiba', 'recife', 'porto alegre', 'manaus', 'belem',
  'goiania', 'guarulhos', 'campinas', 'sao luis', 'maceio', 'natal', 'teresina', 'campo grande', 'joao pessoa', 'aracaju', 'cuiaba', 'florianopolis',
  'vitoria', 'porto velho', 'macapa', 'rio branco', 'boa vista', 'palmas', 'osasco', 'barueri', 'santo andre', 'sao bernardo do campo',
  'sao bernardo', 'sao caetano do sul', 'diadema', 'maua', 'santos', 'sao vicente', 'praia grande', 'sorocaba', 'jundiai', 'ribeirao preto',
  'sao jose dos campos', 'sao jose do rio preto', 'piracicaba', 'bauru', 'niteroi', 'sao goncalo', 'duque de caxias', 'nova iguacu', 'petropolis',
  'uberlandia', 'contagem', 'betim', 'juiz de fora', 'londrina', 'maringa', 'ponta grossa', 'cascavel', 'joinville', 'blumenau', 'caxias do sul',
  'canoas', 'pelotas', 'vila velha', 'serra', 'feira de santana', 'jaboatao dos guararapes', 'olinda', 'aparecida de goiania', 'anapolis',
]
const UF = '(?:ac|al|ap|am|ba|ce|df|es|go|ma|mt|ms|mg|pa|pb|pr|pe|pi|rj|rn|rs|ro|rr|sc|sp|se|to)'
const SEPARADOR = '[\\s,/-]+'
const LOCAL_NO_FIM = new RegExp(`${SEPARADOR}(?:(?:${CIDADES.join('|')})${SEPARADOR}(?:${UF}(?:${SEPARADOR}bra?)?|bra?)|${UF}${SEPARADOR}bra?)$`)
const NOME_INCOMPLETO = / (?:de|da|do|das|dos|e)$/

const semNumeros = (texto: string) => texto.replace(/\d+/g, ' ').replace(/\s+/g, ' ').trim()

export function textoSemNumeros(descricao: string): string {
  return semNumeros(normalizar(descricao))
}

export function semIntermediador(descricao: string): string {
  return normalizar(descricao).replace(FRASE_DO_BANCO, '').replace(INTERMEDIADOR, '')
}

function limparDescricao(descricao: string): string {
  const loja = semNumeros(semIntermediador(descricao).replace(IFOOD, '')).replace(/^[\s*#_|/.,-]+|[\s*#_|/.,-]+$/g, '')
  const semLocal = loja.replace(LOCAL_NO_FIM, '')
  return semLocal.includes(' ') && !NOME_INCOMPLETO.test(semLocal) ? semLocal : loja
}

export function chaveDaLoja(descricao: string): string {
  const limpa = limparDescricao(descricao)
  if (limpa.includes(' ')) return limpa
  const texto = textoSemNumeros(descricao)
  return texto.length >= 3 ? texto : normalizar(descricao)
}
