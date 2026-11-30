/**
 * ZIP sem dependência — formato "store" (sem compressão).
 *
 * Por que existe: o Drive do app está bloqueado pela plataforma ("Connectors
 * are not enabled for this app."), então o criativo precisa sair de outro
 * jeito. Este módulo empacota tudo num .zip que o usuário baixa com um clique
 * e arrasta para o Drive. Funciona sempre, sem conector e sem servidor.
 *
 * Por que "store": JPEG, MP3 e JSON comprimidos de novo ganham quase nada, e
 * o formato sem compressão é o que dá para escrever com segurança em poucas
 * linhas — sem biblioteca, sem dependência nova, sem risco de build.
 *
 * Referência: PKWARE APPNOTE, seções 4.3.6 (local header) e 4.3.12
 * (central directory).
 */

export type ArquivoZip = { nome: string; dados: Uint8Array }

// ------------------------------------------------------------------ CRC32

let TABELA: Uint32Array | null = null

function tabelaCrc(): Uint32Array {
  if (TABELA) return TABELA
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  TABELA = t
  return t
}

export function crc32(dados: Uint8Array): number {
  const t = tabelaCrc()
  let c = 0xffffffff
  for (let i = 0; i < dados.length; i++) c = t[(c ^ dados[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

// ------------------------------------------------------------------ data

/** Hora no formato MS-DOS (o que o ZIP usa): 2s de resolução, base 1980. */
function horaDos(d: Date): { hora: number; data: number } {
  const ano = Math.max(1980, d.getFullYear())
  return {
    hora: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    data: ((ano - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  }
}

// ------------------------------------------------------------------ escritor

class Escritor {
  private partes: Uint8Array[] = []
  private tamanho = 0

  get posicao(): number {
    return this.tamanho
  }

  push(bytes: Uint8Array) {
    this.partes.push(bytes)
    this.tamanho += bytes.length
  }

  u16(v: number) {
    this.push(new Uint8Array([v & 0xff, (v >>> 8) & 0xff]))
  }

  u32(v: number) {
    this.push(new Uint8Array([v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff]))
  }

  bytes(...b: number[]) {
    this.push(new Uint8Array(b))
  }

  texto(s: string) {
    this.push(new TextEncoder().encode(s))
  }

  montar(): Blob {
    return new Blob(this.partes as BlobPart[], { type: 'application/zip' })
  }
}

const ASSINATURA_LOCAL = 0x04034b50
const ASSINATURA_CENTRAL = 0x02014b50
const ASSINATURA_FIM = 0x06054b50

/**
 * Monta um .zip com os arquivos dados.
 *
 * Sem pasta, sem compressão, sem zip64 (limite prático de 4 GB, muito acima
 * do que um criativo ocupa).
 */
export function montarZip(arquivos: ArquivoZip[], quando = new Date()): Blob {
  const w = new Escritor()
  const { hora, data } = horaDos(quando)
  const centrais: Array<{
    nome: Uint8Array
    crc: number
    tamanho: number
    deslocamento: number
  }> = []

  for (const a of arquivos) {
    const nome = new TextEncoder().encode(a.nome)
    const crc = crc32(a.dados)
    const deslocamento = w.posicao

    // --- cabeçalho local
    w.u32(ASSINATURA_LOCAL)
    w.u16(20) // versão necessária
    w.u16(0x0800) // flags: nomes em UTF-8
    w.u16(0) // método: store
    w.u16(hora)
    w.u16(data)
    w.u32(crc)
    w.u32(a.dados.length) // comprimido
    w.u32(a.dados.length) // original
    w.u16(nome.length)
    w.u16(0) // extra
    w.push(nome)
    w.push(a.dados)

    centrais.push({ nome, crc, tamanho: a.dados.length, deslocamento })
  }

  // --- diretório central
  const inicioCentral = w.posicao
  for (const c of centrais) {
    w.u32(ASSINATURA_CENTRAL)
    w.u16(20) // versão que criou
    w.u16(20) // versão necessária
    w.u16(0x0800)
    w.u16(0)
    w.u16(hora)
    w.u16(data)
    w.u32(c.crc)
    w.u32(c.tamanho)
    w.u32(c.tamanho)
    w.u16(c.nome.length)
    w.u16(0) // extra
    w.u16(0) // comentário
    w.u16(0) // disco
    w.u16(0) // atributos internos
    w.u32(0) // atributos externos
    w.u32(c.deslocamento)
    w.push(c.nome)
  }
  const tamanhoCentral = w.posicao - inicioCentral

  // --- fim do diretório central
  w.u32(ASSINATURA_FIM)
  w.u16(0) // número deste disco
  w.u16(0) // disco do diretório
  w.u16(centrais.length) // entradas neste disco
  w.u16(centrais.length) // total de entradas
  w.u32(tamanhoCentral)
  w.u32(inicioCentral)
  w.u16(0) // comentário

  return w.montar()
}

/** Dispara o download do blob no navegador. */
export function baixarBlob(blob: Blob, nome: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Revoga depois do clique: revogar na hora cancela o download em alguns
  // navegadores.
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

/** Blob → bytes, para entrar no zip. */
export async function blobParaBytes(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer())
}

/** Texto → bytes. */
export function textoParaBytes(s: string): Uint8Array {
  return new TextEncoder().encode(s)
}
