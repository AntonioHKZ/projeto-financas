import { semIntermediador, textoSemNumeros } from './descricao'
import { normalizar } from './format'

export const PALAVRAS: Record<string, string[]> = {
  'Assinaturas': [
    'netflix', 'spotify', 'disney', 'disney+', 'hbo', 'hbomax', 'hbo max', 'max', 'prime video', 'amazon prime', 'primevideo', 'amazon music',
    'youtube', 'youtube premium', 'youtubepremium', 'google one', 'google storage', 'icloud', 'apple.com', 'apple com', 'apple tv', 'apple music',
    'deezer', 'tidal', 'globoplay', 'globo play', 'telecine', 'premiere', 'paramount', 'crunchyroll', 'star+', 'mubi', 'looke', 'directv go', 'dgo',
    'chatgpt', 'openai', 'claude', 'anthropic', 'microsoft 365', 'office 365', 'dropbox', 'canva', 'adobe', 'notion', 'github', 'linkedin premium',
    'kindle unlimited', 'audible', 'playstation plus', 'ps plus', 'game pass', 'xbox game pass', 'nintendo online', 'twitch', 'discord', 'meli+',
  ],
  'Alimentação': [
    'ifood', 'ifd', 'rappi', 'uber eats', 'ubereats', 'ze delivery', 'aiqfome', 'restaurante', 'lanchonete', 'lanches', 'lanche', 'padaria', 'panificadora', 'panificador', 'panificacao', 'pao',
    'confeitaria', 'doceria', 'pastelaria', 'churrascaria', 'hamburgueria', 'pizzaria', 'pizza', 'pizza hut', 'dominos', 'burger', 'burger king', 'bk',
    'mcdonalds', 'mc donalds', 'mcdonald', 'bobs', 'giraffas', 'spoleto', 'china in box', 'kfc', 'popeyes', 'subway', 'habibs', 'ragazzo', 'jeronimo',
    'madero', 'outback', 'coco bambu', 'starbucks', 'cafe', 'cafeteria', 'the coffee', 'cacau show', 'kopenhagen', 'havanna', 'sorveteria', 'sorvete',
    'bacio di latte', 'oakberry', 'acai', 'sushi', 'temaki', 'marmitaria', 'marmita', 'espetinho', 'cantina', 'bistro', 'galeto', 'grill',
    'espetaria', 'temakeria', 'cervejaria', 'tapiocaria', 'tapioca', 'coxinharia', 'pastelandia', 'pastel', 'creperia', 'crepe', 'empada', 'empadas', 'kebab', 'gelateria', 'gelato', 'brigaderia',
    'esfiharia', 'esfiha', 'rotisseria', 'trattoria', 'choperia', 'petiscaria', 'quiosque',
  ],
  'Mercado': [
    'supermercado', 'supermercados', 'hipermercado', 'minimercado', 'mini mercado', 'mercado', 'mercearia', 'atacadista', 'atacarejo', 'atacadao',
    'assai', 'carrefour', 'pao de acucar', 'extra hiper', 'sams club', 'makro', 'max atacadista', 'fort atacadista', 'tenda atacado', 'dia supermercado',
    'zaffari', 'big bompreco', 'bompreco', 'gbarbosa', 'mateus supermercados', 'nordestao', 'guanabara', 'prezunic', 'muffato', 'angeloni', 'bistek',
    'giassi', 'comper', 'savegnago', 'hirota', 'st marche', 'mambo', 'verdemar', 'supernosso', 'bh supermercados', 'oxxo', 'hortifruti', 'oba hortifruti',
    'natural da terra', 'sacolao', 'quitanda', 'acougue', 'peixaria', 'mercadinho', 'varejao', 'casa de carnes',
  ],
  'Transporte': [
    'uber', '99app', '99 app', '99pop', '99 tecnologia', 'cabify', 'indrive', 'in drive', 'buser', 'clickbus', 'blablacar', 'posto', 'auto posto',
    'autoposto', 'shell', 'ipiranga', 'petrobras', 'br mania', 'ale combustiveis', 'combustivel', 'gasolina', 'etanol', 'estacionamento', 'estapar',
    'indigo', 'multipark', 'zul digital', 'sem parar', 'veloe', 'conectcar', 'taggy', 'pedagio', 'metro', 'cptm', 'sptrans', 'riocard', 'bilhete unico',
    'top bilhete', 'onibus', 'tembici', 'bike itau', 'localiza', 'movida', 'unidas', 'gol linhas', 'latam', 'azul linhas', 'detran', 'ipva',
    'licenciamento', 'oficina', 'borracharia', 'mecanica', 'autoeletrica', 'rodoviaria', 'viacao', 'auto pecas', 'autopecas', 'lava jato', 'lava rapido',
  ],
  'Saúde': [
    'drogasil', 'droga raia', 'drogaria', 'drogaria sao paulo', 'drogao', 'farmacia', 'farmacias', 'pague menos', 'panvel', 'ultrafarma', 'extrafarma',
    'venancio', 'pacheco', 'nissei', 'araujo', 'onofre', 'hospital', 'clinica', 'laboratorio', 'fleury', 'dasa', 'delboni', 'lavoisier', 'hermes pardini',
    'sabin', 'dentista', 'odonto', 'odontologia', 'odontoprev', 'unimed', 'amil', 'sulamerica', 'hapvida', 'notredame', 'prevent senior', 'psicologo',
    'psicologa', 'fisioterapia', 'otica', 'oticas', 'smart fit', 'smartfit', 'bluefit', 'selfit', 'bodytech', 'academia', 'crossfit', 'pilates', 'vacinas', 'dermatologista', 'pediatra', 'ortopedia', 'fonoaudiologia', 'nutricionista',
    'wellhub', 'gympass', 'totalpass',
  ],
  'Compras': [
    'amazon', 'amzn', 'mercado livre', 'mercadolivre', 'mercadopago', 'shopee', 'aliexpress', 'shein', 'temu', 'magalu', 'magazine luiza', 'americanas',
    'lojas americanas', 'submarino', 'shoptime', 'casas bahia', 'ponto frio', 'pontofrio', 'fast shop', 'fastshop', 'kabum', 'pichau', 'terabyte',
    'renner', 'lojas renner', 'riachuelo', 'c&a', 'cea', 'zara', 'marisa', 'pernambucanas', 'havan', 'hering', 'youcom', 'arezzo', 'schutz', 'nike',
    'adidas', 'centauro', 'netshoes', 'decathlon', 'dafiti', 'zattini', 'privalia', 'boticario', 'natura', 'sephora', 'epoca cosmeticos', 'leroy merlin',
    'telhanorte', 'tok stok', 'tokstok', 'camicado', 'daiso', 'miniso', 'le biscuit', 'kalunga', 'papelaria', 'boutique', 'calcados', 'sapataria', 'perfumaria', 'joalheria', 'relojoaria', 'bazar', 'brinquedos', 'lingerie', 'tecidos', 'petz', 'cobasi', 'petlove', 'apple store',
    'samsung', 'xiaomi',
  ],
  'Lazer': [
    'cinema', 'cinemark', 'cinepolis', 'kinoplex', 'cinesystem', 'uci cinemas', 'ingresso', 'ingresso.com', 'sympla', 'eventim', 'ticketmaster',
    'tickets for fun', 'livepass', 'blueticket', 'ingresse', 'teatro', 'museu', 'show', 'steam', 'playstation', 'psn', 'xbox', 'nintendo', 'epic games',
    'riot games', 'blizzard', 'bar', 'boteco', 'pub', 'balada', 'boliche', 'karaoke', 'booking', 'airbnb', 'decolar', 'hurb', 'cvc', '123milhas',
    'hotel', 'pousada', 'hostel', 'hopi hari', 'beto carrero', 'beach park',
  ],
  'Educação': [
    'udemy', 'alura', 'coursera', 'duolingo', 'hotmart', 'eduzz', 'kiwify', 'domestika', 'rocketseat', 'descomplica', 'estrategia concursos', 'gran cursos',
    'curso', 'cursos', 'escola', 'colegio', 'faculdade', 'universidade', 'mensalidade escolar', 'cultura inglesa', 'wizard', 'ccaa', 'fisk', 'kumon',
    'livraria', 'saraiva', 'livraria cultura', 'estante virtual', 'kindle', 'unip', 'estacio', 'anhanguera', 'uninter', 'fgv', 'senac', 'senai',
  ],
  'Moradia': [
    'aluguel', 'condominio', 'imobiliaria', 'quintoandar', 'quinto andar', 'iptu', 'energia', 'enel', 'cemig', 'copel', 'light', 'celesc', 'coelba',
    'neoenergia', 'equatorial', 'cpfl', 'elektro', 'energisa', 'celpe', 'cosern', 'coelce', 'ceee', 'sabesp', 'sanepar', 'copasa', 'cedae', 'embasa',
    'caesb', 'compesa', 'cagece', 'gas', 'comgas', 'naturgy', 'ultragaz', 'liquigas', 'supergasbras', 'internet', 'vivo', 'vivo fibra', 'claro',
    'claro net', 'tim', 'tim live', 'oi fibra', 'brisanet', 'algar', 'sky', 'diarista', 'faxina', 'lavanderia', 'seguro residencial',
  ],
  'Salário': ['salario', 'pagamento de salario', 'folha de pagamento', 'proventos', 'remuneracao', 'adiantamento salarial', '13 salario', 'decimo terceiro', 'pro labore', 'prolabore'],
}

