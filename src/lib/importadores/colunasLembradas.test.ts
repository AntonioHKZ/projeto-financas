import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import extratoGenerico from '../../../exemplos/banco-generico-extrato.csv?raw'
import faturaGenerica from '../../../exemplos/banco-generico-fatura.csv?raw'
import { apagarTudo, db } from '../db'
import { analisar } from '../importacao'
import type { Dados, Lancamento } from '../types'
import { gravarColunasLembradas, lembrarColunas, lerArquivo, lerColunasLembradas, parseComMapeamento, type ColunasLembradas, type Mapeamento, type TransacaoBruta } from './index'

const CHAVE = 'colunas-lembradas'
const TITULO = 'Movimentações\nAgência: 0001;Conta: 12345-6\n'
const SIMPLES = `Data;Descrição;Valor
01/10/2026;Pix enviado Fulano;-10,00
02/10/2026;Loja;-20,00
03/10/2026;Pix recebido Empresa;500,00
`
const FATURA_SIMPLES = `Data;Descrição;Valor
01/10/2026;Mercado;10,00
02/10/2026;Loja 02/05;20,00
`

const abrir = (texto: string, nome?: string, lembradas: ColunasLembradas[] = []) => {
  const l = lerArquivo(texto, nome, lembradas)
  if (l.tipo !== 'mapear') throw new Error('esperava leitura por colunas')
  return l
}
const confirmar = (texto: string, nome?: string, mudar: Partial<Mapeamento> = {}, banco?: string, lembradas: ColunasLembradas[] = []) => {
  const l = abrir(texto, nome)
  return lembrarColunas(lembradas, l, { ...l.sugestao, ...mudar }, banco ?? l.banco)
}

describe('lembrar as colunas confirmadas', () => {
  it('o próximo arquivo com o mesmo cabeçalho vai direto, com o mesmo resultado da tela', () => {
    const lembradas = confirmar(extratoGenerico, 'extrato.csv', { colDesc: 1 }, 'Inter')
    const l = abrir(extratoGenerico, 'extrato-novembro.csv', lembradas)
    expect(l.sugestao).toMatchObject({ colDesc: 1, linhaCabecalho: 2 })
    expect(l.reconhecido).toEqual(parseComMapeamento(l.linhas, l.sugestao, l.nomeArquivo, 'Inter'))
    expect(l.reconhecido!.transacoes).toHaveLength(7)
  })
  it('acha o cabeçalho em outra posição e não liga para maiúsculas e acentos', () => {
    const lembradas = confirmar(SIMPLES, 'extrato.csv')
    const l = abrir(TITULO + SIMPLES.replace('Data;Descrição;Valor', 'DATA; Descricao ;Valor;;'), 'extrato.csv', lembradas)
    expect(l.sugestao.linhaCabecalho).toBe(2)
    expect(l.reconhecido!.transacoes).toHaveLength(3)
  })
  it('cabeçalho ou separador diferente não é reconhecido', () => {
    const lembradas = confirmar(SIMPLES, 'extrato.csv')
    expect(abrir(SIMPLES.replace('Valor', 'Valor (R$)'), 'extrato.csv', lembradas).lembrada).toBeUndefined()
    expect(abrir('Data,Descrição,Valor\n01/10/2026,Loja,-10.00\n', 'extrato.csv', lembradas).lembrada).toBeUndefined()
  })
})

