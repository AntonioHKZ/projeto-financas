import { describe, expect, it } from 'vitest'
import extratoGenerico from '../../exemplos/banco-generico-extrato.csv?raw'
import faturaGenerica from '../../exemplos/banco-generico-fatura.csv?raw'
import extratoOfx from '../../exemplos/extrato-exemplo.ofx?raw'
import extratoNubank from '../../exemplos/nubank-extrato-conta.csv?raw'
import faturaNubank from '../../exemplos/nubank-fatura_2026-11-10.csv?raw'
import { moeda } from './format'
import { analisar } from './importacao'
import { lerArquivo, parseComMapeamento, type Mapeamento, type TransacaoBruta } from './importadores'
import type { Dados, Lancamento, Parcelado, Recorrente } from './types'

const vazio: Dados = { categorias: [], contas: [], lancamentos: [], parcelados: [], recorrentes: [], regras: [] }

const ler = (texto: string, nome: string, mudar: Partial<Mapeamento> = {}): TransacaoBruta[] => {
  const l = lerArquivo(texto, nome)
  return l.tipo === 'pronto' ? l.resultado.transacoes : parseComMapeamento(l.linhas, { ...l.sugestao, ...mudar }, l.nomeArquivo, l.banco).transacoes
}
const salvo = (importHash: string, valor = 1000, descricao = 'x'): Lancamento => ({ id: importHash, tipo: 'despesa', descricao, valor, data: '2026-10-01', importHash })
const salvar = (ts: TransacaoBruta[]) => ts.map((t) => salvo(t.hash, t.valor, t.descricao))
const novos = (ts: TransacaoBruta[], dados: Partial<Dados>) => analisar(ts, { ...vazio, ...dados }).filter((l) => l.incluir).map((l) => l.t.descricao)

const MARCAS_ANTIGAS = [
  'csv-conta:2026-10-01|-1800|wy8su4', 'csv-conta:2026-10-03|-23.5|77ixmj', 'csv-conta:2026-10-05|6500|u8hmmr', 'csv-conta:2026-10-10|-1200|lj2ju5',
  'csv-conta:2026-10-12|-245.8|77ixmj', 'csv-conta:2026-10-15|-1000|1sb4jhe', 'csv-conta:2026-10-20|-182.4|j7kn8v',
]

const REPETIDAS = `Data;Histórico;Descrição;Valor
03/10/2026;Compra no débito;Padaria;-10,00
03/10/2026;Compra no débito;;-10,00
03/10/2026;Compra no débito;Cinema;-10,00
03/10/2026;Compra no débito;Padaria;-10,00
`

describe('reimportar os arquivos de exemplo', () => {
  const arquivos: [string, string][] = [
    ['banco-generico-extrato.csv', extratoGenerico], ['banco-generico-fatura.csv', faturaGenerica], ['extrato-exemplo.ofx', extratoOfx],
    ['nubank-extrato-conta.csv', extratoNubank], ['nubank-fatura_2026-11-10.csv', faturaNubank],
  ]
  it('o que já entrou não entra de novo', () => {
    for (const [nome, texto] of arquivos) {
      const ts = ler(texto, nome)
      expect(ts.length, nome).toBeGreaterThan(3)
      expect(novos(ts, { lancamentos: salvar(ts) }), nome).toEqual([])
    }
  })
  it('usa a Descrição como nome e reconhece a marca antiga, feita com o Histórico', () => {
    const ts = ler(extratoGenerico, 'banco-generico-extrato.csv')
    expect(ts[1]).toMatchObject({ descricao: 'Padaria Pão Quente', hash: expect.not.stringContaining('77ixmj') })
    expect(ts.filter((t) => t.ignorarPadrao).map((t) => t.descricao)).toEqual(['Cartão de crédito', 'CDB Liquidez Diária'])
    expect(novos(ts, {})).toHaveLength(5)
    expect(analisar(ts, { ...vazio, lancamentos: MARCAS_ANTIGAS.map((m) => salvo(m)) }).map((l) => l.aviso)).toEqual(Array(7).fill('Já importado antes'))
    expect(novos(ts, { lancamentos: MARCAS_ANTIGAS.slice(0, 3).map((m) => salvo(m)) })).toEqual(['Supermercado Bom Preço', 'Energia Elétrica'])
  })
})

