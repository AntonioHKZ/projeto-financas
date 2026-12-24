import { describe, expect, it } from 'vitest'
import { lerArquivo, parseComMapeamento, decodificar, type Leitura } from './index'
import { extrairParcela, limparDescConta, parseData, valorNum } from './util'
import { gerarMes } from '../mes'
import { formatarCentavos, moeda, paraCentavos } from '../format'
import type { Parcelado } from '../types'

const pronto = (l: Leitura) => {
  if (l.tipo !== 'pronto') throw new Error('esperava formato reconhecido')
  return l.resultado
}

const FATURA_NU = `date,title,amount
2026-10-02,Ifood *Restaurante,45.90
2026-10-03,Uber *Trip,18.50
2026-10-03,Uber *Trip,18.50
2026-10-05,Magazine Luiza - Parcela 3/10,150.00
2026-10-07,Pagamento recebido,-1200.00
2026-10-09,"Loja, com virgula",10.00
`

const EXTRATO_NU = `Data,Valor,Identificador,Descrição
01/10/2026,-35.00,abc-1,Compra no débito - PADARIA BOA
02/10/2026,5000.00,abc-2,Transferência recebida pelo Pix - EMPRESA LTDA - 12.345.678/0001-00 - BANCO
03/10/2026,-1200.00,abc-3,Pagamento de fatura
`

const OFX_ITAU = `OFXHEADER:100
<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKACCTFROM><BANKID>0341<ACCTID>12345</BANKACCTFROM><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261005<TRNAMT>-99.90<FITID>a1<MEMO>SUPERMERCADO X</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261006<TRNAMT>3500.00<FITID>a2<MEMO>SALARIO</STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`

const OFX_CARTAO = `OFXHEADER:100
<OFX><CREDITCARDMSGSRSV1><CCSTMTTRNRS><CCSTMTRS><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261005000000[-3:BRT]<TRNAMT>-99.90<FITID>f1<MEMO>Loja X - Parcela 2/4</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261007000000[-3:BRT]<TRNAMT>500.00<FITID>f2<MEMO>Pagamento recebido</STMTTRN>
</BANKTRANLIST></CCSTMTRS></CCSTMTTRNRS></CREDITCARDMSGSRSV1></OFX>`

const CSV_CONTA_GENERICO = `Extrato Conta Corrente
Conta ;12345-6
Data Lançamento;Histórico;Descrição;Valor;Saldo
01/10/2026;Pix enviado;Fulano;-1.250,00;3.000,00
02/10/2026;Compra no débito;MERCADO BOM;-87,35;2.912,65
05/10/2026;Pix recebido;Empresa;4.500,00;7.412,65
`

const CSV_CARTAO_GENERICO = `Data;Lançamento;Categoria;Tipo;Valor
05/10/2026;NETFLIX;SERVIÇOS;Compra à vista;R$ 44,90
06/10/2026;LOJA ABC 02/05;VESTUÁRIO;Parcela;R$ 120,00
08/10/2026;PAGAMENTO FATURA;-;Pagamento;-R$ 900,00
`

const CSV_CRED_DEB = `data,descricao,credito,debito
01/10/2026,Salario,5000,
02/10/2026,Aluguel,,1800
`

