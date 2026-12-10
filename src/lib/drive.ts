/**
 * Entrega do criativo no Google Drive.
 *
 * Roda no NAVEGADOR de propósito: os conectores usam a conta do dono, então o
 * arquivo é criado no Drive dele. O backend não tem a credencial do Drive, e
 * fingir que tem seria mentir na tela.
 *
 * Estrutura (spec §6.1):
 *   Radar/<cliente>/<AAAA-MM>/<dia>_<tipo>_<canal>_<gancho>/
 *     peca-01.txt …       (texto de cada lâmina, para conferência)
 *     narracao.mp3        (mídia já gerada pelo backend)
 *     briefing.json
 *     ficha.json
 *     leia-me.txt
 *     manifest.json
 *
 * As IMAGENS não nascem aqui: cada lâmina é composta no Higgsfield a partir
 * do instrucoes-higgsfield.json do pacote baixado.
 *
 * Nada aqui publica. O manifest é o contrato com a spec de publicação.
 *
 * LIMITE DECLARADO: os nomes das ferramentas do conector (GOOGLEDRIVE_*) são
 * chamados por string. Se um nome mudar, a tela mostra o erro do conector em
 * vez de marcar como entregue — nunca falha em silêncio.
 */
import { listConnectors, connect } from './skipConnectors'
import { executeAsOwner } from './connectorsDono'

export type ArquivoCriativo = { nome: string; mime: string; conteudo: string }

/**
 * Arquivo binário pronto para subir: blob do navegador ou URL servível
 * (mídia gerada pelo backend, como o áudio da narração).
 *
 * Antes desta mudança o Drive recebia apenas texto e a mídia ficava só no
 * sistema — o pacote chegava incompleto.
 */
export type MidiaCriativo = {
  nome: string
  mime: string
  /** Blob já em memória (áudio, vídeo, imagem já pronta) … */
  blob?: Blob
  /** … ou endereço para baixar (mídia que o backend gerou). */
  url?: string
}

export type ManifestCriativo = {
  cliente: string
  criativo_id: string
  canal: string
  tipo: string
  data_geracao: string
  pasta: string
  arquivos: string[]
  texto: string
  hashtags: string
  ordem: number
  publicado: boolean
  /** Mídia binária que subiu junto. */
  midia?: Array<{ nome: string; mime: string }>
  /** Mídia que não subiu, com o motivo — falha nunca some em silêncio. */
  midia_falhou?: Array<{ nome: string; erro: string }>
}

// ------------------------------------------------------------------ helpers

const semAcento = (s: string) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

/** Nome de pasta/arquivo seguro: sem acento, sem espaço, sem caractere proibido. */
export function slug(s: string, max = 48): string {
  return (
    semAcento(s)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, max) || 'sem-nome'
  )
}

