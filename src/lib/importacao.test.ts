import { afterEach, describe, expect, it, vi } from 'vitest'
import { db } from './db'
import { analisar, aplicarCategoria, aprenderRegras, categoriasNovasDisponiveis, contarPorMes, ehNova, PREFIXO_NOVA, salvarImportacao } from './importacao'
import type { TransacaoBruta } from './importadores'
import { lerArquivo, parseComMapeamento } from './importadores'
import type { Categoria, Dados, Lancamento, Recorrente } from './types'

const t = (descricao: string, extra: Partial<TransacaoBruta> = {}): TransacaoBruta => ({
  fonte: 'cartao', data: '2026-10-05', descricao, descBase: descricao, valor: 1990, tipo: 'despesa', hash: 'h-' + descricao, ...extra,
})

const vazio: Dados = { categorias: [], contas: [], lancamentos: [], parcelados: [], recorrentes: [], regras: [] }
const transporte: Categoria = { id: 'cat-transp', nome: 'Transporte', emoji: '🚗', cor: '#0ea5e9' }

describe('categorias sugeridas na importação', () => {
  it('sem categorias: sugere a categoria padrão como nova', () => {
    const [uber, ifood, loja] = analisar([t('Uber *Trip'), t('Ifood *Restaurante'), t('Loja Qualquer')], vazio)
    expect(uber.categoriaId).toBe(PREFIXO_NOVA + 'Transporte')
    expect(ifood.categoriaId).toBe(PREFIXO_NOVA + 'Alimentação')
    expect(ehNova(uber.categoriaId)).toBe(true)
    expect(loja.categoriaId).toBeUndefined()
  })

  it('usa a categoria existente em vez de sugerir nova', () => {
    const [uber] = analisar([t('Uber *Trip')], { ...vazio, categorias: [transporte] })
    expect(uber.categoriaId).toBe('cat-transp')
  })

  it('não oferece como nova uma categoria que já existe (maiúsculas e acentos não importam)', () => {
    const existentes: Categoria[] = [{ ...transporte, nome: 'TRANSPORTE' }, { id: 'x', nome: 'alimentacao', emoji: '🍔', cor: '#f00' }]
    const novas = categoriasNovasDisponiveis(existentes).map((c) => c.nome)
    expect(novas).not.toContain('Transporte')
    expect(novas).not.toContain('Alimentação')
    expect(novas).toContain('Mercado')
    expect(categoriasNovasDisponiveis(existentes).every((c) => ehNova(c.id))).toBe(true)
  })

  it('regra do usuário vence a sugestão automática', () => {
    const lazer: Categoria = { id: 'cat-lazer', nome: 'Lazer', emoji: '🎮', cor: '#ec4899' }
    const [uber] = analisar([t('Uber *Trip')], { ...vazio, categorias: [lazer], regras: [{ id: 'r', contem: 'uber', categoriaId: 'cat-lazer' }] })
    expect(uber.categoriaId).toBe('cat-lazer')
  })
})