describe('Nubank (reconhecido automaticamente)', () => {
  it('fatura CSV: parcelas, pagamento ignorado, mês pelo nome, hashes estáveis', () => {
    const r = pronto(lerArquivo(FATURA_NU, 'Nubank_2026-11-10.csv'))
    expect(r.banco).toBe('Nubank')
    expect(r.mesFatura).toBe('2026-11')
    expect(r.transacoes.find((t) => t.parcela)).toMatchObject({ descBase: 'Magazine Luiza', parcela: { n: 3, total: 10 } })
    expect(r.transacoes.find((t) => t.descricao === 'Pagamento recebido')!.ignorarPadrao).toBeTruthy()
    expect(r.transacoes.some((t) => t.descricao === 'Loja, com virgula')).toBe(true)
    const ubers = r.transacoes.filter((t) => t.descricao.startsWith('Uber'))
    expect(ubers[0].hash).not.toBe(ubers[1].hash)
    expect(pronto(lerArquivo(FATURA_NU)).transacoes[1].hash).toBe(ubers[0].hash)
  })
  it('extrato CSV', () => {
    const r = pronto(lerArquivo(EXTRATO_NU))
    expect(r.transacoes[0]).toMatchObject({ data: '2026-10-01', valor: 3500, tipo: 'despesa', descricao: 'PADARIA BOA', hash: 'nu-conta:abc-1' })
    expect(r.transacoes[1]).toMatchObject({ tipo: 'receita', descricao: 'Pix recebido - EMPRESA LTDA' })
    expect(r.transacoes[2].ignorarPadrao).toMatch(/fatura/)
  })
})

describe('Nubank com título antes do cabeçalho', () => {
  const TITULO = 'Extrato do Nubank\nPeríodo,outubro de 2026\n'
  const lido = (texto: string, nome?: string) => {
    const { banco, fonte, transacoes } = pronto(lerArquivo(texto, nome))
    return { banco, fonte, transacoes: transacoes.map(({ mesCobranca, outrasLeituras, ...t }) => t) }
  }
  it('fatura e extrato dão o mesmo resultado, com e sem título', () => {
    expect(lido(TITULO + FATURA_NU, 'fatura.csv')).toEqual(lido(FATURA_NU, 'fatura.csv'))
    expect(lido(TITULO + EXTRATO_NU)).toEqual(lido(EXTRATO_NU))
    expect(lido(TITULO + EXTRATO_NU).transacoes).toHaveLength(3)
  })
  it('arquivo com título de outro banco vai para a tela de colunas', () => {
    expect(lerArquivo(TITULO + EXTRATO_NU, 'extrato-inter.csv').tipo).toBe('mapear')
    expect(lerArquivo('Banco Inter\n' + EXTRATO_NU, 'extrato.csv').tipo).toBe('mapear')
    expect(lerArquivo('Cooperativa Sicoob\n' + EXTRATO_NU, 'extrato.csv').tipo).toBe('mapear')
  })
  it('sem citar o Nubank no nome ou no título, vai para a tela de colunas', () => {
    expect(lerArquivo('Extrato\n' + EXTRATO_NU, 'extrato.csv').tipo).toBe('mapear')
    expect(lerArquivo('Report\ndate,title,amount\n01/10/2026,Loja,10.00\n').tipo).toBe('mapear')
    expect(lerArquivo('Extrato\n' + EXTRATO_NU, 'nubank.csv').tipo).toBe('pronto')
    expect(lerArquivo(EXTRATO_NU, 'extrato-inter.csv').tipo).toBe('pronto')
  })
  it('citando o Nubank, sem transações ou com linha sem descrição também vai para a tela', () => {
    const ler = (linhas: string) => lerArquivo('Nubank\nData;Descrição;Identificador;Valor\n' + linhas, 'extrato.csv').tipo
    expect(ler('2026-10-01;Loja;a1;-10,00\n')).toBe('mapear')
    expect(ler('01/10/2026;Loja;a1;-10,00\n02/10/2026;;a2;-10,00\n')).toBe('mapear')
    expect(ler('01/10/2026;Loja;a1;-10,00\n')).toBe('pronto')
  })
})

describe('OFX de qualquer banco', () => {
  it('identifica o banco pelo código e lê conta', () => {
    const r = pronto(lerArquivo(OFX_ITAU))
    expect(r).toMatchObject({ banco: 'Itaú', fonte: 'conta' })
    expect(r.transacoes[0]).toMatchObject({ valor: 9990, tipo: 'despesa', hash: 'itau-conta:a1' })
    expect(r.transacoes[1].tipo).toBe('receita')
  })
  it('lê fatura de cartão em OFX', () => {
    const r = pronto(lerArquivo(OFX_CARTAO))
    expect(r.fonte).toBe('cartao')
    expect(r.transacoes[0]).toMatchObject({ valor: 9990, tipo: 'despesa', parcela: { n: 2, total: 4 } })
    expect(r.transacoes[1].ignorarPadrao).toBeTruthy()
  })
  it('aceita valor com vírgula e separador de milhar', () => {
    const r = pronto(lerArquivo(OFX_ITAU.replace('-99.90', '-1.234,56')))
    expect(r.transacoes[0]).toMatchObject({ valor: 123456, tipo: 'despesa' })
  })
})

