import { addMes } from './format'
import { gerarMes, resumo } from './mes'
import type { Categoria, Dados, ItemMes, Mes } from './types'

const MAIORES = 5
const MUDANCAS = 3

export interface LinhaRelatorio { id: string; nome: string; valor: number }
export interface MudancaRelatorio extends LinhaRelatorio { antes: number; diferenca: number }

export interface Relatorio {
  vazio: boolean
  receitas: number
  despesas: number
  saldo: number
  aPagar: number
  contasAPagar: number
  maiores: LinhaRelatorio[]
  demais?: { categorias: number; valor: number }
  anterior?: { mes: Mes; despesas: number; diferenca: number; mudancas: MudancaRelatorio[] }
}

function gastosPorCategoria(itens: ItemMes[], categorias: Categoria[]): Map<string, LinhaRelatorio> {
  const gastos = new Map<string, LinhaRelatorio>()
  for (const i of itens) {
    if (i.tipo !== 'despesa') continue
    const c = categorias.find((c) => c.id === i.categoriaId)
    const id = c?.id ?? ''
    const linha = gastos.get(id) ?? { id, nome: c ? `${c.emoji} ${c.nome}` : 'Sem categoria', valor: 0 }
    gastos.set(id, { ...linha, valor: linha.valor + i.valor })
  }
  return gastos
}

export function montarRelatorio(mes: Mes, dados: Dados): Relatorio {
  const itens = gerarMes(mes, dados)
  const itensAntes = gerarMes(addMes(mes, -1), dados)
  const gastos = gastosPorCategoria(itens, dados.categorias)
  const antes = gastosPorCategoria(itensAntes, dados.categorias)
  const ordenados = [...gastos.values()].sort((a, b) => b.valor - a.valor)
  const resto = ordenados.slice(MAIORES)
  const total = resumo(itens)
  const totalAntes = resumo(itensAntes)

  const mudancas = [...new Set([...gastos.keys(), ...antes.keys()])]
    .map((id) => {
      const valor = gastos.get(id)?.valor ?? 0
      const valorAntes = antes.get(id)?.valor ?? 0
      return { id, nome: (gastos.get(id) ?? antes.get(id))!.nome, valor, antes: valorAntes, diferenca: valor - valorAntes }
    })
    .filter((m) => m.diferenca !== 0)
    .sort((a, b) => Math.abs(b.diferenca) - Math.abs(a.diferenca))
    .slice(0, MUDANCAS)

  return {
    vazio: itens.length === 0,
    ...total,
    contasAPagar: itens.filter((i) => i.tipo === 'despesa' && !i.pago).length,
    maiores: ordenados.slice(0, MAIORES),
    demais: resto.length ? { categorias: resto.length, valor: resto.reduce((s, l) => s + l.valor, 0) } : undefined,
    anterior: itensAntes.length ? { mes: addMes(mes, -1), despesas: totalAntes.despesas, diferenca: total.despesas - totalAntes.despesas, mudancas } : undefined,
  }
}
