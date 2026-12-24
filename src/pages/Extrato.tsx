import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Pencil, Search, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { SEM_CATEGORIA, useApp } from '../app/contexto'
import { Cabecalho } from '../components/Cabecalho'
import { Acoes, BadgeCategoria, Marcador, Modal, SelectCategoria, SelectConta, Vazio } from '../components/ui'
import { gerarMes, resumo } from '../lib/mes'
import { dataBR, moeda, normalizar } from '../lib/format'
import { alternarPago, excluirItem } from '../lib/acoes'
import { confirmar } from '../components/Dialogos'
import type { Categoria, Dados, ItemMes } from '../lib/types'

const STATUS = [{ id: '', nome: 'Todos' }, { id: 'pendente', nome: 'Falta pagar' }, { id: 'pago', nome: 'Pagos' }] as const
const NOME_RECORRENTE = { assinatura: 'assinatura', fixa: 'conta fixa', receita: 'receita fixa' }

function Linha({ i, categoria, alternar, editar, excluir }: { i: ItemMes; categoria?: Categoria; alternar: () => void; editar: () => void; excluir: () => void }) {
  const dia = dataBR(i.data).slice(0, 5)
  const detalhes = [
    i.parcelaInfo && `parcela ${i.parcelaInfo}`,
    i.recorrenteTipo && NOME_RECORRENTE[i.recorrenteTipo],
    i.dataOriginal && `compra em ${dataBR(i.dataOriginal)}`,
    i.previsao,
  ].filter(Boolean)
  return (
    <li data-item={i.key} tabIndex={-1} className="flex items-center gap-1.5 px-4 py-2 md:gap-2 md:px-5">
      <Marcador pago={i.pago} descricao={i.descricao} alternar={alternar} />
      <span className="hidden w-12 shrink-0 text-sm text-slate-500 md:block">{dia}</span>
      <div className="min-w-0 flex-1">
        <p className={`line-clamp-3 break-words leading-snug md:line-clamp-1 md:break-all ${i.pago ? 'text-slate-500' : ''}`} title={i.descricao}>{i.descricao}</p>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-[13px] text-slate-500">
          <span className="md:hidden">{dia}</span>
          <BadgeCategoria cat={categoria} />
          {detalhes.map((d) => <span key={d as string}>{d}</span>)}
        </div>
      </div>
      <span className={`shrink-0 whitespace-nowrap font-semibold ${i.tipo === 'receita' ? 'text-emerald-600' : i.pago ? 'text-slate-500' : ''}`}>{i.tipo === 'receita' ? '+' : ''}{moeda(i.valor)}</span>
      <Acoes titulo={i.descricao} acoes={[{ nome: 'Editar', Icone: Pencil, fazer: editar }, { nome: 'Excluir', Icone: Trash2, fazer: excluir, perigo: true }]} />
    </li>
  )
}