describe('CSV genérico', () => {
  it('extrato de conta com ; e linhas antes do cabeçalho', () => {
    const l = lerArquivo(CSV_CONTA_GENERICO, 'extrato-inter-outubro.csv')
    expect(l.tipo).toBe('mapear')
    if (l.tipo !== 'mapear') return
    expect(l.banco).toBe('Inter')
    expect(l.sugestao).toMatchObject({ linhaCabecalho: 2, colData: 0, colValor: 3, fonte: 'conta' })
    const r = parseComMapeamento(l.linhas, l.sugestao, l.nomeArquivo, l.banco)
    expect(r.transacoes).toHaveLength(3)
    expect(r.transacoes[0]).toMatchObject({ valor: 125000, tipo: 'despesa' })
    expect(r.transacoes[2]).toMatchObject({ valor: 450000, tipo: 'receita' })
  })
  it('fatura de cartão: positivo = gasto, parcela curta "02/05", pagamento ignorado', () => {
    const l = lerArquivo(CSV_CARTAO_GENERICO, 'fatura_itau.csv')
    if (l.tipo !== 'mapear') throw new Error()
    expect(l.sugestao.fonte).toBe('cartao')
    const r = parseComMapeamento(l.linhas, l.sugestao, l.nomeArquivo, l.banco)
    expect(r.transacoes[0]).toMatchObject({ descricao: 'NETFLIX', valor: 4490, tipo: 'despesa' })
    expect(r.transacoes[1]).toMatchObject({ descBase: 'LOJA ABC', parcela: { n: 2, total: 5 } })
    expect(r.transacoes[2].ignorarPadrao).toMatch(/fatura/)
  })
  it('colunas separadas de crédito e débito', () => {
    const l = lerArquivo(CSV_CRED_DEB)
    if (l.tipo !== 'mapear') throw new Error()
    expect(l.sugestao.colValor).toBe(-1)
    const r = parseComMapeamento(l.linhas, l.sugestao)
    expect(r.transacoes.map((t) => [t.tipo, t.valor])).toEqual([['receita', 500000], ['despesa', 180000]])
  })
  it('rejeita arquivo sem colunas reconhecíveis', () => {
    expect(() => lerArquivo('a;b\nx;y\nz;w')).toThrow()
  })
})

