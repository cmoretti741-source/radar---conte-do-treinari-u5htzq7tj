/**
 * Diagramador — transforma o texto do briefing na PEÇA final (JPEG 1080×1350).
 *
 * Por que existe: gerar imagem não é a mesma coisa que ter a peça pronta. O
 * texto precisa entrar no layout, e a IA de imagem nunca deve escrever texto
 * em português (erra acento e deforma letra). Aqui o texto entra por código,
 * com fonte real, no navegador — sem dependência nova.
 *
 * Regras que vieram de erro real e não podem voltar:
 *  1. A linha do AUTOR manda. Se cabe na largura, entra inteira — só é
 *     quebrada por palavra quando não cabe.
 *  2. Entrelinha de 1.4. Com 1.24 as linhas colavam uma na outra.
 *  3. Linha vazia é ALTURA, não lixo: é o respiro entre pergunta e chamada.
 *  4. Tirar o contato não pode deixar lixo ("ou (", ")"). A decisão é feita
 *     POR PALAVRA limpa, não por regex de classe de caracteres — a tentativa
 *     com regex apagou o texto inteiro e isso não pode se repetir.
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

// Palavras que não sustentam uma linha sozinhas depois que o contato saiu.
const CONECTORES = [
  'ou',
  'e',
  'em',
  'no',
  'na',
  'pelo',
  'pela',
  'via',
  'veja',
  'acesse',
  'chame',
  'fale',
  'clique',
  'link',
]

/** Tira pontuação das pontas de uma palavra. */
function semPonta(w: string): string {
  return w.replace(/^[()[\]{}\-–—:;,./"']+/, '').replace(/[()[\]{}\-–—:;,./"']+$/, '')
}

/** Remove contato que tenha escapado: número, link, wa.me, @. */
export function limparTexto(t: string): string {
  let s = String(t || '')
  s = s.replace(/(https?:\/\/\S+|wa\.me\/\S+|www\.\S+)/gi, '')
  s = s.replace(/\+?\d[\d\s().-]{7,}\d/g, '')
  s = s.replace(/@\w+/g, '')

  const linhas = s.split('\n').map((l) => l.trim())
  const saida: string[] = []

  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i]
    if (l === '') {
      // Linha vazia do meio é respiro: fica.
      if (i > 0 && i < linhas.length - 1) saida.push('')
      continue
    }
    // Decide por palavra: sobra linha cujas palavras são todas conector ou
    // pontuação? Então ela virou lixo no recorte do contato.
    const tokens = l
      .split(/\s+/)
      .map(semPonta)
      .filter((w) => w !== '')
    const reais = tokens.filter((w) => CONECTORES.indexOf(w.toLowerCase()) < 0)
    if (reais.length > 0) saida.push(l)
  }

  return saida.join('\n')
}

function medir(ctx: CanvasRenderingContext2D, texto: string, tam: number): number {
  ctx.font = `700 ${tam}px ${FAMILIA}`
  return ctx.measureText(texto).width
}

/**
 * Prepara as linhas para desenho.
 *
 * A linha do autor entra inteira quando cabe. Só quando não cabe é quebrada
 * por palavra — e a fonte desce até tudo caber.
 */
/**
 * Prepara as linhas para desenho, cabendo na LARGURA **e na ALTURA**.
 *
 * DEFEITO MEDIDO (04/12, peças que o Carlos reprovou): a versão anterior só
 * verificava a largura. A fonte encolhia até a linha mais larga caber, e nada
 * olhava a altura — um texto de 177 caracteres saía com 10 linhas a 114px e
 * 1150px de bloco, dentro de uma faixa de 621px. O texto vazava 577px PARA
 * FORA da lâmina, e a faixa preta não crescia com ele.
 *
 * Foi isso que ele descreveu como "letra estourando, letra pequena demais,
 * letra grande demais, texto cortado e faixa preta errada" — todas as quatro
 * são o mesmo defeito: o layout era calculado sem altura.
 *
 * Agora `alturaMax` é obrigatória: a fonte desce até o bloco INTEIRO caber.
 */