describe('só pula a tela quando é seguro', () => {
  it('extrato e fatura com o mesmo cabeçalho não se misturam', () => {
    const doExtrato = confirmar(SIMPLES, 'extrato.csv')
    const fatura = abrir(FATURA_SIMPLES, 'fatura.csv', doExtrato)
    expect(fatura.reconhecido).toBeUndefined()
    expect(fatura.sugestao).toMatchObject({ fonte: 'cartao', inverter: false })
    const dosDois = confirmar(FATURA_SIMPLES, 'fatura.csv', {}, undefined, doExtrato)
    expect(dosDois).toHaveLength(2)
    expect(abrir(FATURA_SIMPLES, 'fatura.csv', dosDois).reconhecido!.fonte).toBe('cartao')
    expect(abrir(SIMPLES, 'extrato.csv', dosDois).reconhecido!.fonte).toBe('conta')
  })
  it('sem saber se é extrato ou fatura, mostra a tela preenchida', () => {
    const l = abrir(SIMPLES, 'download.csv', confirmar(SIMPLES, 'extrato.csv', {}, 'Inter'))
    expect(l).toMatchObject({ reconhecido: undefined, banco: 'Inter', lembrada: { banco: 'Inter' } })
    expect(abrir(extratoGenerico, 'download.csv', confirmar(extratoGenerico, 'extrato.csv')).reconhecido).toBeDefined()
  })
  it('banco diferente no nome ou no título mostra a tela', () => {
    const lembradas = confirmar(SIMPLES, 'extrato-inter.csv')
    expect(abrir(SIMPLES, 'extrato-inter-11.csv', lembradas).reconhecido!.banco).toBe('Inter')
    expect(abrir(SIMPLES, 'extrato.csv', lembradas).reconhecido!.banco).toBe('Inter')
    expect(abrir(SIMPLES, 'extrato-itau.csv', lembradas)).toMatchObject({ reconhecido: undefined, banco: 'Itaú' })
    expect(abrir('Banco Bradesco\n' + SIMPLES, 'extrato.csv', lembradas)).toMatchObject({ reconhecido: undefined, banco: undefined })
    expect(abrir(SIMPLES, 'extrato-inter.csv', confirmar(SIMPLES, 'extrato.csv'))).toMatchObject({ reconhecido: undefined, banco: 'Inter' })
  })
  it('banco que o app só conhece pelo OFX também barra, sem virar sugestão', () => {
    const lembradas = confirmar(SIMPLES, 'extrato.csv', {}, 'Inter')
    for (const nome of ['extrato-sicoob.csv', 'Extrato_Sicredi_10.csv', 'extrato neon.csv', 'extrato-banco-original.csv', 'pagbank-extrato.csv', 'extrato_safra.csv'])
      expect(abrir(SIMPLES, nome, lembradas), nome).toMatchObject({ reconhecido: undefined, banco: undefined, lembrada: lembradas[0] })
    expect(abrir('Sicoob - Extrato\n' + SIMPLES, 'extrato.csv', lembradas).reconhecido).toBeUndefined()
    expect(abrir('Sicoob Internet Banking\n' + SIMPLES, 'extrato.csv', lembradas).reconhecido).toBeUndefined()
    expect(abrir('Banco Banestes - Caixa Postal 10\n' + SIMPLES, 'extrato.csv', confirmar(SIMPLES, 'extrato.csv', {}, 'Banestes')).reconhecido!.banco).toBe('Banestes')
    expect(abrir(SIMPLES, 'extrato_itau_10.csv', lembradas).reconhecido).toBeUndefined()
    expect(abrir(SIMPLES, 'extrato_inter_10.csv', lembradas).reconhecido!.banco).toBe('Inter')
    const dosDois = confirmar(SIMPLES, 'extrato-sicoob.csv', {}, 'Banco Sicoob', lembradas)
    expect(abrir(SIMPLES, 'extrato-sicoob.csv', dosDois).reconhecido!.banco).toBe('Banco Sicoob')
    expect(abrir('Sicoob - Extrato\n' + SIMPLES, 'extrato.csv', dosDois).reconhecido!.banco).toBe('Banco Sicoob')
  })
  it('dois bancos com o mesmo cabeçalho só são reconhecidos quando dá para saber qual é', () => {
    const lembradas = confirmar(SIMPLES, 'extrato-itau.csv', {}, undefined, confirmar(SIMPLES, 'extrato-inter.csv'))
    expect(abrir(SIMPLES, 'extrato.csv', lembradas).reconhecido).toBeUndefined()
    expect(abrir(SIMPLES, 'extrato-inter.csv', lembradas).reconhecido!.banco).toBe('Inter')
  })
  it('só pula quando mais da metade é despesa, no extrato e na fatura', () => {
    const doExtrato = confirmar(SIMPLES, 'extrato.csv')
    const positiva = 'Data;Descrição;Valor\n01/10/2026;Mercado;10,00\n02/10/2026;Loja 02/05;20,00\n03/10/2026;Posto;50,00\n'
    expect(abrir(positiva, 'extrato.csv', doExtrato)).toMatchObject({ reconhecido: undefined, lembrada: doExtrato[0] })
    expect(abrir(SIMPLES.replace('-10,00', '10,00'), 'extrato.csv', doExtrato).reconhecido).toBeUndefined()
    expect(abrir(SIMPLES.replace(/01.*\n/, ''), 'extrato.csv', doExtrato).reconhecido).toBeUndefined()
    expect(abrir(SIMPLES, 'extrato.csv', confirmar(SIMPLES, 'extrato.csv', { inverter: true })).reconhecido).toBeUndefined()
    expect(abrir(FATURA_SIMPLES.replace(/;(\d\d,00)/g, ';-$1'), 'fatura.csv', confirmar(FATURA_SIMPLES, 'fatura.csv')).reconhecido).toBeUndefined()
  })
  it('escolha que não acha nenhuma transação volta para a sugestão do app', () => {
    const texto = 'Data;Descrição;Valor;Valor USD\n01/10/2026;Loja;-10,00;-2,00\n'
    const lembradas = confirmar(texto, 'extrato.csv', { colValor: 3 })
    expect(abrir(texto, 'extrato.csv', lembradas).reconhecido!.transacoes[0].valor).toBe(200)
    const l = abrir(texto.replace('-2,00', ''), 'extrato.csv', lembradas)
    expect(l.reconhecido).toBeUndefined()
    expect(l.sugestao.colValor).toBe(2)
  })
})