describe('ponto de milhar', () => {
  it('ponto seguido de 3 números separa milhar', () => {
    const casos: [string, number][] = [
      ['1.234', 1234], ['1.234.567', 1234567], ['-1.234', -1234], ['R$ 12.500', 12500], ['(1.500)', -1500], ['1.234 D', -1234],
      ['99.90', 99.9], ['0.500', 0.5], ['1234.56', 1234.56], ['1,234.56', 1234.56], ['1.234,56', 1234.56], ['1234.567', 1234.567], ['1,234', 1234],
    ]
    for (const [texto, esperado] of casos) expect([texto, valorNum(texto)]).toEqual([texto, esperado])
  })
  it('no OFX o ponto é sempre decimal', () => {
    expect(pronto(lerArquivo(OFX_ITAU.replace('-99.90', '-150.000'))).transacoes[0].valor).toBe(15000)
    expect(pronto(lerArquivo(OFX_ITAU.replace('-99.90', '-1234.567'))).transacoes[0].valor).toBe(123457)
  })
  it('no CSV vale para valor único e para crédito e débito', () => {
    const valores = (texto: string) => {
      const l = lerArquivo(texto)
      if (l.tipo !== 'mapear') throw new Error()
      return parseComMapeamento(l.linhas, l.sugestao).transacoes.map((t) => t.valor)
    }
    expect(valores('Data;Descrição;Valor\n01/10/2026;Aluguel;-1.234\n02/10/2026;Carro;-1.234.567\n03/10/2026;Pão;-9,90\n')).toEqual([123400, 123456700, 990])
    expect(valores('Data;Descrição;Crédito;Débito\n01/10/2026;Salário;5.000;\n02/10/2026;Aluguel;;1.800\n')).toEqual([500000, 180000])
  })
  it('se algum valor só serve com ponto decimal, o ponto é decimal no arquivo todo', () => {
    const valores = (lista: string[]) => {
      const l = lerArquivo(`Data;Descrição;Valor\n${lista.map((v) => `01/10/2026;Loja;${v}`).join('\n')}\n`)
      if (l.tipo !== 'mapear') throw new Error()
      return parseComMapeamento(l.linhas, { ...l.sugestao, fonte: 'conta' }).transacoes.map((t) => t.valor)
    }
    expect(valores(['-10.500', '-99.90'])).toEqual([1050, 9990])
    expect(valores(['-10.500', '-0.500'])).toEqual([1050, 50])
    expect(valores(['-10.500', '-1,234.56'])).toEqual([1050, 123456])
    expect(valores(['-1.234', '-99,90'])).toEqual([123400, 9990])
    expect(valores(['-1.234', '-1.234,56', '-1.234.567'])).toEqual([123400, 123456, 123456700])
    expect(valores(['-1.234.567', '-99.90'])).toEqual([123456700, 9990])
  })
  it('CSV do Nubank com valores acima de mil', () => {
    const r = pronto(lerArquivo('date,title,amount\n2026-10-02,Loja A,1234.56\n2026-10-03,Loja B,1200.00\n2026-10-04,Loja C,1500\n'))
    expect(r.transacoes.map((t) => t.valor)).toEqual([123456, 120000, 150000])
  })
})

describe('Histórico e Descrição no mesmo arquivo', () => {
  const mapear = (texto: string) => {
    const l = lerArquivo(texto, 'extrato.csv')
    if (l.tipo !== 'mapear') throw new Error()
    return { sugestao: l.sugestao, transacoes: parseComMapeamento(l.linhas, l.sugestao, l.nomeArquivo).transacoes }
  }
  it('a Descrição dá o nome e o Histórico continua reconhecendo o que ignorar', () => {
    const { sugestao, transacoes } = mapear(CSV_CONTA_GENERICO.replace('Compra no débito;MERCADO BOM', 'Pagamento de fatura;Cartão final 1234'))
    expect(sugestao).toMatchObject({ colDesc: 2, colHistorico: 1 })
    expect(transacoes.map((t) => t.descricao)).toEqual(['Fulano', 'Cartão final 1234', 'Empresa'])
    expect(transacoes.map((t) => t.ignorarPadrao)).toEqual([undefined, 'pagamento da fatura', undefined])
  })
  it('nome de loja parecido com investimento não é ignorado, mas a fatura é reconhecida pelos dois textos', () => {
    const motivos = (...linhas: string[]) => mapear(`Data;Histórico;Descrição;Valor\n${linhas.map((l) => `01/10/2026;${l};-10,00`).join('\n')}\n`).transacoes.map((t) => t.ignorarPadrao)
    expect(motivos('Compra no débito;Investcar Oficina', 'Pix enviado;Resgate Animal Pet')).toEqual([undefined, undefined])
    expect(motivos('Débito;Aplicação CDB', 'Débito;Caixinha Viagem')).toEqual(Array(2).fill('movimentação para investimento/caixinha'))
    expect(motivos('Aplicação;Liquidez Diária', ';Aplicação CDB')).toEqual(Array(2).fill('movimentação para investimento/caixinha'))
    expect(motivos('Débito;Pagamento de fatura', 'Pagamento de fatura;Cartão')).toEqual(Array(2).fill('pagamento da fatura'))
  })
  it('Descrição vazia usa o Histórico da linha', () => {
    expect(mapear(CSV_CONTA_GENERICO.replace('MERCADO BOM', ' ')).transacoes.map((t) => t.descricao)).toEqual(['Fulano', 'Compra no débito', 'Empresa'])
  })
  it('vale também com as colunas na ordem contrária e não muda quem só tem uma delas', () => {
    expect(mapear('Data;Descrição;Histórico;Valor\n01/10/2026;Loja X;Compra;-5,00\n').sugestao).toMatchObject({ colDesc: 1, colHistorico: 2 })
    expect(mapear('Data;Histórico;Valor\n01/10/2026;Loja X;-5,00\n').sugestao).toMatchObject({ colDesc: 1, colHistorico: -1 })
    expect(mapear('Data;Estabelecimento;Descrição;Valor\n01/10/2026;Loja X;Compra;-5,00\n').sugestao).toMatchObject({ colDesc: 1, colHistorico: -1 })
  })
})

