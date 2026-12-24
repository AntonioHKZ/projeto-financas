import { useMemo, useRef, useState } from 'react'
import { Moon, Sun, Plus, Trash2, Download, Upload, Sparkles, AlertTriangle, ChevronDown } from 'lucide-react'
import { Cabecalho } from '../components/Cabecalho'
import { aplicarDestaque, aplicarTema, CORES_DESTAQUE, destaqueAtual, temaAtual } from '../app/tema'
import { apagarTudo, CATEGORIAS_PADRAO, criarSugestoes, db, exportarTudo, migrarBackup, substituirTudo, VERSAO_BACKUP } from '../lib/db'
import { categoriaComMesmoNome, categoriaParaSugestao, categoriasRepetidas, juntarCategorias, mudancaDeNome, nomeLivre, usoDaCategoria } from '../lib/categorias'
import { lojaDe, placarDosPalpites } from '../lib/memoria'
import { PALAVRAS } from '../lib/categorizacao'
import { carregarExemplo } from '../lib/exemplo'
import { hojeISO, uid, type Centavos } from '../lib/format'
import type { Categoria, Conta, Dados, LojaLembrada, Regra } from '../lib/types'
import { InputMoeda } from '../components/ui'
import { SeletorEmoji } from '../components/SeletorEmoji'
import { avisar, confirmar } from '../components/Dialogos'
import { bancoDaConta } from '../lib/visao'

const BANCOS_CONHECIDOS = ['Nubank', 'Inter', 'Itaú', 'Bradesco', 'Santander', 'Banco do Brasil', 'Caixa', 'C6 Bank', 'PicPay', 'Mercado Pago', 'BTG', 'XP', 'Sicredi', 'Sicoob', 'Neon', 'PagBank']

const temDados = (d: Dados) => d.lancamentos.length + d.parcelados.length + d.recorrentes.length + d.categorias.length + d.contas.length > 0

