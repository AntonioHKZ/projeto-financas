import { afterEach, describe, expect, it, vi } from 'vitest'
import { assinaturasAusentes, registrarCobranca } from './acompanhamento'
import { db } from './db'
import { analisar, reaplicarMudancas, salvarImportacao } from './importacao'
import type { FonteImport, TransacaoBruta } from './importadores'
import { gerarMes, resumo, valorNoMes } from './mes'
import type { Dados, Lancamento, Recorrente } from './types'

const vazio: Dados = { categorias: [], contas: ['a', 'b', 'c'].map((id) => ({ id, nome: `Cartão ${id}`, tipo: 'cartao' as const, cor: '#000000' })), lancamentos: [], parcelados: [], recorrentes: [], regras: [] }
const compra = (descricao: string, valor: number, data: string, fonte: FonteImport = 'cartao', k = 0): TransacaoBruta =>
  ({ fonte, data, descricao, descBase: descricao, valor, tipo: 'despesa', hash: `${descricao}|${valor}|${data}|${k}` })
const totalDaConta = (mes: string, conta: string, dados: Dados) => resumo(gerarMes(mes, dados).filter((i) => i.contaId === conta)).despesas
const total = (mes: string, dados: Dados) => resumo(gerarMes(mes, dados)).despesas

afterEach(() => vi.restoreAllMocks())

async function importar(dados: Dados, linhas: TransacaoBruta[], mesFatura?: string, encerrar?: string[], contaId = 'c'): Promise<Dados> {
  vi.spyOn(db, 'transaction').mockImplementation(((...a: unknown[]) => (a[a.length - 1] as () => unknown)()) as never)
  const novos = vi.spyOn(db.lancamentos, 'bulkAdd').mockResolvedValue('' as never)
  const criadas = vi.spyOn(db.recorrentes, 'bulkAdd').mockResolvedValue('' as never)
  const mudadas = vi.spyOn(db.recorrentes, 'bulkPut').mockResolvedValue('' as never)
  vi.spyOn(db.regras, 'bulkPut').mockResolvedValue('' as never)
  const revisao = analisar(linhas, dados, mesFatura, contaId).map((l) => ({ ...l, categoriaId: undefined }))
  await salvarImportacao(revisao, { fonte: linhas[0].fonte, contaId, mesFatura, dados, encerrar })
  const depois = new Map(dados.recorrentes.map((r) => [r.id, r]))
  for (const r of [...(mudadas.mock.calls[0]?.[0] ?? []), ...(criadas.mock.calls[0]?.[0] ?? [])] as Recorrente[]) depois.set(r.id, r)
  const lancamentos = [...dados.lancamentos, ...((novos.mock.calls[0]?.[0] ?? []) as Lancamento[])]
  vi.restoreAllMocks()
  return { ...dados, lancamentos, recorrentes: [...depois.values()] }
}

