type Rgb = [number, number, number]

const COR_RESERVA = '#8b5cf6'
const BRANCO = '#ffffff'
const ESCURO = '#111111'

export const CONTRASTE_MINIMO = 4.5
const ALVO = 4.6
export const CONTRASTE_DA_BARRA = 1.8

export const FUNDOS = {
  claro: ['#ffffff', '#f1f4f3', '#e6ebe9'],
  escuro: ['#0f1412', '#19211e', '#2a3530'],
}
export const ATRAS_DA_BARRA = {
  claro: ['#ffffff', '#f1f4f3', '#d9e0dd'],
  escuro: ['#0f1412', '#19211e', '#46534d'],
}
const LETRA = { claro: '#17231d', escuro: '#e9efec' }

const corValida = (cor: string) => (/^#[0-9a-f]{6}$/i.test(cor) ? cor : COR_RESERVA)
const paraRgb = (cor: string) => [1, 3, 5].map((i) => parseInt(corValida(cor).slice(i, i + 2), 16)) as Rgb
const paraHex = (cor: Rgb) => '#' + cor.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')

function misturar(de: string, para: string, parte: number): string {
  const a = paraRgb(de), b = paraRgb(para)
  return paraHex(a.map((v, i) => v * (1 - parte) + b[i] * parte) as Rgb)
}

function luminancia(cor: string): number {
  const [r, g, b] = paraRgb(cor).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contraste(a: string, b: string): number {
  const x = luminancia(a), y = luminancia(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

export function fundoComLetra(cor: string): { fundo: string; letra: string } {
  const base = corValida(cor)
  for (let parte = 0; parte < 1; parte += 0.02) {
    const fundo = misturar(base, '#000000', parte)
    const letra = contraste(fundo, BRANCO) >= contraste(fundo, ESCURO) ? BRANCO : ESCURO
    if (contraste(fundo, letra) >= ALVO) return { fundo, letra }
  }
  return { fundo: ESCURO, letra: BRANCO }
}

function aproximarDaLetra(cor: string, tema: 'claro' | 'escuro', fundos: string[], minimo: number): string {
  const base = corValida(cor)
  for (let parte = 0; parte < 1; parte += 0.04) {
    const candidata = misturar(base, LETRA[tema], parte)
    if (fundos.every((f) => contraste(candidata, f) >= minimo)) return candidata
  }
  return LETRA[tema]
}

export function letraLegivel(cor: string, tema: 'claro' | 'escuro'): string {
  return aproximarDaLetra(cor, tema, [...FUNDOS[tema], misturar(FUNDOS[tema][1], corValida(cor), 0.15)], ALVO)
}

export function corDeBarra(cor: string, tema: 'claro' | 'escuro'): string {
  return aproximarDaLetra(cor, tema, ATRAS_DA_BARRA[tema], CONTRASTE_DA_BARRA)
}
