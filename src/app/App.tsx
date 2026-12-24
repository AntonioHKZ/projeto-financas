import { useCallback, useEffect, useMemo, useState, type AriaAttributes } from 'react'
import { LayoutDashboard, ReceiptText, CreditCard, Repeat, Upload, Settings, Plus, FileText, Ellipsis } from 'lucide-react'
import { AppCtx, type Edicao, type FiltrosExtrato, type Pagina } from './contexto'
import { mesDe } from '../lib/format'
import { useDados } from '../lib/useDados'
import { filtrarPorVisao, opcoesDeVisao, TODOS, visaoValida } from '../lib/visao'
import { ModalEdicao } from '../components/Formularios'
import { Dialogos } from '../components/Dialogos'
import { Modal } from '../components/ui'
import Painel from '../pages/Painel'
import Relatorio from '../pages/Relatorio'
import Extrato from '../pages/Extrato'
import Parcelados from '../pages/Parcelados'
import Assinaturas from '../pages/Assinaturas'
import Importar from '../pages/Importar'
import Configuracoes from '../pages/Configuracoes'

const PAGINAS: { id: Pagina; nome: string; Icone: typeof LayoutDashboard }[] = [
  { id: 'painel', nome: 'Painel', Icone: LayoutDashboard },
  { id: 'extrato', nome: 'Extrato', Icone: ReceiptText },
  { id: 'parcelados', nome: 'Parcelados', Icone: CreditCard },
  { id: 'assinaturas', nome: 'Assinaturas', Icone: Repeat },
  { id: 'importar', nome: 'Importar', Icone: Upload },
  { id: 'configuracoes', nome: 'Configurações', Icone: Settings },
  { id: 'relatorio', nome: 'Relatório', Icone: FileText },
]
const PAGINAS_DO_MES: Pagina[] = ['painel', 'extrato', 'parcelados', 'assinaturas']
const PAGINAS_EM_MAIS: Pagina[] = ['assinaturas', 'importar', 'configuracoes', 'relatorio']

const CADASTRO_DA_PAGINA: Partial<Record<Pagina, Edicao['tipo']>> = { parcelados: 'parcelado', assinaturas: 'recorrente' }

function ItemMenu({ id, nome, atual, ir }: { id: Pagina; nome: string; atual: Pagina; ir: (p: Pagina) => void }) {
  const ativa = id === atual
  return (
    <button onClick={() => ir(id)} aria-current={ativa ? 'page' : undefined}
      className={`flex min-h-10 w-full items-center border-l-[3px] px-3.5 text-left text-[15px] ${ativa ? 'border-[var(--accent-fundo)] font-semibold' : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-900 dark:hover:text-slate-100'}`}>
      {nome}
    </button>
  )
}

