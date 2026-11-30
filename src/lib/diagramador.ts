/**
 * Diagramador — transforma o texto do briefing na PEÇA final (JPEG 1080×1350).
 *
 * Por que existe: gerar imagem não é a mesma coisa que ter a peça pronta. O
 * texto precisa entrar no layout, e a IA de imagem nunca deve escrever texto
 * em português (erra acento e deforma letra). Aqui o texto entra por código,
 * com fonte real, no navegador — sem dependência nova.
 *
 * Regras que vieram de erro real (30/11) e não podem voltar:
 *  1. A fonte se escolhe pela LINHA MAIS LARGA, nunca pela caixa toda —
 *     senão a frase re-quebra deformada ("Quer saber / quanto / a sua").
 *  2. Entrelinha de 1.4. Com 1.24 as linhas colavam uma na outra.
 *  3. Linha vazia é ALTURA, não lixo: é o respiro entre pergunta e chamada.
 *
 * Regra de ouro: nenhum telefone, link, wa.me ou @ na imagem. O contato vive
 * na legenda, na bio ou no comentário.
 */

export const LARGURA = 1080
export const ALTURA = 1350

const PRETO: [number, number, number] = [0, 0, 0]
const BRANCO: [number, number, number] = [255, 255, 255]
const LARANJA: [number, number, number] = [200, 156, 70]
const ESCURO: [number, number, number] = [14, 16, 22]
const FUNDO_TIPO: [number, number, number] = [16, 18, 24]
const CINZA_ASSIN: [number, number, number] = [168, 168, 168]
const CINZA_CTA: [number, number, number] = [60, 45, 20]

const FAMILIA = '"Inter", "Helvetica Neue", Arial, sans-serif'
const MARGEM = 88