describe('corrigir categoria na revisão', () => {
  const revisar = () => analisar([t('Loja Azul 101'), t('Loja Azul 202'), t('LOJA AZUL 303'), t('Outra Loja')], vazio)
  const categorias = (ls: ReturnType<typeof revisar>) => ls.map((l) => l.categoriaId)
  const mesmoId = (id?: string) => id

  it('corrige os iguais, ignorando números e maiúsculas', () => {
    const ls = revisar()
    const r = aplicarCategoria(ls, ls[0].id, 'a')
    expect(categorias(r.linhas)).toEqual(['a', 'a', 'a', undefined])
    expect(r.iguais).toBe(2)
  })

  it('mudar um item que recebeu a correção vira exceção só dele', () => {
    const ls = revisar()
    let r = aplicarCategoria(ls, ls[0].id, 'a')
    r = aplicarCategoria(r.linhas, ls[1].id, 'b')
    expect(categorias(r.linhas)).toEqual(['a', 'b', 'a', undefined])
    expect(r.iguais).toBe(0)
    r = aplicarCategoria(r.linhas, ls[0].id, 'c')
    expect(categorias(r.linhas)).toEqual(['c', 'b', 'c', undefined])
  })

  it('aprende uma regra só, sem usar a exceção', () => {
    const ls = revisar()
    let r = aplicarCategoria(ls, ls[1].id, 'a')
    r = aplicarCategoria(r.linhas, ls[0].id, 'b')
    expect(aprenderRegras(r.linhas, [], mesmoId)).toMatchObject([{ contem: 'loja azul', categoriaId: 'a' }])
  })

  it('corrigir de novo atualiza a regra que já existia', () => {
    const ls = revisar()
    const { linhas } = aplicarCategoria(ls, ls[0].id, 'novo')
    expect(aprenderRegras(linhas, [{ id: 'r1', contem: 'loja azul', categoriaId: 'antigo' }], mesmoId)).toEqual([{ id: 'r1', contem: 'loja azul', categoriaId: 'novo' }])
  })

  it('a regra aprendida vale quando há número no meio da descrição', () => {
    const lazer: Categoria = { id: 'lazer', nome: 'Lazer', emoji: '🎮', cor: '#ec4899' }
    const ls = analisar([t('Loja 12 Azul')], vazio)
    const regras = aprenderRegras(aplicarCategoria(ls, ls[0].id, 'lazer').linhas, [], mesmoId)
    expect(analisar([t('Loja 99 Azul')], { ...vazio, categorias: [lazer], regras })[0].categoriaId).toBe('lazer')
  })

  it('conta os itens sem categoria por mês, em ordem', () => {
    expect(contarPorMes(['2026-11', '2026-10', '2026-11'])).toEqual([{ mes: '2026-10', itens: 1 }, { mes: '2026-11', itens: 2 }])
  })
})

describe('dia da assinatura importada', () => {
  afterEach(() => vi.restoreAllMocks())
  const importar = async (fonte: 'cartao' | 'conta', mesFatura?: string) => {
    vi.spyOn(db, 'transaction').mockImplementation(((...a: unknown[]) => (a[a.length - 1] as () => unknown)()) as never)
    const gravar = vi.spyOn(db.recorrentes, 'bulkAdd').mockResolvedValue('' as never)
    const dados: Dados = { ...vazio, contas: [{ id: 'c', nome: 'Cartão', tipo: fonte, cor: '#000000', diaVencimento: 12 }] }
    const linhas = analisar([t('Netflix', { fonte, data: '2026-10-25' })], dados).map((l) => ({ ...l, acao: 'assinatura' as const, categoriaId: undefined }))
    await salvarImportacao(linhas, { fonte, contaId: 'c', mesFatura, dados })
    return gravar.mock.calls[0][0][0]
  }
  it('na fatura do cartão, cai no vencimento', async () => {
    expect(await importar('cartao', '2026-11')).toMatchObject({ dia: 12, inicio: '2026-11' })
  })
  it('a mesma fatura não duplica a assinatura quando vence até dois meses depois da compra', async () => {
    for (const mesFatura of ['2026-10', '2026-11', '2026-12']) {
      const recorrentes = [(await importar('cartao', mesFatura)) as Recorrente]
      const [linha] = analisar([t('Netflix', { data: '2026-10-28' })], { ...vazio, recorrentes })
      expect(linha.incluir, mesFatura).toBe(false)
      vi.restoreAllMocks()
    }
  })
  it('no extrato da conta, fica no dia da compra', async () => {
    expect(await importar('conta')).toMatchObject({ dia: 25, inicio: '2026-10' })
  })
})

