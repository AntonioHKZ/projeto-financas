import { Pencil, Trash2, Plus, Ban, RotateCcw } from 'lucide-react'
import { useApp } from '../app/contexto'
import { Cabecalho } from '../components/Cabecalho'
import { Acoes, BadgeCategoria, Vazio } from '../components/ui'
import { mesDe, moeda, nomeMes } from '../lib/format'
import { custoMensal, recorrenteEncerrado } from '../lib/mes'
import { rotuloDiaUtil } from '../lib/diasUteis'
import { db } from '../lib/db'
import { avisar, confirmar } from '../components/Dialogos'
import type { Dados, Recorrente, TipoRecorrente } from '../lib/types'

const SECOES: { tipo: TipoRecorrente; titulo: string; vazio: string }[] = [
  { tipo: 'assinatura', titulo: 'Assinaturas', vazio: 'Nenhuma assinatura.' },
  { tipo: 'fixa', titulo: 'Contas fixas', vazio: 'Nenhuma conta fixa.' },
  { tipo: 'receita', titulo: 'Receitas fixas', vazio: 'Nenhuma receita fixa. Cadastre aqui o seu salário.' },
]

export default function Assinaturas({ dados }: { dados: Dados }) {
  const { editar } = useApp()
  const hoje = mesDe()
  const ativa = (r: Recorrente) => !recorrenteEncerrado(r, hoje)

  const cancelar = async (r: Recorrente) => {
    if (!(await confirmar({ titulo: `Cancelar ${r.descricao}?`, mensagem: `A última cobrança fica em ${nomeMes(hoje).toLowerCase()}. O histórico é mantido e dá para reativar depois.`, acao: 'Cancelar assinatura', cancelar: 'Voltar' }))) return
    await db.recorrentes.update(r.id, { fim: hoje })
    avisar(`${r.descricao} cancelada.`)
  }
  const reativar = async (r: Recorrente) => {
    await db.recorrentes.update(r.id, { fim: undefined })
    avisar(`${r.descricao} reativada.`)
  }

  const excluir = async (r: Recorrente) => {
    if (await confirmar({ titulo: `Excluir ${r.descricao}?`, mensagem: 'Some de todos os meses, inclusive dos passados. Para só parar de cobrar daqui pra frente, use “Cancelar”.', acao: 'Excluir', perigo: true })) await db.recorrentes.delete(r.id)
  }

  return (
    <div className="text-[15px]">
      <Cabecalho titulo="Assinaturas e fixas" comMes={false} />
      <div className="space-y-7">
        {SECOES.map((s) => {
          const lista = dados.recorrentes.filter((r) => r.tipo === s.tipo).sort((a, b) => Number(ativa(b)) - Number(ativa(a)) || b.valor - a.valor)
          const mensal = lista.filter(ativa).reduce((t, r) => t + custoMensal(r), 0)
          return (
            <section key={s.tipo}>
              <div className="mb-2 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-[17px] font-semibold">{s.titulo}</h2>
                  <p className="text-slate-500"><b className="font-semibold text-slate-900 dark:text-slate-100">{moeda(mensal)}</b> por mês, {moeda(mensal * 12)} por ano</p>
                </div>
                <button className="btn-outline shrink-0" aria-label={`Adicionar em ${s.titulo}`} onClick={() => editar({ tipo: 'recorrente', tipoRecorrente: s.tipo })}><Plus size={16} /> Adicionar</button>
              </div>
              {lista.length === 0 ? <Vazio>{s.vazio}</Vazio> : (
                <ul className="card divide-y divide-slate-100 !px-0 !py-1 dark:divide-slate-800">
                  {lista.map((r) => {
                    const on = ativa(r)
                    const conta = dados.contas.find((c) => c.id === r.contaId)?.nome
                    return (
                      <li key={r.id} className={`flex items-center gap-3 px-4 py-2.5 md:px-5 ${on ? '' : 'text-slate-500'}`}>
                        <div className="min-w-0 flex-1">
                          <p className="break-words font-medium leading-snug">{r.descricao}</p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-[13px] text-slate-500">
                            {!on && <span className="font-semibold">cancelada em {nomeMes(r.fim!).toLowerCase()}</span>}
                            <BadgeCategoria cat={dados.categorias.find((c) => c.id === r.categoriaId)} />
                            <span>{r.diaUtil ? `até o ${rotuloDiaUtil(r.dia)}` : `dia ${r.dia}`}{r.frequencia === 'anual' && `, todo ano em ${nomeMes(r.inicio).split(' ')[0].toLowerCase()}`}</span>
                            {conta && <span>{conta}</span>}
                            {r.precosAntigos && <span>{moeda(r.precosAntigos.at(-1)!.valor)} até {nomeMes(r.precosAntigos.at(-1)!.ate).toLowerCase()}</span>}
                          </div>
                        </div>
                        <p className="shrink-0 text-right">
                          <b className={`font-semibold ${s.tipo === 'receita' && on ? 'text-emerald-600' : ''}`}>{moeda(r.valor)}</b>
                          <span className="block text-[13px] text-slate-500">{r.frequencia === 'anual' ? `${moeda(Math.round(r.valor / 12))} por mês` : `${moeda(r.valor * 12)} por ano`}</span>
                        </p>
                        <Acoes titulo={r.descricao} acoes={[
                          on ? { nome: 'Cancelar', Icone: Ban, fazer: () => cancelar(r) } : { nome: 'Reativar', Icone: RotateCcw, fazer: () => reativar(r) },
                          { nome: 'Editar', Icone: Pencil, fazer: () => editar({ tipo: 'recorrente', item: r }) },
                          { nome: 'Excluir', Icone: Trash2, fazer: () => excluir(r), perigo: true },
                        ]} />
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}