function prepararLinhas(
  ctx: CanvasRenderingContext2D,
  texto: string,
  largura: number,
  tamIni: number,
  tamMin = 22,
  alturaMax?: number,
): { linhas: string[]; tam: number } {
  const brutas = texto.split('\n')
  let tam = tamIni
  let resultado: string[] = []

  while (tam >= tamMin) {
    const montadas: string[] = []
    let cabe = true

    for (const bruta of brutas) {
      if (bruta.trim() === '') {
        montadas.push('')
        continue
      }
      // Cabe inteira? Entra inteira. É a linha que o autor escreveu.
      if (medir(ctx, bruta, tam) <= largura) {
        montadas.push(bruta)
        continue
      }
      // Não cabe: quebra por palavra.
      const palavras = bruta.split(/\s+/)
      let atual = ''
      for (const p of palavras) {
        const tentativa = atual ? `${atual} ${p}` : p
        if (medir(ctx, tentativa, tam) <= largura) {
          atual = tentativa
        } else {
          if (atual) montadas.push(atual)
          if (medir(ctx, p, tam) > largura) {
            cabe = false
            break
          }
          atual = p
        }
      }
      if (!cabe) break
      if (atual) montadas.push(atual)
    }

    // Cabe na largura E na altura? A altura é o que faltava: sem esta
    // checagem, o bloco vazava para fora da lâmina.
    if (cabe) {
      const altura = alturaDoBlocoTexto(montadas, tam)
      if (alturaMax === undefined || altura <= alturaMax) {
        resultado = montadas
        break
      }
    }
    tam -= 2
  }

  if (resultado.length === 0) {
    resultado = brutas.filter((l) => l.trim() !== '').map((l) => l.trim())
    tam = tamMin
  }
  return { linhas: resultado, tam }
}

/** Altura do bloco de texto com a entrelinha real (mesma conta do desenho). */
function alturaDoBlocoTexto(linhas: string[], tam: number): number {
  const alt = Math.round(tam * 1.4)
  const vao = Math.round(tam * 1.1)
  return linhas.reduce((s, l) => s + (l === '' ? vao : alt), 0)
}

/** Desenha o bloco de texto com entrelinha real e respiro na linha vazia. */
function desenharBloco(
  ctx: CanvasRenderingContext2D,
  linhas: string[],
  tam: number,
  topo: number,
  cor: [number, number, number],
): number {
  const alt = Math.round(tam * 1.4)
  const vao = Math.round(tam * 1.1)
  let y = topo
  ctx.fillStyle = rgb(cor)
  ctx.textBaseline = 'top'
  ctx.font = `700 ${tam}px ${FAMILIA}`
  for (const l of linhas) {
    if (l !== '') ctx.fillText(l, MARGEM, y)
    y += l === '' ? vao : alt
  }
  return y - topo
}

function alturaDoBloco(linhas: string[], tam: number): number {
  const alt = Math.round(tam * 1.4)
  const vao = Math.round(tam * 1.1)
  return linhas.reduce((s, l) => s + (l === '' ? vao : alt), 0)
}

/**
 * Canvas no tamanho do tipo, não fixo em 1080×1350.
 *
 * POR QUE (02/12): o diagramador nasceu para o carrossel e todo tipo era
 * desenhado em 1080×1350. O Reels é 1080×1920 e o outdoor é 1920×1080 — os
 * dois saíam com a proporção errada. Antes isso passava porque nenhum deles
 * tinha imagem para denunciar o erro.
 *
 * O tamanho vem de `saida` do briefing ("1080x1920"). Sem ele, 1080×1350.
 */
function novoCanvas(
  largura = LARGURA,
  altura = ALTURA,
): {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  L: number
  A: number
} {
  const canvas = document.createElement('canvas')
  canvas.width = largura
  canvas.height = altura
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('O navegador não disponibilizou o canvas.')
  return { canvas, ctx, L: largura, A: altura }
}

