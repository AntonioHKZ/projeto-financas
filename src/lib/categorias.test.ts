import { describe, expect, it } from 'vitest'
import { categoriaComMesmoNome, categoriasRepetidas, nomeLivre, regrasDepoisDeJuntar } from './categorias'
import type { Categoria, Lancamento } from './types'

const cat = (id: string, nome: string): Categoria => ({ id, nome, emoji: '🏷️', cor: '#64748b' })
const lanc = (id: string, categoriaId: string): Lancamento => ({ id, tipo: 'despesa', descricao: id, valor: 100, data: '2026-12-01', categoriaId })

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
