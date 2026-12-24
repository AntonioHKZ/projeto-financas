import { addMes, diffMes, mesDe, uid, type Centavos } from './format'
import { recorrenteAtivo, valorNoMes } from './mes'
import type { Dados, Mes, PrecoAntigo, Recorrente } from './types'

export interface Cobranca { mes: Mes; valor: Centavos; marca: string; nome: string }

const mesesCobrados = (r: Recorrente): Mes[] => Object.keys(r.cobrancas ?? {}).sort()

export const mesJaCobrado = (r: Recorrente, mes: Mes) => !!r.cobrancas?.[mes]

function semRepetidos(precos: PrecoAntigo[], atual: Centavos): PrecoAntigo[] | undefined {
  const ordenados = [...precos].sort((a, b) => a.ate.localeCompare(b.ate))
  const uteis = ordenados.filter((p, k) => p.valor !== (ordenados[k + 1]?.valor ?? atual))
  return uteis.length ? uteis : undefined
}

export function mesDaCobranca(r: Recorrente, mes: Mes): Mes | undefined {
  if (recorrenteAtivo(r, mes)) return mes
  if (r.frequencia === 'anual') return [addMes(mes, -1), addMes(mes, 1)].find((m) => recorrenteAtivo(r, m))
  const voltou = !!r.fim && diffMes(r.fim, mes) === 1
  const mesAnterior = diffMes(mes, r.inicio) === 1
  return voltou || mesAnterior ? mes : undefined
}

export function registrarCobranca(r: Recorrente, c: Cobranca, hoje: Mes = mesDe()): Recorrente {
  const ultima = mesesCobrados(r).at(-1)
  const novo: Recorrente = { ...r, cobrancas: { ...r.cobrancas, [c.mes]: c.marca }, nomeNoBanco: c.nome }
  if (r.fim && c.mes > r.fim) novo.fim = c.mes < addMes(hoje, -1) ? c.mes : undefined
  if (c.mes < r.inicio) novo.inicio = c.mes
  if (c.valor === valorNoMes(r, c.mes)) return novo

  const antigos = (r.precosAntigos ?? []).filter((p) => p.ate !== c.mes)
  const mesAntes = addMes(c.mes, -1)
  const anterior = mesAntes >= r.inicio ? [{ ate: mesAntes, valor: valorNoMes(r, mesAntes) }] : []
  const maisRecente = ultima ? c.mes > ultima : c.mes >= hoje
  if (maisRecente) {
    novo.valor = c.valor
    novo.precosAntigos = semRepetidos([...antigos.filter((p) => p.ate < mesAntes), ...anterior], c.valor)
  } else {
    novo.precosAntigos = semRepetidos([...antigos.filter((p) => p.ate !== mesAntes), ...anterior, { ate: c.mes, valor: c.valor }], r.valor)
  }
  return novo
}

export function passarParaConta(r: Recorrente, contaId: string, mes: Mes): { antiga: Recorrente; nova: Recorrente } {
  return {
    antiga: { ...r, fim: addMes(mes, -1) },
    nova: { ...r, id: uid(), contaId, inicio: mes, valor: valorNoMes(r, mes), fim: undefined, precosAntigos: undefined, cobrancas: undefined, pagos: {} },
  }
}

export const ultimoMesCobrado = (r: Recorrente): Mes | undefined => mesesCobrados(r).at(-1)

export function assinaturasAusentes(recorrentes: Dados['recorrentes'], vistas: Set<string>, contaId: string, mesFatura: Mes, hoje: Mes = mesDe()): Recorrente[] {
  if (!mesFatura || mesFatura > hoje) return []
  return recorrentes.filter((r) => {
    const ultima = mesesCobrados(r).at(-1)
    return r.tipo === 'assinatura' && r.frequencia === 'mensal' && r.contaId === contaId && !vistas.has(r.id) &&
      !!ultima && ultima < mesFatura && recorrenteAtivo(r, mesFatura)
  })
}
