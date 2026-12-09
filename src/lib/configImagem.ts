// CONFIGURAÇÃO DA GERAÇÃO DE IMAGEM — a fonte de verdade de /painel/config.
//
// O que era fixo no adaptador (templates de prompt, cores, tipografia,
// modelo/aspect_ratio/rendering_speed) vira registro na coleção
// config_geracao_imagem. Os três caminhos de geração (hook do servidor,
// pacote de download e teste) leem daqui e caem em TEMPLATE_PADRAO quando o
// registro não existe ou falha — que é EXATAMENTE o template que o hook tinha
// hardcoded, então lançar sem editar a config não muda nenhum prompt (exceto
// o endurecimento pedido pelo Carlos: proibição explícita de ornamentos no
// fundo tipográfico, já no valor semeado).
//
// A espelhagem com pocketbase/hooks/gerar_imagem_briefing.js é MANUAL (o JSVM
// não importa módulo do src/): se mudar aqui, mude lá.
//
// Placeholders disponíveis nos templates:
//   {cena}          — a cena descrita na lâmina (só no template com cena)
//   {texto}         — o texto EXATO da lâmina, JÁ entre aspas
//   {cor_fundo}     — cor de fundo da marca (ex.: #1a1a1a)
//   {cor_destaque}  — cor de destaque da marca (ex.: #c8a165)
//   {cor_texto}     — cor do texto (ex.: white)
//   {tipografia}    — frase completa montada de peso/estilo/caixa alta/tamanho
//   {posicao_texto} — onde o texto senta no quadro (ex.: lower third)
//   {aspect_ratio}  — proporção da chamada (ex.: 4:5)

import pb from '@/lib/pocketbase/client'

export const MODELO_PADRAO_FALLBACK = 'ideogram/v4.0'
export const ASPECT_RATIO_FALLBACK = '4:5'
export const RENDERING_SPEED_COM_CENA_FALLBACK = 'DEFAULT'
export const RENDERING_SPEED_TIPOGRAFICO_FALLBACK = 'QUALITY'

export type PlaceholdersImagem = {
  cena: string
  texto: string
  cor_fundo: string
  cor_destaque: string
  cor_texto: string
  tipografia: string
  posicao_texto: string
  aspect_ratio: string
}

const PLACEHOLDERS_CONHECIDOS = [
  'cena',
  'texto',
  'cor_fundo',
  'cor_destaque',
  'cor_texto',
  'tipografia',
  'posicao_texto',
  'aspect_ratio',
] as const

export type PlaceholdersImagemNome = (typeof PLACEHOLDERS_CONHECIDOS)[number]

export const PLACEHOLDERS_IMAGEM = PLACEHOLDERS_CONHECIDOS

export function placeholdersConhecidos(): string[] {
  return [...PLACEHOLDERS_CONHECIDOS]
}

export type ConfigImagem = {
  template_com_cena: string
  template_tipografico: string
  template_texto: string
  template_fecho: string
  cor_fundo: string
  cor_destaque: string
  cor_texto: string
  tipografia_peso: string
  tipografia_estilo: string
  tipografia_caixa_alta: boolean
  tipografia_descricao: string
  posicao_texto: string
  modelo_padrao: string
  aspect_ratio: string
  rendering_speed_com_cena: string
  rendering_speed_tipografico: string
}

export type ExcecaoTipo = {
  modelo_padrao?: string
  aspect_ratio?: string
  rendering_speed_com_cena?: string
  rendering_speed_tipografico?: string
}

