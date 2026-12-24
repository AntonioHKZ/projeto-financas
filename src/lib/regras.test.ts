import { describe, expect, it } from 'vitest'
import { ehDiaUtil, enesimoDiaUtil, pascoa } from './diasUteis'
import { dataDoRecorrente, dividirTotal, gerarMes, recorrenteAtivo, recorrenteEncerrado, totalDaCompra } from './mes'
import { filtrarPorVisao, opcoesDeVisao, OUTRAS, TODOS, visaoValida } from './visao'
import type { Dados, Recorrente } from './types'

describe('dias úteis', () => {
  it('calcula a Páscoa', () => {
    expect(pascoa(2026).toDateString()).toBe(new Date(2026, 3, 5).toDateString())
    expect(pascoa(2025).toDateString()).toBe(new Date(2025, 3, 20).toDateString())
  })
  it('pula domingos e feriados (Finados, Sexta-feira Santa)', () => {
    expect(ehDiaUtil(2026, 11, 1)).toBe(false)
    expect(ehDiaUtil(2026, 11, 2)).toBe(false)
    expect(ehDiaUtil(2026, 4, 3)).toBe(false)
    expect(ehDiaUtil(2026, 11, 3)).toBe(true)
  })
  it('5º dia útil: sábado conta (CLT) ou não', () => {
    expect(enesimoDiaUtil('2026-11', 5, true)).toBe('2026-11-07')
    expect(enesimoDiaUtil('2026-11', 5, false)).toBe('2026-11-09')
    expect(enesimoDiaUtil('2027-01', 5, true)).toBe('2027-01-07')
    expect(enesimoDiaUtil('2027-01', 5, false)).toBe('2027-01-08')
  })
  it('recorrente usa dia útil ou dia fixo', () => {
    const r: Recorrente = { id: '1', tipo: 'receita', descricao: 'Salário', valor: 100, frequencia: 'mensal', dia: 5, inicio: '2026-01', pagos: {} }
    expect(dataDoRecorrente(r, '2026-11')).toBe('2026-11-05')
    expect(dataDoRecorrente({ ...r, diaUtil: true }, '2026-11')).toBe('2026-11-07')
    expect(dataDoRecorrente({ ...r, diaUtil: true, sabadoUtil: false }, '2026-11')).toBe('2026-11-09')
  })
})

describe('cancelar recorrente', () => {
  const r: Recorrente = { id: '1', tipo: 'assinatura', descricao: 'Netflix', valor: 4490, frequencia: 'mensal', dia: 8, inicio: '2026-01', pagos: {} }
  it('cancelada neste mês já aparece como encerrada, mas ainda cobra neste mês', () => {
    const cancelada = { ...r, fim: '2026-11' }
    expect(recorrenteEncerrado(cancelada, '2026-11')).toBe(true)
    expect(recorrenteAtivo(cancelada, '2026-11')).toBe(true)
    expect(recorrenteAtivo(cancelada, '2026-12')).toBe(false)
  })
  it('com fim no futuro continua ativa', () => {
    expect(recorrenteEncerrado({ ...r, fim: '2027-02' }, '2026-11')).toBe(false)
    expect(recorrenteEncerrado(r, '2026-11')).toBe(false)
  })
})