describe('assinatura acompanhada entre os meses', () => {
  it('o mesmo nome com outro preço é a mesma assinatura, e cada mês guarda o seu valor', async () => {
    const dezembro = await importar(vazio, [compra('Netflix', 1000, '2026-12-05')], '2026-12')
    const janeiro = await importar(dezembro, [compra('Netflix', 2000, '2027-01-05')], '2027-01')
    expect(janeiro.recorrentes).toHaveLength(1)
    expect(janeiro.recorrentes[0].valor).toBe(2000)
    expect(['2026-12', '2027-01', '2027-02'].map((m) => total(m, janeiro))).toEqual([1000, 2000, 2000])
  })
  it('mostra a mudança de preço na revisão', async () => {
    const dezembro = await importar(vazio, [compra('Netflix', 1000, '2026-12-05')], '2026-12')
    const [l] = analisar([compra('Netflix', 2000, '2027-01-05')], dezembro, '2027-01')
    expect([l.incluir, l.acao, l.recorrenteId]).toEqual([true, 'assinatura', dezembro.recorrentes[0].id])
    expect(l.aviso).toMatch(/o valor era R\$\s10,00 e agora é R\$\s20,00/)
  })
  it('reimportar um arquivo com reajuste não traz nada de novo', async () => {
    const linhas = [compra('Netflix', 3990, '2026-07-05', 'conta'), compra('Netflix', 4990, '2026-08-05', 'conta'), compra('Netflix', 4990, '2026-09-05', 'conta')]
    const salvos = await importar(vazio, linhas)
    expect(['2026-07', '2026-08', '2026-09'].map((m) => total(m, salvos))).toEqual([3990, 4990, 4990])
    expect(analisar(linhas, salvos).filter((l) => l.incluir)).toEqual([])
  })
  it('importar os meses fora de ordem dá o mesmo resultado', async () => {
    const faturas: [string, number][] = [['2026-10', 1000], ['2026-11', 1500], ['2026-12', 2000]]
    let dados = vazio
    for (const [mes, valor] of [...faturas].reverse()) dados = await importar(dados, [compra('Netflix', valor, `${mes}-05`)], mes)
    expect(dados.recorrentes).toHaveLength(1)
    expect(faturas.map(([m]) => total(m, dados))).toEqual([1000, 1500, 2000])
    expect(total('2027-01', dados)).toBe(2000)
  })
  it('a segunda cobrança do mês seguinte entra na soma', async () => {
    const outubro = await importar(vazio, [compra('Netflix', 4490, '2026-10-05')], '2026-10')
    const novembro = await importar(outubro, [compra('Netflix', 4490, '2026-11-05'), compra('Netflix', 4490, '2026-11-06')], '2026-11')
    expect([novembro.recorrentes.length, total('2026-11', novembro)]).toEqual([1, 8980])
  })
  it('compra muito mais cara na mesma loja não muda a assinatura', async () => {
    const outubro = await importar(vazio, [compra('Amazon Prime', 1990, '2026-10-05')], '2026-10')
    const novembro = await importar(outubro, [compra('Amazon Prime', 1990, '2026-11-05'), compra('Amazon Prime', 30000, '2026-11-01')], '2026-11')
    expect([novembro.recorrentes.length, novembro.recorrentes[0].valor, total('2026-11', novembro)]).toEqual([1, 1990, 31990])
  })
  it('continua reconhecendo depois que você muda o nome', async () => {
    const outubro = await importar(vazio, [compra('Netflix', 4490, '2026-10-05')], '2026-10')
    const renomeada = { ...outubro, recorrentes: [{ ...outubro.recorrentes[0], descricao: 'Streaming da família' }] }
    expect(analisar([compra('Netflix', 5990, '2026-11-05')], renomeada, '2026-11')[0].recorrenteId).toBe(outubro.recorrentes[0].id)
  })
  it('condomínio que vira o mês, importado mês a mês, não conta em dobro', async () => {
    let dados = await importar(vazio, [compra('Netflix', 4490, '2026-04-10', 'conta')])
    dados = { ...dados, recorrentes: [{ id: 'k', tipo: 'fixa', descricao: 'Condominio Jardim', valor: 80000, frequencia: 'mensal', dia: 30, inicio: '2026-04', pagos: {} }] }
    dados = await importar(dados, [compra('Condominio Jardim', 80000, '2026-04-30', 'conta')])
    dados = await importar(dados, [compra('Condominio Jardim', 80000, '2026-06-01', 'conta'), compra('Condominio Jardim', 80000, '2026-06-30', 'conta')])
    expect(['2026-04', '2026-05', '2026-06'].map((m) => total(m, dados))).toEqual([80000, 80000, 80000])
  })
})

