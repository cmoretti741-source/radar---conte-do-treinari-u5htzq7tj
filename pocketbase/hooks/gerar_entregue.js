// Registra a entrega do criativo no Drive.
//
// A gravação acontece no NAVEGADOR (os conectores usam a conta do dono). Este
// hook só registra o resultado: pasta, arquivos e manifest. Sem isso, a tela
// saberia que gravou mas o sistema não — e a spec de publicação não teria de
// onde ler nada.
//
// Não gera mídia, não publica. Só grava o que a tela já fez.
routerAdd('POST', '/backend/v1/gerar/entregue', (e) => {
  if (!(e.auth && e.auth.id)) return e.unauthorizedError('Precisa estar autenticado.')

  const body = e.requestInfo().body || {}
  const varianteId = String(body.variante || '')
  if (!varianteId) return e.badRequestError('Informe a variante.')

  let variante
  try {
    variante = $app.findRecordById('variantes', varianteId)
  } catch (_) {
    return e.notFoundError('Variante não encontrada.')
  }

  const pasta = String(body.pasta || '')
  const folderId = String(body.folder_id || '')
  const arquivos = body.arquivos || []
  const manifest = body.manifest || null

  if (pasta === '' || folderId === '') {
    return e.badRequestError('Informe a pasta e o id da pasta no Drive.')
  }

  // Guarda o caminho e o id: a tela usa o id para o link direto.
  variante.set('drive_pasta', folderId)
  variante.set('drive_arquivos', arquivos)
  variante.set('gerado_em', new Date().toISOString())

  try {
    $app.save(variante)
  } catch (err) {
    return e.badRequestError('Não consegui registrar a entrega: ' + String(err))
  }

  // Atualiza o lote, se houver.
  const geracaoId = variante.getString('geracao')
  if (geracaoId !== '') {
    try {
      const lote = $app.findRecordById('geracoes', geracaoId)
      // Conta pelos itens com estado final.
      const atual = lote.get('itens') || []
      let concluidos = 0
      for (let i = 0; i < atual.length; i++) {
        if (atual[i].variante === varianteId) {
          atual[i].estado = 'no_drive'
          atual[i].drive_pasta = folderId
          atual[i].drive_pasta_nome = pasta
          atual[i].arquivos = arquivos
        }
        if (atual[i].estado === 'no_drive') concluidos++
      }
      lote.set('itens', atual)
      lote.set('concluidos', concluidos)
      lote.set('pasta_drive', pasta)
      lote.set('drive_folder_id', folderId)
      if (manifest) lote.set('manifest', manifest)
      const total = lote.getInt('total') || atual.length
      const falhas = lote.getInt('falhas') || 0
      lote.set(
        'status',
        concluidos + falhas >= total ? (falhas > 0 ? 'parcial' : 'concluida') : 'em_andamento',
      )
      $app.save(lote)
    } catch (_) {
      // Lote ausente não invalida a entrega da variante.
    }
  }

  return e.json(200, {
    ok: true,
    variante: varianteId,
    pasta: pasta,
    folder_id: folderId,
    arquivos: arquivos,
    mensagem: 'Entrega registrada. O criativo está no Drive; nada foi publicado.',
  })
})