describe('visão por banco', () => {
  const dados: Dados = {
    categorias: [], regras: [],
    contas: [
      { id: 'nu', nome: 'Nubank Cartão', tipo: 'cartao', cor: '#820ad1' },
      { id: 'in', nome: 'Cartão laranja', banco: 'Inter', tipo: 'cartao', cor: '#ff7a00' },
      { id: 'din', nome: 'Dinheiro', tipo: 'dinheiro', cor: '#16a34a' },
    ],
    lancamentos: [
      { id: 'a', tipo: 'despesa', descricao: 'x', valor: 100, data: '2026-11-01', contaId: 'nu' },
      { id: 'b', tipo: 'despesa', descricao: 'y', valor: 200, data: '2026-11-01', contaId: 'in' },
      { id: 'c', tipo: 'despesa', descricao: 'z', valor: 300, data: '2026-11-01', contaId: 'din' },
    ],
    parcelados: [{ id: 'p', descricao: 'TV', valorParcela: 1000, parcelas: 3, primeiroMes: '2026-11', pagos: {}, contaId: 'in' }],
    recorrentes: [],
  }
  it('lista os bancos das contas + "Outras contas"', () => {
    expect(opcoesDeVisao(dados).map((o) => o.nome)).toEqual(['Inter', 'Nubank', 'Outras contas'])
  })
  it('filtra contas e itens do banco escolhido', () => {
    const inter = filtrarPorVisao(dados, 'Inter')
    expect(inter.contas.map((c) => c.id)).toEqual(['in'])
    expect(inter.lancamentos.map((l) => l.id)).toEqual(['b'])
    expect(inter.parcelados).toHaveLength(1)
    expect(filtrarPorVisao(dados, 'nubank').lancamentos.map((l) => l.id)).toEqual(['a'])
    expect(filtrarPorVisao(dados, OUTRAS).lancamentos.map((l) => l.id)).toEqual(['c'])
    expect(filtrarPorVisao(dados, TODOS).lancamentos).toHaveLength(3)
  })

  const comBanco = { ...dados, contas: dados.contas.filter((c) => c.id !== 'din'), lancamentos: dados.lancamentos.filter((l) => l.contaId !== 'din') }
  const recorrente: Recorrente = { id: 'r', tipo: 'fixa', descricao: 'Luz', valor: 500, frequencia: 'mensal', dia: 5, inicio: '2026-01', pagos: {} }
  const semConta: Dados = {
    ...comBanco,
    lancamentos: [...comBanco.lancamentos, { id: 'd', tipo: 'despesa', descricao: 'sem conta', valor: 400, data: '2026-11-01' }],
    parcelados: [...comBanco.parcelados, { ...dados.parcelados[0], id: 'q', contaId: 'excluida' }],
    recorrentes: [recorrente, { ...recorrente, id: 's', contaId: 'nu' }],
  }
  it('itens sem conta ou de conta excluída ficam em "Outras contas"', () => {
    const outras = filtrarPorVisao(semConta, OUTRAS)
    expect([outras.lancamentos, outras.parcelados, outras.recorrentes].map((itens) => itens.map((i) => i.id))).toEqual([['d'], ['q'], ['r']])
    expect(outras.contas).toEqual([])
  })
  it('"Outras contas" aparece se houver um item assim de qualquer tipo, mesmo que todas as contas tenham banco', () => {
    const nomes = (d: Dados) => opcoesDeVisao(d).map((o) => o.nome)
    expect(nomes(comBanco)).toEqual(['Inter', 'Nubank'])
    for (const tipo of ['lancamentos', 'parcelados', 'recorrentes'] as const)
      expect(nomes({ ...comBanco, [tipo]: semConta[tipo] }), tipo).toEqual(['Inter', 'Nubank', 'Outras contas'])
  })
  it('a soma das visões é igual a "Todos os bancos"', () => {
    for (const d of [dados, comBanco, semConta]) {
      const visoes = opcoesDeVisao(d).map((o) => gerarMes('2026-11', filtrarPorVisao(d, o.id)))
      const total = (itens: { valor: number }[]) => itens.reduce((s, i) => s + i.valor, 0)
      expect(total(visoes.flat())).toBe(total(gerarMes('2026-11', d)))
      expect(visoes.flat()).toHaveLength(gerarMes('2026-11', d).length)
    }
  })
  it('a visão salva volta para todos quando a opção deixa de existir', () => {
    expect(visaoValida(OUTRAS, opcoesDeVisao(semConta))).toBe(OUTRAS)
    expect(visaoValida(OUTRAS, opcoesDeVisao(comBanco))).toBe(TODOS)
    expect(visaoValida(TODOS, opcoesDeVisao(comBanco))).toBe(TODOS)
  })
})

describe('compra parcelada pelo valor total', () => {
  it('a soma das parcelas é sempre o total, com a sobra na primeira', () => {
    expect(dividirTotal(10000, 3)).toEqual({ valorParcela: 3333, valorPrimeira: 3334 })
    expect(dividirTotal(10000, 6)).toEqual({ valorParcela: 1666, valorPrimeira: 1670 })
    expect(dividirTotal(10000, 4)).toEqual({ valorParcela: 2500, valorPrimeira: undefined })
    for (const total of [1, 99, 10000, 123457])
      for (let parcelas = 1; parcelas <= 24; parcelas++) expect(totalDaCompra({ ...dividirTotal(total, parcelas), parcelas })).toBe(total)
  })
  it('o mês da primeira parcela usa o valor dela e os outros não', () => {
    const compra = { id: 'p', descricao: 'TV', ...dividirTotal(10000, 3), parcelas: 3, primeiroMes: '2026-11', pagos: {} }
    const valores = ['2026-11', '2026-12', '2027-01', '2027-02'].map((m) => gerarMes(m, { lancamentos: [], recorrentes: [], contas: [], parcelados: [compra] }).map((i) => i.valor))
    expect(valores).toEqual([[3334], [3333], [3333], []])
  })
})