describe('ajustar o que foi lembrado', () => {
  const ajustar = (lembradas: ColunasLembradas[], mudar: Partial<Mapeamento>, banco?: string) => {
    const l = abrir(extratoGenerico, 'extrato.csv', lembradas)
    return lembrarColunas(lembradas, l, { ...l.sugestao, ...mudar }, banco ?? l.banco, l.lembrada)
  }
  it('troca as colunas, a fonte e o banco que faltava, sem deixar a escolha antiga', () => {
    const lembradas = confirmar(extratoGenerico, 'extrato.csv')
    expect(ajustar(lembradas, { colDesc: 1 })).toMatchObject([{ colunas: { colDesc: 1 } }])
    expect(ajustar(lembradas, { fonte: 'cartao' })).toMatchObject([{ colunas: { fonte: 'cartao' } }])
    expect(ajustar(lembradas, {}, 'Inter')).toMatchObject([{ banco: 'Inter' }])
    expect(ajustar(lembradas, { linhaCabecalho: -1 })).toEqual([])
  })
  it('trocar um banco por outro guarda os dois e passa a perguntar', () => {
    const lembradas = ajustar(confirmar(extratoGenerico, 'extrato.csv', {}, 'Inter'), {}, 'Itaú')
    expect(lembradas.map((l) => l.banco)).toEqual(['Itaú', 'Inter'])
    expect(abrir(extratoGenerico, 'extrato.csv', lembradas)).toMatchObject({ reconhecido: undefined, banco: 'Itaú' })
  })
})

