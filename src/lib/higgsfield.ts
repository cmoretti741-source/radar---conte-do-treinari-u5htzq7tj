// Instruções para o Higgsfield: a ferramenta externa de geração de cena.
//
// O "Baixar pacote" precisa levar, além das peças e do briefing bruto, um JSON
// pronto para enviar ao Higgsfield — com as cenas/lâminas e os prompts de
// imagem. Este módulo monta esse JSON a partir do briefing gravado na variante.
//
// PROMPT ESTRUTURAL EM INGLÊS (correção do texto "maluco"): o modelo de
// imagem misturava a instrução com o texto a renderizar e inventava letras
// ("Essa sungraoarg io dimtuin..."). A partir daqui a instrução estrutural é
// toda em inglês e a ÚNICA coisa em português no prompt é o texto EXATO da
// lâmina, entre aspas — é o que deve ser escrito dentro da imagem.
//
// MODELO: nada mais vai para o soul/v2/standard (fotográfico, não sabe
// escrever). Toda lâmina vai para o Ideogram 4.0 (ideogram/v4.0), o modelo de
// texto-em-cena disponível na API da conta — verificado na doc oficial
// (docs.higgsfield.ai, endpoint POST /ideogram/v4.0, aceita 4:5). GPT Image 2.5
// e Nano Banana Pro não existem como endpoints diretos nessa API (GPT Image 2.5
// só aparece dentro do fluxo de brief do Ads Studio), então a alternativa
// prevista no pedido — "ou Ideogram 4.0" — é a que vale.
//
// Espelho obrigatório: gerar_imagem_briefing.js (backend) — altere os DOIS.

export type ItemHiggsfield = {
  lamina: number
  papel: string
  texto: string
  prompt_imagem: string
  gera_imagem: boolean
  modelo_renderizacao_texto: string
  modelo_endpoint: string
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

// Uma lâmina tem cena descrita quando o campo imagem descreve uma cena (a
// convenção do projeto: "tipografico: ..." é fundo sólido, sem cena). Lâmina
// tipográfica também vira imagem no Higgsfield — só que como peça tipográfica.
export function pedeCena(l: { imagem?: string }): boolean {
  const img = String(l?.imagem || '')
  if (img === '') return false
  return img.indexOf('tipografico') !== 0
}

// Toda lâmina do carrossel vira imagem (cena ou tipográfica), exceto as de
// narração (áudio). Espelho de geraImagem em gerar_imagem_briefing.js.
// DEFAULT DO CARLOS (09/12): o briefing nasce com gera_imagem=true em TODAS as
// lâminas — inclusive as tipográficas. A flag gravada na lâmina manda; nos
// briefings antigos, sem a flag, vale o critério de conteúdo (texto ou imagem).
export function geraImagem(l: {
  papel?: string
  nome?: string
  texto?: string
  imagem?: string
  gera_imagem?: boolean
}): boolean {
  if (typeof l?.gera_imagem === 'boolean') return l.gera_imagem
  const papel = String(l?.papel || l?.nome || '').toLowerCase()
  if (papel.indexOf('narracao') === 0) return false
  return String(l?.texto || '') !== '' || String(l?.imagem || '') !== ''
}

// Modelo de renderização de texto: o mesmo para tipográfica e cena, porque é
// o único de texto-em-cena exposto na API da conta. O nome legível fica no
// instrucoes-higgsfield.json; o endpoint vai junto, pronto para enviar.
export const MODELO_TEXTO_CENA = 'Ideogram 4.0'
export const MODELO_TEXTO_TIPOGRAFICO = 'Ideogram 4.0'
export const ENDPOINT_IMAGEM = 'ideogram/v4.0'

// Monta o prompt da lâmina: instrução estrutural em INGLÊS, com o texto EXATO
// da lâmina entre aspas em português — e nada mais em português. Cena vertical
// 4:5 com a identidade Treinari, tipografia por atributos (sem nome de fonte),
// lower third, contraste alto. Sem faixa preta, sem filete, sem logo, sem
// marca d'água. Espelho de montarPromptImagem em gerar_imagem_briefing.js.
export function montarPromptImagem(cena: string, textoLamina: string, temCena: boolean): string {
  const partes: string[] = []

  if (temCena && cena !== '') {
    partes.push(
      'Editorial vertical 4:5 Instagram post. Scene: ' +
        cena +
        '. Brand palette: deep black #1a1a1a, warm gold #c8a165 and off-white; cinematic soft light.',
    )
  } else {
    partes.push(
      'Editorial vertical 4:5 Instagram post. Flat solid deep black #1a1a1a background, ' +
        'smooth even lighting, no photographic scene, minimal subtle warm gold #c8a165 accents.',
    )
  }

  if (textoLamina !== '') {
    partes.push(
      'Render the exact Portuguese text "' +
        textoLamina +
        '" in bold condensed white sans-serif, all caps, large, lower third of the frame, ' +
        'high contrast against a calm area of the background. Spell every word and accent ' +
        'exactly as written, complete words, sharp and legible, no cropped text.',
    )
  }

  partes.push(
    'No other text anywhere in the image: no logo, no numbers, no watermark, no address, ' +
      'no phone, no link, no signature.',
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
    const gera = geraImagem(l)
    const comCena = pedeCena(l)
    const texto = String(l?.texto || '')
    return {
      lamina: i + 1,
      papel: String(l?.papel || ''),
      texto,
      prompt_imagem: gera
        ? montarPromptImagem(comCena ? String(l.imagem) : '', texto, comCena)
        : '',
      gera_imagem: gera,
      modelo_renderizacao_texto: comCena ? MODELO_TEXTO_CENA : MODELO_TEXTO_TIPOGRAFICO,
      modelo_endpoint: ENDPOINT_IMAGEM,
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
