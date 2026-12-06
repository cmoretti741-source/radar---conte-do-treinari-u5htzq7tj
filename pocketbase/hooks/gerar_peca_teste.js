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

  const keyId = String($secrets.get('HIGGSFIELD_KEY_ID') || '')
  const keySecret = String($secrets.get('HIGGSFIELD_KEY_SECRET') || '')
  if (keyId === '' || keySecret === '') {
    return e.badRequestError('Credencial do Higgsfield ausente.')
  }
  const auth = { Authorization: 'Key ' + keyId + ':' + keySecret }
  const MODELO = String(corpo.modelo || 'higgsfield-ai/soul/v2/standard')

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

  // O prompt da peça inteira: cena + texto exato + composição.
  // Formato novo (ordem do Carlos, 04/12): descrição da cena (identidade
  // Treinari: preto #1a1a1a, dourado #c8a165, off-white), o texto EXATO entre
  // aspas para ser escrito dentro da imagem, tipografia por ATRIBUTOS (nunca
  // pelo nome da fonte) e posição/contraste declarados. Nada de faixa preta
  // com filete dourado: essa instrução foi removida de todos os códigos.
  // Sem contato escrito (número/link/@), sem logo, sem marca d'água.
  function montarPrompt(cena, textoLamina, temCena, papel) {
    const partes = []
    if (temCena) {
      partes.push('Cena: ' + cena)
    } else {
      partes.push(
        'Cena: composição vertical 4:5 com identidade Treinari — superfície escura lisa ' +
          'na cor preta #1a1a1a, iluminação suave e uniforme, detalhes discretos em dourado ' +
          '#c8a165 e off-white, sem rostos e sem objetos chamando atenção',
      )
    }
    partes.push(
      'Escreva dentro da imagem, EXATAMENTE este texto em português, sem alterar uma palavra: "' +
        textoLamina +
        '"',
    )
    partes.push(
      'Tipografia do texto: sans-serif bold condensed, caixa alta, grande, em off-white ' +
        'com leve sombra para contraste, acentuação correta, alinhado à esquerda.',
    )
    partes.push(
      'Posição do texto: posicionada no terço inferior da composição, com a área calma ' +
        'da cena reservada para o texto; o texto deve estar nítido, completo, sem cortar ' +
        'palavras e sem erro de ortografia.',
    )
    partes.push(
      'Não escreva nenhum outro texto na imagem: sem logotipo, sem números, sem marca ' +
        "d'água, sem endereço, sem telefone, sem link, sem assinatura.",
    )
    return partes.join(' ')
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
        body: JSON.stringify({ prompt: prompt }),
        timeout: 40,
      })
      item.submit = res.statusCode
      if (res.statusCode < 200 || res.statusCode >= 300) {
        item.erro = 'submissao ' + res.statusCode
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
      item.erro = 'rede: ' + String(err)
      resultados.push(item)
      continue
    }
    if (requestId === '') {
      item.erro = 'sem request_id'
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
      item.erro = 'sem arquivo'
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
