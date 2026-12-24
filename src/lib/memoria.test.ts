import { afterEach, describe, expect, it, vi } from 'vitest'
import { db } from './db'
import { analisar, salvarImportacao } from './importacao'
import type { TransacaoBruta } from './importadores'
import { lembrar, memoriaInicial, placarDosPalpites, type Lembranca } from './memoria'
import { criarPalpiteiro } from './palpite'
import type { Categoria, Dados, LojaLembrada } from './types'

const categorias: Categoria[] = ['Bichos', 'Lazer', 'Saúde'].map((nome) => ({ id: nome, nome, emoji: '🏷️', cor: '#000000' }))
const vazio: Dados = { categorias, contas: [], lancamentos: [], parcelados: [], recorrentes: [], regras: [], memoria: [] }
const compra = (descricao: string, data = '2026-10-05'): TransacaoBruta => ({ fonte: 'cartao', data, descricao, descBase: descricao, valor: 1000, tipo: 'despesa', hash: descricao + data })
const lembranca = (descricao: string, categoriaId: string, extra: Partial<Lembranca> = {}): Lembranca => ({ descricao, categoriaId, origem: 'voce', data: '2026-10-01', ...extra })
const guardar = (memoria: LojaLembrada[], ...ls: Lembranca[]) => [...new Map([...memoria, ...lembrar(memoria, ls)].map((m) => [m.loja, m])).values()]

afterEach(() => vi.restoreAllMocks())

async function importar(dados: Dados, linhas: TransacaoBruta[], escolher: Record<string, string> = {}): Promise<Dados> {
  vi.spyOn(db, 'transaction').mockImplementation(((...a: unknown[]) => (a[a.length - 1] as () => unknown)()) as never)
  for (const tabela of [db.lancamentos, db.recorrentes]) vi.spyOn(tabela, 'bulkAdd').mockResolvedValue('' as never)
  vi.spyOn(db.regras, 'bulkPut').mockResolvedValue('' as never)
  const gravar = vi.spyOn(db.memoria, 'bulkPut').mockResolvedValue('' as never)
  const revisao = analisar(linhas, dados).map((l) => (escolher[l.t.descricao] ? { ...l, categoriaId: escolher[l.t.descricao], palpite: false } : l))
  await salvarImportacao(revisao, { fonte: 'cartao', contaId: 'c', mesFatura: '2026-10', dados })
  const novas = (gravar.mock.calls[0]?.[0] ?? []) as LojaLembrada[]
  vi.restoreAllMocks()
  return { ...dados, memoria: [...new Map([...dados.memoria!, ...novas].map((m) => [m.loja, m])).values()] }
}

describe('memória das lojas', () => {
  it('conta as vezes e guarda a data mais recente', () => {
    const m = guardar(guardar([], lembranca('Zorbix Alfa', 'Bichos')), lembranca('Zorbix Alfa', 'Bichos', { origem: 'app', data: '2026-11-01' }))
    expect(m).toEqual([{ loja: 'zorbix alfa', categoriaId: 'Bichos', origem: 'voce', vezes: 2, ultima: '2026-11-01', palpitada: undefined }])
  })
  it('a sua escolha vale mais que a do app', () => {
    const m = guardar([], lembranca('Zorbix Alfa', 'Bichos'), lembranca('Zorbix Alfa', 'Lazer', { origem: 'app' }))
    expect(m[0].categoriaId).toBe('Bichos')
    expect(guardar(m, lembranca('Zorbix Alfa', 'Lazer'))[0].categoriaId).toBe('Lazer')
  })
  it('não guarda frases do banco nem nomes de pessoas em Pix', () => {
    expect(lembrar([], [lembranca('Pix enviado Maria Silva', 'Lazer'), lembranca('Compra no débito', 'Lazer')])).toEqual([])
  })
  it('começa com o que já está salvo no app', () => {
    const lancamentos = [{ id: '1', tipo: 'despesa' as const, descricao: 'Zorbix Alfa', valor: 1, data: '2026-09-01', categoriaId: 'Bichos' }]
    expect(memoriaInicial({ lancamentos, regras: [{ id: 'r', contem: 'quenda', categoriaId: 'Lazer' }] }).map((m) => [m.loja, m.categoriaId, m.origem])).toEqual([['zorbix alfa', 'Bichos', 'app'], ['quenda', 'Lazer', 'voce']])
  })
})

