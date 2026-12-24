import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent as KeyboardEventReact, type ReactNode } from 'react'
import { Check, ChevronLeft, ChevronRight, Ellipsis, X, type LucideIcon } from 'lucide-react'
import type { Categoria, Conta, Mes } from '../lib/types'
import { addMes, formatarCentavos, nomeMes, paraCentavos, type Centavos } from '../lib/format'
import { valorNum } from '../lib/importadores/util'

const FOCAVEIS = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]'

export function Modal({ titulo, aberto, fechar, children, largo }: { titulo: string; aberto: boolean; fechar: () => void; children: ReactNode; largo?: boolean }) {
  const idTitulo = useId()
  const caixa = useRef<HTMLDivElement>(null)
  const focoAnterior = useRef<Element | null>(null)
  if (aberto && !focoAnterior.current) focoAnterior.current = document.activeElement

  useEffect(() => {
    if (!aberto) return
    const f = (e: KeyboardEvent) => e.key === 'Escape' && fechar()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [aberto, fechar])

  useEffect(() => {
    const atual = caixa.current
    if (!aberto || !atual) return
    if (!atual.contains(document.activeElement)) atual.focus()
    return () => {
      requestAnimationFrame(() => {
        if (atual.isConnected) return
        const anterior = focoAnterior.current
        focoAnterior.current = null
        if (document.activeElement === document.body && anterior instanceof HTMLElement) anterior.focus()
      })
    }
  }, [aberto])

  const prenderFoco = (e: KeyboardEventReact) => {
    if (e.key !== 'Tab' || !caixa.current) return
    const itens = [...caixa.current.querySelectorAll<HTMLElement>(FOCAVEIS)]
    const saida = e.shiftKey ? itens[0] : itens[itens.length - 1]
    if (document.activeElement !== saida && !(e.shiftKey && document.activeElement === caixa.current)) return
    e.preventDefault()
    ;(e.shiftKey ? itens[itens.length - 1] : itens[0])?.focus()
  }

  if (!aberto) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && fechar()}>
      <div ref={caixa} role="dialog" aria-modal="true" aria-labelledby={idTitulo} tabIndex={-1} onKeyDown={prenderFoco}
        className={`max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl outline-none dark:bg-slate-900 sm:rounded-2xl ${largo ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id={idTitulo} className="min-w-0 break-words text-lg font-semibold">{titulo}</h2>
          <button className="btn-icone -mr-2 -mt-1" onClick={fechar} aria-label="Fechar"><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

export interface Acao { nome: string; Icone: LucideIcon; fazer: () => void; perigo?: boolean }

export function Acoes({ titulo, acoes }: { titulo: string; acoes: Acao[] }) {
  const [aberto, setAberto] = useState(false)
  const gatilho = useRef<HTMLButtonElement>(null)
  const fechar = useCallback(() => setAberto(false), [])
  const escolher = (fazer: () => void) => { gatilho.current?.focus(); fechar(); fazer() }
  return (
    <>
      <div className="hidden shrink-0 md:flex">
        {acoes.map(({ nome, Icone, fazer, perigo }) => (
          <button key={nome} className={`btn-icone ${perigo ? 'hover:!text-rose-600' : ''}`} title={nome} aria-label={`${nome} ${titulo}`} onClick={fazer}><Icone size={17} /></button>
        ))}
      </div>
      <button ref={gatilho} className="btn-icone -mr-3 md:hidden" aria-label={`Opções de ${titulo}`} aria-haspopup="dialog" onClick={() => setAberto(true)}><Ellipsis size={20} /></button>
      <Modal titulo={titulo} aberto={aberto} fechar={fechar}>
        <ul className="space-y-1">
          {acoes.map(({ nome, Icone, fazer, perigo }) => (
            <li key={nome}>
              <button className={`btn-ghost min-h-12 w-full !justify-start gap-3 text-base ${perigo ? '!text-rose-600' : ''}`} onClick={() => escolher(fazer)}><Icone size={20} /> {nome}</button>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  )
}

export function Marcador({ pago, descricao, alternar }: { pago: boolean; descricao: string; alternar: () => void }) {
  const nome = pago ? 'Desmarcar como pago' : 'Marcar como pago'
  return (
    <button className="group/marca -ml-2.5 flex h-11 w-11 shrink-0 items-center justify-center" title={nome} aria-label={`${nome}: ${descricao}`} onClick={alternar}>
      <span className={`flex h-6 w-6 items-center justify-center rounded-full border-2 ${pago ? 'border-[var(--pago)] bg-[var(--pago)] text-slate-900 dark:text-slate-100' : 'border-[var(--controle)] text-transparent group-hover/marca:border-[var(--accent-texto)] group-hover/marca:text-accent'}`}>
        <Check size={14} strokeWidth={3} />
      </span>
    </button>
  )
}

const MAX_DIGITOS = 11

export function InputMoeda({ valor, onChange, onBlur, vazioQuandoZero, placeholder = 'R$ 0,00', autoFocus, id, className = '' }: {
  valor: Centavos
  onChange: (centavos: Centavos) => void
  onBlur?: () => void
  vazioQuandoZero?: boolean
  placeholder?: string
  autoFocus?: boolean
  id?: string
  className?: string
}) {
  const texto = vazioQuandoZero && !valor ? '' : `R$ ${formatarCentavos(valor)}`
  return (
    <input
      id={id}
      className={`input tabular-nums ${className}`}
      inputMode="numeric"
      autoComplete="off"
      autoFocus={autoFocus}
      placeholder={placeholder}
      value={texto}
      onBlur={onBlur}
      onChange={(e) => {
        const digitos = e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAX_DIGITOS)
        onChange(digitos ? Number(digitos) : 0)
      }}
      onPaste={(e) => {
        const colado = e.clipboardData.getData('text')
        const reais = valorNum(colado)
        if (Number.isFinite(reais)) { e.preventDefault(); onChange(Math.min(paraCentavos(Math.abs(reais)), 10 ** MAX_DIGITOS - 1)) }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Delete') { e.preventDefault(); onChange(0) }
      }}
      onFocus={(e) => { const el = e.currentTarget; requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length)) }}
      onClick={(e) => { const el = e.currentTarget; el.setSelectionRange(el.value.length, el.value.length) }}
    />
  )
}

export function Campo({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
    </label>
  )
}

export function SeletorMes({ mes, setMes }: { mes: Mes; setMes: (m: Mes) => void }) {
  return (
    <div className="-ml-3 flex shrink-0 items-center">
      <button className="btn-icone" onClick={() => setMes(addMes(mes, -1))} aria-label="Mês anterior"><ChevronLeft size={20} /></button>
      <span className="min-w-37 whitespace-nowrap text-center text-lg font-semibold tracking-tight md:min-w-48 md:text-[22px]" aria-live="polite">{nomeMes(mes)}</span>
      <button className="btn-icone" onClick={() => setMes(addMes(mes, 1))} aria-label="Próximo mês"><ChevronRight size={20} /></button>
    </div>
  )
}

export function SelectCategoria({ categorias, value, onChange, vazio = 'Sem categoria', extras = [], className = '' }: {
  categorias: Categoria[]; value?: string; onChange: (v: string) => void; vazio?: string
  extras?: { value: string; label: string }[]; className?: string
}) {
  return (
    <select className={`input ${className}`} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">{vazio}</option>
      {extras.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
      {categorias.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.nome}</option>)}
    </select>
  )
}

export function SelectConta({ contas, value, onChange, vazio = 'Sem conta' }: { contas: Conta[]; value?: string; onChange: (v: string) => void; vazio?: string }) {
  return (
    <select className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">{vazio}</option>
      {contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
    </select>
  )
}

export function BadgeCategoria({ cat }: { cat?: Categoria }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-[13px] text-slate-500">
      <span className={`h-2 w-2 shrink-0 rounded-full ${cat ? '' : 'border border-[var(--controle)]'}`} style={cat && { background: cat.cor }} />
      <span className="min-w-0 break-words">{cat ? `${cat.emoji} ${cat.nome}` : 'Sem categoria'}</span>
    </span>
  )
}

export function Vazio({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-slate-300 px-5 py-8 text-center text-[15px] text-slate-500 dark:border-slate-700">{children}</div>
}

export function Barra({ pct }: { pct: number }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
      <div className="h-full rounded-full bg-[var(--accent-barra)] transition-all" style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
    </div>
  )
}
