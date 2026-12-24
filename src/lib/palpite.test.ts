import { describe, expect, it } from 'vitest'
import { criarPalpiteiro } from './palpite'
import { memoriaInicial } from './memoria'
import type { Categoria, Lancamento } from './types'

const categorias: Categoria[] = ['pets', 'lazer'].map((id) => ({ id, nome: id, emoji: '🏷️', cor: '#000000' }))
const palpite = (compras: [string, string][], descricao: string, tipo: Lancamento['tipo'] = 'despesa') => criarPalpiteiro(categorias, memoriaInicial({
  lancamentos: compras.map(([nome, categoriaId], k) => ({ id: String(k), tipo, descricao: nome, valor: 1000, data: `2026-09-${10 + k}`, categoriaId })),
}))(descricao)

describe('palpite de categoria', () => {
  it('precisa de duas lojas diferentes com a mesma palavra', () => {
    expect(palpite([['Zorbix Alfa', 'pets'], ['Zorbix Beta', 'pets']], 'Zorbix Gama')).toBe('pets')
    expect(palpite([['Zorbix Alfa', 'pets'], ['Zorbix Alfa', 'pets']], 'Zorbix Gama')).toBeUndefined()
  })
  it('não arrisca quando as lojas parecidas discordam', () => {
    expect(palpite([['Zorbix Alfa', 'pets'], ['Zorbix Beta', 'lazer']], 'Zorbix Gama')).toBeUndefined()
  })
  it('não arrisca quando duas palavras apontam para categorias diferentes', () => {
    const compras: [string, string][] = [['Zorbix Alfa', 'pets'], ['Zorbix Beta', 'pets'], ['Quenda Alfa', 'lazer'], ['Quenda Delta', 'lazer']]
    expect(palpite(compras, 'Zorbix Quenda')).toBeUndefined()
  })
  it('ignora palavras comuns, nomes de pessoas e frases do banco', () => {
    expect(palpite([['Loja Alfa', 'pets'], ['Loja Beta', 'pets']], 'Loja Gama')).toBeUndefined()
    expect(palpite([['Maria Alfa', 'pets'], ['Maria Beta', 'pets']], 'Maria Gama')).toBeUndefined()
    expect(palpite([['Pix enviado Zorbix', 'pets'], ['Pix enviado Quenda', 'pets']], 'Pix enviado Gama')).toBeUndefined()
  })
  it('ignora o intermediador do pagamento, sobrenomes e cidades', () => {
    expect(palpite([['MERCADOPAGO *TIAODOSUCO', 'pets'], ['MERCADOPAGO *DONAZEFA', 'pets']], 'MERCADOPAGO *AUTOMEC')).toBeUndefined()
    for (const palavra of ['Oliveira', 'Real', 'Express', 'Campinas']) expect(palpite([[`Zorbix ${palavra}`, 'pets'], [`Quenda ${palavra}`, 'pets']], `Trevix ${palavra}`), palavra).toBeUndefined()
  })
  it('ignora receitas e categorias apagadas', () => {
    expect(palpite([['Zorbix Alfa', 'pets'], ['Zorbix Beta', 'pets']], 'Zorbix Gama', 'receita')).toBeUndefined()
    expect(palpite([['Zorbix Alfa', 'apagada'], ['Zorbix Beta', 'apagada']], 'Zorbix Gama')).toBeUndefined()
  })
})