function ItemBarra({ nome, Icone, ativo, onClick, ...resto }: { nome: string; Icone: typeof LayoutDashboard; ativo: boolean; onClick: () => void } & AriaAttributes) {
  return (
    <button onClick={onClick} {...resto} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs ${ativo ? 'font-semibold text-accent' : 'text-slate-500'}`}>
      <Icone size={21} /> {nome}
    </button>
  )
}

function paginaDoHash(): Pagina {
  const h = location.hash.slice(1) as Pagina
  return PAGINAS.some((p) => p.id === h) ? h : 'painel'
}

export default function App() {
  const [pagina, setPagina] = useState<Pagina>(paginaDoHash)
  const [mes, setMes] = useState(mesDe())
  const [filtros, setFiltros] = useState<FiltrosExtrato>({})
  const [edicao, setEdicao] = useState<Edicao | null>(null)
  const [chaveEdicao, setChaveEdicao] = useState(0)
  const [maisAberto, setMaisAberto] = useState(false)
  const dados = useDados()
  const [visaoSalva, setVisaoSalva] = useState(() => { try { return localStorage.getItem('visao') ?? TODOS } catch { return TODOS } })
  const opcoesVisao = useMemo(() => opcoesDeVisao(dados), [dados.contas, dados.lancamentos, dados.parcelados, dados.recorrentes])
  const visao = visaoValida(visaoSalva, opcoesVisao)
  const setVisao = useCallback((v: string) => {
    setVisaoSalva(v)
    try { localStorage.setItem('visao', v) } catch {}
  }, [])
  useEffect(() => { if (dados.carregado && visao !== visaoSalva) setVisao(visao) }, [dados.carregado, visao, visaoSalva, setVisao])
  const dadosVisao = useMemo(() => filtrarPorVisao(dados, visao), [dados, visao])

  useEffect(() => {
    const f = () => setPagina(paginaDoHash())
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])

  const ir = useCallback((p: Pagina, f?: FiltrosExtrato) => {
    setFiltros(f ?? {})
    location.hash = p
    setPagina(p)
    window.scrollTo({ top: 0 })
  }, [])

  const editar = useCallback((e: Edicao) => {
    setChaveEdicao((k) => k + 1)
    setEdicao(e)
  }, [])

  const novo = useCallback(() => editar({ tipo: CADASTRO_DA_PAGINA[pagina] ?? 'lancamento' }), [editar, pagina])
  const fecharMais = useCallback(() => setMaisAberto(false), [])

  const ctx = useMemo(() => ({ mes, setMes, ir, filtrosIniciais: filtros, editar, novo, visao, setVisao, opcoesVisao }), [mes, ir, filtros, editar, novo, visao, setVisao, opcoesVisao])
  const doMes = PAGINAS.filter((p) => PAGINAS_DO_MES.includes(p.id))
  const demais = PAGINAS.filter((p) => !PAGINAS_DO_MES.includes(p.id))

  return (
    <AppCtx.Provider value={ctx}>
      <div className="mx-auto flex min-h-screen max-w-[1440px]">
        <aside className="sticky top-0 hidden h-screen w-48 shrink-0 flex-col overflow-y-auto py-8 pl-4 md:flex lg:w-52 lg:pl-6 print:hidden">
          <p className="mb-6 pl-4 text-lg font-semibold">Finanças</p>
          <nav aria-label="Menu" className="space-y-5">
            <div>{doMes.map((p) => <ItemMenu key={p.id} id={p.id} nome={p.nome} atual={pagina} ir={ir} />)}</div>
            <div>{demais.map((p) => <ItemMenu key={p.id} id={p.id} nome={p.nome} atual={pagina} ir={ir} />)}</div>
          </nav>
        </aside>

        <main className="min-w-0 flex-1 px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-3 md:pb-12 md:pl-6 md:pr-8 md:pt-7 lg:pl-8 lg:pr-10 print:p-0">
          {!dados.carregado ? <p className="text-slate-500">Carregando…</p> : (
            <>
              {pagina === 'painel' && <Painel dados={dadosVisao} />}
              {pagina === 'relatorio' && <Relatorio dados={dadosVisao} />}
              {pagina === 'extrato' && <Extrato dados={dadosVisao} />}
              {pagina === 'parcelados' && <Parcelados dados={dadosVisao} />}
              {pagina === 'assinaturas' && <Assinaturas dados={dadosVisao} />}
              {pagina === 'importar' && <Importar dados={dados} />}
              {pagina === 'configuracoes' && <Configuracoes dados={dados} />}
            </>
          )}
        </main>

        <nav aria-label="Menu" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] dark:border-slate-800 dark:bg-slate-900 md:hidden print:hidden">
          <ItemBarra nome="Painel" Icone={LayoutDashboard} ativo={pagina === 'painel'} aria-current={pagina === 'painel' ? 'page' : undefined} onClick={() => ir('painel')} />
          <ItemBarra nome="Extrato" Icone={ReceiptText} ativo={pagina === 'extrato'} aria-current={pagina === 'extrato' ? 'page' : undefined} onClick={() => ir('extrato')} />
          <button onClick={novo} className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs text-slate-500">
            <span className="flex h-7 w-12 items-center justify-center rounded-full bg-[var(--accent-fundo)] text-[var(--accent-letra)]"><Plus size={20} /></span> Novo
          </button>
          <ItemBarra nome="Parcelas" Icone={CreditCard} ativo={pagina === 'parcelados'} aria-current={pagina === 'parcelados' ? 'page' : undefined} onClick={() => ir('parcelados')} />
          <ItemBarra nome="Mais" Icone={Ellipsis} ativo={PAGINAS_EM_MAIS.includes(pagina)} aria-haspopup="dialog" aria-expanded={maisAberto} onClick={() => setMaisAberto(true)} />
        </nav>
      </div>
      <Modal titulo="Mais" aberto={maisAberto} fechar={fecharMais}>
        <ul className="space-y-1">
          {PAGINAS.filter((p) => PAGINAS_EM_MAIS.includes(p.id)).map(({ id, nome, Icone }) => (
            <li key={id}>
              <button className={`btn-ghost min-h-12 w-full !justify-start gap-3 text-base ${pagina === id ? '!text-accent' : ''}`} aria-current={pagina === id ? 'page' : undefined} onClick={() => { fecharMais(); ir(id) }}><Icone size={20} /> {nome}</button>
            </li>
          ))}
        </ul>
      </Modal>
      <ModalEdicao key={chaveEdicao} edicao={edicao} fechar={() => setEdicao(null)} dados={dados} />
      <Dialogos />
    </AppCtx.Provider>
  )
}