describe('utilidades', () => {
  it('valorNum', () => {
    expect(valorNum('1.234,56')).toBe(1234.56)
    expect(valorNum('-R$ 12,90')).toBe(-12.9)
    expect(valorNum('(10,00)')).toBe(-10)
    expect(valorNum('99.90')).toBe(99.9)
    expect(valorNum('abc')).toBeNaN()
  })
  it('parseData', () => {
    expect(parseData('05/10/26')).toBe('2026-10-05')
    expect(parseData('2026-10-05T10:00')).toBe('2026-10-05')
    expect(parseData('31/13/2026')).toBeUndefined()
  })
  it('extrairParcela e limparDescConta', () => {
    expect(extrairParcela('Loja - Parcela 1/12')).toEqual({ base: 'Loja', parcela: { n: 1, total: 12 } })
    expect(extrairParcela('Loja 03/10')).toEqual({ base: 'Loja 03/10' })
    expect(extrairParcela('Loja 03/10', true).parcela).toEqual({ n: 3, total: 10 })
    expect(limparDescConta('Compra no débito via NuPay - XYZ')).toBe('XYZ')
  })
  it('decodificar arquivos em Windows-1252', () => {
    const bytes = new Uint8Array([0x48, 0x69, 0x73, 0x74, 0xf3, 0x72, 0x69, 0x63, 0x6f])
    expect(decodificar(bytes.buffer)).toBe('Histórico')
  })
  it('gerarMes coloca a parcela certa no mês', () => {
    const p: Parcelado = { id: '1', descricao: 'TV', valorParcela: 10000, parcelas: 3, primeiroMes: '2026-10', pagos: {} }
    const d = { lancamentos: [], parcelados: [p], recorrentes: [], contas: [] }
    expect(gerarMes('2026-11', d)[0].parcelaInfo).toBe('2/3')
    expect(gerarMes('2027-01', d)).toHaveLength(0)
  })
})

describe('dinheiro em centavos', () => {
  it('converte e formata sem erro de arredondamento', () => {
    expect(paraCentavos(0.1) + paraCentavos(0.2)).toBe(30)
    expect(paraCentavos(19.99)).toBe(1999)
    expect(paraCentavos(1234.565)).toBe(123457)
    expect(moeda(123456).replace(/\s/g, ' ')).toBe('R$ 1.234,56')
    expect(formatarCentavos(5)).toBe('0,05')
  })
})

describe('ponto no valor', () => {
  it('vírgula decimal no arquivo mantém o ponto como milhar', () => {
    const l = lerArquivo('Data;Descrição;Valor\n01/10/2026;Notebook;-1.234\n02/10/2026;Aluguel;-1.500,00\n03/10/2026;Luz;-99.90\n', 'extrato.csv')
    if (l.tipo !== 'mapear') throw new Error('esperava mapeamento')
    expect(parseComMapeamento(l.linhas, l.sugestao).transacoes.map((t) => t.valor)).toEqual([123400, 150000, 9990])
  })
})
