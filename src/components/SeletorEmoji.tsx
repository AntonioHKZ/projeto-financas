import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { buscarEmojis, emojiNaLista, mesmoEmoji, type GrupoEmojis } from '../lib/emojis'
import { Modal } from './ui'

interface Props { emoji: string; nome: string; escolher: (emoji: string) => void }

export function SeletorEmoji({ emoji, nome, escolher }: Props) {
  const [aberto, setAberto] = useState(false)
  const botao = useRef<HTMLButtonElement>(null)
  const fechar = () => {
    setAberto(false)
    setTimeout(() => botao.current?.focus())
  }
  return (
    <>
      <button ref={botao} type="button" className="btn-outline w-full min-w-0 !px-1 !py-0 !text-lg" aria-haspopup="dialog"
        aria-label={`Trocar emoji de ${nome}, atual ${emoji}`} title="Trocar emoji" onClick={() => setAberto(true)}>
        <span className="truncate">{emoji}</span>
      </button>
      {aberto && createPortal(
        <Modal aberto titulo={`Emoji de ${nome}`} fechar={fechar}>
          <Quadro atual={emoji} escolher={(novo) => { if (!mesmoEmoji(novo, emoji)) escolher(novo); fechar() }} />
        </Modal>,
        document.body,
      )}
    </>
  )
}

function vizinho(botoes: HTMLElement[], atual: HTMLElement, tecla: string): HTMLElement | undefined {
  const i = botoes.indexOf(atual)
  if (tecla === 'ArrowRight') return botoes[i + 1]
  if (tecla === 'ArrowLeft') return botoes[i - 1]
  if (tecla === 'Home') return botoes[0]
  if (tecla === 'End') return botoes[botoes.length - 1]
  const { top, left } = atual.getBoundingClientRect()
  const sentido = tecla === 'ArrowDown' ? 1 : -1
  return botoes
    .map((botao) => ({ botao, r: botao.getBoundingClientRect() }))
    .filter(({ r }) => (r.top - top) * sentido > 1)
    .sort((a, b) => (a.r.top - b.r.top) * sentido || Math.abs(a.r.left - left) - Math.abs(b.r.left - left))[0]?.botao
}

const TECLAS = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End']

function Quadro({ atual, escolher }: { atual: string; escolher: (emoji: string) => void }) {
  const [busca, setBusca] = useState('')
  const [focado, setFocado] = useState(atual)
  const lista = useRef<HTMLDivElement>(null)
  const campo = useRef<HTMLInputElement>(null)

  const botoes = () => [...(lista.current?.querySelectorAll('button') ?? [])]

  useEffect(() => {
    const marcado = botoes().find((b) => b.getAttribute('aria-pressed') === 'true')
    marcado?.focus({ preventScroll: true })
    marcado?.scrollIntoView({ block: 'center' })
  }, [])

  const foraDaLista: GrupoEmojis[] = emojiNaLista(atual) || busca.trim()
    ? [] : [{ nome: 'Emoji atual', emojis: [{ emoji: atual, nome: `Emoji atual ${atual}`, termos: '' }] }]
  const grupos = [...foraDaLista, ...buscarEmojis(busca)]
  const visiveis = grupos.flatMap((g) => g.emojis.map((e) => e.emoji))
  const parada = visiveis.find((e) => mesmoEmoji(e, focado)) ?? visiveis[0]

  const andar = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault()
      e.stopPropagation()
      campo.current?.focus()
      return
    }
    if (!TECLAS.includes(e.key)) return
    e.preventDefault()
    const destino = vizinho(botoes(), e.target as HTMLElement, e.key)
    if (destino) destino.focus()
    else if (e.key === 'ArrowUp') campo.current?.focus()
  }

  return (
    <div>
      <input ref={campo} className="input mb-3" aria-label="Buscar emoji" placeholder="Buscar: mercado, casa, viagem…" autoComplete="off"
        value={busca} onChange={(e) => setBusca(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); botoes()[0]?.focus() } }} />
      <div ref={lista} className="-mx-1 h-[55vh] max-h-[28rem] space-y-4 overflow-y-auto px-1 pb-1" onKeyDown={andar}>
        {grupos.map((g) => (
          <div key={g.nome} role="group" aria-label={g.nome}>
            <span className="label" aria-hidden="true">{g.nome}</span>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1">
              {g.emojis.map((e) => {
                const marcado = mesmoEmoji(e.emoji, atual)
                return (
                  <button key={e.emoji} type="button" aria-label={e.nome} title={e.nome} aria-pressed={marcado}
                    tabIndex={e.emoji === parada ? 0 : -1} onFocus={() => setFocado(e.emoji)} onClick={() => escolher(e.emoji)}
                    className={`btn-ghost h-11 min-w-0 scroll-my-8 !p-0 !text-2xl ${marcado ? 'bg-[var(--accent)]/15 ring-2 ring-inset ring-[var(--accent-texto)]' : ''}`}>
                    <span className="truncate">{e.emoji}</span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
        {grupos.length === 0 && <p role="status" className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">Nenhum emoji encontrado. Tente outra palavra.</p>}
      </div>
    </div>
  )
}
