import { useEffect, useMemo } from 'react'
import { ArrowDown, ArrowUp, FileDown } from 'lucide-react'
import { SEM_CATEGORIA, useApp } from '../app/contexto'
import { aplicarTema, temaAtual } from '../app/tema'
import { Cabecalho } from '../components/Cabecalho'
import { Vazio } from '../components/ui'
import { mesDe, moeda, nomeMes } from '../lib/format'
import { montarRelatorio } from '../lib/relatorio'
import type { Dados } from '../lib/types'

function useTemaClaroNoPdf(titulo: string) {
  useEffect(() => {
    const tituloDoApp = document.title
    const antes = () => { document.title = titulo; aplicarTema('claro', false) }
    const depois = () => { document.title = tituloDoApp; aplicarTema(temaAtual(), false) }
    window.addEventListener('beforeprint', antes)
    window.addEventListener('afterprint', depois)
    return () => {
      window.removeEventListener('beforeprint', antes)
      window.removeEventListener('afterprint', depois)
    }
  }, [titulo])
}

function LinhaGasto({ nome, valor, maior, total, abrir }: { nome: string; valor: number; maior: number; total: number; abrir?: () => void }) {
  const conteudo = (
    <>
      <span className="mb-1 flex items-baseline justify-between gap-3">
        <span className="min-w-0 break-words">{nome}</span>
        <span className="shrink-0 font-semibold tabular-nums">{moeda(valor)} <span className="font-normal text-slate-500">{Math.round((valor / total) * 100)}%</span></span>
      </span>
      <span className="block h-2.5 rounded-sm bg-[var(--accent-barra)]" style={{ width: `${Math.max(1, (valor / maior) * 100)}%`, opacity: abrir ? 1 : 0.45 }} />
    </>
  )
  if (!abrir) return <div className="px-2 py-1.5">{conteudo}</div>
  return <button className="block w-full cursor-pointer rounded-lg px-2 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800" title="Ver no extrato" onClick={abrir}>{conteudo}</button>
}

function BotaoPdf() {
  return <button className="btn-outline w-full whitespace-nowrap" onClick={() => window.print()}><FileDown size={16} /> Salvar em PDF</button>
}

export default function Relatorio({ dados }: { dados: Dados }) {
  const { mes, ir, visao, opcoesVisao } = useApp()
  const r = useMemo(() => montarRelatorio(mes, dados), [mes, dados])
  const banco = opcoesVisao.find((o) => o.id === visao)?.nome
  const titulo = `Relatório de ${nomeMes(mes).toLowerCase()}${banco ? ` - ${banco}` : ''}`
  useTemaClaroNoPdf(titulo)

  const previsto = mes >= mesDe()
  const positivo = r.saldo >= 0
  const semReceita = !r.receitas
  const saldoPrevisto = positivo ? 'Deve sobrar' : 'Deve faltar'
  const saldoFechado = positivo ? 'Sobrou' : 'Faltou'
  const frase = semReceita ? 'Gastos' : r.saldo === 0 ? 'Entra e sai o mesmo valor' : previsto ? saldoPrevisto : saldoFechado
  const corSaldo = positivo || semReceita ? '' : 'text-rose-600'
  const linhas = [...r.maiores.map((m) => m.valor), r.demais?.valor ?? 0]
  const maior = Math.max(...linhas)
  const mesAnterior = r.anterior && nomeMes(r.anterior.mes).split(' ')[0].toLowerCase()

  return (
    <div>
      <div className="print:hidden">
        <Cabecalho titulo="Relatório" extra={!r.vazio && <div className="hidden md:block"><BotaoPdf /></div>} />
      </div>
      {r.vazio ? <Vazio>Nada lançado em {nomeMes(mes).toLowerCase()}. Escolha outro mês ou importe um extrato.</Vazio> : (
        <div className="mx-auto max-w-2xl space-y-4 [print-color-adjust:exact]">
          <div className="md:hidden print:hidden"><BotaoPdf /></div>
          <h2 className="hidden text-xl font-semibold print:block">{titulo}</h2>

          <section className="card break-inside-avoid text-center">
            <p className="text-slate-500">{frase} em {nomeMes(mes).toLowerCase()}</p>
            <p className={`my-1 font-titulo text-4xl font-semibold tracking-[-0.03em] sm:text-5xl ${corSaldo}`}>{moeda(Math.abs(r.saldo))}</p>
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
              <div><p className="text-sm text-slate-500">{previsto ? 'Entradas' : 'Entrou'}</p><p className="text-lg font-semibold sm:text-xl">{moeda(r.receitas)}</p></div>
              <div><p className="text-sm text-slate-500">{previsto ? 'Gastos' : 'Saiu'}</p><p className="text-lg font-semibold sm:text-xl">{moeda(r.despesas)}</p></div>
            </div>
            <p className="mt-4 text-sm">
              {r.aPagar > 0
                ? <>Falta pagar <b>{moeda(r.aPagar)}</b> em {r.contasAPagar} {r.contasAPagar === 1 ? 'conta' : 'contas'}.</>
                : 'Nenhuma conta pendente neste mês.'}
            </p>
          </section>

          {r.despesas > 0 && (
            <section className="card break-inside-avoid">
              <h2 className="mb-2 px-2 text-[17px] font-semibold">{previsto ? 'Para onde vai o dinheiro' : 'Para onde foi o dinheiro'}</h2>
              {r.maiores.map((m) => <LinhaGasto key={m.id} nome={m.nome} valor={m.valor} maior={maior} total={r.despesas} abrir={() => ir('extrato', { categoriaId: m.id || SEM_CATEGORIA })} />)}
              {r.demais && <LinhaGasto nome={r.demais.categorias === 1 ? 'Mais 1 categoria' : `Mais ${r.demais.categorias} categorias`} valor={r.demais.valor} maior={maior} total={r.despesas} />}
            </section>
          )}

          {r.anterior && (
            <section className="card break-inside-avoid !px-6">
              <h2 className="mb-2 text-[17px] font-semibold">Comparado com {mesAnterior}</h2>
              <p>
                {r.anterior.diferenca === 0 ? 'Os gastos ficaram iguais.' : <>
                  {previsto ? 'Os gastos previstos somam' : 'Você gastou'} <b>{moeda(Math.abs(r.anterior.diferenca))} {r.anterior.diferenca > 0 ? 'a mais' : 'a menos'}</b>.
                </>}
              </p>
              {r.anterior.mudancas.length > 0 && (
                <>
                  <p className="mt-3 text-sm text-slate-500">O que mais mudou</p>
                  <ul className="mt-1 space-y-1.5">
                    {r.anterior.mudancas.map((m) => (
                      <li key={m.id} className="flex items-center gap-2">
                        {m.diferenca > 0 ? <ArrowUp size={16} className="text-rose-500" /> : <ArrowDown size={16} className="text-emerald-500" />}
                        <span className="min-w-0 flex-1 break-words">{m.nome}</span>
                        <span className="tabular-nums">{moeda(Math.abs(m.diferenca))} {m.diferenca > 0 ? 'a mais' : 'a menos'}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  )
}
