import { describe, expect, it } from 'vitest'
import { CATEGORIAS_PADRAO } from './db'
import { buscarEmojis, emojiNaLista, GRUPOS_EMOJIS, mesmoEmoji } from './emojis'

const todos = GRUPOS_EMOJIS.flatMap((g) => g.emojis)
const achados = (busca: string) => buscarEmojis(busca).flatMap((g) => g.emojis.map((e) => e.emoji))

describe('lista de emojis', () => {
  it('não repete emoji nem nome', () => {
    expect(new Set(todos.map((e) => e.emoji)).size).toBe(todos.length)
    expect(new Set(todos.map((e) => e.nome)).size).toBe(todos.length)
  })

  it('não tem bandeira nem emoji composto', () => {
    expect(todos.filter((e) => /\p{Regional_Indicator}|\u200D/u.test(e.emoji))).toEqual([])
  })

  it('tem os emojis das categorias sugeridas', () => {
    expect(CATEGORIAS_PADRAO.filter((c) => !emojiNaLista(c.emoji))).toEqual([])
  })

  it('reconhece o mesmo emoji com ou sem o seletor de variação', () => {
    expect(mesmoEmoji('🛍️', '🛍')).toBe(true)
    expect(emojiNaLista('🛍')).toBe(true)
    expect(emojiNaLista('🦥')).toBe(false)
  })
})

describe('busca de emojis', () => {
  it('ignora acento e maiúscula e aceita o começo da palavra', () => {
    expect(achados('ONIBUS')).toEqual(['🚌'])
    expect(achados('farmac')).toEqual(['💊'])
  })

  it('exige todas as palavras e encontra pelo assunto', () => {
    expect(achados('bolo aniversario')).toEqual(['🎂'])
    expect(achados('saude')).toHaveLength(GRUPOS_EMOJIS.find((g) => g.nome === 'Saúde')!.emojis.length)
  })

  it('sem texto mostra tudo e sem resultado devolve vazio', () => {
    expect(achados('  ')).toHaveLength(todos.length)
    expect(achados('xyz')).toEqual([])
  })
})