/** "1080x1920" -> { largura: 1080, altura: 1920 }. Inválido cai no padrão. */
export function dimensoesDe(saida: string | undefined | null): {
  largura: number
  altura: number
} {
  const m = /^(\d{3,4})\s*[x×]\s*(\d{3,4})$/i.exec(String(saida || '').trim())
  if (!m) return { largura: LARGURA, altura: ALTURA }
  const largura = Number(m[1])
  const altura = Number(m[2])
  if (!largura || !altura) return { largura: LARGURA, altura: ALTURA }
  return { largura, altura }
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
function desenharCobrindo(ctx: CanvasRenderingContext2D, img: HTMLImageElement) {
  const escala = Math.max(LARGURA / img.width, ALTURA / img.height)
  const w = img.width * escala
  const h = img.height * escala
  ctx.drawImage(img, (LARGURA - w) / 2, (ALTURA - h) / 2, w, h)
}

export type PapelDiagrama = 'capa' | 'tipografica' | 'cta' | 'capa_sem_foto'

/**
 * MARCADOR DE CENA — "aqui vai uma imagem" (ordem do Carlos, 01/12).
 *
 * "Provisoriamente, coloque o texto 'aqui vai uma imagem'. Não vale gastar
 * créditos ou dinheiro nessa fase."
 *
 * Quando a lâmina PEDE cena e não há imagem gerada, ela não vira tipográfica
 * (que esconde a falta e faz o layout parecer final). Ela mantém o LUGAR da
 * foto, marcado: fundo neutro, moldura tracejada e o aviso no centro. Assim o
 * Carlos vê exatamente onde a imagem entra, sem gastar crédito nenhum —
 * é desenho no canvas, não chamada a provedor.
 */
const AVISO_CENA = 'aqui vai uma imagem'

/**
 * Papel de lâmina COM cena (`sobre_foto`): a foto ocupa a lâmina inteira e o
 * texto entra na faixa de baixo, igual à capa.
 *
 * POR QUE EXISTE (correção do Carlos, 01/12): o briefing do carrossel pedia
 * imagem em 3 peças (capa, contexto, consequencia), mas o diagramador só
 * desenhava foto na CAPA. As outras duas saíam tipográficas mesmo com cena
 * disponível — e ele abriu o card vendo "7 peças montadas" sem nenhuma imagem.
 * Agora toda peça que o briefing marca como imagem usa a cena.
 */
export type PapelComCena = PapelDiagrama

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
  /** "1080x1920" (Reels) ou "1920x1080" (outdoor). Sem isso, 1080×1350. */
  saida?: string
}): Promise<{ dataUrl: string; papel: PapelDiagrama }> {
  const texto = limparTexto(opts.texto)
  if (!texto) throw new Error('A lâmina não tem texto para desenhar.')
  const papel: PapelDiagrama = opts.papel || 'tipografica'
  const { largura: LARGURA, altura: ALTURA } = dimensoesDe(opts.saida)
  const { canvas, ctx } = novoCanvas(LARGURA, ALTURA)
  const larguraTexto = LARGURA - MARGEM * 2

  if (papel === 'cta') {
    // Fundo laranja cheio: texto escuro por cima. Exceção da faixa preta.
    ctx.fillStyle = rgb(LARANJA)
    ctx.fillRect(0, 0, LARGURA, ALTURA)
    ctx.fillStyle = rgb(ESCURO)
    ctx.fillRect(MARGEM, 72, 72, 7)

    // O CTA também precisa caber na ALTURA. Não tem faixa, então o limite é a
    // lâmina inteira menos a margem de cima e a linha da assinatura embaixo.
    const alturaMaxCta = ALTURA - 96 - (opts.assinatura ? 120 : 72)
    const { linhas, tam } = prepararLinhas(ctx, texto, larguraTexto, 96, 18, alturaMaxCta)
    const total = alturaDoBloco(linhas, tam)
    desenharBloco(ctx, linhas, tam, Math.round((ALTURA - total) / 2) - 10, ESCURO)

    if (opts.assinatura) {
      ctx.font = `400 26px ${FAMILIA}`
      ctx.fillStyle = rgb(CINZA_CTA)
      ctx.fillText(opts.assinatura.toUpperCase(), MARGEM, ALTURA - 72)
    }
    return { dataUrl: canvas.toDataURL('image/jpeg', 0.95), papel }
  }

  // MARCADOR: a lâmina pede cena e não há foto. Desenha o LUGAR da imagem.
  if (papel === 'capa_sem_foto') {
    // Área da foto: mesma proporção da capa com foto (faixa de baixo), para o
    // layout ficar idêntico ao definitivo e o texto não mudar de posição.
    ctx.fillStyle = rgb(ESCURO)
    ctx.fillRect(0, 0, LARGURA, ALTURA)

    // A moldura tracejada marca a área da cena. Em 9:16 (Reels) a foto ocupa
    // mais altura, porque a lâmina é vertical: 72%. Em 16:9 (outdoor) menos:
    // 58%. Nos dois o texto fica na faixa de baixo, como na capa com foto.
    const topoFoto = 0
    const proporcao = ALTURA > LARGURA * 1.2 ? 0.72 : ALTURA < LARGURA ? 0.58 : 0.62
    const alturaFoto = Math.round(ALTURA * proporcao)
    ctx.save()
    ctx.strokeStyle = rgb(LARANJA, 0.9)
    ctx.lineWidth = 4
    ctx.setLineDash([22, 16])
    ctx.strokeRect(MARGEM / 2, topoFoto + MARGEM / 2, LARGURA - MARGEM, alturaFoto - MARGEM)
    ctx.restore()

    // O aviso, centralizado na área da foto.
    ctx.fillStyle = rgb(CINZA_ASSIN)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const tamAviso = 44
    ctx.font = `700 ${tamAviso}px ${FAMILIA}`
    ctx.fillText(AVISO_CENA.toUpperCase(), LARGURA / 2, alturaFoto / 2)
    ctx.font = `400 26px ${FAMILIA}`
    ctx.fillText('(cena descrita no briefing)', LARGURA / 2, alturaFoto / 2 + 50)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'

    // Faixa de texto embaixo, igual à capa com foto: o espaço do texto é o
    // mesmo, então trocar o marcador pela foto não mexe em nada.
    // Mesmo cálculo da capa com foto: a faixa é fixada pelo volume do texto e
    // a fonte desce até caber dentro dela. Sem isso o texto do marcador também
    // vazava para fora da lâmina.
    const charsMarcador = texto.length
    const fracaoMarcador =
      charsMarcador > 260 ? 0.52 : charsMarcador > 180 ? 0.46 : charsMarcador > 120 ? 0.4 : 0.32
    const alturaFaixa = Math.round(ALTURA * fracaoMarcador)
    const topo = ALTURA - alturaFaixa
    const respiroTopoM = 48
    const espacoAssinM = opts.assinatura ? 56 : 16
    const alturaMaxMarcador = alturaFaixa - respiroTopoM - espacoAssinM
    const { linhas, tam } = prepararLinhas(ctx, texto, larguraTexto, 82, 18, alturaMaxMarcador)
    ctx.fillStyle = rgb(PRETO)
    ctx.fillRect(0, topo, LARGURA, alturaFaixa)
    ctx.fillStyle = rgb(LARANJA)
    ctx.fillRect(MARGEM, topo + 34, 62, 6)

    // Centraliza o texto na faixa quando sobra espaço (outdoor 16:9 costuma
    // ter 1 linha só e o texto ficava grudado no filete, com vazio embaixo).
    const alturaTextoReal = alturaDoBloco(linhas, tam)
    const espacoAssinatura = opts.assinatura ? 56 : 24
    const disponivel = alturaFaixa - 48 - espacoAssinatura
    const sobra = Math.max(0, disponivel - alturaTextoReal)
    const topoTexto = topo + 48 + Math.floor(sobra / 2)
    desenharBloco(ctx, linhas, tam, topoTexto, BRANCO)

    if (opts.assinatura) {
      ctx.font = `400 26px ${FAMILIA}`
      ctx.fillStyle = rgb(CINZA_ASSIN)
      ctx.fillText(opts.assinatura.toUpperCase(), MARGEM, ALTURA - 52)
    }
    return { dataUrl: canvas.toDataURL('image/jpeg', 0.94), papel }
  }

  if (papel === 'capa' && opts.imagemUrl) {
    // Foto inteira em cima, faixa preta embaixo com o texto.
    ctx.fillStyle = rgb(PRETO)
    ctx.fillRect(0, 0, LARGURA, ALTURA)
    const img = await carregarImagem(opts.imagemUrl)
    desenharCobrindo(ctx, img)

    // A FAIXA MANDA NO TAMANHO DA FONTE, e não o contrário.
    //
    // DEFEITO CORRIGIDO (04/12): antes a fonte era escolhida só pela largura e
    // depois a faixa tentava caber entre 28% e 46% — se o texto fosse maior, o
    // excedente vazava para fora da lâmina. Agora o espaço da faixa é fixado
    // PRIMEIRO (com faixa maior para texto maior) e a fonte desce até caber
    // dentro dele.
    //
    // Faixa: mínimo 30% da lâmina, cresce com o volume do texto, teto 52%.
    // Acima disso a foto some, e peça sem foto não é peça.
    const charsTexto = texto.length
    const fracaoFaixa =
      charsTexto > 260 ? 0.52 : charsTexto > 180 ? 0.46 : charsTexto > 120 ? 0.4 : 0.32
    const alturaFaixa = Math.round(ALTURA * fracaoFaixa)
    const topo = ALTURA - alturaFaixa

    // Espaço real para o texto: desconta respiro do topo e a linha da
    // assinatura embaixo.
    const respiroTopo = 48
    const espacoAssinatura = opts.assinatura ? 56 : 16
    const alturaMaxTexto = alturaFaixa - respiroTopo - espacoAssinatura

    const { linhas, tam } = prepararLinhas(ctx, texto, larguraTexto, 82, 18, alturaMaxTexto)
    ctx.fillStyle = rgb(PRETO)
    ctx.fillRect(0, topo, LARGURA, alturaFaixa)
    // Marca dourada: filete no topo da faixa.
    ctx.fillStyle = rgb(LARANJA)
    ctx.fillRect(MARGEM, topo + 34, 62, 6)

    desenharBloco(ctx, linhas, tam, topo + 48, BRANCO)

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

  // Tipográfica: mesmo limite do CTA. Era o caso que faltava — lâmina só de
  // texto (leitura, virada) não tinha faixa e não checava altura nenhuma,
  // então um parágrafo de 165 caracteres também vazava da lâmina.
  const alturaMaxTipo = ALTURA - 144 - (opts.assinatura ? 120 : 72)
  const { linhas, tam } = prepararLinhas(ctx, texto, larguraTexto, 104, 18, alturaMaxTipo)
  const total = alturaDoBloco(linhas, tam)
  desenharBloco(ctx, linhas, tam, Math.round((ALTURA - total) / 2), BRANCO)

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
 * A última lâmina é chamada para ação (fundo laranja). A primeira, se tem
 * cena, é a capa. O resto é tipográfico — uma ideia por lâmina.
 */
export function papelDaLamina(
  papel: string,
  indice: number,
  total: number,
  temImagem: boolean,
): PapelDiagrama {
  const p = String(papel || '').toLowerCase()
  // NARRAÇÃO e FALA são ÁUDIO, não peça de chamada. No outdoor ("frase,
  // narracao") a última lâmina é a narração, e a regra de "última = CTA"
  // pintava a locução de laranja como se fosse convite ao leitor.
  if (
    p.includes('narracao') ||
    p.includes('narração') ||
    p.includes('fala') ||
    p.includes('audio')
  ) {
    return 'tipografica'
  }
  if (p.includes('cta') || p.includes('fecho') || p.includes('chamada')) return 'cta'
  if (indice === total - 1 && total > 1) return 'cta'
  // QUALQUER lâmina com cena vira 'capa' (foto + faixa de texto), não só a
  // primeira. Antes só a lâmina 0 recebia imagem, e as outras — que o briefing
  // também marcava com cena — saíam tipográficas.
  if (temImagem) return 'capa'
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
