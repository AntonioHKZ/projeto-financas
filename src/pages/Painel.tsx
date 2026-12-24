import { useMemo, useState, type ReactNode } from 'react'
import { AlertTriangle, CircleCheck, FlaskConical, Plus, Settings, Sparkles, Upload } from 'lucide-react'
import { criarSugestoes } from '../lib/db'
import { carregarExemplo } from '../lib/exemplo'
import { avisar, confirmar } from '../components/Dialogos'
import { SEM_CATEGORIA, useApp } from '../app/contexto'
import { Cabecalho } from '../components/Cabecalho'
import { Marcador, Vazio } from '../components/ui'
import { montarPainel, type GastoCategoria, type MesProjetado, type Painel as DadosDoPainel, type Segmento } from '../lib/painel'
import { dataBR, moeda, nomeMes, type Centavos } from '../lib/format'
import { alternarPago } from '../lib/acoes'
import type { Dados, ItemMes, Mes } from '../lib/types'

const nomeDoMes = (m: Mes) => nomeMes(m).split(' ')[0].toLowerCase()
const semCentavos = (c: Centavos) => Math.round(c / 100).toLocaleString('pt-BR')

function BoasVindas() {
  const { ir } = useApp()
  const explorar = async () => {
    if (await confirmar({ titulo: 'Explorar com dados fictícios?', mensagem: 'Vamos preencher o app com um exemplo. Quando quiser começar de verdade, use “Apagar tudo” em Configurações.', acao: 'Carregar exemplo' })) await carregarExemplo()
  }
  return (
    <section className="max-w-xl md:pt-6">
      <h2 className="font-titulo text-3xl font-semibold tracking-tight sm:text-4xl">Veja se o seu mês fecha</h2>
      <p className="mt-3 text-base text-slate-500">Traga o extrato ou a fatura do banco e o app organiza os gastos para você. Tudo fica só neste navegador.</p>
      <button className="btn-primary mt-6 !min-h-12 w-full !px-6 text-base sm:w-auto" onClick={() => ir('importar')}><Upload size={18} /> Importar extrato do banco</button>
      <p className="mb-1 mt-8 text-sm text-slate-500">Ou comece de outro jeito</p>
      <div className="-ml-3 flex flex-col items-start">
        <button className="btn-ghost min-h-11" onClick={() => criarSugestoes()}><Sparkles size={17} /> Usar categorias sugeridas</button>
        <button className="btn-ghost min-h-11" onClick={() => ir('configuracoes')}><Settings size={17} /> Criar categorias e contas</button>
        <button className="btn-ghost min-h-11" onClick={explorar}><FlaskConical size={17} /> Explorar com dados fictícios</button>
      </div>
    </section>
  )
}

function respostaPrincipal(p: DadosDoPainel, mes: Mes): { frase: string; valor?: Centavos; texto?: string } {
  const nome = nomeDoMes(mes)
  switch (p.situacao) {
    case 'sobra': return { frase: `${p.passado ? 'Sobrou' : 'Deve sobrar'} em ${nome}`, valor: p.saldo }
    case 'falta': return { frase: `${p.passado ? 'Faltou' : 'Vai faltar'} em ${nome}`, valor: -p.saldo }
    case 'zerado': return { frase: `Entra e sai o mesmo valor em ${nome}`, texto: p.passado ? 'Fechou no zero' : 'Fecha no zero' }
    case 'semReceita': return p.aPagar > 0
      ? { frase: `Falta pagar em ${nome}`, valor: p.aPagar }
      : { frase: `Gastos de ${nome}, tudo pago`, valor: p.despesas }
    case 'vazio': return { frase: '', texto: `Nada em ${nome}${p.passado ? '' : ' ainda'}` }
  }
}

const APARENCIA: Record<Segmento, string> = {
  pago: 'bg-[var(--pago)]',
  aPagar: 'bg-[var(--a-pagar)]',
  sobra: 'bg-[var(--accent-barra)]',
  receita: 'bg-[var(--pago)]',
  excesso: 'hachura bg-rose-500',
}

function nomeDoSegmento(tipo: Segmento, passado: boolean) {
  return { pago: 'Já pago', aPagar: 'Falta pagar', sobra: passado ? 'Sobrou' : 'Deve sobrar', receita: 'Receita', excesso: 'Passa da receita' }[tipo]
}