describe('data da compra no fim do nome', () => {
  const vazios: Dados = { categorias: [], contas: [], lancamentos: [], parcelados: [], recorrentes: [], regras: [] }
  const lerCom = (dados: Dados, ...linhas: string[]) => {
    const l = lerArquivo(`Data;Lançamento;Valor\n${linhas.map((x) => `${x};50,00`).join('\n')}\n`, 'fatura.csv')
    if (l.tipo !== 'mapear') throw new Error('esperava o mapeamento')
    return analisar(parseComMapeamento(l.linhas, { ...l.sugestao, fonte: 'cartao' }, l.nomeArquivo, l.banco).transacoes, dados)
  }
  const ler = (...linhas: string[]) => lerCom(vazios, ...linhas)
  const acoes = (...linhas: string[]) => ler(...linhas).map((l) => l.acao)

  it('igual à data da compra vira avulso, com aviso', () => {
    const [l] = ler('03/10/2026;LOJA 03/10')
    expect([l.acao, l.incluir, l.t.parcela]).toEqual(['avulso', true, { n: 3, total: 10 }])
    expect(l.aviso).toContain('parece a data da compra')
  })
  it('diferente da data da compra continua parcelado', () => {
    expect(acoes('20/08/2026;LOJA 03/10')).toEqual(['parcelado'])
  })
  it('coincidência em arquivo que escreve parcelas continua parcelado', () => {
    expect(acoes('01/12/2026;LOJA 01/12', '10/09/2026;OUTRA 04/06')).toEqual(['parcelado', 'parcelado'])
  })
  it('arquivo que escreve datas também explica compra lançada dias depois', () => {
    expect(acoes('25/10/2026;MERCADO 25/10', '28/10/2026;FEIRA 27/10', '05/10/2026;LOJA 03/10', '10/10/2026;TV 01/12')).toEqual(['avulso', 'avulso', 'avulso', 'parcelado'])
  })
  it('primeira parcela sozinha no arquivo continua parcelada', () => {
    expect(acoes('01/10/2026;TV 01/10')).toEqual(['parcelado'])
    expect(acoes('01/10/2026;TV 01/10', '03/10/2026;LOJA 03/10')).toEqual(['avulso', 'avulso'])
  })
  it('um nome como 24/7 não muda o resto do arquivo', () => {
    expect(acoes('26/07/2026;FARMACIA 24/7', '03/07/2026;TV 01/07')).toEqual(['avulso', 'parcelado'])
  })
  it('compra já salva como parcelada e editada depois não entra de novo', () => {
    const editada = { id: 'p', descricao: 'Presente', valorParcela: 5000, parcelas: 1, primeiroMes: '2026-09', pagos: {}, importKey: 'loja|5000|10|2026-09' }
    const [l] = lerCom({ ...vazios, parcelados: [editada] }, '03/10/2026;LOJA 03/10')
    expect([l.incluir, l.aviso]).toEqual([false, 'Compra parcelada já cadastrada'])
  })
  it('parcela escrita por extenso nunca é data', () => {
    expect(acoes('03/10/2026;LOJA PARCELA 03/10')).toEqual(['parcelado'])
  })
  it('vale para fatura em OFX', () => {
    const ofx = '<OFX><CREDITCARDMSGSRSV1><CCSTMTRS><STMTTRN><DTPOSTED>20261003<TRNAMT>-50.00<FITID>x1<MEMO>LOJA 03/10</STMTTRN></CCSTMTRS></CREDITCARDMSGSRSV1></OFX>'
    const l = lerArquivo(ofx, 'fatura.ofx')
    if (l.tipo !== 'pronto') throw new Error('esperava OFX')
    expect(analisar(l.resultado.transacoes, vazios)[0].acao).toBe('avulso')
  })
})

