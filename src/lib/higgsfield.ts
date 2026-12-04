// Instruções para o Higgsfield: a ferramenta externa de geração de cena.
//
// O "Baixar pacote" precisa levar, além das peças e do briefing bruto, um JSON
// pronto para enviar ao Higgsfield — com as cenas/lâminas e os prompts de
// imagem. Este módulo monta esse JSON a partir do briefing gravado na variante.
//
// Formato pensado para a ferramenta: cada item tem o número, o papel da
// lâmina, o texto da lâmina (quando é tipográfica) e o prompt de imagem, além
// de fala/duração quando o tipo é vídeo.

export type ItemHiggsfield = {
  lamina: number
  papel: string
  texto: string
  prompt_imagem: string
  gera_imagem: boolean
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
// espelha o que a montagem usa — texto que não começa com "tipografico" é
// prompt, e também cobre o marcador "1080" que o briefing usa nas cenas.
export function pedeCena(l: { imagem?: string }): boolean {
  const img = String(l?.imagem || '')
  if (img === '') return false
  return img.indexOf('tipografico') !== 0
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
    return {
      lamina: i + 1,
      papel: String(l?.papel || ''),
      texto: String(l?.texto || ''),
      prompt_imagem: cena ? prompt : '',
      gera_imagem: cena,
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