function BarraDoMes({ p }: { p: DadosDoPainel }) {
  const partes = p.barra.map((s) => ({ ...s, nome: nomeDoSegmento(s.tipo, p.passado) }))
  return (
    <>
      <div className="mt-5 flex h-9 gap-[3px] overflow-hidden rounded-[10px] md:h-12" aria-hidden="true">
        {partes.map((s) => <div key={s.tipo} className={`min-w-1.5 rounded-[3px] ${APARENCIA[s.tipo]} ${s.tipo === 'excesso' ? 'border-l-4 border-rose-600' : ''}`} style={{ flex: `${s.valor} 1 0` }} />)}
      </div>
      <ul className="mt-3 md:flex md:flex-wrap md:gap-x-10 md:gap-y-2">
        {partes.map((s) => (
          <li key={s.tipo} className="flex items-center gap-2 py-0.5">
            <span className={`h-3 w-3 shrink-0 rounded-[3px] ${APARENCIA[s.tipo]}`} />
            <span className="flex-1 text-slate-500">{s.nome}</span>
            <b className="font-semibold">{moeda(s.valor)}</b>
          </li>
        ))}
      </ul>
    </>
  )
}

function Resposta({ p, mes }: { p: DadosDoPainel; mes: Mes }) {
  const { editar, visao, ir, novo } = useApp()
  const { frase, valor, texto } = respostaPrincipal(p, mes)
  const vermelho = p.situacao === 'falta'
  return (
    <section className="mb-7 md:mb-10">
      {frase && <p className="flex items-center gap-1.5 text-base text-slate-500">{vermelho && <AlertTriangle size={17} className="shrink-0 text-rose-600" />}{frase}</p>}
      <p className={`font-titulo font-semibold leading-tight tracking-[-0.03em] ${valor === undefined ? 'text-3xl md:text-5xl' : 'text-[clamp(2.25rem,12vw,2.9rem)] md:text-[4.25rem]'} ${vermelho ? 'text-rose-600' : ''}`}>
        {valor === undefined ? texto : moeda(valor)}
      </p>
      {p.barra.length > 0 && <BarraDoMes p={p} />}
      {vermelho && (
        <p className="mt-2 text-slate-500">Os gastos somam <b className="font-semibold text-slate-900 dark:text-slate-100">{moeda(p.despesas)}</b>. {p.aPagar > 0 ? <>Falta pagar <b className="font-semibold text-slate-900 dark:text-slate-100">{moeda(p.aPagar)}</b>.</> : 'Tudo já foi pago.'}</p>
      )}
      {p.situacao === 'semReceita' && !p.passado && (visao ? (
        <p className="mt-3 text-slate-500">Nenhuma receita deste banco em {nomeDoMes(mes)}.</p>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          <p>Cadastre seu salário para ver quanto sobra.</p>
          <button className="btn-outline" onClick={() => editar({ tipo: 'recorrente', tipoRecorrente: 'receita' })}><Plus size={16} /> Cadastrar salário</button>
        </div>
      ))}
      {p.situacao === 'vazio' && (
        <>
          <p className="mt-2 text-slate-500">{visao ? 'Nenhum lançamento deste banco no mês.' : 'Importe o extrato do banco ou cadastre um gasto.'}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn-primary" onClick={() => ir('importar')}><Upload size={16} /> Importar extrato do banco</button>
            <button className="btn-outline" onClick={novo}><Plus size={16} /> Cadastrar</button>
          </div>
        </>
      )}
    </section>
  )
}

function Conta({ i }: { i: ItemMes }) {
  const pagar = async () => {
    await alternarPago(i, i.data.slice(0, 7))
    avisar(`${i.descricao}: pago.`)
  }
  return (
    <li className="flex items-center gap-1.5">
      <Marcador pago={false} descricao={i.descricao} alternar={pagar} />
      <span className="w-11 shrink-0 text-sm text-slate-500">{dataBR(i.data).slice(0, 5)}</span>
      <span className="min-w-0 flex-1 break-words py-1 leading-snug">{i.descricao} {i.parcelaInfo && <span className="whitespace-nowrap text-[13px] text-slate-500">{i.parcelaInfo}</span>}{i.previsao && <span className="text-[13px] text-slate-500">{i.previsao}</span>}</span>
      <b className="shrink-0 pl-1 font-semibold">{moeda(i.valor)}</b>
    </li>
  )
}