describe('assinatura já cadastrada', () => {
  const assinatura = (descricao: string, valor: number, extra: Partial<Recorrente> = {}): Recorrente =>
    ({ id: descricao + valor, tipo: 'assinatura', descricao, valor, frequencia: 'mensal', dia: 5, inicio: '2026-09', pagos: {}, ...extra })
  const linha = (nome: string, valor: number, data = '2026-10-05') => t(nome, { valor, data, fonte: 'conta', hash: `${nome}${valor}${data}${Math.random()}` })
  const resultado = (linhas: TransacaoBruta[], recorrentes: Recorrente[]) => analisar(linhas, { ...vazio, recorrentes }).map((l) => [l.incluir, l.acao])
  const daAssinatura = (linhas: TransacaoBruta[], recorrentes: Recorrente[]) => analisar(linhas, { ...vazio, recorrentes }).map((l) => !!l.recorrenteId)

  it('com nome genérico, reconhece só uma compra por mês', () => {
    const linhas = [linha('Compra no débito', 5000), linha('Compra no débito', 5000), linha('Compra no débito', 5000, '2026-11-05')]
    expect(daAssinatura(linhas, [assinatura('Compra no débito', 5000)])).toEqual([true, false, true])
  })
  it('reconhece a compra de valor mais próximo, em qualquer ordem', () => {
    const linhas = [linha('Compra no débito', 5100), linha('Compra no débito', 5000)]
    expect(daAssinatura(linhas, [assinatura('Compra no débito', 5000)])).toEqual([false, true])
  })
  it('duas assinaturas iguais reconhecem duas compras', () => {
    const linhas = [linha('Compra no débito', 5000), linha('Compra no débito', 5000)]
    expect(daAssinatura(linhas, [assinatura('Compra no débito', 5000), assinatura('Compra no débito', 5000, { id: 'outra' })])).toEqual([true, true])
  })
  it('a segunda compra genérica entra como avulso e com aviso', () => {
    const linhas = analisar([linha('Compra no débito', 5000), linha('Compra no débito', 5000)], { ...vazio, recorrentes: [assinatura('Compra no débito', 5000)] })
    expect(linhas[1].acao).toBe('avulso')
    expect(linhas[1].aviso).toContain('já tem uma compra neste mês')
  })
  it('o débito que vira o mês é da assinatura, e a segunda cobrança do mês entra como avulso', () => {
    const linhas = [linha('Condominio Jardim', 80000, '2026-06-01'), linha('Condominio Jardim', 80000, '2026-06-30'), linha('Netflix', 4490), linha('Netflix', 4490)]
    expect(daAssinatura(linhas, [assinatura('Condominio Jardim', 80000, { inicio: '2026-01', dia: 30 }), assinatura('Netflix', 4490)])).toEqual([true, true, true, false])
    expect(resultado(linhas, [assinatura('Netflix', 4490)])[3]).toEqual([true, 'avulso'])
  })
  it('compra genérica repetida em outro mês não vira assinatura', () => {
    expect(resultado([linha('Compra no débito', 5000), linha('Compra no débito', 5000, '2026-11-05')], [])).toEqual([[true, 'avulso'], [true, 'avulso']])
    expect(resultado([linha('Garagem Centro', 1500), linha('Garagem Centro', 1500, '2026-11-05')], [])).toEqual([[true, 'assinatura'], [true, 'assinatura']])
  })
})

describe('loja que cobra várias vezes no mês', () => {
  afterEach(() => vi.restoreAllMocks())
  const linha = (nome: string, valor: number, data: string, k = 0) => t(nome, { valor, data, fonte: 'conta', hash: `${nome}|${valor}|${data}|${k}` })
  const importar = async (linhas: TransacaoBruta[], fonte: 'conta' | 'cartao' = 'conta', mesFatura?: string) => {
    vi.spyOn(db, 'transaction').mockImplementation(((...a: unknown[]) => (a[a.length - 1] as () => unknown)()) as never)
    const avulsos = vi.spyOn(db.lancamentos, 'bulkAdd').mockResolvedValue('' as never)
    const fixas = vi.spyOn(db.recorrentes, 'bulkAdd').mockResolvedValue('' as never)
    const revisao = analisar(linhas, vazio).map((l) => ({ ...l, acao: 'assinatura' as const, categoriaId: undefined }))
    await salvarImportacao(revisao, { fonte, contaId: 'c', mesFatura, dados: vazio })
    return { lancamentos: (avulsos.mock.calls[0]?.[0] ?? []) as Lancamento[], recorrentes: fixas.mock.calls[0][0] as Recorrente[] }
  }
  const garagem = [linha('Garagem Centro', 1500, '2026-09-03'), linha('Garagem Centro', 1500, '2026-09-10'), linha('Garagem Centro', 1500, '2026-09-17'), linha('Garagem Centro', 1500, '2026-10-02'), linha('Garagem Centro', 1500, '2026-10-20')]

  it('não é sugerida como assinatura', () => {
    expect(analisar(garagem, vazio).map((l) => l.acao)).toEqual(Array(5).fill('avulso'))
  })
  it('se virar assinatura, as cobranças extras são salvas e nada volta ao reimportar', async () => {
    const salvos = await importar(garagem)
    expect([salvos.recorrentes.length, salvos.lancamentos.length]).toEqual([1, 3])
    expect(analisar(garagem, { ...vazio, ...salvos }).filter((l) => l.incluir)).toEqual([])
  })
  it('duas cobranças na mesma fatura somam as duas', async () => {
    const { lancamentos, recorrentes } = await importar([linha('Netflix', 4490, '2026-10-03'), linha('Netflix', 4490, '2026-11-02')], 'cartao', '2026-12')
    expect([recorrentes[0].inicio, lancamentos.map((l) => [l.valor, l.data.slice(0, 7)])]).toEqual(['2026-12', [[4490, '2026-12']]])
  })
  it('débito que vira o mês continua sendo uma cobrança por mês', async () => {
    const condominio = ['2026-04-30', '2026-06-01', '2026-06-30'].map((d) => linha('Condominio Jardim', 80000, d))
    expect(analisar(condominio, vazio).map((l) => l.acao)).toEqual(Array(3).fill('assinatura'))
    expect((await importar(condominio)).lancamentos).toEqual([])
  })
  it('vencimento no dia 31 jogado para a segunda não conta em dobro', async () => {
    const { lancamentos, recorrentes } = await importar(['2025-12-31', '2026-02-02', '2026-03-02', '2026-03-31'].map((d) => linha('Condominio Jardim', 80000, d)))
    expect([recorrentes[0].inicio, lancamentos]).toEqual(['2025-12', []])
  })
  it('a cobrança atípica não define o valor nem o início da assinatura', async () => {
    const { lancamentos, recorrentes } = await importar([linha('Netflix', 30000, '2026-08-05'), linha('Netflix', 1990, '2026-09-05'), linha('Netflix', 1990, '2026-10-05')])
    expect([recorrentes[0].valor, recorrentes[0].inicio, lancamentos.map((l) => l.valor)]).toEqual([1990, '2026-09', [30000]])
  })
  it('valor muito diferente em outro mês não some, e reajuste continua na assinatura', async () => {
    const importada = async (...valores: number[]) => (await importar(valores.map((v, k) => linha('Apple', v, `2026-0${k + 7}-05`)))).lancamentos.map((l) => l.valor)
    expect(await importada(1990, 1990, 30000)).toEqual([30000])
    vi.restoreAllMocks()
    expect(await importada(3990, 4990)).toEqual([])
  })
  it('a cobrança de valor diferente no mesmo mês é a que fica como extra', async () => {
    const { lancamentos } = await importar([linha('Amazon Prime', 1990, '2026-09-05'), linha('Amazon Prime', 30000, '2026-10-01'), linha('Amazon Prime', 1990, '2026-10-05')])
    expect(lancamentos.map((l) => l.valor)).toEqual([30000])
  })
})

