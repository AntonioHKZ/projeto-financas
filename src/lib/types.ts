import type { Centavos } from './format'

export type Mes = string

export interface Categoria {
  id: string
  nome: string
  emoji: string
  cor: string
  limite?: Centavos
  origens?: string[]
}

export type TipoConta = 'cartao' | 'conta' | 'dinheiro'

export interface Conta {
  id: string
  nome: string
  tipo: TipoConta
  cor: string
  diaVencimento?: number
  banco?: string
}

export type TipoLancamento = 'despesa' | 'receita'

export interface Lancamento {
  id: string
  tipo: TipoLancamento
  descricao: string
  valor: Centavos
  data: string
  dataOriginal?: string
  categoriaId?: string
  contaId?: string
  pago?: boolean
  importHash?: string
}

export interface Parcelado {
  id: string
  descricao: string
  valorParcela: Centavos
  valorPrimeira?: Centavos
  parcelas: number
  primeiroMes: Mes
  categoriaId?: string
  contaId?: string
  pagos: Record<Mes, boolean>
  importKey?: string
}

export type TipoRecorrente = 'assinatura' | 'fixa' | 'receita'

export interface PrecoAntigo { ate: Mes; valor: Centavos }

export interface Recorrente {
  id: string
  tipo: TipoRecorrente
  descricao: string
  valor: Centavos
  frequencia: 'mensal' | 'anual'
  dia: number
  diaUtil?: boolean
  sabadoUtil?: boolean
  inicio: Mes
  fim?: Mes
  precosAntigos?: PrecoAntigo[]
  cobrancas?: Record<Mes, string>
  nomeNoBanco?: string
  categoriaId?: string
  contaId?: string
  pagos: Record<Mes, boolean>
}

export interface Regra {
  id: string
  contem: string
  categoriaId: string
}

export type OrigemDaMemoria = 'voce' | 'app' | 'palpite'

export interface LojaLembrada {
  loja: string
  categoriaId: string
  origem: OrigemDaMemoria
  vezes: number
  ultima: string
  palpitada?: string
}

export type Origem = 'avulso' | 'parcela' | 'recorrente'
export type Grupo = 'parcelas' | 'fixas' | 'avulsos'

export interface ItemMes {
  key: string
  origem: Origem
  refId: string
  tipo: TipoLancamento
  descricao: string
  valor: Centavos
  data: string
  dataOriginal?: string
  categoriaId?: string
  contaId?: string
  pago: boolean
  grupo: Grupo
  parcelaInfo?: string
  recorrenteTipo?: TipoRecorrente
  previsao?: string
}

export interface Dados {
  categorias: Categoria[]
  contas: Conta[]
  lancamentos: Lancamento[]
  parcelados: Parcelado[]
  recorrentes: Recorrente[]
  regras: Regra[]
  memoria?: LojaLembrada[]
}
