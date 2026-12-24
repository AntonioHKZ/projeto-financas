export type FonteImport = 'cartao' | 'conta'

export interface OutraLeitura {
  hash: string
  descBase: string
  valor: number
  parcela?: { n: number; total: number }
}

export interface TransacaoBruta {
  fonte: FonteImport
  data: string
  descricao: string
  descBase: string
  valor: number
  tipo: 'despesa' | 'receita'
  hash: string
  parcela?: { n: number; total: number }
  ignorarPadrao?: string
  categoriaBanco?: string
  outrasLeituras?: OutraLeitura[]
  mesCobranca?: string
}

export interface ResultadoParse {
  formato: string
  banco?: string
  fonte: FonteImport
  transacoes: TransacaoBruta[]
  mesFatura?: string
}

export interface Mapeamento {
  linhaCabecalho: number
  colData: number
  colDesc: number
  colHistorico: number
  colValor: number
  colCredito: number
  colDebito: number
  colCategoria: number
  fonte: FonteImport
  inverter: boolean
}

export type Leitura =
  | { tipo: 'pronto'; resultado: ResultadoParse }
  | { tipo: 'mapear'; linhas: string[][]; sugestao: Mapeamento; banco?: string; nomeArquivo?: string }
