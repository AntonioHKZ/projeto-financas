import { describe, expect, it } from 'vitest'
import { categoriaPorPalavra } from './categorizacao'
import { chaveDaLoja } from './descricao'
import { analisar, aplicarCategoria, aprenderRegras } from './importacao'
import type { TransacaoBruta } from './importadores'
import type { Categoria, Dados, Regra } from './types'

const cat = (id: string, nome: string): Categoria => ({ id, nome, emoji: '🏷️', cor: '#64748b' })
const vazio: Dados = { categorias: [cat('a', 'Beleza'), cat('b', 'Outra')], contas: [], lancamentos: [], parcelados: [], recorrentes: [], regras: [] }
const t = (descricao: string): TransacaoBruta => ({
  fonte: 'cartao', data: '2026-12-01', descricao, descBase: descricao, valor: 1000, tipo: 'despesa', hash: descricao,
})
const mesmoId = (id?: string) => id

describe('limpeza da descrição', () => {
  it('junta a mesma loja escrita com prefixo, cidade ou código', () => {
    for (const d of [
      'Barbearia do Zé', 'MP *BARBEARIA DO ZE', 'PAG*BarbeariA do Ze', 'EBN *BARBEARIA DO ZE', 'IFD*BARBEARIA DO ZE', 'MERCADO PAGO *BARBEARIA DO ZE 0042',
      'BARBEARIA DO ZE SAO PAULO BR', 'BARBEARIA DO ZE CAMPINAS SP BRA', 'BARBEARIA DO ZE 123 - CURITIBA/PR', 'COMPRA CARTAO DEBITO VISA - BARBEARIA DO ZE',
    ]) expect([d, chaveDaLoja(d)]).toEqual([d, 'barbearia do ze'])
  })

  it('não corta cidade que faz parte do nome', () => {
    expect(chaveDaLoja('DROGARIA SAO PAULO')).toBe('drogaria sao paulo')
    expect(chaveDaLoja('DROGARIA SAO PAULO SAO PAULO BR')).toBe('drogaria sao paulo')
    expect(chaveDaLoja('POSTO BR')).toBe('posto br')
  })

  it('não deixa sobrar uma palavra solta, que pegaria lojas demais', () => {
    expect(chaveDaLoja('PAG*Joao')).toBe('pag*joao')
    expect(chaveDaLoja('MERCADO SAO PAULO BR')).toBe('mercado sao paulo br')
  })

  it('não corta a cidade quando sobraria um nome incompleto', () => {
    for (const d of ['casa da serra br', 'sabor da serra sp br', 'loja de santos br', 'cantinho do natal rn br', 'emporio das palmas br', 'rei dos santos br', 'sol e serra br']) {
      expect(chaveDaLoja(d.toUpperCase())).toBe(d)
    }
    expect(chaveDaLoja('AUTO POSTO SERRA BR')).toBe('auto posto')
  })

  it('o intermediador não decide a categoria', () => {
    const casos: [string, string | undefined][] = [
      ['MERCADO PAGO *JOAO ELETRICA', undefined], ['MERCADOPAGO*PADARIA SOL', 'Alimentação'], ['DROGASIL1234', 'Saúde'], ['IFD*JOAO SILVA', 'Alimentação'],
      ['IFD*DROGARIA SOL', 'Saúde'], ['99APP *99APP', 'Transporte'], ['MERCADO LIVRE', 'Compras'], ['MERCADOPAGO', 'Compras'],
    ]
    for (const [d, esperado] of casos) expect([d, categoriaPorPalavra(d)]).toEqual([d, esperado])
  })
})