describe('aprender a cada fatura', () => {
  it('lembra a loja mesmo sem nenhum lançamento salvo', async () => {
    const depois = await importar(vazio, [compra('Zorbix Alfa')], { 'Zorbix Alfa': 'Bichos' })
    const [l] = analisar([compra('Zorbix Alfa', '2026-11-05')], depois)
    expect([l.categoriaId, l.palpite]).toEqual(['Bichos', false])
  })
  it('duas lojas corrigidas ensinam a terceira', async () => {
    const depois = await importar(vazio, [compra('Zorbix Alfa'), compra('Zorbix Beta')], { 'Zorbix Alfa': 'Bichos', 'Zorbix Beta': 'Bichos' })
    const [l] = analisar([compra('Zorbix Gama')], depois)
    expect([l.categoriaId, l.palpite, l.palpitada]).toEqual(['Bichos', true, 'Bichos'])
  })
  it('palpite só aceito continua palpite e não ensina outras lojas', async () => {
    const ensinado = await importar(vazio, [compra('Zorbix Alfa'), compra('Zorbix Beta')], { 'Zorbix Alfa': 'Bichos', 'Zorbix Beta': 'Bichos' })
    const aceito = await importar(ensinado, [compra('Zorbix Quenda')])
    expect(aceito.memoria!.find((m) => m.loja === 'zorbix quenda')).toMatchObject({ origem: 'palpite', palpitada: 'Bichos' })
    expect(analisar([compra('Zorbix Quenda', '2026-11-05')], aceito)[0].palpite).toBe(true)
    const soPalpites = { ...aceito, memoria: aceito.memoria!.map((m) => ({ ...m, origem: 'palpite' as const })) }
    expect(analisar([compra('Zorbix Trevo')], soPalpites)[0].categoriaId).toBeUndefined()
  })
  it('corrigir um palpite conta como erro, e três erros calam a categoria', async () => {
    const ensinado = await importar(vazio, [compra('Zorbix Alfa'), compra('Zorbix Beta')], { 'Zorbix Alfa': 'Bichos', 'Zorbix Beta': 'Bichos' })
    const corrigido = await importar(ensinado, [compra('Zorbix Quenda')], { 'Zorbix Quenda': 'Lazer' })
    expect(placarDosPalpites(corrigido.memoria!)).toEqual({ certos: 0, errados: 1 })
    const erros = ['a', 'b', 'c'].map((k): LojaLembrada => ({ loja: `erro ${k}`, categoriaId: 'Lazer', origem: 'voce', vezes: 1, ultima: '', palpitada: 'Bichos' }))
    expect(criarPalpiteiro(categorias, ensinado.memoria!)('Zorbix Gama')).toBe('Bichos')
    expect(criarPalpiteiro(categorias, [...ensinado.memoria!, ...erros])('Zorbix Gama')).toBeUndefined()
  })
  it('usa a lista do app para nomes parecidos, já na primeira fatura', () => {
    for (const nome of ['Drogal', 'Farmavida', 'Fisio Center']) {
      const [l] = analisar([compra(nome)], vazio)
      expect([nome, l.categoriaId, l.palpite]).toEqual([nome, 'Saúde', true])
    }
  })
  it('não arrisca com um nome sem nada parecido', () => {
    for (const nome of ['Quenda Trevix', 'Wyk Jofu', 'Zambelli', 'Espaço Unhas', 'Metrópole Móveis', 'Tokio Marine', 'Farm Rio']) expect(analisar([compra(nome)], vazio)[0].categoriaId, nome).toBeUndefined()
  })
})