describe('sem criar assinatura em dobro', () => {
  const manual = (extra: Partial<Recorrente> = {}): Recorrente => ({ id: 'm', tipo: 'assinatura', descricao: 'Netflix', valor: 4490, frequencia: 'mensal', dia: 5, inicio: '2026-12', contaId: 'c', pagos: {}, ...extra })
  const cobrancas = (dados: Dados, ...meses: string[]) => meses.map((m) => total(m, dados))

  it('fatura anterior ao início da assinatura feita à mão', async () => {
    const dados = await importar({ ...vazio, recorrentes: [manual()] }, [compra('Netflix', 4490, '2026-11-05')], '2026-11')
    expect([dados.recorrentes.length, ...cobrancas(dados, '2026-10', '2026-11', '2026-12', '2027-01')]).toEqual([1, 0, 4490, 4490, 4490])
  })
  it('faturas fora de ordem e com salto', async () => {
    let dados: Dados = vazio
    for (const mes of ['2026-12', '2026-10', '2026-11']) dados = await importar(dados, [compra('Netflix', 4490, `${mes}-05`)], mes)
    expect([dados.recorrentes.length, ...cobrancas(dados, '2026-09', '2026-10', '2026-11', '2026-12', '2027-01')]).toEqual([1, 0, 4490, 4490, 4490, 4490])
  })
  it('assinatura reaberta por uma fatura antiga não invade a que veio depois', async () => {
    const recorrentes = [manual({ inicio: '2026-07', fim: '2026-08' }), manual({ id: 'nova', inicio: '2026-11' })]
    const dados = await importar({ ...vazio, recorrentes }, [compra('Netflix', 4490, '2026-09-05')], '2026-09')
    expect(cobrancas(dados, '2026-08', '2026-09', '2026-10', '2026-11')).toEqual([4490, 4490, 0, 4490])
  })
  it('anual cobrada no mês vizinho continua anual', async () => {
    const anual = manual({ descricao: 'Amazon Prime', valor: 16680, frequencia: 'anual', inicio: '2025-11' })
    for (const mes of ['2026-10', '2026-12']) {
      const dados = await importar({ ...vazio, recorrentes: [anual] }, [compra('Amazon Prime', 16680, `${mes}-02`)], mes)
      expect([dados.recorrentes.length, ...cobrancas(dados, '2026-10', '2026-11', '2026-12', '2027-01', '2027-11')], mes).toEqual([1, 0, 16680, 0, 0, 16680])
    }
  })
  it('compra igual longe do mês da anual entra como avulso', async () => {
    const anual = manual({ frequencia: 'anual', inicio: '2026-03' })
    const dados = await importar({ ...vazio, recorrentes: [anual] }, [compra('Netflix', 4490, '2026-08-05')], '2026-08')
    expect([dados.recorrentes.length, ...cobrancas(dados, '2026-03', '2026-08', '2026-09')]).toEqual([1, 4490, 4490, 0])
  })
  it('cada cartão fica com a sua assinatura', async () => {
    let dados = await importar(vazio, [compra('Netflix', 4490, '2026-10-05')], '2026-10', undefined, 'a')
    dados = await importar(dados, [compra('Netflix', 2090, '2026-11-06')], '2026-11', undefined, 'b')
    dados = await importar(dados, [compra('Netflix', 4490, '2026-11-05')], '2026-11', undefined, 'a')
    expect(dados.recorrentes.map((r) => [r.contaId, r.valor])).toEqual([['a', 4490], ['b', 2090]])
    expect(total('2026-11', dados)).toBe(6580)
  })
  it('assinatura que mudou de cartão muda de conta, com aviso', async () => {
    const dados = await importar(vazio, [compra('Netflix', 4490, '2026-10-05')], '2026-10', undefined, 'a')
    const nova = [compra('Netflix', 4490, '2026-11-05')]
    expect(analisar(nova, dados, '2026-11', 'b')[0].aviso).toContain('Estava em Cartão a e passa para esta conta')
    const depois = await importar(dados, nova, '2026-11', undefined, 'b')
    const porMes = ['2026-10', '2026-11', '2026-12'].map((m) => [totalDaConta(m, 'a', depois), totalDaConta(m, 'b', depois)])
    expect(porMes).toEqual([[4490, 0], [0, 4490], [0, 4490]])
    expect(analisar(nova, depois, '2026-11', 'b')[0].incluir).toBe(false)
  })
  it('se o preço também mudou no outro cartão, avisa que a antiga continua', async () => {
    const dados = await importar(vazio, [compra('Netflix', 4490, '2026-10-05')], '2026-10', undefined, 'a')
    expect(analisar([compra('Netflix', 5990, '2026-11-05')], dados, '2026-11', 'b')[0].aviso).toContain('Também existe “Netflix” em Cartão a')
  })
  it('conta excluída do app não impede de reconhecer', async () => {
    const dados = await importar(vazio, [compra('Netflix', 4490, '2026-10-05')], '2026-10', undefined, 'a')
    const semConta = { ...dados, contas: dados.contas.filter((c) => c.id !== 'a') }
    const depois = await importar(semConta, [compra('Netflix', 5990, '2026-11-05')], '2026-11', undefined, 'b')
    expect([depois.recorrentes.length, total('2026-11', depois)]).toEqual([1, 5990])
  })
  it('trocar o mês da fatura refaz a análise e mantém o que você mudou', async () => {
    const dados = await importar(vazio, [compra('Netflix', 4490, '2026-10-05')], '2026-10')
    const linhas = [compra('Netflix', 4490, '2026-11-01'), compra('Padaria', 900, '2026-11-02')]
    const iniciais = analisar(linhas, dados, '2026-10', 'c')
    expect(iniciais[0].recorrenteId).toBeUndefined()
    const mudadas = iniciais.map((l, k) => (k === 1 ? { ...l, categoriaId: 'x', escolha: 'manual' as const, incluir: false } : l))
    const depois = reaplicarMudancas(analisar(linhas, dados, '2026-11', 'c'), mudadas, iniciais)
    expect(depois.map((l) => [l.recorrenteId, l.incluir, l.categoriaId])).toEqual([[dados.recorrentes[0].id, true, expect.anything()], [undefined, false, 'x']])
  })
})

