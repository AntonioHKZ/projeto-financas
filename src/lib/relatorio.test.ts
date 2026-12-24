import { describe, expect, it } from 'vitest'
import { montarRelatorio } from './relatorio'
import type { Dados, Lancamento } from './types'

let n = 0
const lanc = (data: string, valor: number, categoriaId?: string, extra: Partial<Lancamento> = {}): Lancamento =>
  ({ id: String(n++), tipo: 'despesa', descricao: 'x', valor, data, categoriaId, pago: true, ...extra })
const dados = (lancamentos: Lancamento[]): Dados => ({
  categorias: ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => ({ id, nome: id.toUpperCase(), emoji: '•', cor: '#000000' })),
  contas: [], lancamentos, parcelados: [], recorrentes: [], regras: [],
})

describe('relatório do mês', () => {
  it('soma o que entrou, saiu, sobrou e falta pagar', () => {
    const r = montarRelatorio('2026-10', dados([
      lanc('2026-10-05', 500000, undefined, { tipo: 'receita' }), lanc('2026-10-06', 120000, 'a'),
      lanc('2026-10-07', 30000, 'b', { pago: false }), lanc('2026-11-01', 99, 'a'),
    ]))
    expect(r).toMatchObject({ vazio: false, receitas: 500000, despesas: 150000, saldo: 350000, aPagar: 30000, contasAPagar: 1 })
    expect(r.anterior).toBeUndefined()
  })

  it('mostra as 5 maiores categorias e junta as demais sem perder valor', () => {
    const r = montarRelatorio('2026-10', dados(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((c, i) => lanc('2026-10-01', (i + 1) * 100, c))))
    expect(r.maiores.map((m) => m.id)).toEqual(['g', 'f', 'e', 'd', 'c'])
    expect(r.demais).toEqual({ categorias: 2, valor: 300 })
    expect(r.maiores.reduce((s, m) => s + m.valor, 0) + r.demais!.valor).toBe(r.despesas)
  })

  it('compara com o mês anterior, inclusive na virada do ano e em categoria que sumiu', () => {
    const r = montarRelatorio('2027-01', dados([
      lanc('2026-12-10', 1000, 'a'), lanc('2026-12-11', 5000, 'b'), lanc('2026-12-12', 300, 'c'),
      lanc('2027-01-10', 1500, 'a'), lanc('2027-01-12', 300, 'c'), lanc('2027-01-13', 200, 'excluida'),
    ]))
    expect(r.anterior).toMatchObject({ mes: '2026-12', despesas: 6300, diferenca: -4300 })
    expect(r.anterior!.mudancas.map((m) => [m.nome, m.diferenca])).toEqual([['• B', -5000], ['• A', 500], ['Sem categoria', 200]])
  })

  it('avisa quando o mês está vazio', () => {
    expect(montarRelatorio('2026-10', dados([])).vazio).toBe(true)
  })
})
