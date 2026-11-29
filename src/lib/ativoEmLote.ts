import pb from '@/lib/pocketbase/client'

// Grava o campo ativo (booleano) de uma lista inteira de registros. Cada item
// vai no seu proprio PATCH; falhas sao contadas, nao interrompem o lote, para
// que a tela saiba exatamente quais itens mudaram de fato.
export async function definirAtivoEmLote(
  colecao: string,
  campo: string,
  ids: string[],
  valor: boolean,
): Promise<{ gravados: string[]; falhas: number }> {
  const resultados = await Promise.allSettled(
    ids.map((id) => pb.collection(colecao).update(id, { [campo]: valor })),
  )
  const gravados = ids.filter((_, i) => resultados[i].status === 'fulfilled')
  return { gravados, falhas: ids.length - gravados.length }
}