function Bloco({ titulo, lado, children, className = '' }: { titulo: string; lado?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card min-w-0 md:!px-6 md:!py-5 ${className}`}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="text-[17px] font-semibold">{titulo}</h2>
        {lado && <span className="text-sm text-slate-500">{lado}</span>}
      </div>
      {children}
    </section>
  )
}

function FaltaPagar({ p, mes }: { p: DadosDoPainel; mes: Mes }) {
  const { ir } = useApp()
  const seguinte = p.projecao[1].mes
  return (
    <Bloco titulo="Falta pagar" lado={p.contasAPagar > 0 && `${p.contasAPagar} ${p.contasAPagar === 1 ? 'conta' : 'contas'}, ${moeda(p.aPagar)}`}>
      {p.contas.length > 0 ? <ul>{p.contas.map((i) => <Conta key={i.key} i={i} />)}</ul> : (
        <p className="flex items-center gap-2 py-2 text-slate-500">{p.despesas > 0 && <CircleCheck size={18} className="text-emerald-600" />}{p.despesas > 0 ? `Tudo pago em ${nomeDoMes(mes)}.` : `Nenhuma conta em ${nomeDoMes(mes)}.`}</p>
      )}
      {p.contasAPagar > p.contas.length && <button className="link" onClick={() => ir('extrato', { status: 'pendente' })}>Ver as {p.contasAPagar} contas</button>}
      {p.contasDoProximoMes.length > 0 && (
        <>
          <h3 className="mb-1 mt-4 text-sm text-slate-500">Depois, em {nomeDoMes(seguinte)}</h3>
          <ul>{p.contasDoProximoMes.map((i) => <Conta key={i.key} i={i} />)}</ul>
        </>
      )}
    </Bloco>
  )
}

function textoDoLimite({ valor, limite, estado }: GastoCategoria) {
  if (!limite) return ''
  if (estado === 'passou') return `passou ${moeda(valor - limite)} do limite`
  return `${estado === 'perto' ? 'perto do limite, ' : ''}de ${moeda(limite)}`
}

function LinhaCategoria({ c, escala }: { c: GastoCategoria; escala: Centavos }) {
  const { ir } = useApp()
  const pct = (v: Centavos) => `${(v / escala) * 100}%`
  const passou = c.estado === 'passou'
  const corDoAviso = passou ? 'font-medium text-rose-600' : c.estado === 'perto' ? 'font-medium text-amber-600' : 'text-slate-500'
  return (
    <li>
      <button className="-mx-2 block w-[calc(100%+1rem)] rounded-lg px-2 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800" title="Ver no extrato" onClick={() => ir('extrato', { categoriaId: c.id || SEM_CATEGORIA })}>
        <span className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 break-words leading-snug">{c.nome} {c.limite && <span className={`text-[13px] ${corDoAviso}`}>{textoDoLimite(c)}</span>}</span>
          <b className="shrink-0 font-semibold">{moeda(c.valor)}</b>
        </span>
        <span className="relative mt-1.5 block h-2">
          {c.limite && <span className="absolute inset-y-0 left-0 rounded-sm bg-slate-200 dark:bg-slate-700" style={{ width: pct(c.limite) }} />}
          {c.valor > 0 && <span className="absolute inset-y-0 left-0 min-w-1 rounded-sm bg-[var(--accent-barra)]" style={{ width: pct(passou ? c.limite! : c.valor) }} />}
          {passou && <span className="hachura absolute inset-y-0 min-w-1 rounded-r-sm bg-rose-500" style={{ left: pct(c.limite!), width: pct(c.valor - c.limite!) }} />}
        </span>
      </button>
    </li>
  )
}

function ParaOndeVai({ p, mes }: { p: DadosDoPainel; mes: Mes }) {
  const { ir } = useApp()
  const escala = Math.max(1, ...p.categorias.map((c) => Math.max(c.valor, c.limite ?? 0)))
  return (
    <Bloco titulo={p.passado ? 'Para onde foi' : 'Para onde vai'} lado={p.despesas > 0 && moeda(p.despesas)}>
      {p.categorias.length === 0 ? <p className="py-2 text-slate-500">Nenhum gasto em {nomeDoMes(mes)}.</p> : <ul>{p.categorias.map((c) => <LinhaCategoria key={c.id} c={c} escala={escala} />)}</ul>}
      <div className="flex flex-wrap gap-x-5">
        <button className="link" onClick={() => ir('relatorio')}>Ver relatório do mês</button>
        {p.categorias.every((c) => !c.limite) && <button className="link" onClick={() => ir('configuracoes')}>Definir limites</button>}
      </div>
    </Bloco>
  )
}

const PARTES = [
  { campo: 'avulsos', nome: 'Avulsos', cor: 'bg-[var(--controle)]' },
  { campo: 'parcelas', nome: 'Parcelas', cor: 'bg-[var(--accent-barra)]' },
  { campo: 'fixas', nome: 'Assinaturas e fixas', cor: 'bg-[var(--pago)]' },
] as const

function detalheDoMes(m: MesProjetado) {
  return [
    ...PARTES.filter((x) => m[x.campo] > 0).map((x) => `${x.nome.toLowerCase()} ${moeda(m[x.campo])}`),
    m.receita > 0 ? `receita ${moeda(m.receita)}` : 'sem receita cadastrada',
  ].join(', ')
}

function juntarNomes(nomes: string[]) {
  if (nomes.length > 3) return `${nomes.slice(0, 2).join(', ')} e mais ${nomes.length - 2}`
  return nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}` : nomes[0]
}

function ProximosMeses({ p }: { p: DadosDoPainel }) {
  const { setMes, ir } = useApp()
  const [foco, setFoco] = useState(0)
  const escala = Math.max(1, ...p.projecao.map((m) => Math.max(m.total, m.receita)))
  const altura = (v: Centavos) => `${(v / escala) * 100}%`
  const visto = p.projecao[foco]
  return (
    <Bloco titulo="Próximos 12 meses" lado="Escolha um mês para abrir" className="mt-4 md:mt-5">
      <p className="min-h-10 text-sm text-slate-500 sm:min-h-5"><b className="font-semibold text-slate-900 dark:text-slate-100">{nomeMes(visto.mes)}: {moeda(visto.total)}</b> em gastos, {detalheDoMes(visto)}.</p>
      <ul className="-mx-[1.5px] mt-3 grid grid-cols-12 sm:-mx-1 lg:-mx-1.5" onMouseLeave={() => setFoco(0)}>
        {p.projecao.map((m, k) => (
          <li key={m.mes} className="min-w-0">
            <button className="group block w-full rounded-md px-[1.5px] sm:px-1 lg:px-1.5" aria-label={`${nomeMes(m.mes)}: ${moeda(m.total)} em gastos, ${detalheDoMes(m)}. Abrir o extrato.`}
              onMouseEnter={() => setFoco(k)} onFocus={() => setFoco(k)} onBlur={() => setFoco(0)} onClick={() => { setMes(m.mes); ir('extrato') }}>
              <span className="relative mt-5 block h-40 md:h-48">
                {m.receita > 0 && <span className="absolute -inset-x-[1.5px] z-10 border-t-2 border-dashed border-emerald-600 sm:-inset-x-1 lg:-inset-x-1.5" style={{ bottom: altura(m.receita) }} />}
                <span className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 group-hover:opacity-80" style={{ height: altura(m.total) }}>
                  <span className="absolute inset-x-0 bottom-full z-20 mb-0.5 hidden bg-white text-center text-xs font-semibold leading-4 dark:bg-slate-900 lg:block">{m.total > 0 && semCentavos(m.total)}</span>
                  {PARTES.map((x) => m[x.campo] > 0 && <span key={x.campo} className={`min-h-0.5 rounded-sm ${x.cor}`} style={{ flex: `${m[x.campo]} 1 0` }} />)}
                </span>
              </span>
              <span className={`mt-1.5 block border-t pt-1 text-center text-xs ${k === foco ? 'border-[var(--accent-fundo)] font-semibold' : 'border-slate-200 text-slate-500 dark:border-slate-700'}`}>
                {nomeMes(m.mes, true).slice(0, 3)}<span className="hidden sm:inline">{nomeMes(m.mes, true).slice(3)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-500">
        {PARTES.map((x) => <li key={x.campo} className="flex items-center gap-1.5"><span className={`h-3 w-3 rounded-[3px] ${x.cor}`} />{x.nome}</li>)}
        <li className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed border-emerald-600" />Receita</li>
      </ul>
      {p.alivio && (
        <p className="mt-4 border-l-[3px] border-[var(--accent-fundo)] pl-3">Em {nomeDoMes(p.alivio.mes)} {p.alivio.nomes.length === 1 ? 'acaba' : 'acabam'} {juntarNomes(p.alivio.nomes)}: são <b className="font-semibold">{moeda(p.alivio.valor)}</b> a menos por mês.</p>
      )}
    </Bloco>
  )
}

export default function Painel({ dados }: { dados: Dados }) {
  const { mes } = useApp()
  const p = useMemo(() => montarPainel(mes, dados), [mes, dados])
  const appVazio = !dados.categorias.length && !dados.contas.length && !dados.lancamentos.length && !dados.parcelados.length && !dados.recorrentes.length

  if (appVazio) return <><Cabecalho titulo="Bem-vindo" comMes={false} comVisao={false} /><BoasVindas /></>

  const temCategorias = p.situacao !== 'vazio' && p.categorias.length > 0
  const temContas = temCategorias || p.contasDoProximoMes.length > 0
  const temProjecao = p.projecao.some((m) => m.total > 0)
  return (
    <div className="text-[15px]">
      <Cabecalho titulo="Painel" />
      <Resposta p={p} mes={mes} />
      {temContas && (
        <div className="grid grid-cols-1 items-start gap-4 md:gap-5 xl:grid-cols-2">
          <FaltaPagar p={p} mes={mes} />
          {temCategorias && <ParaOndeVai p={p} mes={mes} />}
        </div>
      )}
      {temProjecao ? <ProximosMeses p={p} /> : !temContas && p.situacao !== 'vazio' && <Vazio>Nenhum gasto cadastrado nos próximos meses.</Vazio>}
    </div>
  )
}
