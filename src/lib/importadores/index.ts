import { normalizar } from '../format'
import type { ColunasLembradas, Leitura, ResultadoParse } from './tipos'
import { bancoPeloNome, bancosCitados, detectarSeparador, lerCSV } from './util'
import { ehOFX, parseOFX } from './ofx'
import { ehExtratoNubank, ehFaturaNubank, parseExtratoNubank, parseFaturaNubank } from './nubank'
import { comMarcasDoMapeamento, LINHAS_ATE_O_CABECALHO, sugerirMapeamento } from './csvGenerico'
import { reconhecerColunas } from './colunasLembradas'

export * from './tipos'
export { decodificar } from './util'
export { parseComMapeamento } from './csvGenerico'
export { gravarColunasLembradas, lembrarColunas, lerColunasLembradas } from './colunasLembradas'

const FORMATOS_CSV: { reconhece: (cab: string[]) => boolean; ler: (linhas: string[][], nome?: string) => ResultadoParse }[] = [
  { reconhece: ehFaturaNubank, ler: parseFaturaNubank },
  { reconhece: ehExtratoNubank, ler: (l) => parseExtratoNubank(l) },
]

function lerFormatoConhecido(linhas: string[][], nomeArquivo?: string): ResultadoParse | undefined {
  for (let i = 0; i < Math.min(LINHAS_ATE_O_CABECALHO, linhas.length); i++) {
    const cab = linhas[i].map((c) => normalizar(c))
    const formato = FORMATOS_CSV.find((f) => f.reconhece(cab))
    if (!formato) continue
    const resultado = formato.ler(linhas.slice(i), nomeArquivo)
    if (i === 0) return resultado
    const citados = [nomeArquivo, linhas.slice(0, i).flat().join(' ')].flatMap(bancosCitados)
    const doBanco = citados.length > 0 && citados.every((banco) => banco === resultado.banco)
    const completo = resultado.transacoes.length > 0 && resultado.transacoes.every((t) => t.descricao)
    return doBanco && completo ? comMarcasDoMapeamento(resultado, linhas, nomeArquivo) : undefined
  }
  return undefined
}

export function lerArquivo(texto: string, nomeArquivo?: string, lembradas: ColunasLembradas[] = []): Leitura {
  if (ehOFX(texto)) return { tipo: 'pronto', resultado: parseOFX(texto, nomeArquivo) }
  const linhas = lerCSV(texto)
  if (linhas.length < 2) throw new Error('Arquivo vazio ou sem transações.')
  const conhecido = lerFormatoConhecido(linhas, nomeArquivo)
  if (conhecido) return { tipo: 'pronto', resultado: conhecido }
  const arquivo = { linhas, separador: detectarSeparador(texto), nomeArquivo }
  const achado = reconhecerColunas(arquivo, lembradas)
  if (achado) return { tipo: 'mapear', ...arquivo, sugestao: achado.mapeamento, banco: achado.banco, lembrada: achado.lembrada, reconhecido: achado.resultado }
  const sugestao = sugerirMapeamento(linhas, nomeArquivo)
  if (sugestao.colData < 0 || sugestao.colDesc < 0) throw new Error('Não encontrei colunas de data e descrição. Confira se o arquivo é um CSV de extrato ou fatura (planilhas .xlsx precisam ser salvas como CSV).')
  return { tipo: 'mapear', ...arquivo, sugestao, banco: bancoPeloNome(nomeArquivo) }
}
