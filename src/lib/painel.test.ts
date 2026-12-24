import { describe, expect, it } from 'vitest'
import { montarPainel, proximoAlivio } from './painel'
import type { Dados, Lancamento, Parcelado } from './types'

const HOJE = '2026-12'
let n = 0
const lanc = (data: string, valor: number, extra: Partial<Lancamento> = {}): Lancamento =>
  ({ id: String(n++), tipo: 'despesa', descricao: 'x', valor, data, pago: false, ...extra })
const receita = (data: string, valor: number) => lanc(data, valor, { tipo: 'receita', pago: true })
const parcelado = (descricao: string, valorParcela: number, primeiroMes: string, parcelas: number): Parcelado =>
  ({ id: descricao, descricao, valorParcela, primeiroMes, parcelas, pagos: {} })
const dados = (d: Partial<Dados>): Dados => ({ categorias: [], contas: [], lancamentos: [], parcelados: [], recorrentes: [], regras: [], ...d })
const painel = (lancamentos: Lancamento[], mes = HOJE) => montarPainel(mes, dados({ lancamentos }), HOJE)

describe('painel do mês', () => {
  it('divide a receita em pago, a pagar e sobra', () => {
    const p = painel([receita('2026-12-05', 1000), lanc('2026-12-06', 300, { pago: true }), lanc('2026-12-07', 200)])
    expect(p).toMatchObject({ situacao: 'sobra', saldo: 500, contasAPagar: 1, passado: false })
    expect(p.barra).toEqual([{ tipo: 'pago', valor: 300 }, { tipo: 'aPagar', valor: 200 }, { tipo: 'sobra', valor: 500 }])
    expect(p.barra.reduce((s, b) => s + b.valor, 0)).toBe(p.receitas)
  })

  it('separa o que passa da receita quando o mês fecha no vermelho', () => {
    const p = painel([receita('2026-12-05', 1000), lanc('2026-12-06', 900, { pago: true }), lanc('2026-12-07', 600)])
    expect(p).toMatchObject({ situacao: 'falta', saldo: -500, pago: 900, aPagar: 600 })
    expect(p.barra).toEqual([{ tipo: 'receita', valor: 1000 }, { tipo: 'excesso', valor: 500 }])
  })

  it('reconhece mês sem receita, zerado, vazio e passado', () => {
    expect(painel([lanc('2026-12-06', 900)])).toMatchObject({ situacao: 'semReceita', barra: [{ tipo: 'aPagar', valor: 900 }] })
    expect(painel([receita('2026-12-05', 900), lanc('2026-12-06', 900)]).situacao).toBe('zerado')
    expect(painel([])).toMatchObject({ situacao: 'vazio', barra: [] })
    expect(painel([lanc('2026-11-06', 900, { pago: true })], '2026-11').passado).toBe(true)
  })

  it('completa a lista com as contas do mês seguinte, até 8', () => {
    const p = painel([...Array.from({ length: 5 }, () => lanc('2026-12-10', 10)), ...Array.from({ length: 9 }, () => lanc('2027-01-10', 10))])
    expect([p.contas.length, p.contasDoProximoMes.length]).toEqual([5, 3])
  })

  it('ordena categorias, junta as desconhecidas e avisa sobre o limite', () => {
    const categorias = [['a', 100], ['b', 100], ['c', 100], ['d', undefined]].map(([id, limite]) => ({ id: id as string, nome: id as string, emoji: '•', cor: '#000000', limite: limite as number | undefined }))
    const p = montarPainel(HOJE, dados({ categorias, lancamentos: [lanc('2026-12-01', 90, { categoriaId: 'a' }), lanc('2026-12-01', 101, { categoriaId: 'b' }), lanc('2026-12-01', 300, { categoriaId: 'apagada' }), lanc('2026-12-01', 5)] }), HOJE)
    expect(p.categorias.map((c) => [c.id, c.valor, c.estado])).toEqual([['', 305, 'normal'], ['b', 101, 'passou'], ['a', 90, 'perto'], ['c', 0, 'normal']])
  })

  it('projeta 12 meses e encontra as próximas parcelas que acabam', () => {
    const parcelados = [parcelado('Tênis', 100, '2026-11', 3), parcelado('Geladeira', 200, '2026-08', 6), parcelado('Notebook', 400, '2026-09', 10), parcelado('Antiga', 50, '2026-01', 11)]
    expect(proximoAlivio(HOJE, parcelados)).toEqual({ mes: '2027-02', valor: 300, nomes: ['Tênis', 'Geladeira'] })
    expect(proximoAlivio(HOJE, [])).toBeUndefined()
    expect(proximoAlivio(HOJE, parcelados.map((p) => ({ ...p, parcelas: 1 })))).toBeUndefined()
    const { projecao } = montarPainel(HOJE, dados({ parcelados }), HOJE)
    expect(projecao).toHaveLength(12)
    expect(projecao.map((m) => m.total).slice(0, 3)).toEqual([700, 700, 400])
  })
})
