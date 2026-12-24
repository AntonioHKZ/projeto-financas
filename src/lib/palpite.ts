import { categoriaParaSugestao } from './categorias'
import { PALAVRAS } from './categorizacao'
import { normalizar } from './format'
import { lojaDe, placarDosPalpites } from './memoria'
import { NOME_DE_PESSOA, palavrasDaChave, pareceFraseDoBanco, SEM_SIGNIFICADO } from './palavras'
import type { Categoria, LojaLembrada } from './types'

const LETRAS_NO_MINIMO = 3
const LOJAS_NO_MINIMO = 2
const CONCORDANCIA_NO_MINIMO = 0.8
const CONFIANCA_NO_MINIMO = 0.9
const PEDACOS_CONHECIDOS_NO_MINIMO = 0.7
const LETRAS_DO_COMECO = 5
const ERROS_PARA_PARAR = 3
const SUAVIZACAO = 0.3
const PESO = { voce: 3, app: 2, palpite: 0 }

interface Exemplo { loja: string; categoriaId: string; peso: number }
type Palpiteiro = (loja: string) => string | undefined

function palavrasUteis(loja: string): string[] {
  if (pareceFraseDoBanco(loja)) return []
  return [...new Set(palavrasDaChave(loja))].filter((p) => p.length >= LETRAS_NO_MINIMO && !SEM_SIGNIFICADO.has(p) && !NOME_DE_PESSOA.has(p))
}

function pedacos(loja: string): string[] {
  return [...new Set(palavrasUteis(loja).flatMap((palavra) => {
    const texto = ` ${palavra} `
    return Array.from({ length: texto.length - 2 }, (_, k) => texto.slice(k, k + 3))
  }))]
}

function contar(exemplos: Exemplo[], separar: (loja: string) => string[]): Map<string, Map<string, number>> {
  const contagem = new Map<string, Map<string, number>>()
  for (const { loja, categoriaId, peso } of exemplos) {
    for (const parte of separar(loja)) {
      const categorias = contagem.get(parte) ?? new Map<string, number>()
      categorias.set(categoriaId, (categorias.get(categoriaId) ?? 0) + peso)
      contagem.set(parte, categorias)
    }
  }
  return contagem
}

function porPalavras(exemplos: Exemplo[]): Palpiteiro {
  const contagem = contar(exemplos.map((e) => ({ ...e, peso: 1 })), palavrasUteis)
  const votoDaPalavra = (palavra: string): string | undefined => {
    const lojas = [...(contagem.get(palavra) ?? [])].sort((a, b) => b[1] - a[1])
    const total = lojas.reduce((s, [, n]) => s + n, 0)
    return total >= LOJAS_NO_MINIMO && lojas[0][1] / total >= CONCORDANCIA_NO_MINIMO ? lojas[0][0] : undefined
  }
  return (loja) => {
    const votos = new Set(palavrasUteis(loja).map(votoDaPalavra).filter((v) => !!v))
    return votos.size === 1 ? [...votos][0] : undefined
  }
}

function comecos(exemplos: Exemplo[]): Map<string, Set<string>> {
  const porCategoria = new Map<string, Set<string>>()
  for (const { loja, categoriaId } of exemplos) {
    const conhecidos = porCategoria.get(categoriaId) ?? new Set<string>()
    for (const palavra of palavrasUteis(loja)) if (palavra.length > LETRAS_DO_COMECO) conhecidos.add(palavra.slice(0, LETRAS_DO_COMECO))
    porCategoria.set(categoriaId, conhecidos)
  }
  return porCategoria
}

function porPedacos(exemplos: Exemplo[]): Palpiteiro {
  const contagem = contar(exemplos, pedacos)
  const comecosConhecidos = comecos(exemplos)
  const totais = new Map<string, number>()
  for (const categorias of contagem.values()) for (const [id, n] of categorias) totais.set(id, (totais.get(id) ?? 0) + n)
  return (loja) => {
    const todos = pedacos(loja)
    const conhecidos = todos.filter((p) => contagem.has(p))
    if (!conhecidos.length) return undefined
    const notas = [...totais].map(([id, total]) => ({
      id,
      nota: conhecidos.reduce((s, p) => s + Math.log(((contagem.get(p)!.get(id) ?? 0) + SUAVIZACAO) / (total + SUAVIZACAO * contagem.size)), 0),
    })).sort((a, b) => b.nota - a.nota)
    const [melhor] = notas
    const confianca = 1 / notas.reduce((s, n) => s + Math.exp(n.nota - melhor.nota), 0)
    const cobertura = conhecidos.filter((p) => contagem.get(p)!.has(melhor.id)).length / todos.length
    const mesmoComeco = palavrasUteis(loja).some((p) => comecosConhecidos.get(melhor.id)!.has(p.slice(0, LETRAS_DO_COMECO)))
    return mesmoComeco && confianca >= CONFIANCA_NO_MINIMO && cobertura >= PEDACOS_CONHECIDOS_NO_MINIMO ? melhor.id : undefined
  }
}

export function criarPalpiteiro(categorias: Categoria[], memoria: LojaLembrada[]): (descricao: string) => string | undefined {
  const uteis = new Set(categorias.filter((c) => normalizar(c.nome) !== 'outros').map((c) => c.id))
  const lembradas = memoria
    .filter((m) => m.origem !== 'palpite' && uteis.has(m.categoriaId))
    .map((m): Exemplo => ({ loja: m.loja, categoriaId: m.categoriaId, peso: PESO[m.origem] }))
  const doApp = Object.entries(PALAVRAS).flatMap(([nome, lojas]): Exemplo[] => {
    const categoriaId = categoriaParaSugestao(nome, categorias)?.id
    return categoriaId && uteis.has(categoriaId) ? lojas.map((loja) => ({ loja, categoriaId, peso: 1 })) : []
  })
  const pelasPalavras = porPalavras(lembradas)
  const pelosPedacos = porPedacos([...doApp, ...lembradas])
  const erraMuito = (id: string) => {
    const { certos, errados } = placarDosPalpites(memoria, id)
    return errados >= ERROS_PARA_PARAR && errados > certos
  }
  return (descricao) => {
    const loja = lojaDe(descricao)
    const id = pelasPalavras(loja) ?? pelosPedacos(loja)
    return id && !erraMuito(id) ? id : undefined
  }
}
