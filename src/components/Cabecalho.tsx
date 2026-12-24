import type { ReactNode } from 'react'
import { Landmark, Plus } from 'lucide-react'
import { useApp } from '../app/contexto'
import { mesDe, nomeMes } from '../lib/format'
import { SeletorMes } from './ui'

export function Cabecalho({ titulo, comMes = true, comVisao = true, extra }: { titulo: string; comMes?: boolean; comVisao?: boolean; extra?: ReactNode }) {
  const { mes, setMes, novo, visao, setVisao, opcoesVisao } = useApp()
  const atual = opcoesVisao.find((o) => o.id === visao)
  const outroMes = comMes && mes !== mesDe()
  return (
    <header className="mb-5 flex min-h-11 flex-wrap items-center justify-between gap-x-2 gap-y-1 md:mb-7">
      {comMes ? (
        <>
          <h1 className="sr-only">{titulo}, {nomeMes(mes).toLowerCase()}</h1>
          <SeletorMes mes={mes} setMes={setMes} />
        </>
      ) : <h1 className="font-titulo text-2xl font-semibold tracking-tight">{titulo}</h1>}
      <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
        {outroMes && <button className="btn-ghost hidden min-h-10 lg:mr-auto lg:inline-flex" onClick={() => setMes(mesDe())}>Voltar ao mês atual</button>}
        {comVisao && opcoesVisao.length >= 2 && (
          <label className="flex min-h-11 min-w-0 items-center gap-1.5 rounded-lg text-slate-500 hover:text-slate-900 has-focus-visible:outline-2 has-focus-visible:outline-[var(--accent-texto)] dark:hover:text-slate-100 md:min-h-10 md:px-2" title="Mostrar só um banco">
            <Landmark size={17} style={{ color: atual?.cor }} className="shrink-0" />
            <select className="min-h-11 min-w-0 max-w-36 cursor-pointer truncate bg-transparent text-sm font-medium outline-none *:bg-white *:text-slate-900 dark:*:bg-slate-900 dark:*:text-slate-100 md:min-h-10 md:max-w-56" value={visao} onChange={(e) => setVisao(e.target.value)} aria-label="Visão por banco">
              <option value="">Todos os bancos</option>
              {opcoesVisao.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
            </select>
          </label>
        )}
        {extra}
        <button className="btn-primary hidden !px-4 md:inline-flex" onClick={novo}><Plus size={17} /> Novo</button>
      </div>
      {outroMes && <button className="link basis-full lg:hidden" onClick={() => setMes(mesDe())}>Voltar ao mês atual</button>}
    </header>
  )
}