describe('Nubank com título antes do cabeçalho', () => {
  const TITULO = 'Extrato do Nubank\nPeríodo,outubro de 2026\n'
  const casos: [string, string, string[]][] = [
    ['extrato.csv', extratoNubank, ['conta:2026-10-01|-35|mfj5e4', 'conta:2026-10-05|6500|7l5nf1', 'conta:2026-10-10|-1800|1a7xfji', 'conta:2026-10-20|-110|dohvo6']],
    ['fatura.csv', faturaNubank, ['cartao:2026-10-02|-45.9|olyh2d', 'cartao:2026-10-03|-18.5|vgy1lo', 'cartao:2026-10-03|-18.5|vgy1lo#2', 'cartao:2026-10-18|-200|1cskjdx']],
  ]
  it('o que entrou com título não entra de novo sem título, nem o contrário', () => {
    for (const [nome, texto] of casos) {
      expect(novos(ler(TITULO + texto, nome), { lancamentos: salvar(ler(texto, nome)) }), nome).toEqual([])
      expect(novos(ler(texto, nome), { lancamentos: salvar(ler(TITULO + texto, nome)) }), nome).toEqual([])
    }
  })
  it('reconhece o que entrou pela tela de colunas, antes de o formato ser reconhecido', () => {
    for (const [nome, texto, marcas] of casos) for (const banco of ['csv', 'nubank']) {
      const lancamentos = marcas.map((m) => salvo(`${banco}-${m}`))
      const linhas = analisar(ler(TITULO + texto, nome), { ...vazio, lancamentos })
      expect(linhas.filter((l) => l.aviso === 'Já importado antes'), `${nome} ${banco}`).toHaveLength(marcas.length)
      expect(linhas.some((l) => l.t.hash.startsWith('nu-')), nome).toBe(true)
    }
  })
})

describe('marcas com linhas repetidas e coluna trocada', () => {
  const colunas: Partial<Mapeamento>[] = [{}, { colDesc: 1 }, { colDesc: 2, colHistorico: -1 }]

  it('linhas repetidas no mesmo dia são reconhecidas ao trocar a coluna, em qualquer sentido', () => {
    for (const antes of colunas) for (const depois of colunas.slice(0, 2)) {
      const lancamentos = salvar(ler(REPETIDAS, 'extrato.csv', antes))
      const ts = ler(REPETIDAS, 'extrato.csv', depois)
      expect(ts).toHaveLength(4)
      expect(novos(ts, { lancamentos })).toHaveLength(4 - lancamentos.length)
    }
  })
  it('só deixa de fora a quantidade que já existe', () => {
    const lancamentos = salvar(ler(REPETIDAS, 'extrato.csv', { colDesc: 1 })).slice(0, 2)
    expect(novos(ler(REPETIDAS, 'extrato.csv'), { lancamentos })).toHaveLength(2)
  })
  it('a marca de uma linha não esconde outra parecida que é nova', () => {
    const antes = 'Data;Histórico;Descrição;Valor\n03/10/2026;Compra;Pix;-10,00\n'
    const depois = 'Data;Histórico;Descrição;Valor\n03/10/2026;Pix;Cinema;-10,00\n03/10/2026;Compra;Pix;-10,00\n'
    expect(novos(ler(depois, 'extrato.csv'), { lancamentos: salvar(ler(antes, 'extrato.csv')) })).toEqual(['Cinema'])
  })
  it('compra parcelada e assinatura salvas com o nome antigo não entram de novo', () => {
    const texto = 'Data;Histórico;Descrição;Valor\n03/10/2026;Compra parcelada 02/05;Loja de Móveis;200,00\n04/10/2026;Compra à vista;Clube do Livro;30,00\n'
    const ts = ler(texto, 'fatura.csv')
    expect(ts[0]).toMatchObject({ descBase: 'Loja de Móveis', parcela: { n: 2, total: 5 } })
    const parcelados: Parcelado[] = [{ id: 'p', descricao: 'Sofá', valorParcela: 20000, parcelas: 5, primeiroMes: '2026-10', pagos: {}, importKey: 'compra parcelada|20000|5|2026-10' }]
    const recorrentes: Recorrente[] = [{ id: 'r', tipo: 'assinatura', descricao: 'Compra à vista', valor: 3000, frequencia: 'mensal', dia: 4, inicio: '2026-11', pagos: {} }]
    expect(novos(ts, {})).toHaveLength(2)
    const revisao = analisar(ts, { ...vazio, parcelados, recorrentes })
    expect(revisao.map((l) => [l.incluir, l.recorrenteId])).toEqual([[false, undefined], [true, 'r']])
  })
})

