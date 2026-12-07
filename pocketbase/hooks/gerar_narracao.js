// ADAPTADOR DE NARRAÇÃO — executa a ação "narracao" no provedor de nível 3.
//
// Até aqui o plano de mídia dizia "vai gerar no ElevenLabs" e parava. Este hook
// é o braço que executa: chama o provedor, recebe o áudio e guarda o arquivo na
// variante, onde o navegador e o manifest do Drive o alcançam.
//
// Regras que ele respeita:
//   - R-31: só variante aprovada gera.
//   - R-33: falha NÃO troca de provedor sozinha. Erro é erro, e é registrado.
//   - Nada publica. O limite é o Drive.
//
// Chamada externa é bloqueante, então isto vive em routerAdd — nunca em hook
// pré-commit (guia de hooks §3).
//
// AUTORIZAÇÃO: sessão normal, OU o header X-Diag com o secret DIAG_ONCE.
// O segundo caminho existe só para verificação automatizada; quando o secret
// for apagado, ele deixa de existir sozinho.
//
// GABARITO DA CHAMADA (pedido do Carlos, 07/12): endereço, método, cabeçalhos,
// corpo, modelo e teto de caracteres vêm de provedor_acao.requisicao — dado
// editável na tela de Motores. Sem gabarito cadastrado, o adaptador usa os
// valores que já estavam no código (migração entra sem depender de deploy).
routerAdd('POST', '/backend/v1/gerar/narracao', (e) => {
  const diagEsperado = String($secrets.get('DIAG_ONCE') || '')
  const diagRecebido = String(e.request.header.get('X-Diag') || '')
  const viaDiag = diagEsperado !== '' && diagRecebido === diagEsperado

  if (!viaDiag && !(e.auth && e.auth.id)) return e.unauthorizedError('Precisa estar autenticado.')

  const body = e.requestInfo().body || {}
  const varianteId = String(body.variante || '')
  if (!varianteId) return e.badRequestError('Informe a variante.')

  // Texto a narrar: o que vier no corpo, senão a narração do briefing.
  const textoForcado = String(body.texto || '')

  let variante
  try {
    variante = $app.findRecordById('variantes', varianteId)
  } catch (_) {
    return e.notFoundError('Variante não encontrada.')
  }

  if (variante.getString('status') !== 'aprovado') {
    return e.badRequestError('Só variante aprovada gera mídia (R-31).')
  }

  // JSONField volta como ARRAY DE BYTES no JSVM: String() + JSON.parse.
  function comoObjeto(valor) {
    if (valor === null || valor === undefined || valor === '') return null
    try {
      const o = JSON.parse(String(valor))
      return o && typeof o === 'object' ? o : null
    } catch (_) {
      return null
    }
  }

  // ------------------------------------------------------------------
  // 1) Resolver o provedor da ação "narracao" pela mesma cascata do plano.
  // ------------------------------------------------------------------
  let clienteId = ''
  const tipoId = variante.getString('tipo_criativo')
  if (tipoId !== '') {
    try {
      clienteId = $app.findRecordById('tipos_criativo', tipoId).getString('cliente')
    } catch (_) {
      clienteId = ''
    }
  }

  if (clienteId === '') return e.badRequestError('A variante não tem tipo de criativo com cliente.')

  // A ação é achada pela CHAVE ('narracao'), nunca por id fixo: id muda entre
  // cópias do banco (foi assim que o Outdoor parou de achar a ação).
  let acao = null
  try {
    const achadas = $app.findRecordsByFilter('acoes_midia', "chave = 'narracao'", '', 1, 0)
    acao = achadas.length > 0 ? achadas[0] : null
  } catch (_) {
    acao = null
  }
  if (!acao) {
    try {
      acao = $app.findRecordById('acoes_midia', 'acaonarracao001')
    } catch (_) {
      acao = null
    }
  }
  if (!acao) return e.badRequestError('A ação de narração não existe no cadastro.')

  let padrao = null
  try {
    const r = $app.findRecordsByFilter(
      'provedor_acao_padrao',
      "cliente = '" + clienteId + "' && acao = '" + acao.id + "' && ativo = true",
      '',
      1,
      0,
    )
    padrao = r.length > 0 ? r[0] : null
  } catch (_) {
    padrao = null
  }
  if (!padrao) return e.badRequestError('Nenhum provedor padrão de narração para este cliente.')

  let provedor
  try {
    provedor = $app.findRecordById('provedores', padrao.getString('provedor'))
  } catch (_) {
    return e.badRequestError('O provedor de narração está inativo ou foi apagado.')
  }
  if (!provedor.getBool('ativo')) return e.badRequestError('O provedor de narração está inativo.')

  const nivel = provedor.getString('nivel')
  const nomeProv = provedor.getString('nome')

  // ------------------------------------------------------------------
  // 1b) GABARITO: o que este provedor exige para esta ação.
  // ------------------------------------------------------------------
  let gabarito = null
  try {
    const linhas = $app.findRecordsByFilter(
      'provedor_acao',
      "suporta = true && acao = '" + acao.id + "' && provedor = '" + provedor.id + "'",
      '',
      1,
      0,
    )
    if (linhas.length > 0) gabarito = comoObjeto(linhas[0].get('requisicao'))
  } catch (_) {
    gabarito = null
  }

  // Preenche os marcadores {{...}}. String inteira vira valor cru (preserva
  // número/booleano); no meio de texto, vira texto. Sobra nunca chega ao
  // provedor: marcador desconhecido vira vazio.
  function preencherTexto(texto, valores) {
    let saida = String(texto === null || texto === undefined ? '' : texto)
    const nomes = Object.keys(valores)
    for (let i = 0; i < nomes.length; i++) {
      const marca = '{{' + nomes[i] + '}}'
      saida = saida.split(marca).join(String(valores[nomes[i]]))
    }
    return saida.replace(/\{\{[^}]*\}\}/g, '')
  }

  function preencherObjeto(valor, valores) {
    if (typeof valor === 'string') {
      const so = valor.match(/^\{\{([^}]+)\}\}$/)
      if (so && valores[so[1]] !== undefined) return valores[so[1]]
      return preencherTexto(valor, valores)
    }
    if (Array.isArray(valor)) {
      const saida = []
      for (let i = 0; i < valor.length; i++) saida.push(preencherObjeto(valor[i], valores))
      return saida
    }
    if (valor && typeof valor === 'object') {
      const saida = {}
      const chaves = Object.keys(valor)
      for (let i = 0; i < chaves.length; i++)
        saida[chaves[i]] = preencherObjeto(valor[chaves[i]], valores)
      return saida
    }
    return valor
  }

  // ------------------------------------------------------------------
  // 2) Texto: corpo > papel "narracao" do briefing > texto da variante.
  // ------------------------------------------------------------------
  let texto = textoForcado
  if (texto === '') {
    const briefing = comoObjeto(variante.get('briefing'))
    if (briefing && briefing.laminas && briefing.laminas.length > 0) {
      for (let i = 0; i < briefing.laminas.length; i++) {
        const l = briefing.laminas[i]
        if (
          l &&
          String(l.papel || '')
            .toLowerCase()
            .indexOf('narracao') === 0
        ) {
          texto = String(l.texto || '')
          break
        }
      }
    }
  }
  if (texto === '') texto = String(variante.getString('texto') || '')

  texto = String(texto).trim()
  if (texto === '') return e.badRequestError('Não encontrei texto para narrar nesta variante.')

  // Limite de segurança: o plano tem 40.000 caracteres/mês; um disparo
  // acidental com texto gigante queimaria a cota inteira de uma vez.
  const LIMITE_CARACTERES =
    gabarito && Number(gabarito.limite_caracteres) > 0 ? Number(gabarito.limite_caracteres) : 2000
  if (texto.length > LIMITE_CARACTERES) {
    return e.badRequestError(
      'O texto tem ' +
        texto.length +
        ' caracteres e o limite por narração é ' +
        LIMITE_CARACTERES +
        '.',
    )
  }

  // ------------------------------------------------------------------
  // 3) Configuração do provedor (voice_id, modelo, ajustes de voz).
  // ------------------------------------------------------------------
  const cfg = comoObjeto(provedor.get('config')) || {}
  const voiceId = String(cfg.voice_id || '')
  const modelId = String(cfg.model_id || (gabarito && gabarito.modelo) || 'eleven_multilingual_v2')
  if (voiceId === '')
    return e.badRequestError('O provedor "' + nomeProv + '" está sem voice_id na configuração.')

  // ------------------------------------------------------------------
  // 4) Nível 3 = adaptador específico. Hoje só ElevenLabs é conhecido;
  //    qualquer outro nível 3 responde erro claro em vez de fingir.
  // ------------------------------------------------------------------
  if (nivel !== '3') {
    return e.badRequestError(
      'O provedor "' +
        nomeProv +
        '" é de nível ' +
        nivel +
        ' e ainda não tem adaptador de narração.',
    )
  }

  const chave = String($secrets.get(String(provedor.getString('chave_ref') || '')) || '')
  if (chave === '') {
    return e.badRequestError(
      'O secret "' + provedor.getString('chave_ref') + '" não está configurado neste ambiente.',
    )
  }

  const ajustes = cfg.voice_settings || {}

  // ------------------------------------------------------------------
  // 5) A chamada. Timeout curto para não segurar a requisição.
  // ------------------------------------------------------------------
  const comoElevenLabs = nomeProv.toLowerCase().indexOf('elevenlabs') >= 0
  if (!comoElevenLabs) {
    return e.badRequestError('Não existe adaptador para o provedor "' + nomeProv + '".')
  }

  // A API aceita speed de 0.7 a 1.2 e recusa o resto com 400. Fora da faixa:
  // usa 1.0 em vez de derrubar a geração inteira.
  let velocidade = ajustes.speed === undefined ? 1.0 : Number(ajustes.speed)
  if (!(velocidade >= 0.7 && velocidade <= 1.2)) velocidade = 1.0

  // Valores que o gabarito pode referenciar. O que a API exige e o dono não
  // declarou fica no padrão do código — gabarito parcial não quebra a chamada.
  const valores = {
    chave: chave,
    texto: texto,
    modelo: modelId,
    voice_id: voiceId,
    voz: {
      stability: ajustes.stability === undefined ? 0.5 : ajustes.stability,
      similarity_boost: ajustes.similarity_boost === undefined ? 0.75 : ajustes.similarity_boost,
      style: ajustes.style === undefined ? 0.0 : ajustes.style,
      use_speaker_boost: ajustes.use_speaker_boost === undefined ? true : ajustes.use_speaker_boost,
      speed: velocidade,
    },
  }

  const urlChamada =
    gabarito && gabarito.url
      ? preencherTexto(gabarito.url, valores)
      : 'https://api.elevenlabs.io/v1/text-to-speech/' + voiceId

  const metodo = gabarito && gabarito.metodo ? String(gabarito.metodo) : 'POST'

  const cabecalhos =
    gabarito && gabarito.cabecalhos
      ? preencherObjeto(gabarito.cabecalhos, { chave: chave })
      : {
          'xi-api-key': chave,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        }

  const corpoEnvio =
    gabarito && gabarito.corpo
      ? preencherObjeto(gabarito.corpo, valores)
      : {
          text: texto,
          model_id: modelId,
          voice_settings: {
            stability: valores.voz.stability,
            similarity_boost: valores.voz.similarity_boost,
            style: valores.voz.style,
            use_speaker_boost: valores.voz.use_speaker_boost,
            speed: velocidade,
          },
        }

  let resp
  try {
    resp = $http.send({
      url: urlChamada,
      method: metodo,
      headers: cabecalhos,
      body: JSON.stringify(corpoEnvio),
      timeout: gabarito && Number(gabarito.timeout_s) > 0 ? Number(gabarito.timeout_s) : 60,
    })
  } catch (err) {
    return e.badRequestError('Falha de rede ao chamar ' + nomeProv + ': ' + String(err))
  }

  if (resp.statusCode !== 200) {
    // Corpo de erro vem em JSON, mas pode vir vazio: nunca assumir formato.
    let detalhe = ''
    try {
      detalhe = String(resp.raw || '').substring(0, 600)
    } catch (_) {
      detalhe = ''
    }
    return e.json(502, {
      ok: false,
      erro: 'O provedor respondeu ' + resp.statusCode + '.',
      provedor: nomeProv,
      detalhe: detalhe,
      // R-33: nada de trocar de provedor por conta própria.
      acao_sugerida: 'Verifique a chave e o saldo. O sistema não troca de provedor sozinho.',
    })
  }

  const bytes = resp.body
  if (!bytes || bytes.length < 1000) {
    return e.json(502, {
      ok: false,
      erro: 'O provedor respondeu 200 mas o áudio veio vazio ou truncado.',
      bytes: bytes ? bytes.length : 0,
    })
  }

  // ------------------------------------------------------------------
  // 6) Guardar o arquivo na variante.
  // ------------------------------------------------------------------
  const arquivo = $filesystem.fileFromBytes(bytes, 'narracao-' + varianteId + '.mp3')
  variante.set('arquivos_gerados+', [arquivo])

  try {
    $app.save(variante)
  } catch (err) {
    return e.badRequestError('O áudio foi gerado mas não consegui guardar: ' + String(err))
  }

  // O nome FINAL não é o que passei: o PocketBase prefixa com o id do registro.
  // Ler de volta do banco evita devolver um caminho que não existe.
  let nomeFinal = ''
  try {
    const salvo = $app.findRecordById('variantes', varianteId)
    const nomes = salvo.getStringSlice('arquivos_gerados')
    for (let i = 0; i < nomes.length; i++) {
      if (String(nomes[i]).indexOf('narracao-') >= 0) nomeFinal = String(nomes[i])
    }
    if (nomeFinal === '' && nomes.length > 0) nomeFinal = String(nomes[nomes.length - 1])
  } catch (_) {
    nomeFinal = ''
  }

  // Registra o que foi gerado e com qual voz: é a conta da cota e a origem
  // que o manifest do Drive vai carregar.
  try {
    const salvo2 = $app.findRecordById('variantes', varianteId)
    let historico = comoObjeto(salvo2.get('drive_arquivos'))
    if (!historico || typeof historico !== 'object' || Array.isArray(historico)) historico = {}
    const lista = Array.isArray(historico.gerados_local) ? historico.gerados_local : []
    lista.push({
      tipo: 'narracao',
      arquivo: nomeFinal,
      provedor: nomeProv,
      voice_id: voiceId,
      voice_nome: String(cfg.voice_nome || ''),
      modelo: modelId,
      speed: velocidade,
      caracteres: texto.length,
      bytes: bytes.length,
      gerado_em: new Date().toISOString(),
    })
    historico.gerados_local = lista
    salvo2.set('drive_arquivos', historico)
    $app.save(salvo2)
  } catch (_) {}

  return e.json(200, {
    ok: true,
    variante: varianteId,
    provedor: nomeProv,
    voz: String(cfg.voice_nome || voiceId),
    speed: velocidade,
    caracteres: texto.length,
    bytes: bytes.length,
    arquivo: nomeFinal,
    // Este é o caminho que o navegador usa no manifest do Drive.
    url: '/api/files/variantes/' + varianteId + '/' + nomeFinal,
    mensagem: 'Narração gerada e guardada. Nada foi publicado.',
  })
})
