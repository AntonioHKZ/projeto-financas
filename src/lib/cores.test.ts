import { describe, expect, it } from 'vitest'
import { CORES_DESTAQUE } from '../app/tema'
import { ATRAS_DA_BARRA, contraste, CONTRASTE_DA_BARRA, CONTRASTE_MINIMO, corDeBarra, fundoComLetra, FUNDOS, letraLegivel } from './cores'

const canais = ['00', '33', '66', '99', 'cc', 'ff']
const livres = canais.flatMap((r) => canais.flatMap((g) => canais.map((b) => `#${r}${g}${b}`)))

describe('cor de destaque', () => {
  it('a letra do botão é legível em qualquer cor', () => {
    for (const cor of [...CORES_DESTAQUE, ...livres]) {
      const { fundo, letra } = fundoComLetra(cor)
      expect(contraste(fundo, letra), cor).toBeGreaterThanOrEqual(CONTRASTE_MINIMO)
    }
  })

  it('mantém a cor escolhida quando ela já é legível', () => {
    expect(fundoComLetra('#820ad1')).toEqual({ fundo: '#820ad1', letra: '#ffffff' })
    expect(fundoComLetra('#f59e0b')).toEqual({ fundo: '#f59e0b', letra: '#111111' })
  })

  it('o texto na cor de destaque é legível nos dois temas', () => {
    for (const tema of ['claro', 'escuro'] as const) {
      for (const cor of [...CORES_DESTAQUE, ...livres]) {
        for (const fundo of FUNDOS[tema]) expect(contraste(letraLegivel(cor, tema), fundo), `${cor} ${tema}`).toBeGreaterThanOrEqual(CONTRASTE_MINIMO)
      }
    }
  })

  it('a barra aparece contra o fundo e as cores prontas quase não mudam', () => {
    for (const cor of [...CORES_DESTAQUE, '#ffff00', '#111111', '#ffffff'])
      for (const tema of ['claro', 'escuro'] as const)
        for (const fundo of ATRAS_DA_BARRA[tema]) expect(contraste(corDeBarra(cor, tema), fundo)).toBeGreaterThanOrEqual(CONTRASTE_DA_BARRA)
    expect(corDeBarra('#8b5cf6', 'claro')).toBe('#8b5cf6')
    expect(corDeBarra('#8b5cf6', 'escuro')).toBe('#8b5cf6')
  })
  it('aceita cor inválida sem quebrar', () => {
    expect(fundoComLetra('azul').fundo).toMatch(/^#[0-9a-f]{6}$/)
  })
})
