import { addMes, diffMes, mesDe, type Centavos } from './format'
import { gerarMes, resumo, ultimoMes } from './mes'
import type { Dados, ItemMes, Mes, Parcelado } from './types'

const CONTAS_NA_LISTA = 8
const MESES_PROJETADOS = 12

type Situacao = 'vazio' | 'semReceita' | 'sobra' | 'falta' | 'zerado'
export type Segmento = 'pago' | 'aPagar' | 'sobra' | 'receita' | 'excesso'

export interface GastoCategoria {
  id: string
  nome: string
  valor: Centavos
  limite?: Centavos
  estado: 'normal' | 'perto' | 'passou'
}

export interface MesProjetado {
  mes: Mes
  parcelas: Centavos
  fixas: Centavos
  avulsos: Centavos
  total: Centavos
  receita: Centavos
}

interface Alivio { mes: Mes; valor: Centavos; nomes: string[] }

export interface Painel {
  situacao: Situacao
  passado: boolean
  receitas: Centavos
  despesas: Centavos
  saldo: Centavos
  aPagar: Centavos
  pago: Centavos
  barra: { tipo: Segmento; valor: Centavos }[]
  contasAPagar: number
  contas: ItemMes[]
  contasDoProximoMes: ItemMes[]
  categorias: GastoCategoria[]
  projecao: MesProjetado[]
  alivio?: Alivio
}

function situacaoDoMes(itens: ItemMes[], receitas: Centavos, saldo: Centavos): Situacao {
  if (!itens.length) return 'vazio'
  if (!receitas) return 'semReceita'
  if (saldo === 0) return 'zerado'
  return saldo > 0 ? 'sobra' : 'falta'
}

function gastosComLimite(itens: ItemMes[], categorias: Dados['categorias']): GastoCategoria[] {
  const gastos = new Map<string, Centavos>()
  for (const c of categorias) if (c.limite) gastos.set(c.id, 0)
  const conhecidas = new Set(categorias.map((c) => c.id))
  for (const i of itens) {
    if (i.tipo !== 'despesa') continue
    const id = i.categoriaId && conhecidas.has(i.categoriaId) ? i.categoriaId : ''
    gastos.set(id, (gastos.get(id) ?? 0) + i.valor)
  }
  return [...gastos].map(([id, valor]): GastoCategoria => {
    const c = categorias.find((c) => c.id === id)
    const limite = c?.limite || undefined
    const estado = !limite || valor <= limite * 0.8 ? 'normal' : valor > limite ? 'passou' : 'perto'
    return { id, nome: c ? `${c.emoji} ${c.nome}` : 'Sem categoria', valor, limite, estado }
  }).sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome))
}

function projetar(mes: Mes, dados: Dados): MesProjetado[] {
  return Array.from({ length: MESES_PROJETADOS }, (_, k) => {
    const m = { mes: addMes(mes, k), parcelas: 0, fixas: 0, avulsos: 0, total: 0, receita: 0 }
    for (const i of gerarMes(m.mes, dados)) {
      if (i.tipo === 'receita') m.receita += i.valor
      else { m[i.grupo] += i.valor; m.total += i.valor }
    }
    return m
  })
}

export function proximoAlivio(mes: Mes, parcelados: Parcelado[]): Alivio | undefined {
  const terminos = parcelados
    .map((p) => ({ p, mes: addMes(ultimoMes(p), 1) }))
    .filter((t) => { const d = diffMes(mes, t.mes); return t.p.parcelas > 1 && d > 0 && d < MESES_PROJETADOS })
  if (!terminos.length) return undefined
  const primeiro = terminos.reduce((m, t) => (t.mes < m ? t.mes : m), terminos[0].mes)
  const acabam = terminos.filter((t) => t.mes === primeiro).map((t) => t.p)
  return { mes: primeiro, valor: acabam.reduce((s, p) => s + p.valorParcela, 0), nomes: acabam.map((p) => p.descricao) }
}

export function montarPainel(mes: Mes, dados: Dados, hoje: Mes = mesDe()): Painel {
  const itens = gerarMes(mes, dados)
  const { receitas, despesas, saldo, aPagar } = resumo(itens)
  const situacao = situacaoDoMes(itens, receitas, saldo)
  const pago = despesas - aPagar
  const pendentes = itens.filter((i) => i.tipo === 'despesa' && !i.pago)
  const contas = pendentes.slice(0, CONTAS_NA_LISTA)
  const barra: Painel['barra'] = situacao === 'falta'
    ? [{ tipo: 'receita', valor: receitas }, { tipo: 'excesso', valor: -saldo }]
    : [{ tipo: 'pago', valor: pago }, { tipo: 'aPagar', valor: aPagar }, { tipo: 'sobra', valor: Math.max(0, saldo) }]

  return {
    situacao, passado: diffMes(mes, hoje) > 0, receitas, despesas, saldo, aPagar, pago,
    barra: barra.filter((s) => s.valor > 0),
    contasAPagar: pendentes.length,
    contas,
    contasDoProximoMes: gerarMes(addMes(mes, 1), dados).filter((i) => i.tipo === 'despesa' && !i.pago).slice(0, CONTAS_NA_LISTA - contas.length),
    categorias: gastosComLimite(itens, dados.categorias),
    projecao: projetar(mes, dados),
    alivio: proximoAlivio(mes, dados.parcelados),
  }
}