describe('palpite de categoria na importação', () => {
  const pets: Categoria = { id: 'pets', nome: 'Bichos', emoji: '🐶', cor: '#0ea5e9' }
  const compra = (descricao: string, categoriaId: string) => ({ id: descricao, tipo: 'despesa' as const, descricao, valor: 1000, data: '2026-09-01', categoriaId, pago: true })
  const dados: Dados = { ...vazio, categorias: [pets, transporte], lancamentos: [compra('Zorbix Alfa', 'pets'), compra('Zorbix Beta', 'pets')] }

  it('usa as lojas parecidas e marca como palpite', () => {
    const [l] = analisar([t('Zorbix Gama')], dados)
    expect([l.categoriaId, l.palpite]).toEqual(['pets', true])
  })
  it('não passa na frente do que o app já reconhece', () => {
    const [l] = analisar([t('Uber Zorbix')], dados)
    expect([l.categoriaId, l.palpite]).toEqual(['cat-transp', false])
  })
  it('respeita quando você já escolheu Outros para a loja', () => {
    const outros: Categoria = { id: 'outros', nome: 'Outros', emoji: '📦', cor: '#000000' }
    const comOutros = { ...dados, categorias: [...dados.categorias, outros] }
    const porRegra = analisar([t('Zorbix Gama')], { ...comOutros, regras: [{ id: 'r', contem: 'gama', categoriaId: 'outros' }] })
    const porHistorico = analisar([t('Zorbix Gama')], { ...comOutros, lancamentos: [...dados.lancamentos, compra('Zorbix Gama', 'outros'), compra('Zorbix Delta', 'pets'), compra('Zorbix Epsilon', 'pets')] })
    for (const [l] of [porRegra, porHistorico]) expect([l.categoriaId, l.palpite]).toEqual(['outros', false])
  })
  it('aceitar o palpite não vira regra; escolher a categoria tira a marca', () => {
    const linhas = analisar([t('Zorbix Gama')], dados)
    expect(linhas[0].categoriaSugerida).toBe(linhas[0].categoriaId)
    expect(aplicarCategoria(linhas, linhas[0].id, 'cat-transp').linhas[0].palpite).toBe(false)
  })
})