export default function Configuracoes({ dados }: { dados: Dados }) {
  const [tema, setTema] = useState(temaAtual())
  const [destaque, setDestaque] = useState(destaqueAtual())
  const arquivo = useRef<HTMLInputElement>(null)

  const trocarTema = (t: 'claro' | 'escuro') => { setTema(t); aplicarTema(t) }
  const trocarDestaque = (c: string) => { setDestaque(c); aplicarDestaque(c) }

  const exportar = async () => {
    const blob = new Blob([JSON.stringify({ app: 'financas', versao: VERSAO_BACKUP, ...(await exportarTudo()) }, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `financas-backup-${hojeISO()}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const importar = async (f?: File) => {
    if (!f) return
    try {
      const d = JSON.parse(await f.text())
      if (!Array.isArray(d.categorias) || !Array.isArray(d.lancamentos)) throw new Error()
      const ok = await confirmar({
        titulo: 'Restaurar este backup?',
        mensagem: <>Todos os dados atuais serão <b>substituídos</b> pelos do arquivo <b>{f.name}</b>.</>,
        acao: 'Restaurar', perigo: true,
      })
      if (ok) {
        await substituirTudo(migrarBackup(d))
        avisar('Backup restaurado.')
      }
    } catch {
      avisar('Esse arquivo não é um backup válido do app.', 'erro')
    }
    if (arquivo.current) arquivo.current.value = ''
  }

  return (
    <div>
      <Cabecalho titulo="Configurações" comMes={false} comVisao={false} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 font-semibold">Aparência</h2>
          <div className="mb-4 grid grid-cols-2 gap-2">
            <button className={tema === 'claro' ? 'btn-primary' : 'btn-outline'} onClick={() => trocarTema('claro')}><Sun size={16} /> Claro</button>
            <button className={tema === 'escuro' ? 'btn-primary' : 'btn-outline'} onClick={() => trocarTema('escuro')}><Moon size={16} /> Escuro</button>
          </div>
          <span className="label">Cor de destaque</span>
          <div className="flex flex-wrap items-center gap-2">
            {CORES_DESTAQUE.map((c) => (
              <button key={c} onClick={() => trocarDestaque(c)} aria-label={c}
                className={`h-8 w-8 max-md:h-11 max-md:w-11 rounded-full ring-offset-2 ring-offset-white dark:ring-offset-slate-900 ${destaque === c ? 'ring-2 ring-slate-400' : ''}`} style={{ background: c }} />
            ))}
            <input type="color" value={destaque} onChange={(e) => trocarDestaque(e.target.value)} className="h-8 w-10 max-md:h-11 max-md:w-11 cursor-pointer rounded border-0 bg-transparent" aria-label="Outra cor" title="Outra cor" />
          </div>
        </section>

        <section className="card">
          <h2 className="mb-3 font-semibold">Dados e backup</h2>
          <p className="mb-3 text-sm text-slate-500">Tudo fica salvo só neste navegador. Exporte um backup de vez em quando.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <button className="btn-outline" onClick={exportar}><Download size={16} /> Exportar backup (JSON)</button>
            <button className="btn-outline" onClick={() => arquivo.current?.click()}><Upload size={16} /> Importar backup</button>
            <input ref={arquivo} type="file" accept=".json,application/json" hidden onChange={(e) => importar(e.target.files?.[0])} />
            <button className="btn-outline" onClick={async () => {
              if (await confirmar({ titulo: 'Carregar dados fictícios?', mensagem: 'Os dados atuais serão substituídos por um exemplo para explorar o app.', acao: 'Carregar exemplo', perigo: temDados(dados) })) {
                await carregarExemplo(); avisar('Dados fictícios carregados.')
              }
            }}><Sparkles size={16} /> Carregar exemplo</button>
            <button className="btn-danger" onClick={async () => {
              if (await confirmar({ titulo: 'Apagar todos os dados?', mensagem: 'Lançamentos, parcelados, assinaturas, categorias, contas e o que o app aprendeu serão apagados. Não dá para desfazer, a não ser que você tenha um backup.', acao: 'Apagar tudo', perigo: true })) {
                await apagarTudo(); avisar('Todos os dados foram apagados.')
              }
            }}><AlertTriangle size={16} /> Apagar tudo</button>
          </div>
        </section>

        <Categorias dados={dados} />
        <Contas dados={dados} />
        <CategoriasAutomaticas dados={dados} />
      </div>
    </div>
  )
}

function useOrdemParada<T extends { id: string }>(itens: T[]): T[] {
  const ordem = useRef<string[]>([])
  return useMemo(() => {
    const novos = itens.map((i) => i.id).filter((id) => !ordem.current.includes(id))
    ordem.current = [...ordem.current, ...novos]
    const posicao = new Map(ordem.current.map((id, k) => [id, k]))
    return [...itens].sort((a, b) => posicao.get(a.id)! - posicao.get(b.id)!)
  }, [itens])
}

function Categorias({ dados }: { dados: Dados }) {
  const naTela = useOrdemParada(dados.categorias)
  const salvar = (c: Categoria, mud: Partial<Categoria>) => db.categorias.update(c.id, mud)
  const juntar = async (manter: Categoria, outras: Categoria[]) => {
    const ids = outras.map((c) => c.id)
    const itens = ids.reduce((s, id) => s + usoDaCategoria(id, dados), 0)
    const regras = dados.regras.filter((r) => ids.includes(r.categoriaId)).length
    const ok = await confirmar({
      titulo: `Juntar em ${manter.emoji} ${manter.nome}?`,
      mensagem: <>
        Já existe uma categoria com esse nome. {outras.map((c) => `${c.emoji} ${c.nome}`).join(', ')} {outras.length === 1 ? 'deixa' : 'deixam'} de existir, e tudo passa para <b>{manter.emoji} {manter.nome}</b>: {itens} {itens === 1 ? 'item' : 'itens'} e {regras} {regras === 1 ? 'loja aprendida' : 'lojas aprendidas'}. Não dá para desfazer.
      </>,
      acao: 'Juntar', cancelar: 'Voltar', perigo: true,
    })
    if (!ok) return false
    try {
      await juntarCategorias(manter.id, ids)
      avisar(`Tudo agora está em ${manter.emoji} ${manter.nome}.`)
      return true
    } catch {
      avisar('Não consegui juntar as categorias. Nada foi alterado.', 'erro')
      return false
    }
  }
  const renomear = async (c: Categoria, campo: HTMLInputElement) => {
    const nome = campo.value.trim()
    if (nome === c.nome) return
    const igual = nome ? categoriaComMesmoNome(nome, dados.categorias, c.id) : undefined
    if (!nome || (igual && !(await juntar(igual, [c])))) { campo.value = c.nome; return }
    if (!igual) await salvar(c, mudancaDeNome(c, nome))
  }
  const repetidas = categoriasRepetidas(dados)
  const excluir = async (c: Categoria) => {
    const uso = usoDaCategoria(c.id, dados)
    const aprendidas = new Set([...dados.regras.filter((r) => r.categoriaId === c.id).map((r) => lojaDe(r.contem)), ...(dados.memoria ?? []).filter((m) => m.categoriaId === c.id).map((m) => m.loja)]).size
    if (await confirmar({
      titulo: `Excluir a categoria ${c.emoji} ${c.nome}?`,
      mensagem: [
        uso && `Ela está em ${uso} ${uso === 1 ? 'item, que ficará' : 'itens, que ficarão'} sem categoria.`,
        aprendidas && `O app também esquece ${aprendidas} ${aprendidas === 1 ? 'loja que aprendeu' : 'lojas que aprendeu'} a pôr nela.`,
      ].filter(Boolean).join(' ') || undefined,
      acao: 'Excluir', perigo: true,
    })) {
      await db.categorias.delete(c.id)
      await db.regras.where('id').anyOf(dados.regras.filter((r) => r.categoriaId === c.id).map((r) => r.id)).delete()
      await db.memoria.where('categoriaId').equals(c.id).delete()
    }
  }
  return (
    <section className="card @container lg:col-span-2">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">Categorias</h2>
        <button className="btn-outline !py-1" onClick={() => db.categorias.add({ id: uid(), nome: nomeLivre('Nova categoria', dados.categorias), emoji: '🏷️', cor: '#64748b' })}><Plus size={14} /> Nova</button>
      </div>
      {dados.categorias.length === 0 && (
        <p className="mb-3 text-sm text-slate-500">Nenhuma categoria ainda. Crie as suas em “Nova” ou <button className="text-accent underline" onClick={() => criarSugestoes()}>use as sugeridas</button> (Alimentação, Mercado, Transporte…).</p>
      )}
      {repetidas.map((g) => (
        <div key={g.manter.id} className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-sm">
          <span className="min-w-0 flex-1 break-words">Repetidas: <b>{[g.manter, ...g.outras].map((c) => `${c.emoji} ${c.nome}`).join(', ')}</b></span>
          <button className="btn-outline !py-1" onClick={() => juntar(g.manter, g.outras)}>Juntar</button>
        </div>
      ))}
      <div className="mb-1 hidden grid-cols-[3rem_1fr_2.5rem_8.5rem_2.75rem] gap-2 text-xs text-slate-500 @lg:grid"><span>Emoji</span><span>Nome</span><span>Cor</span><span>Limite/mês</span><span /></div>
      <ul className="space-y-3 @lg:space-y-2">
        {naTela.map((c) => (
          <li key={c.id} className="grid grid-cols-[3rem_1fr_2.75rem] items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800 @lg:grid-cols-[3rem_1fr_2.5rem_8.5rem_2.75rem] @lg:border-0 @lg:pt-0">
            <SeletorEmoji emoji={c.emoji} nome={c.nome} escolher={(emoji) => salvar(c, { emoji })} />
            <input className="input col-span-2 @lg:col-span-1" aria-label="Nome da categoria" defaultValue={c.nome} onBlur={(e) => renomear(c, e.target)} />
            <input type="color" className="h-9 max-md:h-11 w-full cursor-pointer rounded bg-transparent" aria-label={`Cor de ${c.nome}`} defaultValue={c.cor} onBlur={(e) => salvar(c, { cor: e.target.value })} />
            <label className="relative flex items-center gap-2">
              <span className="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400 @lg:sr-only">Limite/mês</span>
              <CampoLimite key={c.limite ?? 0} valor={c.limite} salvar={(limite) => salvar(c, { limite })} />
            </label>
            <button className="btn-icone hover:!text-rose-500" aria-label={`Excluir ${c.nome}`} title="Excluir" onClick={() => excluir(c)}><Trash2 size={15} /></button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Contas({ dados }: { dados: Dados }) {
  const naTela = useOrdemParada(dados.contas)
  const salvar = (c: Conta, mud: Partial<Conta>) => db.contas.update(c.id, mud)
  return (
    <section className="card @container lg:col-span-2">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="font-semibold">Contas e cartões</h2>
        <button className="btn-outline !py-1" onClick={() => db.contas.add({ id: uid(), nome: 'Novo cartão', tipo: 'cartao', cor: '#0ea5e9', diaVencimento: 10 })}><Plus size={14} /> Nova</button>
      </div>
      <p className="mb-3 text-sm text-slate-500">O <b>banco</b> agrupa as contas na visão por banco (seletor no topo do Painel e do Extrato). Contas importadas já vêm com o banco preenchido.</p>
      <datalist id="bancos-conhecidos">{BANCOS_CONHECIDOS.map((b) => <option key={b} value={b} />)}</datalist>
      <div className="mb-1 hidden grid-cols-[1fr_9rem_6.5rem_2.75rem_4rem_2.75rem] gap-2 text-xs text-slate-500 @2xl:grid"><span>Nome</span><span>Banco</span><span>Tipo</span><span>Cor</span><span>Venc.</span><span /></div>
      <ul className="space-y-3 @2xl:space-y-2">
        {naTela.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800 @2xl:grid @2xl:grid-cols-[1fr_9rem_6.5rem_2.75rem_4rem_2.75rem] @2xl:border-0 @2xl:pt-0">
            <input className="input -order-2 min-w-0 flex-1 basis-[70%] @2xl:order-none" aria-label="Nome da conta" defaultValue={c.nome} onBlur={(e) => e.target.value.trim() && salvar(c, { nome: e.target.value.trim() })} />
            <input className="input !pr-1 min-w-0 flex-1 basis-[40%]" aria-label={`Banco de ${c.nome}`} list="bancos-conhecidos" placeholder={bancoDaConta({ ...c, banco: undefined }) ?? 'Banco'} defaultValue={c.banco ?? ''}
              onBlur={(e) => e.target.value.trim() !== (c.banco ?? '') && salvar(c, { banco: e.target.value.trim() || undefined })} />
            <select className="input min-w-0 flex-1 basis-24" aria-label={`Tipo de ${c.nome}`} value={c.tipo} onChange={(e) => salvar(c, { tipo: e.target.value as Conta['tipo'] })}>
              <option value="cartao">Cartão</option><option value="conta">Conta</option><option value="dinheiro">Dinheiro</option>
            </select>
            <input type="color" className="h-9 w-10 max-md:h-11 max-md:w-11 shrink-0 cursor-pointer rounded bg-transparent" aria-label={`Cor de ${c.nome}`} defaultValue={c.cor} onBlur={(e) => salvar(c, { cor: e.target.value })} />
            <label className="relative flex items-center gap-1.5">
              <span className="text-xs text-slate-500 dark:text-slate-400 @2xl:sr-only">Venc.</span>
              <input type="number" min={1} max={31} className="input !w-14 @2xl:!w-full" placeholder="—" defaultValue={c.diaVencimento ?? ''}
                onBlur={(e) => salvar(c, { diaVencimento: Number(e.target.value) || undefined })} />
            </label>
            <button className="btn-icone -order-1 hover:!text-rose-500 @2xl:order-none" aria-label={`Excluir ${c.nome}`} title="Excluir" onClick={async () => (await confirmar({ titulo: `Excluir ${c.nome}?`, mensagem: 'Os itens desta conta continuam no app, mas ficam sem conta.', acao: 'Excluir', perigo: true })) && db.contas.delete(c.id)}><Trash2 size={15} /></button>
          </li>
        ))}
      </ul>
    </section>
  )
}

const TOTAL_DE_PALAVRAS = new Set(Object.values(PALAVRAS).flat()).size
const REGRAS_VISIVEIS = 12

function CategoriasAutomaticas({ dados }: { dados: Dados }) {
  const [verLojas, setVerLojas] = useState(false)
  const emojiDe = (nome: string) => (categoriaParaSugestao(nome, dados.categorias) ?? CATEGORIAS_PADRAO.find((c) => c.nome === nome))?.emoji
  return (
    <section className="card @container lg:col-span-2">
      <h2 className="mb-1 font-semibold">Categorias automáticas</h2>
      <p className="text-sm text-slate-500 dark:text-slate-400">Ao importar, o app já reconhece sozinho <b>{TOTAL_DE_PALAVRAS} lojas e palavras</b> e sugere a categoria. Você não precisa configurar nada.</p>
      <button className="btn-ghost -ml-3 mt-1 min-h-11" aria-expanded={verLojas} aria-controls="lojas-conhecidas" onClick={() => setVerLojas(!verLojas)}>
        <ChevronDown size={16} className={`transition-transform ${verLojas ? 'rotate-180' : ''}`} /> {verLojas ? 'Esconder a lista' : 'Ver a lista'}
      </button>
      <div id="lojas-conhecidas" hidden={!verLojas}>
        <p className="mb-1 mt-2 text-xs text-slate-500 dark:text-slate-400">Toque em uma categoria. Acentos e maiúsculas não fazem diferença.</p>
        <div className="grid items-start gap-x-6 @2xl:grid-cols-2">
          {Object.entries(PALAVRAS).map(([nome, palavras]) => (
            <details key={nome} className="border-t border-slate-100 text-sm dark:border-slate-800">
              <summary className="cursor-pointer py-2.5">{emojiDe(nome)} {nome} <span className="text-slate-500 dark:text-slate-400">({palavras.length})</span></summary>
              <p className="break-words pb-3 text-slate-500 dark:text-slate-400">{palavras.join(', ')}</p>
            </details>
          ))}
        </div>
      </div>
      <Aprendidas dados={dados} />
      <Lembradas dados={dados} />
    </section>
  )
}

function Aprendidas({ dados }: { dados: Dados }) {
  const [verTodas, setVerTodas] = useState(false)
  const titulo = useRef<HTMLHeadingElement>(null)
  const regras = dados.regras
    .map((regra) => ({ regra, categoria: dados.categorias.find((c) => c.id === regra.categoriaId) }))
    .sort((a, b) => Number(!!a.categoria) - Number(!!b.categoria) || a.regra.contem.localeCompare(b.regra.contem, 'pt-BR'))
  const visiveis = verTodas ? regras : regras.slice(0, REGRAS_VISIVEIS)

  const apagar = async (regra: Regra, botao: HTMLButtonElement) => {
    const ok = await confirmar({
      titulo: `Esquecer “${regra.contem}”?`,
      mensagem: 'Os itens já salvos não mudam. Nas próximas importações, a sugestão vem dos seus itens anteriores ou das lojas que o app já conhece.',
      acao: 'Esquecer', perigo: true,
    })
    if (!ok) { botao.focus(); return }
    await db.regras.delete(regra.id)
    await db.memoria.delete(lojaDe(regra.contem))
    titulo.current?.focus()
    avisar('Pronto, o app esqueceu.')
  }

  return (
    <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
      <h3 ref={titulo} tabIndex={-1} className="mb-1 text-sm font-semibold outline-none">O que o app aprendeu com você</h3>
      <p className="text-sm text-slate-500 dark:text-slate-400">
        {regras.length === 0
          ? 'Nada ainda. Quando você corrige a categoria de uma loja, na importação ou no Extrato, o app lembra na próxima importação.'
          : 'O app usa estas categorias nas próximas importações. Se alguma estiver errada, apague.'}
      </p>
      {regras.length > 0 && (
        <ul className="mt-2 grid gap-x-6 @2xl:grid-cols-2">
          {visiveis.map(({ regra, categoria }) => (
            <li key={regra.id} className="flex items-center gap-2 border-b border-slate-100 py-0.5 text-sm dark:border-slate-800">
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                “{regra.contem}” <span aria-hidden="true">→</span><span className="sr-only">vai para</span>{' '}
                {categoria
                  ? <b className="font-medium">{categoria.emoji} {categoria.nome}</b>
                  : <span className="text-amber-600">categoria excluída, não é mais usada</span>}
              </span>
              <button className="btn-icone hover:!text-rose-500" aria-label={`Esquecer ${regra.contem}`} title="Apagar" onClick={(e) => apagar(regra, e.currentTarget)}><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
      )}
      {regras.length > REGRAS_VISIVEIS && (
        <button className="btn-ghost -ml-3 mt-1 min-h-11" aria-expanded={verTodas} onClick={() => setVerTodas(!verTodas)}>{verTodas ? 'Mostrar menos' : `Ver todas (${regras.length})`}</button>
      )}
    </div>
  )
}

function resumoDosPalpites(memoria: LojaLembrada[]): string {
  const { certos, errados } = placarDosPalpites(memoria)
  if (!certos && !errados) return ''
  return ` Palpites até agora: ${certos} ${certos === 1 ? 'mantido' : 'mantidos'} e ${errados} ${errados === 1 ? 'corrigido' : 'corrigidos'} por você.`
}

function Lembradas({ dados }: { dados: Dados }) {
  const [aberta, setAberta] = useState(false)
  const titulo = useRef<HTMLHeadingElement>(null)
  const memoria = dados.memoria ?? []
  const comRegra = new Set(dados.regras.map((r) => lojaDe(r.contem)))
  const lojas = memoria
    .filter((m) => !comRegra.has(m.loja))
    .map((m) => ({ ...m, categoria: dados.categorias.find((c) => c.id === m.categoriaId) }))
    .filter((m) => m.categoria)
    .sort((a, b) => a.loja.localeCompare(b.loja, 'pt-BR'))

  const esquecer = async (loja: string) => {
    await db.memoria.delete(loja)
    titulo.current?.focus()
    avisar(`“${loja}” saiu da memória.`)
  }
  const esquecerTodas = async () => {
    if (!(await confirmar({ titulo: 'Limpar a memória de lojas?', mensagem: 'Os itens já salvos e as suas correções acima não mudam. O app volta a aprender nas próximas importações.', acao: 'Limpar', perigo: true }))) return
    await db.memoria.clear()
    titulo.current?.focus()
    avisar('Memória limpa.')
  }

  return (
    <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
      <h3 ref={titulo} tabIndex={-1} className="mb-1 text-sm font-semibold outline-none">Memória de lojas</h3>
      <p className="text-sm text-slate-500 dark:text-slate-400">
        {lojas.length === 0
          ? 'Vazia por enquanto. A cada fatura importada, o app guarda as lojas e usa isso para dar palpites melhores.'
          : `O app lembra a categoria de ${lojas.length === 1 ? 'mais 1 loja' : `mais ${lojas.length} lojas`} e usa isso para dar palpites.${resumoDosPalpites(memoria)}`}
      </p>
      {lojas.length > 0 && (
        <>
          <button className="btn-ghost -ml-3 mt-1 min-h-11" aria-expanded={aberta} aria-controls="lojas-lembradas" onClick={() => setAberta(!aberta)}>
            <ChevronDown size={16} className={`transition-transform ${aberta ? 'rotate-180' : ''}`} /> {aberta ? 'Esconder as lojas' : 'Ver as lojas'}
          </button>
          <div id="lojas-lembradas" hidden={!aberta}>
            <ul className="grid gap-x-6 @2xl:grid-cols-2">
              {lojas.map((m) => (
                <li key={m.loja} className="flex items-center gap-2 border-b border-slate-100 py-0.5 text-sm dark:border-slate-800">
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    “{m.loja}” <span aria-hidden="true">→</span><span className="sr-only">vai para</span>{' '}
                    <b className="font-medium">{m.categoria!.emoji} {m.categoria!.nome}</b>
                    {m.origem === 'palpite' && <span className="text-slate-500 dark:text-slate-400"> (palpite)</span>}
                  </span>
                  <button className="btn-icone hover:!text-rose-500" aria-label={`Esquecer ${m.loja}`} title="Esquecer" onClick={() => esquecer(m.loja)}><Trash2 size={15} /></button>
                </li>
              ))}
            </ul>
            <button className="btn-ghost -ml-3 mt-1 min-h-11" onClick={esquecerTodas}><Trash2 size={16} /> Limpar a memória</button>
          </div>
        </>
      )}
    </div>
  )
}

function CampoLimite({ valor, salvar }: { valor?: Centavos; salvar: (v?: Centavos) => void }) {
  const [v, setV] = useState(valor ?? 0)
  return <InputMoeda valor={v} onChange={setV} vazioQuandoZero placeholder="—" onBlur={() => v !== (valor ?? 0) && salvar(v > 0 ? v : undefined)} />
}
