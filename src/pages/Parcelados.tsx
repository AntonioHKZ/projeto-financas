import { useMemo } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { useApp } from '../app/contexto'
import { Cabecalho } from '../components/Cabecalho'
import { Acoes, Barra, BadgeCategoria, Vazio } from '../components/ui'
import { addMes, diffMes, mesDe, moeda, nomeMes } from '../lib/format'
import { isPagoMapa, parcelaNoMes, totalDaCompra, ultimoMes, valorDaParcela } from '../lib/mes'
import { db } from '../lib/db'
import { confirmar } from '../components/Dialogos'
import type { Categoria, Dados, Parcelado } from '../lib/types'

function info(p: Parcelado) {
  let pagas = 0, restante = 0
  for (let n = 1; n <= p.parcelas; n++) {
    if (isPagoMapa(p.pagos, addMes(p.primeiroMes, n - 1))) pagas++
    else restante += valorDaParcela(p, n)
  }
  return { pagas, restantes: p.parcelas - pagas, restante, fim: ultimoMes(p) }
}

type Compra = ReturnType<typeof info> & { p: Parcelado }

function Linha({ x, categoria, conta, editar }: { x: Compra; categoria?: Categoria; conta?: string; editar: () => void }) {
  const { p, pagas, restantes, restante, fim } = x
  const excluir = async () => {
    if (await confirmar({ titulo: `Excluir ${p.descricao}?`, mensagem: `Todas as ${p.parcelas} parcelas saem do app.`, acao: 'Excluir', perigo: true })) await db.parcelados.delete(p.id)
  }
  return (
    <li className="px-4 py-3 md:px-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className={`break-words font-semibold leading-snug ${restantes ? '' : 'text-slate-500'}`}>{p.descricao}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-[13px] text-slate-500"><BadgeCategoria cat={categoria} />{conta && <span>{conta}</span>}</div>
        </div>
        <p className="shrink-0 text-right">
          <b className="font-semibold">{moeda(restantes ? restante : totalDaCompra(p))}</b>
          <span className="block text-[13px] text-slate-500">{restantes ? 'falta pagar' : 'pago'}</span>
        </p>
        <div className="-my-1"><Acoes titulo={p.descricao} acoes={[{ nome: 'Editar', Icone: Pencil, fazer: editar }, { nome: 'Excluir', Icone: Trash2, fazer: excluir, perigo: true }]} /></div>
      </div>
      <div className="mb-1.5 mt-2"><Barra pct={(pagas / p.parcelas) * 100} /></div>
      <p className="flex flex-wrap justify-between gap-x-3 text-[13px] text-slate-500">
        <span>{pagas} de {p.parcelas} pagas, {moeda(p.valorParcela)} cada{p.valorPrimeira !== undefined && `, a 1ª de ${moeda(p.valorPrimeira)}`}</span>
        <span>{diffMes(mesDe(), fim) < 0 ? 'terminou' : 'termina'} em {nomeMes(fim).toLowerCase()}</span>
      </p>
    </li>
  )
}

export default function Parcelados({ dados }: { dados: Dados }) {
  const { editar } = useApp()
  const hoje = mesDe()
  const lista = useMemo(() => dados.parcelados.map((p) => ({ p, ...info(p) })).sort((a, b) => a.fim.localeCompare(b.fim)), [dados.parcelados])
  const ativos = lista.filter((x) => x.restantes > 0)
  const quitados = lista.filter((x) => x.restantes === 0)
  const totalRestante = ativos.reduce((s, x) => s + x.restante, 0)
  const desteMes = dados.parcelados.filter((p) => parcelaNoMes(p, hoje))
  const mensalAtual = desteMes.reduce((s, p) => s + valorDaParcela(p, parcelaNoMes(p, hoje)!), 0)

  const alivio = useMemo(() => {
    const m = new Map<string, { valor: number; nomes: string[] }>()
    for (const p of dados.parcelados) {
      const fim = ultimoMes(p)
      if (diffMes(hoje, fim) < 0) continue
      const mesAlivio = addMes(fim, 1)
      const e = m.get(mesAlivio) ?? { valor: 0, nomes: [] }
      e.valor += p.valorParcela
      e.nomes.push(p.descricao)
      m.set(mesAlivio, e)
    }
    let acumulado = 0
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([mes, e]) => ({ mes, ...e, acumulado: (acumulado += e.valor) }))
  }, [dados.parcelados, hoje])

  const linhas = (itens: Compra[]) => (
    <ul className="card divide-y divide-slate-100 !px-0 !py-1 dark:divide-slate-800">
      {itens.map((x) => <Linha key={x.p.id} x={x} categoria={dados.categorias.find((c) => c.id === x.p.categoriaId)} conta={dados.contas.find((c) => c.id === x.p.contaId)?.nome} editar={() => editar({ tipo: 'parcelado', item: x.p })} />)}
    </ul>
  )

  return (
    <div className="text-[15px]">
      <Cabecalho titulo="Parcelados" comMes={false} />
      <section className="mb-7">
        <p className="text-base text-slate-500">Falta pagar em parcelas</p>
        <p className="font-titulo text-4xl font-semibold leading-tight tracking-[-0.03em] md:text-5xl">{moeda(totalRestante)}</p>
        <p className="mt-2 text-slate-500">{desteMes.length > 0 ? <><b className="font-semibold text-slate-900 dark:text-slate-100">{moeda(mensalAtual)}</b> em parcelas neste mês, de {desteMes.length} {desteMes.length === 1 ? 'compra' : 'compras'}.</> : 'Nenhuma parcela cai neste mês.'}</p>
      </section>

      <div className="grid grid-cols-1 items-start gap-4 md:gap-5 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          {ativos.length === 0 ? <Vazio>Nenhuma compra parcelada em andamento.</Vazio> : linhas(ativos)}
          {quitados.length > 0 && (
            <details className="mt-3">
              <summary className="min-h-11 py-3 text-slate-500">Quitados ({quitados.length})</summary>
              {linhas(quitados)}
            </details>
          )}
        </div>
        <section className="card min-w-0 md:!px-6 md:!py-5">
          <h2 className="text-[17px] font-semibold">Alívio no orçamento</h2>
          <p className="mb-3 text-sm text-slate-500">Quando as parcelas acabam e quanto o gasto do mês cai.</p>
          {alivio.length === 0 ? <p className="text-slate-500">Sem parcelas terminando.</p> : (
            <ol className="space-y-4 border-l-[3px] border-[var(--accent-fundo)] pl-4">
              {alivio.map((a) => (
                <li key={a.mes}>
                  <p className="font-semibold">{nomeMes(a.mes)}</p>
                  <p className="font-semibold text-emerald-600">{moeda(a.valor)} a menos</p>
                  <p className="break-words text-sm text-slate-500">{a.nomes.join(', ')}</p>
                  {a.acumulado > a.valor && <p className="text-sm text-slate-500">Somando tudo: {moeda(a.acumulado)} por mês</p>}
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  )
}
