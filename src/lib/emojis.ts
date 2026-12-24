import { normalizar } from './format'

export interface Emoji { emoji: string; nome: string; termos: string }
export interface GrupoEmojis { nome: string; emojis: Emoji[] }

const grupo = (nome: string, itens: [emoji: string, nome: string, termos?: string][]): GrupoEmojis =>
  ({ nome, emojis: itens.map(([emoji, nomeDoEmoji, termos = '']) => ({ emoji, nome: nomeDoEmoji, termos })) })

export const GRUPOS_EMOJIS: GrupoEmojis[] = [
  grupo('Comida', [
    ['🍔', 'Hambúrguer', 'lanche alimentação'], ['🍕', 'Pizza', 'lanche'], ['🍟', 'Batata frita', 'lanche'], ['🌭', 'Cachorro-quente', 'lanche'],
    ['🍽️', 'Prato e talheres', 'restaurante almoço jantar'], ['🍝', 'Macarrão', 'massa almoço'], ['🍣', 'Sushi', 'japonês'], ['🥗', 'Salada', 'almoço'],
    ['🍖', 'Carne', 'açougue churrasco'], ['🥖', 'Pão', 'padaria'], ['🧀', 'Queijo', 'frios'], ['🥚', 'Ovo', 'feira'],
    ['🍎', 'Maçã', 'fruta feira'], ['🍌', 'Banana', 'fruta feira'], ['🥦', 'Brócolis', 'verdura legumes feira'], ['🛒', 'Carrinho de compras', 'mercado supermercado'],
    ['🍰', 'Bolo', 'doce confeitaria'], ['🍫', 'Chocolate', 'doce'], ['🍦', 'Sorvete', 'doce'], ['☕', 'Café', 'cafeteria bebida'],
    ['🥤', 'Refrigerante', 'suco bebida'], ['🍺', 'Cerveja', 'bar bebida'], ['🍷', 'Vinho', 'bebida'],
  ]),
  grupo('Casa', [
    ['🏠', 'Casa', 'moradia aluguel'], ['🏢', 'Prédio', 'condomínio apartamento'], ['🔑', 'Chave', 'aluguel'], ['💡', 'Lâmpada', 'luz energia'],
    ['💧', 'Gota de água', 'água conta'], ['🔥', 'Fogo', 'gás'], ['📶', 'Sinal de internet', 'wifi celular'], ['🛋️', 'Sofá', 'móveis decoração'],
    ['🛏️', 'Cama', 'quarto móveis'], ['🚿', 'Chuveiro', 'banho banheiro'], ['🧹', 'Vassoura', 'limpeza faxina'], ['🧺', 'Cesto de roupa', 'lavanderia'],
    ['🔧', 'Chave inglesa', 'conserto manutenção'], ['🔨', 'Martelo', 'obra reforma'], ['🌱', 'Planta', 'jardim'],
  ]),
  grupo('Transporte', [
    ['🚗', 'Carro', 'automóvel'], ['🚕', 'Táxi', 'aplicativo corrida'], ['🚌', 'Ônibus', 'passagem'], ['🚇', 'Metrô', 'trem passagem'],
    ['🏍️', 'Moto', 'motocicleta'], ['🚲', 'Bicicleta', 'bike'], ['⛽', 'Bomba de combustível', 'gasolina posto'], ['🅿️', 'Estacionamento', 'vaga'],
    ['🚚', 'Caminhão', 'frete entrega mudança'], ['✈️', 'Avião', 'viagem passagem'], ['🚢', 'Navio', 'viagem cruzeiro'],
  ]),
  grupo('Saúde', [
    ['💊', 'Remédio', 'farmácia comprimido'], ['🏥', 'Hospital', 'médico'], ['🩺', 'Estetoscópio', 'médico consulta'], ['💉', 'Injeção', 'vacina exame'],
    ['🦷', 'Dente', 'dentista'], ['👓', 'Óculos', 'ótica'], ['🧠', 'Cérebro', 'terapia psicólogo'], ['❤️', 'Coração', 'amor'],
    ['🏋️', 'Musculação', 'academia peso'], ['🏃', 'Corrida', 'esporte exercício'], ['🧘', 'Meditação', 'ioga yoga pilates'], ['🧴', 'Creme', 'higiene beleza cosmético'],
  ]),
  grupo('Dinheiro', [
    ['💰', 'Saco de dinheiro', 'economia reserva'], ['💵', 'Notas de dinheiro', 'salário'], ['💳', 'Cartão', 'crédito fatura'], ['🏦', 'Banco', 'tarifa conta'],
    ['🪙', 'Moeda', 'troco'], ['🐷', 'Porquinho', 'cofrinho poupança economia'], ['📈', 'Gráfico subindo', 'investimento rendimento'], ['📉', 'Gráfico caindo', 'prejuízo dívida'],
    ['🧾', 'Recibo', 'conta imposto boleto'], ['💼', 'Maleta', 'trabalho salário'], ['🤝', 'Aperto de mãos', 'empréstimo acordo'], ['🎯', 'Alvo', 'meta objetivo'],
  ]),
  grupo('Lazer', [
    ['🎮', 'Videogame', 'jogo'], ['🎬', 'Cinema', 'filme'], ['📺', 'Televisão', 'tv streaming assinatura série'], ['🎵', 'Música', 'streaming assinatura'],
    ['🎧', 'Fone de ouvido', 'música'], ['🎤', 'Microfone', 'show karaokê'], ['🎟️', 'Ingresso', 'show evento'], ['🎉', 'Festa', 'comemoração'],
    ['🎂', 'Bolo de aniversário', 'festa'], ['🎁', 'Presente', 'aniversário natal'], ['🏖️', 'Praia', 'viagem férias'], ['🧳', 'Mala', 'viagem férias'],
    ['🏨', 'Hotel', 'viagem hospedagem'], ['⛺', 'Barraca', 'acampamento'], ['⚽', 'Futebol', 'bola esporte'], ['📷', 'Câmera', 'foto'],
  ]),
  grupo('Estudo', [
    ['📚', 'Livros', 'educação leitura'], ['📖', 'Livro aberto', 'leitura'], ['🎓', 'Chapéu de formatura', 'faculdade curso'], ['🏫', 'Escola', 'colégio mensalidade'],
    ['🎒', 'Mochila', 'escola material'], ['✏️', 'Lápis', 'escola material papelaria'], ['📝', 'Caderno e lápis', 'prova anotação'], ['💻', 'Notebook', 'computador curso trabalho'],
    ['🌎', 'Planeta Terra', 'idioma intercâmbio mundo'], ['🎨', 'Pintura', 'arte curso'],
  ]),
  grupo('Pessoas e pets', [
    ['👤', 'Pessoa', 'pessoal eu'], ['👪', 'Família', 'pais filhos'], ['👶', 'Bebê', 'filho fralda'], ['👧', 'Menina', 'filha criança'],
    ['👦', 'Menino', 'filho criança'], ['👵', 'Avó', 'idosa'], ['👴', 'Avô', 'idoso'], ['💑', 'Casal', 'namoro casamento'],
    ['💇', 'Corte de cabelo', 'salão barbearia beleza'], ['💅', 'Unhas', 'manicure salão beleza'], ['🐶', 'Cachorro', 'pet animal ração'], ['🐱', 'Gato', 'pet animal ração'],
    ['🐾', 'Patinhas', 'pet animal veterinário'], ['🐟', 'Peixe', 'pet animal aquário'],
  ]),
  grupo('Outros', [
    ['🏷️', 'Etiqueta', 'preço geral'], ['📦', 'Caixa', 'encomenda entrega'], ['🛍️', 'Sacolas de compras', 'loja shopping'], ['👕', 'Camiseta', 'roupa'],
    ['👗', 'Vestido', 'roupa'], ['👟', 'Tênis', 'calçado sapato'], ['💍', 'Anel', 'joia casamento'], ['📱', 'Celular', 'telefone'],
    ['📅', 'Calendário', 'mensal data'], ['📌', 'Alfinete', 'fixo'], ['⭐', 'Estrela', 'favorito'], ['⚠️', 'Alerta', 'atenção multa urgente'],
    ['🔒', 'Cadeado', 'seguro segurança'], ['⚖️', 'Balança', 'advogado justiça'], ['🙏', 'Mãos juntas', 'igreja dízimo doação'], ['❓', 'Interrogação', 'dúvida'],
  ]),
]

const semVariacao = (emoji: string) => emoji.replace(/\uFE0F/g, '').trim()

export const mesmoEmoji = (a: string, b: string) => semVariacao(a) === semVariacao(b)

export const emojiNaLista = (emoji: string) => GRUPOS_EMOJIS.some((g) => g.emojis.some((e) => mesmoEmoji(e.emoji, emoji)))

export function buscarEmojis(busca: string): GrupoEmojis[] {
  const procuradas = normalizar(busca).split(' ').filter(Boolean)
  if (!procuradas.length) return GRUPOS_EMOJIS
  return GRUPOS_EMOJIS
    .map((g) => ({
      ...g,
      emojis: g.emojis.filter((e) => {
        const palavras = normalizar(`${e.nome} ${e.termos} ${g.nome}`).split(/[\s-]+/)
        return procuradas.every((p) => palavras.some((palavra) => palavra.startsWith(p)))
      }),
    }))
    .filter((g) => g.emojis.length)
}