// TEMPLATE_PADRAO — EXATAMENTE o valor semeado na migração 0078 (que veio do
// template hardcoded dos hooks), com o endurecimento pedido: proibição
// explícita de ornamentos no fundo tipográfico. Espelho de
// montarPromptImagemPadrao em gerar_imagem_briefing.js. {texto} já vem entre
// aspas, por isso o template não repete as aspas.
export const TEMPLATE_PADRAO: ConfigImagem = {
  template_com_cena:
    'Editorial vertical {aspect_ratio} Instagram post. Scene: {cena}. ' +
    'Brand palette: deep black {cor_fundo}, warm gold {cor_destaque} and off-white; ' +
    'cinematic soft light.',
  // v5 do carrossel (pedido do Carlos, 09/12): lâmina somente texto com
  // entrelinha ampla (1,4–1,6), margens generosas e muito respiro. Espelhado
  // na migração 0081 e no fallback de montarPromptImagemPadrao do
  // gerar_imagem_briefing.js.
  template_tipografico:
    'Editorial vertical {aspect_ratio} Instagram post. Flat solid {cor_fundo} background, ' +
    'smooth even lighting, no photographic scene, no decorative lines, shapes or ornaments ' +
    'in the background. Generous line spacing between 1.4 and 1.6, wide margins, ' +
    'few words per line, lots of breathing room — typographic layout only.',
  template_texto:
    'Render the exact Portuguese text {texto} in {tipografia}, {posicao_texto}, ' +
    'high contrast against a calm area of the background. Spell every word and accent ' +
    'exactly as written, complete words, sharp and legible, no cropped text, generous ' +
    'line spacing.',
  template_fecho:
    'No other text anywhere in the image: no logo, no numbers, no watermark, no address, ' +
    'no phone, no link, no signature, no person, no face, no brand name rendered as text.',
  cor_fundo: '#1a1a1a',
  cor_destaque: '#c8a165',
  cor_texto: 'white',
  tipografia_peso: 'bold',
  tipografia_estilo: 'condensed sans-serif',
  tipografia_caixa_alta: true,
  tipografia_descricao: 'large',
  posicao_texto: 'lower third of the frame',
  modelo_padrao: 'ideogram/v4.0',
  aspect_ratio: '4:5',
  rendering_speed_com_cena: 'DEFAULT',
  rendering_speed_tipografico: 'QUALITY',
}

/** Validação de placeholders de um template (usada na tela antes de salvar). */
export function validarTemplateImagem(template: string): {
  faltando: string[]
  desconhecidos: string[]
} {
  const t = String(template || '')
  const achados = new Set<string>()
  const re = /\{([a-z_]+)\}/g
  let m: RegExpExecArray | null
  while ((m = re.exec(t)) !== null) {
    achados.add(m[1])
  }
  const faltando = t.includes('{texto}') ? [] : ['texto']
  const desconhecidos = [...achados].filter(
    (p) => !(PLACEHOLDERS_CONHECIDOS as readonly string[]).includes(p),
  )
  return { faltando, desconhecidos }
}

function preencher(template: string, p: PlaceholdersImagem): string {
  let t = String(template || '')
  for (const chave of PLACEHOLDERS_CONHECIDOS) {
    t = t.split(`{${chave}}`).join(String(p[chave as keyof PlaceholdersImagem] ?? ''))
  }
  // Qualquer placeholder que sobrou (desconhecido) sai limpo — a validação da
  // tela avisa antes de salvar; aqui é só defesa.
  t = t.replace(/\{[a-z_]+\}/g, '')
  return t
}

// O texto EXATO da lâmina entre aspas — a única coisa em português no prompt.
export function aspasTextoLamina(texto: string): string {
  return '"' + String(texto || '').trim() + '"'
}

export function tipografiaDescricao(config: ConfigImagem): string {
  const peso = String(config.tipografia_peso || 'bold')
  const estilo = String(config.tipografia_estilo || 'condensed sans-serif')
  const caixa = config.tipografia_caixa_alta !== false
  const descricao = String(config.tipografia_descricao || 'large')
  const caixaTxt = caixa ? 'all caps' : 'sentence case'
  return `${config.cor_texto} ${descricao} ${estilo} ${peso} text in ${caixaTxt}`
}

// Variáveis que alimentam os placeholders {cena} {texto} {cor_fundo}...
export function placeholdersDoPrompt(
  cena: string,
  texto: string,
  config: ConfigImagem,
  aspect_ratio: string,
): PlaceholdersImagem {
  const p: PlaceholdersImagem = {
    cena: String(cena || ''),
    texto: aspasTextoLamina(texto),
    cor_fundo: config.cor_fundo,
    cor_destaque: config.cor_destaque,
    cor_texto: config.cor_texto,
    tipografia: '',
    posicao_texto: config.posicao_texto,
    aspect_ratio: String(aspect_ratio || config.aspect_ratio),
  }
  p.tipografia = tipografiaDescricao(config)
  return p
}

