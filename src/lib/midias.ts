/**
 * ACESSO À MÍDIA GERADA (variantes.arquivos_gerados).
 *
 * Por que existe: a migração 0069 tornou o campo PROTEGIDO — /api/files/...
 * devolve 404 sem um token de arquivo, mesmo logado. O fetch simples que o
 * pacote usava baixava 404 e o zip saía só com os aviso FALHOU-*.txt.
 *
 * O token vem de pb.files.getToken() (sessão do usuário) e vale poucos
 * minutos: pegue na hora do download, nunca guarde de um dia para o outro.
 */
import pb from './pocketbase/client'

export type RefRegistro = { id: string; collectionId: string }

/** Token de arquivo para a sessão atual. Falha sem sessão. */
export async function tokenArquivos(): Promise<string> {
  return await pb.files.getToken()
}

/** URL servível de um arquivo da variante, com o token anexado. */
export function urlMidia(ref: RefRegistro, nome: string, token: string): string {
  return pb.files.getURL(ref as never, nome, token ? { token } : undefined)
}

/** Baixa os bytes da mídia. Lança quando o servidor não devolve 2xx. */
export async function baixarMidia(
  ref: RefRegistro,
  nome: string,
  token: string,
): Promise<Uint8Array> {
  const resp = await fetch(urlMidia(ref, nome, token))
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
  return new Uint8Array(await resp.arrayBuffer())
}
