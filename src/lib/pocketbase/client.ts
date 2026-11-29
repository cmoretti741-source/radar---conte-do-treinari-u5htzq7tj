import PocketBase, { type RecordModel } from 'pocketbase'

const pb = new PocketBase(import.meta.env.VITE_POCKETBASE_URL)
pb.autoCancellation(false)

export default pb

export type Cliente = RecordModel & {
  nome: string
  tipo: 'proprio' | 'cliente'
  status: 'ativo' | 'pausado' | 'encerrado'
  publico: boolean
  observacao: string
  inicio: string
}

export type Noticia = RecordModel & {
  cliente: string
  titulo: string
  fonte: string
  url: string
  data_publicacao: string
  resumo: string
  termo: string
  relevancia: 'alta' | 'media' | 'baixa'
  virou_conteudo: boolean
  expand?: { termo?: { nome: string } }
}

export type Variante = RecordModel & {
  noticia: string
  canal: string
  voz: 'eu' | 'nos'
  angulo: 'opiniao' | 'prova' | 'objecao' | 'autoridade'
  publico: string
  objecao: string
  gancho: string
  texto: string
  hashtags: string
  formato: 'reel' | 'carrossel' | 'estatico' | 'artigo'
  status: 'rascunho' | 'aprovado' | 'publicado' | 'descartado'
  aprovado_em: string
  motivo_descarte: string
  criticidade: '' | 'banal' | 'leve' | 'grave' | 'gravissimo'
  texto_gerado_original: string
  disparo_id: string
  tipo_criativo: string
  /** Briefing de execução do criativo: gravado no evento de aprovação com a skill do tipo vinculado. */
  instrucoes_criativo: string
  expand?: { noticia?: Noticia; canal?: Canal }
}

export type Canal = RecordModel & {
  nome: string
  tipo_rede: 'instagram' | 'linkedin' | 'facebook' | 'youtube'
  perfil_ref: string
  voz: 'eu' | 'nos'
  ativo: boolean
  status_implementacao: 'pronto' | 'nao_disponivel'
}

export const ANGULO_LABEL: Record<string, string> = {
  opiniao: 'Opinião',
  prova: 'Prova',
  objecao: 'Objeção',
  autoridade: 'Autoridade',
}

export const FORMATO_LABEL: Record<string, string> = {
  reel: 'Reel',
  carrossel: 'Carrossel',
  estatico: 'Estático',
  artigo: 'Artigo',
}

export const STATUS_LABEL: Record<string, string> = {
  rascunho: 'Aguardando você',
  aprovado: 'Aprovado',
  publicado: 'Publicado',
  descartado: 'Descartado',
}

export const PUBLICO_LABEL: Record<string, string> = {
  dono_industria: 'Dono de indústria',
  gestor_operacoes: 'Gestor de operações',
  par_consultor: 'Consultor par',
}

export function contarPalavras(t: string): number {
  return t.split(/\s+/).filter(Boolean).length
}

export function contarCaracteres(t: string): number {
  return t.length
}

// Diferenca entre o texto gerado e o texto aprovado, para o score de correcao.
export function distanciaEdicao(a: string, b: string): number {
  if (a === b) return 0
  const m = a.length
  const n = b.length
  if (m === 0) return n
  if (n === 0) return m
  const maior = Math.max(m, n)
  let iguais = 0
  const limite = Math.min(m, n)
  for (let i = 0; i < limite; i++) {
    if (a[i] === b[i]) iguais++
  }
  return maior - iguais
}
