/**
 * Detecção de "é artigo" para o fluxo sem briefing.
 *
 * O produto do artigo é o próprio campo Texto (copiado/empacotado como .txt
 * para o LinkedIn) — ele não tem briefing de montagem: a skill do tipo já
 * entrega o texto completo no motor de disparo.
 *
 * Ordem de resolução, igual à da aprovação (hook aprovar_variante):
 *  1. formato da variante = "artigo";
 *  2. tipo de criativo vinculado com saida "texto";
 *  3. fallback: o tipo vinculado se chama "Artigo" (vínculo por nome).
 */
export function ehArtigo(v: any): boolean {
  const formato = String(v?.formato || '')
    .trim()
    .toLowerCase()
  if (formato === 'artigo') return true

  const tipo = v?.expand?.tipo_criativo
  if (tipo) {
    if (
      String(tipo.saida || '')
        .trim()
        .toLowerCase() === 'texto'
    )
      return true
    if (
      String(tipo.nome || '')
        .trim()
        .toLowerCase() === 'artigo'
    )
      return true
  }
  return false
}
