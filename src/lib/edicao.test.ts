import { describe, expect, it } from 'vitest'
import { avisoDaEdicao, regrasDaEdicao } from './edicao'
import { sugerirCategoria } from './importacao'
import type { Categoria, Dados, Lancamento, Regra } from './types'

const cat = (id: string, nome: string): Categoria => ({ id, nome, emoji: '🏷️', cor: '#64748b' })
const dados: Dados = { categorias: [cat('a', 'Beleza'), cat('b', 'Outra')], contas: [], lancamentos: [], parcelados: [], recorrentes: [], regras: [] }
const lanc = (descricao: string, categoriaId?: string, id = '1'): Lancamento => ({ id, tipo: 'despesa', descricao, valor: 100, data: '2026-10-01', categoriaId })
const regra = (id: string, contem: string, categoriaId: string): Regra => ({ id, contem, categoriaId })

const editar = (descricao: string, de: string | undefined, para: string | undefined, extra: Partial<Dados> = {}) =>
  regrasDaEdicao(lanc(descricao, de), lanc(descricao, para), { ...dados, ...extra })
const depois = (antigas: Regra[], novas: Regra[]) => [...antigas.filter((r) => !novas.some((n) => n.id === r.id)), ...novas]

describe('trocar a categoria ensina o app', () => {
  it('cria a regra da loja e ela vale na próxima importação', () => {
    const regras = editar('MP *BARBEARIA DO ZE', undefined, 'a')
    expect(regras).toMatchObject([{ contem: 'barbearia do ze', categoriaId: 'a' }])
    expect(sugerirCategoria('PAG*BARBEARIA DO ZE CAMPINAS SP BR', { ...dados, regras })).toBe('a')
    for (const loja of ['Netflix', 'Drogasil', 'UBER *TRIP', 'LOJA ABC 02/05', 'Supermercado Bom Preço']) expect(editar(loja, 'a', 'b'), loja).toHaveLength(1)
    expect(editar('LOJA ABC 02/05', 'a', 'b')[0].contem).toBe('loja abc')
  })
  it('atualiza a regra antiga da própria loja', () => {
    const regras = [regra('r1', 'mp *barbearia do ze', 'a'), regra('r2', 'barbearia do ze', 'a')]
    const novas = editar('MP *BARBEARIA DO ZE', 'a', 'b', { regras })
    expect(novas.map((r) => [r.id, r.categoriaId])).toEqual([['r1', 'b'], ['r2', 'b']])
    expect(sugerirCategoria('MP *BARBEARIA DO ZE', { ...dados, regras: depois(regras, novas) })).toBe('b')
  })
  it('usa o nome que veio do banco quando a descrição é editada junto', () => {
    expect(regrasDaEdicao(lanc('PAG*BARBEARIA DO ZE', 'a'), lanc('Corte de cabelo', 'b'), dados)).toMatchObject([{ contem: 'barbearia do ze' }])
  })
  it('não aprende com cadastro novo, outros campos, categoria vazia ou que não existe', () => {
    expect(regrasDaEdicao(undefined, lanc('BARBEARIA DO ZE', 'a'), dados)).toEqual([])
    expect(regrasDaEdicao(lanc('BARBEARIA DO ZE', 'a'), lanc('BARBEARIA NOVA', 'a'), dados)).toEqual([])
    expect(editar('BARBEARIA DO ZE', 'a', undefined)).toEqual([])
    expect(editar('BARBEARIA DO ZE', 'a', 'excluida')).toEqual([])
  })
  it('não cria regra com nome curto ou genérico', () => {
    for (const nome of ['Bar', 'KFC', '12345', 'Mercado', 'Restaurante', 'Compra no débito', 'Pix enviado', 'Pagamento de boleto', 'Conta de luz', 'Auto Posto', 'Geladeira'])
      expect(editar(nome, 'a', 'b'), nome).toEqual([])
    expect(editar('Mercado', 'a', 'b', { regras: [regra('r1', 'mercado', 'a')] })).toEqual([])
  })
  it('não cria regra com frases do banco', () => {
    const frases = ['Pagamento efetuado', 'Pagamento efetivado', 'Pagamento QR Code', 'Liquidação de boleto', 'Boleto de cobrança efetuado', 'Compra aprovada', 'Compra realizada',
      'Compra cartão maestro', 'Compra no débito via NuPay', 'Cartão final 1234', 'Tarifa mensal', 'Juros de mora', 'Crédito em conta corrente', 'Ajuste de saldo',
      'Rendimento poupança', 'Saque 24h', 'Débito automático', 'Encargos', 'Transferência realizada', 'Cobrança registrada', 'Parcela debitada', 'INT PAG TIT 341', 'Pagamento Edilson Pereira']
    for (const frase of frases) expect(editar(frase, 'a', 'b'), frase).toEqual([])
  })
  it('nome curto não cria regra, mas atualiza a que já existe', () => {
    for (const nome of ['KFC', 'BK']) {
      const regras = [regra('r1', nome.toLowerCase(), 'a')]
      expect(editar(nome, 'a', 'b', { regras }), nome).toEqual([{ ...regras[0], categoriaId: 'b' }])
    }
  })
  it('não cria regra para Pix, transferência ou nome de pessoa, mas atualiza a que já existe', () => {
    for (const nome of ['Pix enviado - MARIA SILVA', 'Pix enviado - Imobiliária Exemplo', 'TED RECEBIDA ACME LTDA', 'João da Silva', 'PAG*JOAO', 'Boleto - Ana Souza'])
      expect(editar(nome, 'a', 'b'), nome).toEqual([])
    const regras = [regra('r1', 'pix enviado - maria silva', 'a')]
    expect(editar('Pix enviado - MARIA SILVA', 'a', 'b', { regras })).toEqual([{ ...regras[0], categoriaId: 'b' }])
    expect(editar('Pix enviado - MARIA SILVA SOUZA', 'a', 'b', { regras })).toEqual([])
  })
  it('não cria regra que pegaria itens de outra loja', () => {
    expect(editar('Uber', 'a', 'b')).toEqual([])
    expect(editar('Amazon', 'a', 'b')).toEqual([])
    expect(editar('STUDIO BELA', 'a', 'b', { lancamentos: [lanc('STUDIO BELA VISTA', 'a', '2')] })).toEqual([])
    expect(editar('STUDIO BELA', 'a', 'b', { lancamentos: [lanc('STUDIO BELA 12', 'a', '2')] })).toHaveLength(1)
  })
  it('o aviso explica o que foi aprendido', () => {
    expect(avisoDaEdicao('Lançamento atualizado.')).toBe('Lançamento atualizado.')
    expect(avisoDaEdicao('Lançamento atualizado.', { loja: 'Barbearia do Zé', categoria: 'Beleza' }))
      .toBe('Lançamento atualizado. Nas próximas importações, “Barbearia do Zé” já virá em Beleza.')
  })
})