const TRECHOS: Record<string, string[]> = {
  'Assinaturas': ['hbomax', 'netflix', 'spotify', 'youtub', 'disneyplus', 'chatgpt'],
  'Alimentação': ['panific', 'padaria', 'restaurant', 'lanchonet', 'lanches', 'hamburgue', 'burguer', 'burger', 'pizzaria', 'pizzahut', 'churrasc', 'confeitar', 'sorvet', 'mcdonald'],
  'Mercado': ['supermerc', 'hipermerc', 'hortifrut', 'atacadao', 'atacadist'],
  'Transporte': ['autoposto', 'combustiv', 'estacionam'],
  'Saúde': ['saude', 'odonto', 'farmac', 'drogari', 'clinica', 'unimed'],
  'Compras': ['amazonmkt', 'amazonmarket', 'amazonbr', 'amazoncom', 'mktplc', 'shopee'],
}
const MINIMO_DO_NOME_GRUDADO = 8
const AMBIGUOS_SE_GRUDADOS = ['sulamerica', 'hospital']
const ASSINATURAS_DE_NOME_CLARO = PALAVRAS['Assinaturas'].filter((termo) => termo !== 'max')

const semSeparadores = (texto: string) => texto.replace(/[^a-z0-9]/g, '')

const NOMES_GRUDADOS = Object.entries(PALAVRAS)
  .filter(([categoria]) => categoria !== 'Salário')
  .flatMap(([categoria, termos]) => [
    ...termos.map(semSeparadores).filter((t) => t.length >= MINIMO_DO_NOME_GRUDADO && !AMBIGUOS_SE_GRUDADOS.includes(t)),
    ...(TRECHOS[categoria] ?? []),
  ].map((trecho) => ({ categoria, trecho })))
  .sort((a, b) => b.trecho.length - a.trecho.length)

