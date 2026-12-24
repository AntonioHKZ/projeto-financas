import { afterEach, describe, expect, it, vi } from 'vitest'
import { db } from './db'
import { analisar, aplicarCategoria, aprenderRegras, categoriasNovasDisponiveis, contarPorMes, ehNova, PREFIXO_NOVA, salvarImportacao } from './importacao'
import type { TransacaoBruta } from './importadores'
import type { Categoria, Dados, Recorrente } from './types'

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
