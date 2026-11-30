// Duas coisas: onde o áudio gerado fica guardado, e o tipo "outdoor com voz"
// ligado de verdade.
//
// O áudio precisa morar no BANCO, não no navegador: quem gerou foi o backend
// com a chave do ElevenLabs. Um campo file na variante resolve — o arquivo
// fica servível por /api/files/variantes/{id}/{nome} e entra no manifest do
// Drive junto com as peças de texto.
migrate(
  (app) => {
    // ------------------------------------------------------------------
    // 1) Campo de arquivos gerados na variante.
    // ------------------------------------------------------------------
    const col = app.findCollectionByNameOrId('variantes')
    let tem = false
    const campos = col.fields || []
    for (let i = 0; i < campos.length; i++) {
      if (campos[i].name === 'arquivos_gerados') tem = true
    }
    if (!tem) {
      col.fields.add(
        new FileField({
          name: 'arquivos_gerados',
          maxSelect: 20,
          maxSize: 52428800, // 50 MB: sobra para áudio e vídeo curto
          mimeTypes: [
            'audio/mpeg',
            'audio/mp4',
            'audio/wav',
            'video/mp4',
            'image/jpeg',
            'image/png',
          ],
          protected: false,
        }),
      )
      app.save(col)
    }

    // ------------------------------------------------------------------
    // 2) Outdoor com voz sai do limbo.
    //
    // Ele nasceu em 0018 com ativo=false e disponivel_na_versao=false, então
    // nem aparecia no fluxo. Agora tem provedor de narração testado (ElevenLabs,
    // 0048) — é o primeiro tipo que consegue gerar mídia de ponta a ponta.
    // ------------------------------------------------------------------
    let tipo
    try {
      tipo = app.findFirstRecordByData('tipos_criativo', 'nome', 'outdoor com voz')
    } catch (_) {
      tipo = null
    }
    if (tipo) {
      tipo.set('ativo', true)
      tipo.set('gera_midia', true)
      tipo.set('disponivel_na_versao', true)
      tipo.set('saida', 'imagem + audio')

      // Papéis: a frase que aparece e a narração que se ouve.
      const papeis = String(tipo.getString('papeis') || '')
      if (papeis.trim() === '') tipo.set('papeis', 'frase, narracao')

      // Mapa de mídia por papel: frase pede imagem, narração pede áudio.
      let mapa = null
      try {
        mapa = JSON.parse(String(tipo.get('midia_por_papel')))
      } catch (_) {
        mapa = null
      }
      if (!mapa || Object.keys(mapa).length === 0) {
        tipo.set('midia_por_papel', { frase: 'imagem_cena', narracao: 'narracao' })
      }
      app.save(tipo)
    }
  },
  (app) => {
    // Reverter desliga o tipo de volta e não apaga arquivo já gerado.
    try {
      const t = app.findFirstRecordByData('tipos_criativo', 'nome', 'outdoor com voz')
      t.set('ativo', false)
      t.set('disponivel_na_versao', false)
      app.save(t)
    } catch (_) {}
  },
)