function categoriaPorNomeGrudado(descricao: string): string | undefined {
  const palavras = semIntermediador(descricao).split(/[^a-z0-9]+/)
  return NOMES_GRUDADOS.find(({ trecho }) => palavras.some((p) => p.includes(trecho)))?.categoria
}

function contemPalavra(texto: string, palavra: string): boolean {
  if (!texto.includes(palavra)) return false
  const esc = palavra.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`).test(texto)
}

function melhorCategoria(textoNormalizado: string, dicionario: Record<string, string[]>): string | undefined {
  let melhor: { categoria: string; tamanho: number } | undefined
  for (const [categoria, termos] of Object.entries(dicionario)) {
    for (const termo of termos) {
      if (termo.length > (melhor?.tamanho ?? 0) && contemPalavra(textoNormalizado, termo)) melhor = { categoria, tamanho: termo.length }
    }
  }
  return melhor?.categoria
}

export function categoriaPorPalavra(descricao: string): string | undefined {
  const loja = semIntermediador(descricao)
  return melhorCategoria(loja, PALAVRAS)
    ?? melhorCategoria(textoSemNumeros(loja), PALAVRAS)
    ?? melhorCategoria(loja.replace(/filial/g, ' filial '), PALAVRAS)
}

export function ehAssinaturaConhecida(descricao: string): boolean {
  const texto = normalizar(descricao)
  return ASSINATURAS_DE_NOME_CLARO.some((termo) => contemPalavra(texto, termo)) || reconhecerCategoria(descricao) === 'Assinaturas'
}

export const CATEGORIAS_DO_BANCO: Record<string, string[]> = {
  'Alimentação': ['alimentacao', 'restaurante', 'restaurantes', 'bares e restaurantes', 'bar e restaurante', 'lanchonete', 'lanchonetes', 'fast food', 'delivery', 'refeicao', 'refeicoes', 'padaria', 'padarias', 'cafeteria', 'comida'],
  'Mercado': ['mercado', 'mercados', 'supermercado', 'supermercados', 'hipermercado', 'hipermercados', 'atacado', 'atacadista', 'mercearia', 'hortifruti', 'acougue', 'feira'],
  'Transporte': ['transporte', 'transportes', 'combustivel', 'combustiveis', 'posto', 'postos', 'posto de combustivel', 'postos de combustivel', 'automovel', 'automoveis', 'automotivo', 'veiculo', 'veiculos', 'carro', 'estacionamento', 'estacionamentos', 'pedagio', 'pedagios', 'taxi', 'mobilidade', 'transporte por aplicativo', 'companhia aerea', 'companhias aereas', 'passagens', 'passagem'],
  'Saúde': ['saude', 'farmacia', 'farmacias', 'drogaria', 'drogarias', 'hospital', 'hospitais', 'clinica', 'clinicas', 'medico', 'medicos', 'servicos medicos', 'laboratorio', 'laboratorios', 'plano de saude', 'bem estar', 'saude e bem estar', 'academia', 'academias', 'cuidados pessoais', 'beleza', 'estetica'],
  'Compras': ['compras', 'vestuario', 'roupas', 'moda', 'calcados', 'acessorios', 'loja', 'lojas', 'loja de departamento', 'lojas de departamento', 'departamento', 'eletronicos', 'eletrodomesticos', 'eletro', 'informatica', 'tecnologia', 'e-commerce', 'ecommerce', 'compras online', 'marketplace', 'presentes', 'cosmeticos', 'perfumaria', 'pet', 'pet shop', 'petshop', 'artigos esportivos', 'brinquedos', 'joalheria'],
  'Lazer': ['lazer', 'entretenimento', 'diversao', 'cinema', 'cinemas', 'cultura', 'shows', 'eventos', 'ingressos', 'jogos', 'games', 'esporte', 'esportes', 'viagem', 'viagens', 'turismo', 'hotel', 'hoteis', 'hospedagem', 'bares', 'bar', 'casa noturna'],
  'Educação': ['educacao', 'ensino', 'escola', 'escolas', 'curso', 'cursos', 'faculdade', 'universidade', 'livraria', 'livrarias', 'livros', 'material escolar'],
  'Moradia': ['moradia', 'casa', 'lar', 'casa e construcao', 'construcao', 'material de construcao', 'moveis', 'decoracao', 'contas', 'contas de consumo', 'contas e servicos', 'utilidades', 'servicos publicos', 'energia', 'energia eletrica', 'agua', 'agua e esgoto', 'gas', 'telefonia', 'telefone', 'telecomunicacoes', 'internet', 'tv por assinatura', 'aluguel', 'condominio', 'habitacao'],
  'Assinaturas': ['assinatura', 'assinaturas', 'streaming', 'servicos digitais', 'servicos online', 'servicos de streaming', 'assinaturas e servicos'],
  'Salário': ['salario', 'salarios', 'renda', 'rendimento', 'rendimentos', 'proventos'],
  'Outros': ['outros', 'outras', 'diversos', 'servicos', 'servico', 'taxas', 'tarifas', 'impostos', 'tributos', 'seguros', 'seguro', 'financeiro', 'servicos financeiros', 'doacoes', 'ajuste'],
}

export function traduzirCategoriaDoBanco(categoriaDoBanco?: string): string | undefined {
  const n = normalizar(categoriaDoBanco ?? '').replace(/[^a-z0-9 &+-]/g, ' ').replace(/\s+/g, ' ').trim()
  if (n.length < 2) return undefined
  for (const [categoria, termos] of Object.entries(CATEGORIAS_DO_BANCO)) if (termos.includes(n)) return categoria
  return melhorCategoria(n, CATEGORIAS_DO_BANCO)
}

export function reconhecerCategoria(descricao: string, categoriaDoBanco?: string): string | undefined {
  const doBanco = traduzirCategoriaDoBanco(categoriaDoBanco)
  const bancoEspecifico = doBanco === 'Outros' ? undefined : doBanco
  return categoriaPorPalavra(descricao) ?? bancoEspecifico ?? categoriaPorNomeGrudado(descricao) ?? doBanco
}