describe('compra parcelada salva com o texto do Histórico', () => {
  const CABECALHO = 'Data;Histórico;Descrição;Valor\n'
  const compra = (id: string, valorParcela: number, parcelas: number, primeiroMes: string, descricao = 'Compra parcelada'): Parcelado =>
    ({ id, descricao, valorParcela, parcelas, primeiroMes, pagos: {}, importKey: `compra parcelada|${valorParcela}|${parcelas}|${primeiroMes}` })
  const incluidas = (linhas: string, parcelados: Parcelado[], nome = 'fatura.csv') => novos(ler(CABECALHO + linhas, nome), { parcelados })

  it('a parcela seguinte com centavos diferentes não entra de novo', () => {
    expect(incluidas('03/10/2026;Compra parcelada 02/03;Loja de Móveis;33,33\n', [compra('p', 3334, 3, '2026-10')])).toEqual([])
    expect(incluidas('03/10/2026;Compra parcelada 02/03;Loja de Móveis;35,00\n', [compra('p', 3334, 3, '2026-10')])).toEqual(['Loja de Móveis'])
    expect(incluidas('03/10/2026;Compra parcelada 02/03;Loja de Móveis;50,00\n', [compra('p', 3334, 3, '2026-10')])).toEqual(['Loja de Móveis'])
  })
  it('compras de outra época não são barradas', () => {
    const linhas = '03/10/2027;Compra parcelada 01/05;Loja de Eletro;200,00\n05/10/2027;Compra parcelada 01/05;Ótica Sol;200,00\n'
    expect(incluidas(linhas, [compra('p', 20000, 5, '2026-10')])).toEqual(['Loja de Eletro', 'Ótica Sol'])
  })
  it('reconhece a mesma compra pela data da compra ou da parcela, em qualquer fatura', () => {
    const salva = [compra('p', 20000, 5, '2026-11')]
    for (const [data, n] of [['28/09/2026', '01'], ['28/09/2026', '04'], ['28/10/2026', '02'], ['10/11/2026', '02'], ['05/02/2027', '05']])
      expect(incluidas(`${data};Compra parcelada ${n}/05;Loja;200,00\n`, salva), `${data} ${n}`).toEqual([])
  })
  it('cada compra salva barra só uma linha, a que combina com o mês da fatura', () => {
    const linhas = '10/11/2026;Compra parcelada 01/05;Ótica Sol;200,00\n10/10/2026;Compra parcelada 02/05;Loja de Eletro;200,00\n'
    expect(incluidas(linhas, [compra('p', 20000, 5, '2026-11')], 'fatura_2026-12-10.csv')).toEqual(['Ótica Sol'])
    expect(incluidas(linhas, [compra('p', 20000, 5, '2026-11'), compra('q', 20000, 5, '2026-12')], 'fatura_2026-12-10.csv')).toEqual([])
  })
  it('a compra já reconhecida pelo nome não barra outra linha', () => {
    const linhas = '10/10/2026;Compra parcelada 02/05;Loja de Eletro;200,00\n10/10/2026;Compra parcelada 02/05;Ótica Sol;200,00\n'
    expect(incluidas(linhas, [compra('p', 20000, 5, '2026-10', 'Loja de Eletro')])).toEqual(['Ótica Sol'])
  })
})

describe('coluna de categoria do banco', () => {
  it('não serve para reconhecer item já importado nem recorrente', () => {
    const texto = 'Data;Descrição;Categoria;Valor\n03/10/2026;Escola Alfa;Educação;-300,00\n'
    const recorrentes: Recorrente[] = [{ id: 'r', tipo: 'fixa', descricao: 'Educação', valor: 30000, frequencia: 'mensal', dia: 4, inicio: '2026-08', pagos: {} }]
    expect(novos(ler(texto, 'extrato.csv'), { recorrentes })).toEqual(['Escola Alfa'])
    expect(novos(ler(texto, 'extrato.csv', { colCategoria: -1 }), { recorrentes })).toEqual(['Escola Alfa'])
    const lancamentos = salvar(ler(texto.replace('Escola Alfa', 'Mercado'), 'extrato.csv'))
    expect(novos(ler(texto.replace('Educação', 'Mercado'), 'extrato.csv'), { lancamentos })).toEqual(['Escola Alfa'])
  })
})

describe('arquivo grande', () => {
  it('reimporta 3.000 linhas trocando a coluna sem repetir nem travar', () => {
    const linhas = Array.from({ length: 3000 }, (_, i) => `0${1 + (i % 9)}/10/2026;Compra no débito;${i % 2 ? `Loja ${i % 200}` : ''};-${1 + (i % 5)},00`)
    const texto = `Data;Histórico;Descrição;Valor\n${linhas.join('\n')}\n`
    expect(novos(ler(texto, 'extrato.csv'), { lancamentos: salvar(ler(texto, 'extrato.csv', { colDesc: 1 })) })).toEqual([])
  })
})

describe('valor com ponto de milhar já importado errado', () => {
  const texto = 'Data;Descrição;Valor\n03/10/2026;Aluguel;-1.234\n04/10/2026;Cinema;-30\n'
  it('avisa que o valor salvo está errado, sem importar de novo', () => {
    const ts = ler(texto, 'extrato.csv')
    expect(ts[0].valor).toBe(123400)
    const marca = ts[0].hash.replace('-1234|', '-1.23|')
    const [errado] = analisar(ts, { ...vazio, lancamentos: [salvo(marca, 123)] })
    expect(errado.incluir).toBe(false)
    expect(errado.aviso).toBe(`Já importado antes, mas com o valor errado (${moeda(123)}). Corrija para ${moeda(123400)}`)
    const [corrigido, cinema] = analisar(ts, { ...vazio, lancamentos: [salvo(marca, 123400)] })
    expect(corrigido).toMatchObject({ incluir: false, aviso: 'Já importado antes' })
    expect(cinema.incluir).toBe(true)
  })
})