const rgb = (c: [number, number, number], a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`

/** Remove contato que tenha escapado: número, link, wa.me, @. */
export function limparTexto(t: string): string {
  let s = String(t || '')
  s = s.replace(/(https?:\/\/\S+|wa\.me\/\S+|www\.\S+)/gi, '')
  s = s.replace(/\+?\d[\d\s().-]{7,}\d/g, '')
  s = s.replace(/@\w+/g, '')
  s = s.replace(/[ \t]*[:,;]\s*(?=[:\n]|$)/gm, '')
  s = s.replace(/[ \t]{2,}/g, ' ')
  s = s.replace(/\b(ou|e|em|no|pelo|via)\s*$/gim, '')
  s = s.replace(/[:;,]\s*$/gm, '')
  // Preserva a linha vazia do meio: ela é o respiro entre blocos.
  const linhas = s.split('\n').map((l) => l.trim())
  const temConteudo = linhas.some((l) => /\w/.test(l))
  if (!temConteudo) return ''
  return linhas
    .filter((l, i) => /\w/.test(l) || (l === '' && i > 0 && i < linhas.length - 1))
    .join('\n')
}

function medir(ctx: CanvasRenderingContext2D, texto: string, tam: number, negrito = true): number {
  ctx.font = `${negrito ? '700' : '400'} ${tam}px ${FAMILIA}`
  return ctx.measureText(texto).width
}

/**
 * Quebra o texto em linhas que cabem na largura, respeitando as quebras que
 * o autor escreveu e tratando a linha vazia como respiro.
 */
function prepararLinhas(
  ctx: CanvasRenderingContext2D,
  texto: string,
  largura: number,
  tamIni: number,
  tamMin = 38,
): { linhas: string[]; tam: number } {
  const brutas = texto.split('\n')
  const comTexto = brutas.filter((l) => l.trim() !== '')

  // A fonte é escolhida pela linha mais larga depois de quebrar por palavra.
  let tam = tamIni
  let resultado: string[] = []
  while (tam >= tamMin) {
    const quebradas: string[] = []
    let cabe = true
    for (const bruta of brutas) {
      if (bruta.trim() === '') {
        quebradas.push('')
        continue
      }
      const palavras = bruta.split(/\s+/)
      let atual = ''
      for (const p of palavras) {
        const tentativa = atual ? `${atual} ${p}` : p
        if (medir(ctx, tentativa, tam) <= largura) {
          atual = tentativa
        } else {
          if (atual) quebradas.push(atual)
          if (medir(ctx, p, tam) > largura) {
            cabe = false
            break
          }
          atual = p
        }
      }
      if (!cabe) break
      if (atual) quebradas.push(atual)
    }
    if (cabe) {
      resultado = quebradas
      break
    }
    tam -= 3
  }

  // Nada quebrou (texto curto demais): usa as linhas como vieram.
  if (resultado.length === 0) {
    resultado = comTexto
    tam = tamMin
  }
  return { linhas: resultado, tam }
}

/** Desenha o bloco de texto com entrelinha real e respiro na linha vazia. */
function desenharBloco(
  ctx: CanvasRenderingContext2D,
  linhas: string[],
  tam: number,
  topo: number,
  larguraTotal: number,
  cor: [number, number, number],
  centralizado = false,
) {
  const alt = Math.round(tam * 1.4)
  const vao = Math.round(tam * 1.1)
  const total = linhas.reduce((s, l) => s + (l === '' ? vao : alt), 0)
  let y = topo
  ctx.fillStyle = rgb(cor)
  ctx.textBaseline = 'top'
  ctx.font = `700 ${tam}px ${FAMILIA}`
  for (const l of linhas) {
    if (l !== '') {
      if (centralizado) {
        ctx.fillText(l, (LARGURA - ctx.measureText(l).width) / 2, y)
      } else {
        ctx.fillText(l, MARGEM, y)
      }
    }
    y += l === '' ? vao : alt
  }
  return total
}

function novoCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = LARGURA
  canvas.height = ALTURA
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('O navegador não disponibilizou o canvas.')
  return { canvas, ctx }
}

function carregarImagem(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Não consegui carregar a imagem da cena.'))
    img.src = url
  })
}

/** Cobre a área inteira sem distorcer (crop central). */
function desenharCobrindo(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  alvoW = LARGURA,
  alvoH = ALTURA,
) {
  const escala = Math.max(alvoW / img.width, alvoH / img.height)
  const w = img.width * escala
  const h = img.height * escala
  ctx.drawImage(img, (alvoW - w) / 2, (alvoH - h) / 2, w, h)
}

export type PapelDiagrama = 'capa' | 'tipografica' | 'cta'

/**
 * Monta uma lâmina e devolve o JPEG em data URL.
 *
 * - capa: imagem da cena + faixa preta embaixo com o texto
 * - tipografica: fundo escuro, número/texto grande (para quem não tem foto)
 * - cta: fundo laranja cheio, texto escuro (a última lâmina)
 */
export async function montarLamina(opts: {
  texto: string
  papel?: PapelDiagrama
  imagemUrl?: string | null
  assinatura?: string
}): Promise<{ dataUrl: string; papel: PapelDiagrama }> {
  const texto = limparTexto(opts.texto)
  if (!texto) throw new Error('A lâmina não tem texto para desenhar.')
  const papel: PapelDiagrama = opts.papel || (opts.imagemUrl ? 'capa' : 'tipografica')
  const { canvas, ctx } = novoCanvas()
  const larguraTexto = LARGURA - MARGEM * 2

  if (papel === 'cta') {
    // Fundo laranja cheio: texto escuro por cima. Exceção da faixa preta.
    ctx.fillStyle = rgb(LARANJA)
    ctx.fillRect(0, 0, LARGURA, ALTURA)
    ctx.fillStyle = rgb(ESCURO)
    ctx.fillRect(MARGEM, 72, 72, 7)

    const { linhas, tam } = prepararLinhas(ctx, texto, larguraTexto, 96)
    const alt = Math.round(tam * 1.4)
    const vao = Math.round(tam * 1.1)
    const total = linhas.reduce((s, l) => s + (l === '' ? vao : alt), 0)
    desenharBloco(ctx, linhas, tam, Math.round((ALTURA - total) / 2) - 10, larguraTexto, ESCURO)

    if (opts.assinatura) {
      ctx.font = `400 26px ${FAMILIA}`
      ctx.fillStyle = rgb(CINZA_CTA)
      ctx.fillText(opts.assinatura.toUpperCase(), MARGEM, ALTURA - 72)
    }
    return { dataUrl: canvas.toDataURL('image/jpeg', 0.95), papel }
  }

  if (papel === 'capa' && opts.imagemUrl) {
    // Foto inteira em cima, faixa preta embaixo com o texto.
    ctx.fillStyle = rgb(PRETO)
    ctx.fillRect(0, 0, LARGURA, ALTURA)
    const img = await carregarImagem(opts.imagemUrl)
    desenharCobrindo(ctx, img)

    // Altura da faixa proporcional ao texto, entre 28% e 46% da lâmina.
    const { linhas, tam } = prepararLinhas(ctx, texto, larguraTexto, 82, 30)
    const alt = Math.round(tam * 1.4)
    const alturaTexto = linhas.filter((l) => l !== '').length * alt
    const alturaFaixa = Math.max(
      Math.round(ALTURA * 0.28),
      Math.min(Math.round(ALTURA * 0.46), alturaTexto + 150),
    )
    const topo = ALTURA - alturaFaixa
    ctx.fillStyle = rgb(PRETO)
    ctx.fillRect(0, topo, LARGURA, alturaFaixa)
    // Marca dourada: filete no topo da faixa.
    ctx.fillStyle = rgb(LARANJA)
    ctx.fillRect(MARGEM, topo + 34, 62, 6)

    desenharBloco(ctx, linhas, tam, topo + 48, larguraTexto, BRANCO)

    if (opts.assinatura) {
      ctx.font = `400 26px ${FAMILIA}`
      ctx.fillStyle = rgb(CINZA_ASSIN)
      ctx.fillText(opts.assinatura.toUpperCase(), MARGEM, ALTURA - 52)
    }
    return { dataUrl: canvas.toDataURL('image/jpeg', 0.94), papel }
  }

  // Tipográfica: fundo sólido escuro, mesmo padrão de leitura da capa.
  ctx.fillStyle = rgb(FUNDO_TIPO)
  ctx.fillRect(0, 0, LARGURA, ALTURA)
  ctx.fillStyle = rgb(LARANJA)
  ctx.fillRect(MARGEM, 72, 72, 8)

  const { linhas, tam } = prepararLinhas(ctx, texto, larguraTexto, 104)
  const alt = Math.round(tam * 1.4)
  const vao = Math.round(tam * 1.1)
  const total = linhas.reduce((s, l) => s + (l === '' ? vao : alt), 0)
  desenharBloco(ctx, linhas, tam, Math.round((ALTURA - total) / 2), larguraTexto, BRANCO)

  if (opts.assinatura) {
    ctx.font = `400 26px ${FAMILIA}`
    ctx.fillStyle = rgb(CINZA_ASSIN)
    ctx.fillText(opts.assinatura.toUpperCase(), MARGEM, ALTURA - 72)
  }
  return { dataUrl: canvas.toDataURL('image/jpeg', 0.94), papel }
}

/**
 * Escolhe o papel da lâmina pelo que o briefing diz.
 *
 * A última lâmina é chamada para ação: fundo laranja. A primeira, se tem cena,
 * é a capa. O resto é tipográfico — uma ideia por lâmina.
 */
export function papelDaLamina(
  papel: string,
  indice: number,
  total: number,
  temImagem: boolean,
): PapelDiagrama {
  const p = String(papel || '').toLowerCase()
  if (p.includes('cta') || p.includes('cta') || p.includes('fecho') || p.includes('chamada')) {
    return 'cta'
  }
  if (indice === total - 1 && total > 1) return 'cta'
  if (indice === 0 && temImagem) return 'capa'
  return 'tipografica'
}

/** data URL → Blob, para subir no Drive como binário. */
export function dataUrlParaBlob(dataUrl: string): Blob {
  const [cabecalho, base64] = dataUrl.split(',')
  const mime = /:(.*?);/.exec(cabecalho)?.[1] || 'image/jpeg'
  const bin = atob(base64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}
