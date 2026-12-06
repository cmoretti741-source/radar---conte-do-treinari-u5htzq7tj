// Instruções para o Higgsfield: a ferramenta externa de geração de cena.
//
// O "Baixar pacote" precisa levar, além das peças e do briefing bruto, um JSON
// pronto para enviar ao Higgsfield — com as cenas/lâminas e os prompts de
// imagem. Este módulo monta esse JSON a partir do briefing gravado na variante.
//
// NOVO FORMATO DO PROMPT (pedido do Carlos): cada prompt de imagem traz
// (a) a descrição da cena da lâmina (vertical 4:5, identidade Treinari:
// preto #1a1a1a, dourado #c8a165, off-white), (b) o texto EXATO da lâmina
// entre aspas, para ser escrito dentro da imagem, (c) a tipografia descrita
// por atributos — nunca pelo nome da fonte — e (d) posição e contraste
// declarados. Nenhuma menção a faixa preta com filete dourado (a montagem
// local de imagens foi eliminada; quem compõe a lâmina é o modelo).
//
// Cada item indica também o modelo de renderização de texto recomendado:
// GPT Image 2.5 para lâmina tipográfica, Nano Banana Pro quando o texto cai
// dentro de uma cena fotográfica.

export type ItemHiggsfield = {
  lamina: number
  papel: string
  texto: string
  prompt_imagem: string
  gera_imagem: boolean
  modelo_renderizacao_texto: string
  fala?: string
  duracao_segundos?: number
}

export type InstrucoesHiggsfield = {
  ferramenta: 'higgsfield'
  tipo: string
  canal: string
  formato: string
  saida: string
  proporcao: string
  total_laminas: number
  imagens_a_gerar: number
  gancho: string
  noticia: { veiculo?: string; titulo?: string }
  cenas: ItemHiggsfield[]
  gerado_em: string
}

// Uma lâmina pede cena quando o campo imagem descreve uma cena (a convenção
// do projeto: "tipografico: ..." é fundo sólido, sem IA de imagem). O detector
// espelha o que o backend usa — texto que não começa com "tipografico" é
// prompt, e também cobre o marcador "1080" que o briefing usa nas cenas.
export function pedeCena(l: { imagem?: string }): boolean {
  const img = String(l?.imagem || '')
  if (img === '') return false
  return img.indexOf('tipografico') !== 0
}

// Modelo de renderização de texto recomendado: texto dentro de cena
// fotográfica pede Nano Banana Pro; lâmina tipográfica (fundo liso) rende
// melhor no GPT Image 2.5.
const MODELO_TEXTO_CENA = 'Nano Banana Pro'
const MODELO_TEXTO_TIPOGRAFICO = 'GPT Image 2.5'

// Monta o prompt da lâmina no formato do Carlos: cena + texto exato entre
// aspas + tipografia por atributos + posição/contraste. Sem faixa preta,
// sem filete, sem logotipo, sem números, sem marca d'água.
export function montarPromptImagem(cena: string, textoLamina: string, temCena: boolean): string {
  const partes: string[] = []

  if (temCena && cena !== '') {
    partes.push(
      'Cena da lâmina, em post vertical 4:5, identidade Treinari ' +
        '(preto #1a1a1a, dourado #c8a165 e off-white): ' +
        cena,
    )
  } else {
    partes.push(
      'Cena da lâmina, em post vertical 4:5, identidade Treinari: superfície lisa em ' +
        'preto #1a1a1a, iluminação suave e uniforme, composição minimalista e elegante.',
    )
  }

  partes.push(
    'Escreva dentro da imagem, EXATAMENTE este texto em português, sem alterar ' +
      'nenhuma palavra: "' +
      textoLamina +
      '"',
  )

  partes.push(
    'Tipografia: sans-serif bold condensed, caixa alta, grande, em off-white com leve ' +
      'sombra para contraste; acentuação correta, palavras completas e nítidas, sem cortes.',
  )

  partes.push(
    'Posição: texto posicionado no terço inferior da composição, com a área calma da ' +
      'cena reservada para o texto e contraste alto entre o texto e o fundo.',
  )

  partes.push(
    "Nenhum outro texto na imagem: sem logotipo, sem números, sem marca d'água, sem " +
      'endereço, sem telefone, sem link, sem assinatura.',
  )

  return partes.join(' ')
}

export function montarInstrucoesHiggsfield(
  briefing: any,
  meta: {
    tipo: string
    canal: string
    gancho: string
    veiculo?: string
    tituloNoticia?: string
  },
): InstrucoesHiggsfield | null {
  const laminas: any[] = (briefing && briefing.laminas) || []
  if (laminas.length === 0) return null

  const cenas: ItemHiggsfield[] = laminas.map((l: any, i: number) => {
    const prompt = String(l?.imagem || '')
    const cena = pedeCena(l)
    const texto = String(l?.texto || '')
    return {
      lamina: i + 1,
      papel: String(l?.papel || ''),
      texto,
      prompt_imagem: cena ? montarPromptImagem(prompt, texto, cena) : '',
      gera_imagem: cena,
      modelo_renderizacao_texto: cena ? MODELO_TEXTO_CENA : MODELO_TEXTO_TIPOGRAFICO,
      ...(l?.fala ? { fala: String(l.fala) } : {}),
      ...(l?.duracao ? { duracao_segundos: Number(l.duracao) } : {}),
    }
  })

  return {
    ferramenta: 'higgsfield',
    tipo: meta.tipo,
    canal: meta.canal,
    formato: String(briefing?.formato || ''),
    saida: String(briefing?.saida || ''),
    proporcao: String(briefing?.proporcao || ''),
    total_laminas: cenas.length,
    imagens_a_gerar: cenas.filter((c) => c.gera_imagem).length,
    gancho: meta.gancho,
    noticia: { veiculo: meta.veiculo || '', titulo: meta.tituloNoticia || '' },
    cenas,
    gerado_em: new Date().toISOString(),
  }
}
