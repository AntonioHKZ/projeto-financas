import { describe, expect, it } from 'vitest'
import { categoriaComMesmoNome, categoriaParaSugestao, categoriasRepetidas, mudancaDeNome, nomeLivre, origensDaCategoria, regrasDepoisDeJuntar } from './categorias'
import type { Categoria, Lancamento } from './types'

const cat = (id: string, nome: string): Categoria => ({ id, nome, emoji: '🏷️', cor: '#64748b' })
const lanc = (id: string, categoriaId: string): Lancamento => ({ id, tipo: 'despesa', descricao: id, valor: 100, data: '2026-12-01', categoriaId })

describe('categoria renomeada', () => {
  const renomear = (c: Categoria, nome: string): Categoria => ({ ...c, ...mudancaDeNome(c, nome) })

  it('continua recebendo as sugestões da categoria de origem', () => {
    const mercado = renomear(renomear(cat('1', 'Mercado'), 'Supermercado'), 'Compras da casa')
    expect(categoriaParaSugestao('Mercado', [mercado])?.id).toBe('1')
    expect(categoriaParaSugestao('Lazer', [mercado])).toBeUndefined()
  })
  it('a categoria com o nome exato vence a renomeada', () => {
    expect(categoriaParaSugestao('Mercado', [renomear(cat('1', 'Mercado'), 'Feira'), cat('2', 'Mercado')])?.id).toBe('2')
  })
  it('virar outra categoria padrão não leva a origem junto', () => {
    expect(categoriaParaSugestao('Mercado', [renomear(cat('1', 'Mercado'), 'Lazer')])).toBeUndefined()
  })
  it('renomear para outra categoria padrão esquece a origem anterior', () => {
    const lazer = renomear(renomear(cat('1', 'Mercado'), 'Supermercado'), 'Lazer')
    expect(categoriaParaSugestao('Mercado', [lazer])).toBeUndefined()
    expect(categoriaParaSugestao('Lazer', [lazer])?.id).toBe('1')
  })
  it('a origem reconhecida pela aparência entra na conta ao juntar', () => {
    expect(origensDaCategoria({ ...cat('1', 'Supermercado'), emoji: '🛒', cor: '#84cc16' })).toEqual(['Mercado'])
  })
  it('reconhece pelo emoji e pela cor a que foi renomeada antes de o app guardar a origem', () => {
    const antiga = { ...cat('1', 'Supermercado'), emoji: '🛒', cor: '#84cc16' }
    expect(categoriaParaSugestao('Mercado', [antiga])?.id).toBe('1')
    expect(categoriaParaSugestao('Mercado', [{ ...antiga, nome: 'Compras' }])).toBeUndefined()
  })
  it('categoria criada pela pessoa não ganha origem', () => {
    expect(mudancaDeNome(cat('1', 'Nova categoria'), 'Pets')).toEqual({ nome: 'Pets' })
  })
})

describe('categorias repetidas', () => {
  const categorias = [cat('1', 'Uber'), cat('2', 'Mercado')]

  it('acha o mesmo nome com maiúsculas, acentos e espaços diferentes', () => {
    for (const nome of ['uber', 'UBER', ' Úber ']) expect(categoriaComMesmoNome(nome, categorias)?.id).toBe('1')
    expect(categoriaComMesmoNome('Uber Eats', categorias)).toBeUndefined()
  })

  it('não acusa a própria categoria ao mudar só a grafia dela', () => {
    expect(categoriaComMesmoNome('UBER', categorias, '1')).toBeUndefined()
  })

  it('numera a categoria nova quando o nome já existe', () => {
    expect(nomeLivre('Nova categoria', categorias)).toBe('Nova categoria')
    expect(nomeLivre('Nova categoria', [cat('a', 'Nova categoria'), cat('b', 'nova categoria 2')])).toBe('Nova categoria 3')
  })

  it('mantém a mais usada de cada grupo', () => {
    const r = categoriasRepetidas({
      categorias: [...categorias, cat('3', 'ÚBER'), cat('4', 'uber')],
      lancamentos: [lanc('a', '3'), lanc('b', '3'), lanc('c', '1')], parcelados: [], recorrentes: [],
    })
    expect(r).toHaveLength(1)
    expect(r[0].manter.id).toBe('3')
    expect(r[0].outras.map((c) => c.id).sort()).toEqual(['1', '4'])
  })

  it('leva as regras junto e descarta as iguais', () => {
    const r = regrasDepoisDeJuntar([
      { id: 'r1', contem: 'uber', categoriaId: '1' }, { id: 'r2', contem: 'UBER', categoriaId: '3' },
      { id: 'r3', contem: 'taxi', categoriaId: '3' }, { id: 'r4', contem: 'feira', categoriaId: '2' },
    ], '1', ['3'])
    expect(r.atualizar).toEqual([{ id: 'r3', contem: 'taxi', categoriaId: '1' }])
    expect(r.apagar).toEqual(['r2'])
  })
})
