// ElevenLabs entra como provedor da ação "narração".
//
// Testado de verdade em 29/11: POST /v1/text-to-speech/{voice_id} devolveu
// HTTP 200, MP3 44,1 kHz mono, 7,57 s, consumindo 48 caracteres do plano.
// Por isso "testado = ok" — não é declaração, é resultado medido.
//
// A voz é a clonada do próprio dono da conta ("Voz Padrão 26 11 15").
// A chave NÃO entra aqui: chave_ref guarda só o NOME do secret
// (ELEVENLABS_API_KEY), que é lido por $secrets.get na hora de gerar.
migrate(
  (app) => {
    const PROVEDOR_ID = 'provelevenlab01'
    const VOICE_ID = '4z45A0zfRI20xZQltyn0'
    const MODELO = 'eleven_multilingual_v2'
    const ACAO_NARRACAO = 'acaonarracao001'

    // ------------------------------------------------------------------
    // 1) O provedor.
    // ------------------------------------------------------------------
    let prov
    try {
      prov = app.findRecordById('provedores', PROVEDOR_ID)
    } catch (_) {
      prov = null
    }
    if (!prov) {
      prov = new Record(app.findCollectionByNameOrId('provedores'))
      prov.set('id', PROVEDOR_ID)
    }
    prov.set('nome', 'ElevenLabs')
    prov.set('ativo', true)
    // Nível 3 = adaptador específico: o hook de geração conhece este provedor.
    prov.set('nivel', '3')
    prov.set('chave_ref', 'ELEVENLABS_API_KEY')
    prov.set('config', {
      voice_id: VOICE_ID,
      voice_nome: 'Voz Padrão 26 11 15',
      model_id: MODELO,
      voz_propria: true,
      voice_settings: {
        stability: 0.5,
        similarity_boost: 0.75,
        style: 0.0,
        use_speaker_boost: true,
      },
      formato: 'mp3_44100_128',
    })
    prov.set(
      'observacao',
      'Voz clonada do dono da conta. Plano starter: 40.000 caracteres/mês. ' +
        'Testado em 29/11: frase de 7,57 s consumiu 48 caracteres.',
    )
    app.save(prov)

    // ------------------------------------------------------------------
    // 2) Ele executa a ação de narração.
    // ------------------------------------------------------------------
    const jaSuporta = app.findRecordsByFilter(
      'provedor_acao',
      "provedor = '" + PROVEDOR_ID + "' && acao = '" + ACAO_NARRACAO + "'",
      '',
      1,
      0,
    )
    let cap
    if (jaSuporta.length > 0) {
      cap = jaSuporta[0]
    } else {
      cap = new Record(app.findCollectionByNameOrId('provedor_acao'))
      cap.set('provedor', PROVEDOR_ID)
      cap.set('acao', ACAO_NARRACAO)
    }
    cap.set('suporta', true)
    cap.set('modelo_padrao', MODELO)
    cap.set('testado', 'ok')
    cap.set('testado_em', new Date().toISOString())
    cap.set('teste_erro', '')
    // Narração é voz sintética: não exige pessoa real.
    cap.set('exige_pessoa_real', false)
    cap.set('config', { voice_id: VOICE_ID })
    app.save(cap)

    // ------------------------------------------------------------------
    // 3) Vira o padrão de narração em cada cliente já cadastrado.
    //
    // Só cria onde ainda não existe padrão ativo para a ação: se o Carlos
    // escolher outro provedor amanhã, esta migração não desfaz a escolha.
    // ------------------------------------------------------------------
    const clientes = app.findRecordsByFilter('clientes', '', '', 0, 0)
    for (let i = 0; i < clientes.length; i++) {
      const clienteId = clientes[i].id
      let existentes
      try {
        existentes = app.findRecordsByFilter(
          'provedor_acao_padrao',
          "cliente = '" + clienteId + "' && acao = '" + ACAO_NARRACAO + "' && ativo = true",
          '',
          1,
          0,
        )
      } catch (_) {
        existentes = []
      }
      if (existentes.length > 0) continue

      // Já existe um registro inativo? Reaproveita para não violar o índice único.
      let padrao
      try {
        const qualquer = app.findRecordsByFilter(
          'provedor_acao_padrao',
          "cliente = '" + clienteId + "' && acao = '" + ACAO_NARRACAO + "'",
          '',
          1,
          0,
        )
        padrao = qualquer.length > 0 ? qualquer[0] : null
      } catch (_) {
        padrao = null
      }
      if (!padrao) {
        padrao = new Record(app.findCollectionByNameOrId('provedor_acao_padrao'))
        padrao.set('cliente', clienteId)
        padrao.set('acao', ACAO_NARRACAO)
      }
      padrao.set('provedor', PROVEDOR_ID)
      padrao.set('ativo', true)
      padrao.set('config', { voice_id: VOICE_ID })
      app.save(padrao)
    }
  },
  (app) => {
    // Reverter remove o provedor e o que pende dele.
    try {
      app.delete(app.findRecordById('provedores', 'provelevenlab01'))
    } catch (_) {}
  },
)
