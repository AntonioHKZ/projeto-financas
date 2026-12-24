import { createContext, useContext } from 'react'
import type { Lancamento, Mes, Parcelado, Recorrente } from '../lib/types'
import type { OpcaoVisao } from '../lib/visao'

export const SEM_CATEGORIA = '__sem'

export type Pagina = 'painel' | 'relatorio' | 'extrato' | 'parcelados' | 'assinaturas' | 'importar' | 'configuracoes'

export interface FiltrosExtrato {
  categoriaId?: string
  contaId?: string
  status?: 'pago' | 'pendente'
}

export type Edicao =
  | { tipo: 'lancamento'; item?: Lancamento }
  | { tipo: 'parcelado'; item?: Parcelado }
  | { tipo: 'recorrente'; item?: Recorrente; tipoRecorrente?: Recorrente['tipo'] }

export interface Ctx {
  mes: Mes
  setMes: (m: Mes) => void
  ir: (p: Pagina, filtros?: FiltrosExtrato) => void
  filtrosIniciais: FiltrosExtrato
  editar: (e: Edicao) => void
  novo: () => void
  visao: string
  setVisao: (v: string) => void
  opcoesVisao: OpcaoVisao[]
}

export const AppCtx = createContext<Ctx>(null as any)
export const useApp = () => useContext(AppCtx)