/**
 * Monta o prompt de imagem de uma lâmina a partir da CONFIG. O texto da
 * lâmina entra entre aspas (placeholder {texto}); a lâmina tipográfica ganha
 * o bloco de texto + fecho, a com cena ganha só base + fecho. Sem config
 * (registro ausente), usa TEMPLATE_PADRAO — mesmo resultado de sempre.
 */
export function montarPromptImagemConfig(
  cena: string,
  texto: string,
  comCena: boolean,
  config: ConfigImagem | null,
  aspect_ratio?: string,
): string {
  const cfg = config || TEMPLATE_PADRAO
  const p = placeholdersDoPrompt(cena, texto, cfg, aspect_ratio || cfg.aspect_ratio)
  const base = comCena ? cfg.template_com_cena : cfg.template_tipografico
  const partes = [
    preencher(base, p),
    comCena ? '' : preencher(cfg.template_texto, p),
    preencher(cfg.template_fecho, p),
  ].filter(Boolean)
  return partes.join(' ')
}

/** Exceção de um tipo de criativo: campos img_* opcionais que sobrepõem o global. */
export function pegaExcecaoTipo(tipo: any): ExcecaoTipo {
  const t = tipo || {}
  return {
    modelo_padrao: String(t.img_modelo || ''),
    aspect_ratio: String(t.img_aspect_ratio || ''),
    rendering_speed_com_cena: String(t.img_rendering_speed || ''),
    rendering_speed_tipografico: String(t.img_rendering_speed || ''),
  }
}

/** Funde a config global com a exceção do tipo: exceção manda onde preenchida. */
export function fundirComExcecao(config: ConfigImagem | null, excecao: ExcecaoTipo): ConfigImagem {
  const base = config || TEMPLATE_PADRAO
  return {
    ...base,
    modelo_padrao: excecao.modelo_padrao || base.modelo_padrao,
    aspect_ratio: excecao.aspect_ratio || base.aspect_ratio,
    rendering_speed_com_cena: excecao.rendering_speed_com_cena || base.rendering_speed_com_cena,
    rendering_speed_tipografico:
      excecao.rendering_speed_tipografico || base.rendering_speed_tipografico,
  }
}

/** Normaliza um registro PocketBase em ConfigImagem (fallback: TEMPLATE_PADRAO). */
export function lerConfigImagemDoRegistro(rec: any): ConfigImagem {
  return {
    template_com_cena: String(rec?.template_com_cena || ''),
    template_tipografico: String(rec?.template_tipografico || ''),
    template_texto: String(rec?.template_texto || ''),
    template_fecho: String(rec?.template_fecho || ''),
    cor_fundo: String(rec?.cor_fundo || ''),
    cor_destaque: String(rec?.cor_destaque || ''),
    cor_texto: String(rec?.cor_texto || ''),
    tipografia_peso: String(rec?.tipografia_peso || ''),
    tipografia_estilo: String(rec?.tipografia_estilo || ''),
    tipografia_caixa_alta: rec?.tipografia_caixa_alta !== false,
    tipografia_descricao: String(rec?.tipografia_descricao || ''),
    posicao_texto: String(rec?.posicao_texto || ''),
    modelo_padrao: String(rec?.modelo_padrao || ''),
    aspect_ratio: String(rec?.aspect_ratio || ''),
    rendering_speed_com_cena: String(rec?.rendering_speed_com_cena || ''),
    rendering_speed_tipografico: String(rec?.rendering_speed_tipografico || ''),
  }
}

/** Busca o registro único da coleção; sem registro, cai no TEMPLATE_PADRAO. */
export async function carregarConfigImagem(): Promise<ConfigImagem> {
  try {
    const rec: any = await pb.collection('config_geracao_imagem').getFirstListItem('')
    return lerConfigImagemDoRegistro(rec)
  } catch (_) {
    return { ...TEMPLATE_PADRAO }
  }
}

/** Modelo de renderização de texto legível — vai no JSON do pacote. */
export function modeloRenderizacaoTexto(comCena: boolean): string {
  return comCena ? 'Ideogram 4.0' : 'Ideogram 4.0'
}