/** AAAA-MM-DD no fuso local. */
export function dataCurta(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** AAAA-MM do mês corrente. */
export function mesCurto(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}`
}

/**
 * Monta o nome da pasta do criativo.
 * <dia>_<tipo>_<canal>_<gancho> — exemplo:
 * 02_reel_instagram_custo-que-ninguem-mede
 */
export function nomePastaCriativo(opts: {
  quando?: Date
  tipo: string
  canal: string
  gancho: string
}): string {
  const d = opts.quando || new Date()
  const dia = String(d.getDate()).padStart(2, '0')
  return `${dia}_${slug(opts.tipo, 20)}_${slug(opts.canal, 20)}_${slug(opts.gancho, 40)}`
}

export function nomeArquivoPeca(opts: {
  quando?: Date
  tipo: string
  canal: string
  gancho: string
  n: number
  ext: string
}): string {
  const d = opts.quando || new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  const data = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
  const nn = String(opts.n).padStart(2, '0')
  return `${data}_${slug(opts.tipo, 20)}_${slug(opts.canal, 20)}_${slug(opts.gancho, 40)}_p${nn}.${opts.ext}`
}

const MIME_POR_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  txt: 'text/plain',
  json: 'application/json',
}

export function mimeDeExt(ext: string): string {
  return MIME_POR_EXT[String(ext).toLowerCase()] || 'application/octet-stream'
}

// ------------------------------------------------------------------ Drive

/** Lê o estado do conector do Drive para a conta do dono. */
export async function statusDrive(): Promise<'connected' | 'not_connected' | 'expired'> {
  const lista = await listConnectors()
  const achado = lista.find((c) => String(c.toolkit).toUpperCase().includes('DRIVE'))
  return achado ? achado.status : 'not_connected'
}

/** Conecta o Drive. O usuário precisa clicar (consentimento). */
export async function conectarDrive(returnUrl?: string): Promise<void> {
  await connect('googledrive', returnUrl)
}

type RespostaDrive = { id?: string; name: string; webViewLink?: string }
type ConnectorResult = { successful: boolean; data: unknown; error: string | null }

function extrair(res: { successful: boolean; data: unknown; error: string | null }): RespostaDrive {
  if (!res.successful) throw new Error(res.error || 'O Drive recusou a operação.')
  const d = res.data as any
  const id = (d && (d.id || (d.file && d.file.id) || (d.data && d.data.id))) || ''
  const name = (d && (d.name || (d.file && d.file.name) || (d.data && d.data.name))) || ''
  const link =
    (d && (d.webViewLink || (d.file && d.file.webViewLink) || (d.data && d.data.webViewLink))) || ''
  return { id: String(id || ''), name: String(name || ''), webViewLink: String(link || '') }
}

/** Escapa aspas simples para a sintaxe de busca do Drive. */
function esc(s: string): string {
  return String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")
}

/** Cria uma pasta e devolve o id. Se já existir com o mesmo nome no pai, procura.
 *  Também na conta do DONO (executeAsOwner, v0.0.412): a entrega de criativos
 *  e o backup gravam na conta dele, para todo visitante.
 */
export async function garantirPasta(nome: string, paiId?: string): Promise<string> {
  const args: Record<string, unknown> = { name: nome }
  if (paiId) args.parents = [paiId]

  let erroCriacao: unknown = null
  try {
    const res = await executeAsOwner('GOOGLEDRIVE_CREATE_FOLDER', args)
    const r = extrair(res)
    if (r.id) return r.id
    erroCriacao = new Error('O Drive não devolveu o id da pasta.')
  } catch (err) {
    erroCriacao = err
  }

  // Pasta já existente: procura pelo nome dentro do pai.
  try {
    const busca = await executeAsOwner('GOOGLEDRIVE_FIND_FILE', {
      q: paiId
        ? `name = '${esc(nome)}' and '${paiId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
        : `name = '${esc(nome)}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
      pageSize: 1,
    })
    const d = (busca.data as any) || {}
    const lista = (d.files as any[]) || []
    if (lista.length > 0 && lista[0].id) return String(lista[0].id)
  } catch {
    /* cai no erro original */
  }

  throw erroCriacao instanceof Error
    ? erroCriacao
    : new Error('Não consegui criar nem achar a pasta no Drive.')
}

/**
 * Cria as pastas Radar/<cliente>/<mes>/<criativo> e devolve o caminho e o id.
 * Cria uma por vez, do topo para baixo: o Drive não aceita caminho com barras.
 */
export async function prepararPastaCriativo(opts: {
  raizId?: string
  cliente: string
  quando?: Date
  tipo: string
  canal: string
  gancho: string
}): Promise<{ caminho: string; folderId: string; partes: string[] }> {
  const clientePasta = slug(opts.cliente, 32)
  const mes = mesCurto(opts.quando)
  const criativo = nomePastaCriativo(opts)

  const partes = ['Radar', clientePasta, mes, criativo]
  let pai = opts.raizId || ''
  let idAtual = ''

  for (const parte of partes) {
    idAtual = await garantirPasta(parte, pai)
    pai = idAtual
  }

  return { caminho: partes.join('/'), folderId: idAtual, partes }
}

/**
 * Sobe um arquivo de texto/JSON para uma pasta.
 *
 * A pasta pode estar em qualquer uma das DUAS contas em que este app age:
 * a do usuário logado (rota injetada /api/skip/connectors/execute) ou a do
 * DONO, Carlos (rota /backend/v1/connectors/owner, v0.0.412) — é a conta dele
 * que recebe a entrega de criativos e o backup, para todo visitante.
 *
 * Tentativa única, sem fallback às cegas: se a pasta não existir na conta
 * tentada, o Drive recusa com o motivo e ele sobe para a tela — tentar as duas
 * sem saber de onde veio o id gravado criaria pastas duplicadas.
 */
export async function subirArquivoTexto(opts: {
  folderId: string
  nome: string
  conteudo: string
  mime?: string
}): Promise<{ id: string; nome: string }> {
  const args = {
    name: opts.nome,
    mimeType: opts.mime || 'text/plain',
    parents: [opts.folderId],
    content: opts.conteudo,
  }
  // Conta do DONO, Carlos (v0.0.412): é a conta dele que recebe o backup e a
  // entrega, para todo visitante. A rota do dono aceita apenas GOOGLEDRIVE_*;
  // se a rota ainda não existir no backend (deploy antigo), o erro sobe — o
  // próximo deploy resolve.
  const res = await executeAsOwner('GOOGLEDRIVE_CREATE_FILE', args)
  if (res.successful) {
    const r = extrair(res)
    return { id: r.id || '', nome: opts.nome }
  }
  // A conta do dono não atendeu (não habilitada para o app, pasta em outra
  // conta, permissão): o motivo sobe — nunca falha em silêncio.
  throw new Error(res.error || 'O Drive recusou a operação.')
}

/**
 * Sobe um arquivo binário (imagem, vídeo, áudio).
 *
 * Aceita um Blob já em memória ou uma URL
 * para baixar (o áudio que o backend gerou). O conector não aceita caminho
 * local nem URL direta para conteúdo binário: os bytes vão em base64.
 */
export async function subirArquivoBinario(opts: {
  folderId: string
  nome: string
  mime: string
  blob?: Blob
  origem?: string // data URL ou https://
}): Promise<{ id: string; nome: string; tamanho: number }> {
  let blob = opts.blob
  if (!blob) {
    if (!opts.origem) throw new Error('Sem conteúdo para enviar.')
    const resp = await fetch(opts.origem)
    if (!resp.ok) throw new Error(`Não consegui baixar a mídia (HTTP ${resp.status}).`)
    blob = await resp.blob()
  }

  const base64 = await blobParaBase64(blob)
  // Conta do DONO (v0.0.412): mídia do pacote de criativo vai para a conta dele.
  const res = await executeAsOwner('GOOGLEDRIVE_CREATE_FILE', {
    name: opts.nome,
    mimeType: opts.mime,
    parents: [opts.folderId],
    content_base64: base64,
  })
  const r = extrair(res)
  return { id: r.id || '', nome: opts.nome, tamanho: blob.size }
}

function blobParaBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const s = String(reader.result || '')
      const i = s.indexOf(',')
      resolve(i >= 0 ? s.slice(i + 1) : s)
    }
    reader.onerror = () => reject(new Error('Não consegui ler o arquivo para envio.'))
    reader.readAsDataURL(blob)
  })
}

/** Grava o pacote completo de um criativo: peças, mídia, briefing, ficha, leia-me, manifest. */
export async function entregarCriativo(opts: {
  raizId?: string
  cliente: string
  tipo: string
  canal: string
  gancho: string
  texto: string
  hashtags: string
  criativoId: string
  ordem: number
  briefing: unknown
  pecas: ArquivoCriativo[]
  /** Binários: mídia gerada pelo backend (áudio, cenas do Higgsfield). */
  midia?: MidiaCriativo[]
  quando?: Date
}): Promise<{ caminho: string; folderId: string; arquivos: string[]; manifest: ManifestCriativo }> {
  const pasta = await prepararPastaCriativo({
    raizId: opts.raizId,
    cliente: opts.cliente,
    quando: opts.quando,
    tipo: opts.tipo,
    canal: opts.canal,
    gancho: opts.gancho,
  })

  const arquivos: string[] = []

  // 1. Peças em texto (o conteúdo de cada lâmina, para conferência)
  for (const p of opts.pecas) {
    await subirArquivoTexto({
      folderId: pasta.folderId,
      nome: p.nome,
      conteudo: p.conteudo,
      mime: p.mime,
    })
    arquivos.push(p.nome)
  }

  // 1b. Binários: blob já em memória e mídia do backend (url).
  //     Cada arquivo é tentado sozinho: uma falha não derruba as outras e
  //     entra em `midia_falhou` no manifest, em vez de sumir calado.
  const midiaFalhou: Array<{ nome: string; erro: string }> = []
  for (const m of opts.midia || []) {
    try {
      await subirArquivoBinario({
        folderId: pasta.folderId,
        nome: m.nome,
        mime: m.mime,
        blob: m.blob,
        origem: m.url,
      })
      arquivos.push(m.nome)
    } catch (err: any) {
      midiaFalhou.push({ nome: m.nome, erro: String(err?.message || err) })
    }
  }

  // 2. Briefing (o que foi montado)
  await subirArquivoTexto({
    folderId: pasta.folderId,
    nome: 'briefing.json',
    conteudo: JSON.stringify(opts.briefing || {}, null, 2),
    mime: 'application/json',
  })
  arquivos.push('briefing.json')

  // 3. Ficha e manifest
  const manifest: ManifestCriativo = {
    cliente: opts.cliente,
    criativo_id: opts.criativoId,
    canal: opts.canal,
    tipo: opts.tipo,
    data_geracao: (opts.quando || new Date()).toISOString(),
    pasta: pasta.caminho,
    arquivos: [...opts.pecas.map((p) => p.nome), ...(opts.midia || []).map((m) => m.nome)],
    texto: opts.texto,
    hashtags: opts.hashtags,
    ordem: opts.ordem,
    publicado: false,
    midia: (opts.midia || []).map((m) => ({ nome: m.nome, mime: m.mime })),
    ...(midiaFalhou.length > 0 ? { midia_falhou: midiaFalhou } : {}),
  }

  const ficha = {
    ...manifest,
    gerado_por: 'Radar',
    versao_spec: 'v1.0',
  }

  await subirArquivoTexto({
    folderId: pasta.folderId,
    nome: 'ficha.json',
    conteudo: JSON.stringify(ficha, null, 2),
    mime: 'application/json',
  })
  arquivos.push('ficha.json')

  const leiaMe = [
    'CRIATIVO GERADO PELO RADAR',
    '',
    `Cliente: ${opts.cliente}`,
    `Tipo: ${opts.tipo}`,
    `Canal: ${opts.canal}`,
    `Data: ${(opts.quando || new Date()).toLocaleString('pt-BR')}`,
    '',
    'GANCHO',
    opts.gancho || '(sem gancho)',
    '',
    'TEXTO APROVADO',
    opts.texto || '(sem texto)',
    '',
    'HASHTAGS',
    opts.hashtags || '(sem hashtags)',
    '',
    'ARQUIVOS',
    ...arquivos.map((a) => `- ${a}`),
    '',
    ...(midiaFalhou.length > 0
      ? ['ATENÇÃO: mídia que NÃO subiu', ...midiaFalhou.map((m) => `- ${m.nome}: ${m.erro}`), '']
      : []),
    'Nada aqui foi publicado. O arquivo espera a publicação, que é uma etapa',
    'separada. O manifest.json é o que a publicação vai ler.',
  ].join('\n')

  await subirArquivoTexto({
    folderId: pasta.folderId,
    nome: 'leia-me.txt',
    conteudo: leiaMe,
    mime: 'text/plain',
  })
  arquivos.push('leia-me.txt')

  await subirArquivoTexto({
    folderId: pasta.folderId,
    nome: 'manifest.json',
    conteudo: JSON.stringify(manifest, null, 2),
    mime: 'application/json',
  })
  arquivos.push('manifest.json')

  return { caminho: pasta.caminho, folderId: pasta.folderId, arquivos, manifest }
}

/** Link para abrir a pasta no Drive. */
export function linkPasta(folderId: string): string {
  return `https://drive.google.com/drive/folders/${folderId}`
}