describe('o que fica guardado', () => {
  const guardado = new Map<string, string>()
  beforeEach(() => {
    guardado.clear()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => { guardado.set(k, v) }, removeItem: (k: string) => { guardado.delete(k) },
    })
  })
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('grava e lê só cabeçalho, banco e colunas', () => {
    const lembradas = confirmar(extratoGenerico, 'extrato.csv', {}, 'Inter')
    gravarColunasLembradas(lembradas)
    expect(lerColunasLembradas()).toEqual(lembradas)
    expect(JSON.parse(guardado.get(CHAVE)!)).toEqual([{
      cabecalho: ['data lancamento', 'historico', 'descricao', 'valor', 'saldo'], separador: ';', banco: 'Inter',
      colunas: { colData: 0, colDesc: 2, colHistorico: 1, colValor: 3, colCredito: -1, colDebito: -1, colCategoria: -1, fonte: 'conta', inverter: false },
    }])
  })
  it('não guarda quando a linha escolhida não é o cabeçalho', () => {
    for (const linhaCabecalho of [-1, 0, 1, 3, 5]) expect(confirmar(extratoGenerico, 'extrato.csv', { linhaCabecalho }), `${linhaCabecalho}`).toEqual([])
    expect(confirmar('01/10/2026;Loja;-10,00\n02/10/2026;Bar;-20,00\n', 'extrato.csv', { linhaCabecalho: 0 })).toEqual([])
    expect(confirmar('Cliente;Fulano;Silva\n' + SIMPLES, 'extrato.csv', { linhaCabecalho: 0 })).toEqual([])
    const semCabecalho = 'Titular: Maria da Silva;CPF 123.456.789-00;Conta 12345-6\n01/10/2026;Loja;-10,00\n02/10/2026;Bar;-20,00\n'
    expect(confirmar(semCabecalho, 'extrato.csv')).toEqual([])
    expect(confirmar('Quando;Onde;Quanto\n01/10/2026;Loja;-10,00\n02/10/2026;Bar;-20,00\n', 'extrato.csv')).toEqual([])
  })
  it('não guarda cabeçalho que traz dado junto', () => {
    expect(confirmar('Data: 24/12/2026;Nome: Maria da Silva;Valor da fatura: 1.234,00\n01/10/2026;Loja;-10,00\n', 'extrato.csv')).toEqual([])
  })
  it('conhece outros bancos só pelo nome inteiro', () => {
    const lembradas = confirmar(SIMPLES, 'extrato.csv', {}, 'Inter')
    expect(abrir(SIMPLES, 'extrato-banrisul.csv', lembradas).reconhecido).toBeUndefined()
    expect(abrir(SIMPLES, 'extrato-neonatal.csv', lembradas).reconhecido).toBeDefined()
  })
  it('conteúdo estragado é descartado sem travar', () => {
    const [boa] = confirmar(SIMPLES, 'extrato.csv')
    for (const texto of ['', '{', 'null', '5', '{"a":1}', '[null,1,"x",{}]']) { guardado.set(CHAVE, texto); expect(lerColunasLembradas(), texto).toEqual([]) }
    const ruins = [{ ...boa, cabecalho: 'data' }, { ...boa, cabecalho: ['titular: maria', 'cpf 123', 'conta 1'] }, { ...boa, separador: '|' }, { ...boa, banco: 3 }, { ...boa, colunas: { ...boa.colunas, colValor: 9 } }, { ...boa, colunas: { ...boa.colunas, colData: -1 } }, { ...boa, colunas: { ...boa.colunas, fonte: 'x' } }]
    guardado.set(CHAVE, JSON.stringify([...ruins, boa]))
    expect(lerColunasLembradas()).toEqual([boa])
  })
  it('sem localStorage continua funcionando', () => {
    vi.stubGlobal('localStorage', undefined)
    expect(() => gravarColunasLembradas([])).not.toThrow()
    expect(lerColunasLembradas()).toEqual([])
  })
  it('guarda no máximo 30, descartando as mais antigas', () => {
    let lembradas: ColunasLembradas[] = []
    for (let i = 0; i < 35; i++) lembradas = confirmar(SIMPLES.replace('Valor', `Valor;Extra ${i}`), 'extrato.csv', {}, undefined, lembradas)
    expect(lembradas).toHaveLength(30)
    expect(lembradas[0].cabecalho).toContain('extra 34')
  })
  it('Apagar tudo também esquece as colunas', async () => {
    vi.spyOn(db, 'transaction').mockResolvedValue(undefined as never)
    gravarColunasLembradas(confirmar(SIMPLES, 'extrato.csv'))
    await apagarTudo()
    expect(guardado.has(CHAVE)).toBe(false)
  })
})

describe('reimportar pulando a tela', () => {
  const vazio: Dados = { categorias: [], contas: [], lancamentos: [], parcelados: [], recorrentes: [], regras: [] }
  const salvar = (ts: TransacaoBruta[]): Lancamento[] => ts.map((t) => ({ id: t.hash, tipo: t.tipo, descricao: t.descricao, valor: t.valor, data: t.data, importHash: t.hash }))

  it('nada entra de novo, com e sem título e com qualquer coluna de descrição', () => {
    const casos: [string, string, string | undefined, number[]][] = [
      ['extrato.csv', extratoGenerico, undefined, [1, 2]], ['extrato.csv', extratoGenerico, 'Meu Banco', [1, 2]], ['fatura.csv', faturaGenerica, 'Inter', [1]],
    ]
    for (const [nome, texto, banco, colunas] of casos) for (const antes of colunas) for (const depois of colunas) {
      const primeira = abrir(texto, nome)
      const lancamentos = salvar(parseComMapeamento(primeira.linhas, { ...primeira.sugestao, colDesc: antes }, nome, banco).transacoes)
      const lembradas = lembrarColunas([], primeira, { ...primeira.sugestao, colDesc: depois }, banco)
      for (const titulo of ['', TITULO]) {
        const { reconhecido } = abrir(titulo + texto, nome, lembradas)
        expect(reconhecido!.transacoes, nome).toHaveLength(lancamentos.length)
        if (antes === depois) expect(reconhecido!.transacoes.map((t) => t.hash)).toEqual(lancamentos.map((l) => l.importHash))
        expect(analisar(reconhecido!.transacoes, { ...vazio, lancamentos }).filter((l) => l.incluir), `${nome} ${antes} ${depois}`).toEqual([])
      }
    }
  })
})
