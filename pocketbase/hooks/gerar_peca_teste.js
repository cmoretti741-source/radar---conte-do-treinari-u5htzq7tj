// GERAÇÃO DE PEÇA COMPLETA no Higgsfield — texto renderizado pelo modelo.
//
// Ordem do Carlos (04/12): "no botão Montar peças manda todas as lâminas para
// o Higgsfield. Assim ele adequa o tamanho das letras. Não manda só o que tem
// imagem. Manda tudo."
//
// Por que muda a arquitetura: até aqui o diagramador (canvas) desenhava o texto
// e a IA só fazia a foto. O Carlos quer o CONTRÁRIO — o modelo compõe a lâmina
// inteira, texto incluído, para resolver o tamanho da letra.
//
// RISCO MEDIDO ANTES DE CONSTRUIR (é o motivo deste teste): modelo de imagem
// erra acento e deforma letra em português. Se errar, a peça não serve e cada
// tentativa custa crédito. Por isso o resultado é julgado, não aceito.
//
// Este hook é de TESTE: gera de 1 a 3 lâminas para o Carlos decidir se a
// qualidade serve antes de gastar o carrossel inteiro.
routerAdd('POST', '/backend/v1/gerar/peca_teste', (e) => {
  const corpo = e.requestInfo().body || {}
  const testeEsperada = String($secrets.get('TESTE_KEY') || '')
  const viaTeste = testeEsperada !== '' && String(corpo.chave || '') === testeEsperada
  if (!viaTeste && !(e.auth && e.auth.id)) return e.unauthorizedError('Precisa estar autenticado.')

  // ------------------------------------------------------------------
  // 1) CREDENCIAL SÓ DO COFRE (#3 do pacote de 09/12).
  //
  // ANTES: lia `provedores.config.key_id / key_secret` primeiro — o cadastro
  // editável na tela de Motores e LEGÍVEL por qualquer usuário logado. Chave
  // digitada ali virava segredo em texto num banco que o cliente lê.
  //
  // AGORA: o nome da credencial vem do provedor (`chave_ref`), o VALOR vem
  // sempre de $secrets. O config continua valendo para o que não é segredo
  // (modelo, voice_id). Nada de chave em banco, em nenhum caminho.
  // ------------------------------------------------------------------
  let keyId = ''
  let keySecret = ''
  let modelo = String(corpo.modelo || '')
  let origemChave = 'secrets'
  let refId = 'HIGGSFIELD_KEY_ID'
  let refSecret = 'HIGGSFIELD_KEY_SECRET'

  try {
    const provs = $app.findRecordsByFilter('provedores', 'ativo = true', '', 50, 0)
    for (let i = 0; i < provs.length; i++) {
      const nome = String(provs[i].getString('nome') || '').toLowerCase()
      if (nome.indexOf('higgsfield') < 0) continue
      // O cadastro do provedor declara o NOME do segredo, nunca o valor.
      const ref = String(provs[i].getString('chave_ref') || '')
      if (ref !== '') {
        refId = ref
        refSecret = ref + '_SECRET'
      }
      origemChave = 'provedor:' + provs[i].getString('nome')
    }
  } catch (_) {}

  // O adaptador da peça de TESTE nunca leu do banco: aqui já era só cofre.
  keyId = String($secrets.get(refId) || '')
  keySecret = String($secrets.get(refSecret) || '')

  // Compatibilidade: se o provedor declarar um par que não existe no cofre,
  // cai no par conhecido do Higgsfield antes de desistir.
  if (keyId === '' || keySecret === '') {
    keyId = String($secrets.get('HIGGSFIELD_KEY_ID') || '')
    keySecret = String($secrets.get('HIGGSFIELD_KEY_SECRET') || '')
    origemChave = 'secrets'
  }
  if (keyId === '' || keySecret === '') {
    return e.badRequestError(
      'Credencial do Higgsfield ausente no cofre (' + refId + ' / ' + refSecret + ').',
    )
  }
  const auth = { Authorization: 'Key ' + keyId + ':' + keySecret }

  // Ideogram 4.0: modelo de texto-em-cena (o soul/v2/standard é fotográfico e
  // não sabe escrever — era a causa do texto "maluco"). Verificado na doc
  // oficial: POST /ideogram/v4.0 aceita {prompt, aspect_ratio, rendering_speed}.
  const MODELO = String(corpo.modelo || 'ideogram/v4.0')

  // ------------------------------------------------------------------
  // CONFIG DE GERAÇÃO DE IMAGEM (aba "Geração de imagem" em /painel/config) —
  // a MESMA fonte de verdade do gerar_imagem_briefing.js e de
  // src/lib/higgsfield.ts. Template gravado manda; sem registro, o fallback é
  // o bloco hardcode de sempre (com o endurecimento de ornamentos).
  // ------------------------------------------------------------------
  function lerCfgImagem() {
    try {
      const cfgs = $app.findRecordsByFilter('config_geracao_imagem', '', '', 1, 0)
      if (cfgs.length === 0) return null
      const rec = cfgs[0]
      return {
        template_com_cena: String(rec.getString('template_com_cena') || ''),
        template_tipografico: String(rec.getString('template_tipografico') || ''),
        template_texto: String(rec.getString('template_texto') || ''),
        template_fecho: String(rec.getString('template_fecho') || ''),
        cor_fundo: String(rec.getString('cor_fundo') || ''),
        cor_destaque: String(rec.getString('cor_destaque') || ''),
        cor_texto: String(rec.getString('cor_texto') || ''),
        tipografia_peso: String(rec.getString('tipografia_peso') || ''),
        tipografia_estilo: String(rec.getString('tipografia_estilo') || ''),
        tipografia_caixa_alta: rec.getBool('tipografia_caixa_alta'),
        tipografia_descricao: String(rec.getString('tipografia_descricao') || ''),
        posicao_texto: String(rec.getString('posicao_texto') || ''),
        aspect_ratio: String(rec.getString('aspect_ratio') || ''),
        rendering_speed_com_cena: String(rec.getString('rendering_speed_com_cena') || ''),
        rendering_speed_tipografico: String(rec.getString('rendering_speed_tipografico') || ''),
      }
    } catch (_) {
      return null
    }
  }
  const cfgImagem = lerCfgImagem()

  function preencherPlaceholders(tpl, valores) {
    let saida = String(tpl === null || tpl === undefined ? '' : tpl)
    const nomes = Object.keys(valores)
    for (let i = 0; i < nomes.length; i++) {
      saida = saida.split('{' + nomes[i] + '}').join(String(valores[nomes[i]]))
    }
    return saida
  }

  function montarPromptPadrao(cena, textoLamina, temCena) {
    const partes = []
    if (temCena) {
      partes.push(
        'Editorial vertical 4:5 Instagram post. Scene: ' +
          cena +
          '. Brand palette: deep black #1a1a1a, warm gold #c8a165 and off-white; cinematic soft light.',
      )
    } else {
      partes.push(
        'Editorial vertical 4:5 Instagram post. Flat solid deep black #1a1a1a background, ' +
          'smooth even lighting, no photographic scene, no decorative lines, shapes or ornaments ' +
          'in the background, minimal subtle warm gold #c8a165 accents.',
      )
    }
    // Mesma regra de aspas do gerar_imagem_briefing.js e de
    // src/lib/configImagem.ts (aspasTextoLamina): o template NÃO tem aspas —
    // o código é quem envolve o texto em aspas duplas.
    partes.push(
      'Render the exact Portuguese text ' +
        textoLamina +
        ' in bold condensed white sans-serif, all caps, large, lower third of the frame, ' +
        'high contrast against a calm area of the background. Spell every word and accent ' +
        'exactly as written, complete words, sharp and legible, no cropped text.',
    )
    partes.push(
      'No other text anywhere in the image: no logo, no numbers, no watermark, no address, ' +
        'no phone, no link, no signature.',
    )
    return partes.join(' ')
  }

  function texto(res) {
    try {
      if (typeof res.body === 'string') return res.body
      const n = res.body.length
      const u8 = new Uint8Array(n)
      for (let i = 0; i < n; i++) u8[i] = res.body[i] & 255
      return new TextDecoder('utf-8').decode(u8)
    } catch (_) {
      return ''
    }
  }

  // Motivos de erro em PORTUGUÊS (mesmo padrão do gerar_imagem_briefing.js):
  // o que o Higgsfield devolver de errado vira frase que o usuário entende.
  function motivoEmPortugues(statusHttp, corpoResposta) {
    const corpo2 = String(corpoResposta || '')
    let motivo = ''
    try {
      const j = JSON.parse(corpo2)
      motivo = String((j && (j.message || j.error || j.detail)) || '')
    } catch (_) {}
    if (motivo === '') motivo = corpo2.substring(0, 200)
    if (statusHttp === 401 || statusHttp === 403)
      return 'Credencial do Higgsfield recusada (HTTP ' + statusHttp + '). ' + motivo
    if (statusHttp === 402) return 'Carteira do Higgsfield sem saldo ou limite atingido. ' + motivo
    if (statusHttp === 429)
      return (
        'O Higgsfield recusou por excesso de chamadas (HTTP 429). Aguarde um pouco e tente de novo. ' +
        motivo
      )
    if (statusHttp >= 500)
      return (
        'O Higgsfield está com erro interno (HTTP ' + statusHttp + '). Tente mais tarde. ' + motivo
      )
    return 'O Higgsfield recusou a lâmina (HTTP ' + statusHttp + '). ' + motivo
  }

  // O prompt da peça inteira: cena + texto exato + composição.
  // Formato novo (ordem do Carlos, 04/12): descrição da cena (identidade
  // Treinari: preto #1a1a1a, dourado #c8a165, off-white), o texto EXATO entre
  // aspas para ser escrito dentro da imagem, tipografia por ATRIBUTOS (nunca
  // pelo nome da fonte) e posição/contraste declarados. Nada de faixa preta
  // com filete dourado: essa instrução foi removida de todos os códigos.
  // Sem contato escrito (número/link/@), sem logo, sem marca d'água.
  function montarPrompt(cena, textoLamina, temCena, papel) {
    // Espelho do prompt estrutural em inglês de montarPromptImagem
    // (src/lib/higgsfield.ts e gerar_imagem_briefing.js): instrução toda em
    // inglês, a ÚNICA coisa em português é o texto EXATO da lâmina entre aspas.
    if (!cfgImagem) return montarPromptPadrao(cena, textoLamina, temCena)
    const TIPOLinha = [
      cfgImagem.tipografia_peso,
      cfgImagem.tipografia_estilo,
      cfgImagem.tipografia_caixa_alta ? 'all caps' : '',
      cfgImagem.tipografia_descricao,
    ]
      .filter(function (p) {
        return String(p || '') !== ''
      })
      .join(' ')
    const valores = {
      cena: cena,
      // Texto EXATO da lâmina entre aspas: o template_texto da config NÃO tem
      // aspas — as aspas entram aqui (aspasTextoLamina em src/lib/configImagem.ts).
      texto: '"' + textoLamina + '"',
      tipografia: TIPOLinha,
      posicao_texto: cfgImagem.posicao_texto,
      cor_fundo: cfgImagem.cor_fundo,
      cor_destaque: cfgImagem.cor_destaque,
      cor_texto: cfgImagem.cor_texto,
      aspect_ratio: cfgImagem.aspect_ratio || '4:5',
    }
    const partes = []
    partes.push(
      preencherPlaceholders(
        temCena ? cfgImagem.template_com_cena : cfgImagem.template_tipografico,
        valores,
      ),
    )
    partes.push(preencherPlaceholders(cfgImagem.template_texto, valores))
    partes.push(cfgImagem.template_fecho)
    return partes
      .filter(function (p) {
        return String(p || '') !== ''
      })
      .join(' ')
  }

  // Uma lâmina por chamada, ou a lista que vier no corpo.
  const pedidos = Array.isArray(corpo.laminas) && corpo.laminas.length > 0 ? corpo.laminas : []
  if (pedidos.length === 0) {
    return e.badRequestError('Informe laminas: [{texto, cena, tem_cena, papel}].')
  }
  if (pedidos.length > 3) {
    return e.badRequestError('Este teste gera no máximo 3 lâminas por chamada.')
  }

  const resultados = []

  for (let i = 0; i < pedidos.length; i++) {
    const p = pedidos[i]
    const textoLamina = String(p.texto || '').trim()
    if (textoLamina === '') {
      resultados.push({ indice: i + 1, ok: false, erro: 'lâmina sem texto' })
      continue
    }
    const temCena = p.tem_cena === true
    const cena = String(p.cena || '')
    const prompt = montarPrompt(cena, textoLamina, temCena, String(p.papel || ''))
    const item = { indice: i + 1, papel: String(p.papel || ''), prompt: prompt, ok: false }
    const inicio = new Date().getTime()

    // Submeter
    let requestId = ''
    let statusUrl = ''
    try {
      const res = $http.send({
        url: 'https://api.higgsfield.ai/' + MODELO,
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt,
          aspect_ratio: (cfgImagem && cfgImagem.aspect_ratio) || '4:5',
          rendering_speed: temCena
            ? (cfgImagem && cfgImagem.rendering_speed_com_cena) || 'DEFAULT'
            : (cfgImagem && cfgImagem.rendering_speed_tipografico) || 'QUALITY',
        }),
        timeout: 40,
      })
      item.submit = res.statusCode
      if (res.statusCode < 200 || res.statusCode >= 300) {
        item.erro = motivoEmPortugues(res.statusCode, texto(res))
        item.corpo = texto(res).substring(0, 300)
        resultados.push(item)
        continue
      }
      let j = null
      try {
        j = JSON.parse(texto(res))
      } catch (_) {}
      requestId = j ? String(j.request_id || j.id || '') : ''
      statusUrl = j ? String(j.status_url || '') : ''
    } catch (err) {
      item.erro = 'Falha de rede ao submeter a lâmina ao Higgsfield: ' + String(err)
      resultados.push(item)
      continue
    }
    if (requestId === '') {
      item.erro = 'A submissão do Higgsfield não devolveu request_id.'
      resultados.push(item)
      continue
    }
    item.request_id = requestId

    // Consultar
    const urlStatus =
      statusUrl.indexOf('https://api.higgsfield.ai') === 0
        ? statusUrl
        : 'https://api.higgsfield.ai/requests/' + requestId + '/status'

    let urlArquivo = ''
    for (let t = 0; t < 25; t++) {
      let j = null
      try {
        const res = $http.send({ url: urlStatus, method: 'GET', headers: auth, timeout: 25 })
        if (res.statusCode === 200) {
          try {
            j = JSON.parse(texto(res))
          } catch (_) {}
        }
      } catch (_) {}
      if (j) {
        // MEDIDO 04/12: a URL vem em images[].url na RAIZ, não em result.
        if (j.images && j.images.length > 0) {
          const im0 = j.images[0]
          const c = typeof im0 === 'string' ? im0 : im0 && im0.url ? im0.url : ''
          if (c !== '') {
            urlArquivo = c
            break
          }
        }
        const s = String(j.status || '').toLowerCase()
        if (s === 'failed' || s === 'error' || s === 'canceled' || s === 'nsfw') break
      }
      const alvo = new Date().getTime() + 2500
      while (new Date().getTime() < alvo) {}
    }

    if (urlArquivo === '') {
      item.erro = 'A lâmina não ficou pronta no prazo no Higgsfield.'
      resultados.push(item)
      continue
    }
    item.url = urlArquivo
    item.duracao_ms = new Date().getTime() - inicio
    item.ok = true
    resultados.push(item)
  }

  const geradas = resultados.filter((r) => r.ok).length
  return e.json(200, {
    ok: true,
    modelo: MODELO,
    pedidas: pedidos.length,
    geradas: geradas,
    resultados: resultados,
  })
})