describe('assinatura que para de aparecer', () => {
  const comDuas = () => importar(vazio, [compra('Netflix', 4490, '2026-10-05'), compra('Spotify', 2190, '2026-10-06')], '2026-10')
  it('é apontada na fatura seguinte e encerrada só se você aceitar', async () => {
    const outubro = await comDuas()
    const spotify = outubro.recorrentes.find((r) => r.descricao === 'Spotify')!
    const linhas = [compra('Netflix', 4490, '2026-11-05')]
    const vistas = new Set(analisar(linhas, outubro, '2026-11').map((l) => l.recorrenteId!))
    expect(assinaturasAusentes(outubro.recorrentes, vistas, 'c', '2026-11', '2026-12').map((r) => r.id)).toEqual([spotify.id])
    expect(total('2026-11', await importar(outubro, linhas, '2026-11'))).toBe(6680)
    expect(total('2026-11', await importar(outubro, linhas, '2026-11', [spotify.id]))).toBe(4490)
  })
  it('não aponta em fatura aberta, em outra conta nem a que você cadastrou à mão', async () => {
    const { recorrentes } = await comDuas()
    const ausentes = (rs: Recorrente[], conta: string, mes: string) => assinaturasAusentes(rs, new Set(), conta, mes, '2026-12').length
    expect(ausentes(recorrentes, 'c', '2027-01')).toBe(0)
    expect(ausentes(recorrentes, 'outra', '2026-11')).toBe(0)
    expect(ausentes(recorrentes.map((r) => ({ ...r, cobrancas: undefined })), 'c', '2026-11')).toBe(0)
  })
  it('se voltar no mês seguinte ao fim, a mesma assinatura é reaberta', async () => {
    const outubro = await comDuas()
    const encerrada = { ...outubro, recorrentes: outubro.recorrentes.map((r) => ({ ...r, fim: '2026-10' })) }
    const novembro = await importar(encerrada, [compra('Netflix', 4490, '2026-11-05')], '2026-11')
    expect([novembro.recorrentes.length, total('2026-11', novembro)]).toEqual([2, 4490])
  })
  it('se voltar meses depois, nasce outra e os meses parados ficam sem cobrança', async () => {
    const outubro = await importar(vazio, [compra('Netflix', 4490, '2026-08-05')], '2026-08')
    const encerrada = { ...outubro, recorrentes: outubro.recorrentes.map((r) => ({ ...r, fim: '2026-08' })) }
    const novembro = await importar(encerrada, [compra('Netflix', 4990, '2026-11-05')], '2026-11')
    expect(['2026-08', '2026-09', '2026-10', '2026-11'].map((m) => total(m, novembro))).toEqual([4490, 0, 0, 4990])
  })
})

describe('preço por mês', () => {
  const base: Recorrente = { id: 'r', tipo: 'assinatura', descricao: 'Netflix', valor: 2000, frequencia: 'mensal', dia: 5, inicio: '2026-01', pagos: {} }
  it('fatura antiga importada depois não muda o preço atual', () => {
    const r = registrarCobranca(base, { mes: '2026-06', valor: 1500, marca: 'm', nome: 'Netflix' }, '2026-12')
    expect(['2026-05', '2026-06', '2026-07', '2026-12'].map((m) => valorNoMes(r, m))).toEqual([2000, 1500, 2000, 2000])
  })
})
