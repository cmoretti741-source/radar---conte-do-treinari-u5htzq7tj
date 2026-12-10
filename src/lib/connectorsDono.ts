// Conector com a conta do DONO do app (owner_toolkits, v0.0.412): a rota
// /backend/v1/connectors/owner (hook conector_dono.js) executa a ferramenta na
// conta do dono. Mesma forma de retorno de `execute` (skipConnectors.ts).
import pb from './pocketbase/client'
import type { ConnectorResult } from './skipConnectors'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

/**
 * Roda uma ferramenta do Drive na conta do dono, ex.:
 * executeAsOwner('GOOGLEDRIVE_CREATE_FILE', { name, parents, ... }).
 * A rota responde 400/502/503 com { successful: false, error: motivo em português }:
 * esse motivo vira o resultado (successful: false), para a tela mostrar o porquê.
 * Erro de rede ou resposta fora do formato sobe como exceção (resultado desconhecido).
 */
export const executeAsOwner = async (
  tool: string,
  args: Record<string, unknown> = {},
): Promise<ConnectorResult> => {
  let res: unknown
  try {
    res = await pb.send('/backend/v1/connectors/owner', {
      method: 'POST',
      body: { tool, args },
    })
  } catch (err: unknown) {
    const corpo = isRecord(err) && isRecord(err.response) ? err.response : null
    if (corpo && corpo.successful === false && typeof corpo.error === 'string') {
      return { successful: false, data: null, error: corpo.error }
    }
    throw err
  }
  if (!isRecord(res) || typeof res.successful !== 'boolean') {
    throw new Error('Resposta inesperada da conta do dono do Drive.')
  }
  const error = typeof res.error === 'string' ? res.error : null
  return { successful: res.successful, data: res.data, error }
}