export default function Extrato({ dados }: { dados: Dados }) {
  const { mes, filtrosIniciais, editar } = useApp()
  const [busca, setBusca] = useState('')
  const [categoriaEscolhida, setCategoriaId] = useState(filtrosIniciais.categoriaId ?? '')
  const [contaEscolhida, setContaId] = useState(filtrosIniciais.contaId ?? '')
  const [status, setStatus] = useState<'' | 'pago' | 'pendente'>(filtrosIniciais.status ?? '')
  const [tipo, setTipo] = useState<'' | 'despesa' | 'receita'>('')
  const [filtrosAbertos, setFiltrosAbertos] = useState(false)
  const fecharFiltros = useCallback(() => setFiltrosAbertos(false), [])

  useEffect(() => {
    setCategoriaId(filtrosIniciais.categoriaId ?? '')
    setContaId(filtrosIniciais.contaId ?? '')
    setStatus(filtrosIniciais.status ?? '')
  }, [filtrosIniciais])

  const idsCategorias = useMemo(() => new Set(dados.categorias.map((c) => c.id)), [dados.categorias])
  const categoriaId = categoriaEscolhida === SEM_CATEGORIA || idsCategorias.has(categoriaEscolhida) ? categoriaEscolhida : ''
  const contaId = dados.contas.some((c) => c.id === contaEscolhida) ? contaEscolhida : ''
  const todos = useMemo(() => gerarMes(mes, dados), [mes, dados])
  const itens = useMemo(() => {
    const q = normalizar(busca)
    return todos.filter((i) =>
      (!q || normalizar(i.descricao).includes(q)) &&
      (!categoriaId || (categoriaId === SEM_CATEGORIA ? !idsCategorias.has(i.categoriaId ?? '') : i.categoriaId === categoriaId)) &&
      (!contaId || (i.contaId ?? '') === contaId) &&
      (!status || (status === 'pago' ? i.pago : !i.pago && i.tipo === 'despesa')) &&
      (!tipo || i.tipo === tipo))
  }, [todos, busca, categoriaId, contaId, status, tipo, idsCategorias])

  const grupos = useMemo(() => {
    const m = new Map<string, ItemMes[]>()
    for (const i of itens) m.set(i.contaId ?? '', [...(m.get(i.contaId ?? '') ?? []), i])
    return [...m.entries()].map(([id, its]) => ({ conta: dados.contas.find((c) => c.id === id), id, itens: its }))
      .sort((a, b) => (a.conta?.nome ?? 'zzz').localeCompare(b.conta?.nome ?? 'zzz'))
  }, [itens, dados.contas])

  const lista = useRef<HTMLDivElement>(null)
  const excluido = useRef<{ key: string; vizinho?: string } | null>(null)
  useEffect(() => {
    const e = excluido.current
    if (!e || itens.some((i) => i.key === e.key)) return
    excluido.current = null
    const linha = [...(lista.current?.querySelectorAll<HTMLElement>('[data-item]') ?? [])].find((l) => l.dataset.item === e.vizinho)
    ;(linha ?? lista.current)?.focus()
  }, [itens])

  const r = resumo(itens)
  const temFiltro = busca || categoriaId || contaId || status || tipo

  const abrirEdicao = (i: ItemMes) => {
    if (i.origem === 'avulso') editar({ tipo: 'lancamento', item: dados.lancamentos.find((l) => l.id === i.refId) })
    else if (i.origem === 'parcela') editar({ tipo: 'parcelado', item: dados.parcelados.find((p) => p.id === i.refId) })
    else editar({ tipo: 'recorrente', item: dados.recorrentes.find((x) => x.id === i.refId) })
  }

  const excluir = async (i: ItemMes) => {
    const mensagem = i.origem === 'avulso' ? `${moeda(i.valor)} em ${dataBR(i.data)}.`
      : i.origem === 'parcela' ? 'É uma compra parcelada: todas as parcelas serão excluídas, não só a deste mês.'
      : 'É um item recorrente: ele some de todos os meses. Para só parar de cobrar daqui pra frente, use “Cancelar” em Assinaturas.'
    if (await confirmar({ titulo: `Excluir ${i.descricao}?`, mensagem, acao: 'Excluir', perigo: true })) {
      const ordem = grupos.flatMap((g) => g.itens)
      const k = ordem.findIndex((o) => o.key === i.key)
      excluido.current = { key: i.key, vizinho: (ordem[k + 1] ?? ordem[k - 1])?.key }
      await excluirItem(i)
    }
  }

  const limpar = () => { setBusca(''); setCategoriaId(''); setContaId(''); setStatus(''); setTipo('') }
  const nomeDaCategoria = categoriaId === SEM_CATEGORIA ? 'Sem categoria' : dados.categorias.find((c) => c.id === categoriaId)?.nome
  const ativos = [
    { nome: STATUS.find((s) => s.id === status)?.nome, ativo: status, tirar: () => setStatus('') },
    { nome: nomeDaCategoria, ativo: categoriaId, tirar: () => setCategoriaId('') },
    { nome: dados.contas.find((c) => c.id === contaId)?.nome, ativo: contaId, tirar: () => setContaId('') },
    { nome: tipo === 'despesa' ? 'Só despesas' : 'Só receitas', ativo: tipo, tirar: () => setTipo('') },
  ].filter((f) => f.ativo)

  const situacao = (
    <div role="group" aria-label="Situação" className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
      {STATUS.map((s) => (
        <button key={s.id} aria-pressed={status === s.id} onClick={() => setStatus(s.id)}
          className={`min-h-10 whitespace-nowrap rounded-md px-3 text-sm md:min-h-8 ${status === s.id ? 'bg-white font-semibold dark:bg-slate-950' : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-100'}`}>
          {s.nome}
        </button>
      ))}
    </div>
  )
  const listas = (
    <>
      <label className="block min-w-0"><span className="sr-only">Categoria</span><SelectCategoria categorias={dados.categorias} value={categoriaId} onChange={setCategoriaId} vazio="Todas as categorias" extras={[{ value: SEM_CATEGORIA, label: '⚪ Sem categoria' }]} /></label>
      <label className="block min-w-0"><span className="sr-only">Conta ou cartão</span><SelectConta contas={dados.contas} value={contaId} onChange={setContaId} vazio="Todas as contas" /></label>
      <select className="input" aria-label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)}>
        <option value="">Despesas e receitas</option><option value="despesa">Só despesas</option><option value="receita">Só receitas</option>
      </select>
    </>
  )

  return (
    <div className="text-[15px]">
      <Cabecalho titulo="Extrato" />

      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-0 flex-1">
          <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input className="input !pl-9" placeholder="Buscar" aria-label="Buscar pela descrição" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <div className="hidden md:block">{situacao}</div>
        <button className="btn-outline bg-white dark:bg-slate-900 md:hidden" aria-haspopup="dialog" onClick={() => setFiltrosAbertos(true)}>
          <SlidersHorizontal size={17} /> Filtros{ativos.length > 0 && <span className="rounded-full bg-[var(--accent-fundo)] px-2 text-[13px] font-semibold text-[var(--accent-letra)]" aria-label={`${ativos.length} ${ativos.length === 1 ? 'ativo' : 'ativos'}`}>{ativos.length}</span>}
        </button>
      </div>
      <div className="mt-2 hidden grid-cols-3 gap-2 md:grid">{listas}</div>

      <Modal titulo="Filtros" aberto={filtrosAbertos} fechar={fecharFiltros}>
        <div className="space-y-3">{situacao}{listas}</div>
        <div className="mt-5 flex gap-2">
          <button className="btn-outline flex-1" disabled={!ativos.length} onClick={limpar}>Limpar</button>
          <button className="btn-primary flex-1" onClick={fecharFiltros}>Ver {itens.length} {itens.length === 1 ? 'item' : 'itens'}</button>
        </div>
      </Modal>

      {temFiltro && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {ativos.map((f) => (
            <button key={f.nome} className="btn min-h-11 max-w-full bg-slate-100 dark:bg-slate-800 md:min-h-9 md:!py-1" aria-label={`Tirar o filtro ${f.nome}`} onClick={f.tirar}><span className="truncate">{f.nome}</span> <X size={15} className="shrink-0" /></button>
          ))}
          <button className="btn-ghost min-h-11 md:min-h-9 md:!py-1" onClick={limpar}>Limpar filtros</button>
        </div>
      )}

      <dl className="my-5 flex flex-wrap justify-between gap-x-4 gap-y-2 md:justify-start md:gap-x-8">
        {[['Entra', r.receitas], ['Sai', r.despesas], ['Falta pagar', r.aPagar]].map(([nome, valor]) => (
          <div key={nome}><dt className="text-sm text-slate-500">{nome}</dt><dd className="font-semibold md:text-lg">{moeda(valor as number)}</dd></div>
        ))}
      </dl>

      <div ref={lista} tabIndex={-1} className="outline-none">
      {grupos.length === 0 ? <Vazio>{temFiltro ? 'Nada com esses filtros.' : 'Nada neste mês. Use “Novo” para cadastrar ou importe o extrato do seu banco.'}</Vazio> : (
        <div className="space-y-4">
          {grupos.map((g) => {
            const total = g.itens.reduce((s, i) => s + (i.tipo === 'despesa' ? i.valor : 0), 0)
            const pendente = g.itens.reduce((s, i) => s + (i.tipo === 'despesa' && !i.pago ? i.valor : 0), 0)
            return (
              <section key={g.id} className="card overflow-hidden !px-0 !py-1">
                <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-4 py-3 md:px-5">
                  <h2 className="flex min-w-0 items-baseline gap-2 text-[17px] font-semibold">
                    <span className={`h-3 w-3 shrink-0 self-center rounded-[3px] ${g.conta ? '' : 'border border-[var(--controle)]'}`} style={g.conta && { background: g.conta.cor }} />
                    <span className="min-w-0 break-words">{g.conta?.nome ?? 'Sem conta'} {g.conta?.tipo === 'cartao' && g.conta.diaVencimento && <span className="text-sm font-normal text-slate-500">vence dia {g.conta.diaVencimento}</span>}</span>
                  </h2>
                  <p className="text-sm text-slate-500">
                    {total > 0 && <>{g.conta?.tipo === 'cartao' ? 'Fatura' : 'Total'} <b className="font-semibold text-slate-900 dark:text-slate-100">{moeda(total)}</b>{pendente > 0 ? (pendente === total ? ', falta pagar' : `, falta ${moeda(pendente)}`) : ', tudo pago'}</>}
                  </p>
                </header>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {g.itens.map((i) => (
                    <Linha key={i.key} i={i} categoria={dados.categorias.find((c) => c.id === i.categoriaId)} alternar={() => alternarPago(i, mes)} editar={() => abrirEdicao(i)} excluir={() => excluir(i)} />
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      )}
      </div>
    </div>
  )
}