describe('regras com a descrição limpa', () => {
  const regra = (id: string, contem: string, categoriaId: string): Regra => ({ id, contem, categoriaId })
  const sugestao = (d: string, dados: Partial<Dados>) => analisar([t(d)], { ...vazio, ...dados })[0].categoriaId

  it('corrigir um item corrige a mesma loja com outro prefixo', () => {
    const ls = analisar([t('MP *BARBEARIA DO ZE'), t('PAG*BARBEARIA DO ZE 12'), t('Outra Loja')], vazio)
    const r = aplicarCategoria(ls, ls[0].id, 'a')
    expect(r.linhas.map((l) => l.categoriaId)).toEqual(['a', 'a', undefined])
    const regras = aprenderRegras(r.linhas, [], mesmoId)
    expect(regras).toMatchObject([{ contem: 'barbearia do ze', categoriaId: 'a' }])
    expect(sugestao('EBN *BARBEARIA DO ZE SAO PAULO BR', { regras })).toBe('a')
  })

  it('regras antigas, com o prefixo, continuam valendo', () => {
    expect(sugestao('MP *BARBEARIA DO ZE', { regras: [regra('r1', 'mp *barbearia do ze', 'a')] })).toBe('a')
    expect(sugestao('PADARIA AZUL SAO PAULO BR', { regras: [regra('r1', 'padaria azul sao paulo br', 'b')] })).toBe('b')
  })

  it('corrigir uma loja que tinha regra antiga com prefixo vale na próxima importação', () => {
    const antiga = regra('r1', 'mp *barbearia do ze', 'a')
    const ls = analisar([t('MP *BARBEARIA DO ZE')], { ...vazio, regras: [antiga] })
    const novas = aprenderRegras(aplicarCategoria(ls, ls[0].id, 'b').linhas, [antiga], mesmoId)
    const regras = [...novas, ...[antiga].filter((r) => !novas.some((n) => n.id === r.id))]
    expect(sugestao('MP *BARBEARIA DO ZE', { regras })).toBe('b')
    expect(sugestao('PAG*BARBEARIA DO ZE', { regras })).toBe('b')
  })

  const corrigirPrimeira = (descricoes: string[], antigas: Regra[], categoriaId: string) => {
    const ls = analisar(descricoes.map(t), { ...vazio, regras: antigas })
    const novas = aprenderRegras(aplicarCategoria(ls, ls[0].id, categoriaId).linhas, antigas, mesmoId)
    return [...antigas.filter((r) => !novas.some((n) => n.id === r.id)), ...novas]
  }

  it('a correção em lote atualiza a regra antiga de cada variação, em qualquer ordem', () => {
    const antigas = [regra('r1', 'pag*barbearia do ze', 'a')]
    for (const arquivo of [['MP *BARBEARIA DO ZE', 'PAG*BARBEARIA DO ZE'], ['PAG*BARBEARIA DO ZE', 'MP *BARBEARIA DO ZE']]) {
      const regras = corrigirPrimeira(arquivo, antigas, 'b')
      expect(regras).toHaveLength(2)
      expect(arquivo.map((d) => sugestao(d, { regras }))).toEqual(['b', 'b'])
    }
  })

  it('a exceção mantém a regra antiga da própria variação', () => {
    const antigas = [regra('r1', 'pag*barbearia do ze', 'a')]
    const ls = analisar([t('MP *BARBEARIA DO ZE'), t('PAG*BARBEARIA DO ZE')], { ...vazio, regras: antigas })
    const emLote = aplicarCategoria(ls, ls[0].id, 'b').linhas
    const novas = aprenderRegras(aplicarCategoria(emLote, ls[1].id, 'a').linhas, antigas, mesmoId)
    expect(novas).toMatchObject([{ contem: 'barbearia do ze', categoriaId: 'b' }])
    expect(sugestao('PAG*BARBEARIA DO ZE', { regras: [...antigas, ...novas] })).toBe('a')
  })

  it('a regra da loja vence uma regra mais longa que não é dela, sem alterá-la', () => {
    const antigas = [regra('r1', 'mercado pago *joao', 'a')]
    const regras = corrigirPrimeira(['MERCADO PAGO *JOAO ELETRICA'], antigas, 'b')
    expect(regras).toContainEqual(antigas[0])
    expect(sugestao('MERCADO PAGO *JOAO ELETRICA', { regras })).toBe('b')
    expect(sugestao('MERCADO PAGO *JOAO PINTURAS', { regras })).toBe('a')
  })

  it('entre regras da mesma loja, a mais específica continua vencendo', () => {
    const regras = [regra('r1', 'barbearia do ze', 'a'), regra('r2', 'barbearia do ze campinas sp br', 'b')]
    expect(sugestao('PAG*BARBEARIA DO ZE CAMPINAS SP BR', { regras })).toBe('b')
    expect(sugestao('PAG*BARBEARIA DO ZE SANTOS SP BR', { regras })).toBe('a')
  })

  it('corrigir de novo não repete a regra quando a descrição tem dois prefixos', () => {
    const regras = corrigirPrimeira(['IFD*PAG*JOAO SILVA'], [], 'a')
    const depois = corrigirPrimeira(['IFD*PAG*JOAO SILVA'], regras, 'b')
    expect(depois).toHaveLength(1)
    expect(sugestao('IFD*PAG*JOAO SILVA', { regras: depois })).toBe('b')
  })

  it('ignora lançamento antigo cuja categoria foi excluída', () => {
    const lanc = (id: string, descricao: string, categoriaId: string) => ({ id, tipo: 'despesa' as const, descricao, valor: 1, data: '2026-11-01', categoriaId })
    const excluida = lanc('1', 'PAG*BARBEARIA DO ZE', 'excluida')
    expect(sugestao('PAG*BARBEARIA DO ZE', { lancamentos: [excluida, lanc('2', 'MP *BARBEARIA DO ZE', 'b')] })).toBe('b')
    expect(sugestao('PAG*BARBEARIA DO ZE', { lancamentos: [excluida] })).toBeUndefined()
    expect(sugestao('DROGARIA SOL', { categorias: [cat('s', 'Saúde')], lancamentos: [lanc('3', 'DROGARIA SOL', 'excluida')] })).toBe('s')
  })

  it('com categorias diferentes na mesma loja, vale o lançamento de data mais recente', () => {
    const lanc = (id: string, descricao: string, categoriaId: string, data: string, dataOriginal?: string) => ({ id, tipo: 'despesa' as const, descricao, valor: 1, data, dataOriginal, categoriaId })
    const antigo = lanc('1', 'BARBEARIA DO ZE', 'a', '2026-08-01')
    const recente = lanc('2', 'MP *BARBEARIA DO ZE', 'b', '2026-11-01')
    for (const lancamentos of [[antigo, recente], [recente, antigo]]) {
      for (const d of ['BARBEARIA DO ZE', 'MP *BARBEARIA DO ZE', 'PAG*BARBEARIA DO ZE']) expect([d, sugestao(d, { lancamentos })]).toEqual([d, 'b'])
    }
    expect(sugestao('BARBEARIA DO ZE', { lancamentos: [antigo, { ...recente, categoriaId: 'excluida' }] })).toBe('a')
    expect(sugestao('BARBEARIA DO ZE', { lancamentos: [lanc('1', 'BARBEARIA DO ZE', 'a', '2026-12-10', '2026-11-02'), lanc('2', 'BARBEARIA DO ZE', 'b', '2026-11-20')] })).toBe('b')
  })

  it('usa a categoria de um lançamento antigo da mesma loja, preferindo a descrição idêntica', () => {
    const lanc = (id: string, descricao: string, categoriaId: string) => ({ id, tipo: 'despesa' as const, descricao, valor: 1, data: '2026-11-01', categoriaId })
    const lancamentos = [lanc('1', 'MP *BARBEARIA DO ZE', 'a'), lanc('2', 'PAG*BARBEARIA DO ZE', 'b')]
    expect(sugestao('PAG*BARBEARIA DO ZE', { lancamentos })).toBe('b')
    expect(sugestao('BARBEARIA DO ZE 77', { lancamentos })).toBe('a')
  })
})
