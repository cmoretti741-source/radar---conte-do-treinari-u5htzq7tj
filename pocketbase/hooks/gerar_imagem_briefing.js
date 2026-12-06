// ADAPTADOR DE IMAGEM DO BRIEFING — gera TODAS as cenas de um carrossel.
//
// Por que existe: o botão da tela Gerar precisa mandar o briefing de verdade
// para o Higgsfield, não um prompt solto. As cenas estão em
// variantes.briefing.laminas[].imagem, e cada lâmina que pede cena vira uma
// imagem gravada em variantes.arquivos_gerados, na ORDEM das lâminas.
//
// Ordem importa: a montagem pareia a n-ésima imagem com a n-ésima lâmina que
// pede cena. Gravar fora de ordem manda a foto para a lâmina errada.
//
// Preço medido 04/12 via /estimate: 0.050 crédito = US$ 0.004 por imagem.
//
// PROMPT E MODELO (correção do texto "maluco"): o soul/v2/standard é
// fotográfico e não sabe escrever — rendia letras inventadas e acentos
// trocados. Toda lâmina vai para o Ideogram 4.0 (ideogram/v4.0), o modelo de
// texto-em-cena disponível na API (verificado na doc oficial docs.higgsfield.ai:
// endpoint POST /ideogram/v4.0, aceita 4:5 e rendering_speed QUALITY/DEFAULT).
// GPT Image 2.5 e Nano Banana Pro não existem como endpoints diretos nessa API.
//
// O prompt estrutural é TODO em inglês; a ÚNICA coisa em português é o texto
// EXATO da lâmina entre aspas — é o que deve ser escrito dentro da imagem.
//
// POR QUE NÃO É "SUBMETER E ESPERAR" CENA POR CENA: medido 06/12, sete cenas
// em série levavam 136-148s dentro do hook — a conexão caía no caminho antes
// da resposta chegar ao navegador e o SDK do PocketBase mostrava a mensagem
// genérica "Something went wrong." (erro de rede sem corpo). Agora TODAS as
// cenas são submetidas de uma vez e consultadas em rodízio: o total cai para
// a duração da cena mais lenta (~20-40s), dentro do prazo da conexão.
//
// Espelho obrigatório: src/lib/higgsfield.ts (frontend) — altere os DOIS.
//
// Regras: R-31 (só aprovada gera mídia), R-33 (falha não troca de provedor),
// nada publica, credencial nunca no código.
routerAdd('POST', '/backend/v1/gerar/imagem_briefing', (e) => {
  // Autorização: sessão normal OU o header X-Diag com o secret DIAG_ONCE.
  // O segundo caminho é o mesmo padrão de /gerar/narracao e existe só para
  // verificação automatizada; quando o secret for apagado, ele deixa de
  // existir sozinho.
  const corpo = e.requestInfo().body || {}
  const diagEsperado = String($secrets.get('DIAG_ONCE') || '')
  const diagRecebido = String(e.request.header.get('X-Diag') || '')
  const viaDiag = diagEsperado !== '' && diagRecebido === diagEsperado
  // Mesmo caminho da bancada (zz_bancada): TESTE_KEY no corpo. Serve para a
  // verificacao automatizada; a tela usa a sessao normal.
  const testeEsperada = String($secrets.get('TESTE_KEY') || '')
  const viaTeste = testeEsperada !== '' && String(corpo.chave || '') === testeEsperada

  if (!viaDiag && !viaTeste && !(e.auth && e.auth.id))
    return e.unauthorizedError('Precisa estar autenticado.')
  const varianteId = String(corpo.variante || '')
  if (!varianteId) return e.badRequestError('Informe a variante.')

  // Teto de cenas por chamada: carrossel tem até 7. Acima de 10 é sinal de
  // briefing errado — e cada cena custa crédito.
  const MAX_CENAS = Number(corpo.max_cenas || 10)
  const soLaminas = Array.isArray(corpo.laminas) ? corpo.laminas : []

  let variante
  try {
    variante = $app.findRecordById('variantes', varianteId)
  } catch (_) {
    return e.notFoundError('Variante não encontrada.')
  }

  if (variante.getString('status') !== 'aprovado') {
    return e.badRequestError('Só variante aprovada gera mídia (R-31).')
  }

  // JSONField volta como array de bytes no JSVM.
  function comoObjeto(valor) {
    if (valor === null || valor === undefined || valor === '') return null
    try {
      const o = JSON.parse(String(valor))
      return o && typeof o === 'object' ? o : null
    } catch (_) {
      return null
    }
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

  const briefing = comoObjeto(variante.get('briefing'))
  const laminas = (briefing && briefing.laminas) || []
  if (laminas.length === 0) {
    return e.badRequestError('A variante não tem briefing com lâminas.')
  }

  // Convenção do projeto: "tipografico: ..." é fundo sólido, sem cena — mas
  // a lâmina tipográfica TAMBÉM vira imagem (peça tipográfica no Higgsfield).
  // Espelho de geraImagem em src/lib/higgsfield.ts: toda lâmina com texto ou
  // imagem gera, exceto narração (áudio).
  function pedeCena(l) {
    const img = String((l && l.imagem) || '')
    return img !== '' && img.indexOf('tipografico') !== 0
  }
  function geraImagem(l) {
    // DEFAULT DO CARLOS (09/12): o briefing nasce com gera_imagem=true em TODAS
    // as lâminas — inclusive as tipográficas. A flag gravada manda (deixa o
    // Carlos desligar uma lâmina na edição); nos briefings antigos, sem a flag,
    // vale o critério de conteúdo (texto ou imagem), exceto narração (áudio).
    if (l && typeof l.gera_imagem === 'boolean') return l.gera_imagem
    const papel = String((l && (l.papel || l.nome)) || '').toLowerCase()
    if (papel.indexOf('narracao') === 0) return false
    return String((l && l.texto) || '') !== '' || String((l && l.imagem) || '') !== ''
  }

  // ------------------------------------------------------------------
  // Prompt estrutural em INGLÊS (espelho de montarPromptImagem em
  // src/lib/higgsfield.ts): cena vertical 4:5 com a identidade Treinari,
  // o texto EXATO da lâmina entre aspas em português — a ÚNICA coisa em
  // português no prompt — tipografia por atributos (sem nome de fonte),
  // lower third, contraste alto. Sem faixa preta, sem filete.
  // ------------------------------------------------------------------
  function montarPromptImagem(cena, textoLamina) {
    const partes = []
    if (cena !== '') {
      partes.push(
        'Editorial vertical 4:5 Instagram post. Scene: ' +
          cena +
          '. Brand palette: deep black #1a1a1a, warm gold #c8a165 and off-white; cinematic soft light.',
      )
    } else {
      partes.push(
        'Editorial vertical 4:5 Instagram post. Flat solid deep black #1a1a1a background, ' +
          'smooth even lighting, no photographic scene, minimal subtle warm gold #c8a165 accents.',
      )
    }
    if (textoLamina !== '') {
      partes.push(
        'Render the exact Portuguese text "' +
          textoLamina +
          '" in bold condensed white sans-serif, all caps, large, lower third of the frame, ' +
          'high contrast against a calm area of the background. Spell every word and accent ' +
          'exactly as written, complete words, sharp and legible, no cropped text.',
      )
    }
    partes.push(
      'No other text anywhere in the image: no logo, no numbers, no watermark, no address, ' +
        'no phone, no link, no signature.',
    )
    return partes.join(' ')
  }

  // ------------------------------------------------------------------
  // 1) Credencial: provedor cadastrado tem prioridade; sem ele, usa as
  //    chaves do Higgsfield nos secrets (estado medido em 04/12).
  // ------------------------------------------------------------------
  let keyId = ''
  let keySecret = ''
  let modelo = String(corpo.modelo || '')
  let origemChave = 'secrets'

  try {
    const provs = $app.findRecordsByFilter('provedores', 'ativo = true', '', 50, 0)
    for (let i = 0; i < provs.length; i++) {
      const nome = String(provs[i].getString('nome') || '').toLowerCase()
      if (nome.indexOf('higgsfield') < 0) continue
      const cfg = comoObjeto(provs[i].get('config')) || {}
      if (String(cfg.key_id || '') !== '' && String(cfg.key_secret || '') !== '') {
        keyId = String(cfg.key_id)
        keySecret = String(cfg.key_secret)
        origemChave = 'provedor:' + provs[i].getString('nome')
      }
      if (modelo === '' && String(cfg.modelo || '') !== '') modelo = String(cfg.modelo)
      break
    }
  } catch (_) {}

  if (keyId === '' || keySecret === '') {
    keyId = String($secrets.get('HIGGSFIELD_KEY_ID') || '')
    keySecret = String($secrets.get('HIGGSFIELD_KEY_SECRET') || '')
  }
  if (keyId === '' || keySecret === '') {
    return e.badRequestError('Nenhuma credencial do Higgsfield disponível (provedor ou secrets).')
  }
  // Modelo ÚNICO de texto-em-cena exposto na API da conta (verificado na doc
  // oficial): Ideogram 4.0. O provedor cadastrado ainda pode sobrescrever via
  // cfg.modelo / corpo.modelo, mas o padrão nunca volta a ser o soul/v2.
  if (modelo === '') modelo = 'ideogram/v4.0'

  const auth = { Authorization: 'Key ' + keyId + ':' + keySecret }

  // ------------------------------------------------------------------
  // 2) Lista de cenas, NA ORDEM das lâminas.
  // ------------------------------------------------------------------
  const cenas = []
  for (let i = 0; i < laminas.length; i++) {
    if (!geraImagem(laminas[i])) continue
    if (soLaminas.length > 0 && soLaminas.indexOf(i + 1) < 0) continue
    const cenaDescrita = pedeCena(laminas[i]) ? String(laminas[i].imagem) : ''
    cenas.push({
      indice: i + 1,
      papel: String(laminas[i].papel || laminas[i].nome || ''),
      // tem_cena separa lâmina com cena fotográfica de lâmina tipográfica
      // (fundo liso): só o payload de submissão usa isso (rendering_speed).
      tem_cena: cenaDescrita !== '',
      prompt: montarPromptImagem(cenaDescrita, String(laminas[i].texto || '')),
    })
  }

  if (cenas.length === 0) {
    return e.json(200, {
      ok: true,
      geradas: 0,
      mensagem: 'Nenhuma lâmina do briefing pede cena. Nada a gerar.',
      modelo: modelo,
    })
  }

  if (cenas.length > MAX_CENAS) {
    return e.badRequestError(
      'O briefing pede ' + cenas.length + ' cenas e o teto por chamada é ' + MAX_CENAS + '.',
    )
  }

  // Cada cena custa crédito: mede antes de gastar.
  let estimativa = null
  try {
    const resEst = $http.send({
      url: 'https://api.higgsfield.ai/estimate/' + modelo,
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: cenas[0].prompt, aspect_ratio: '4:5' }),
      timeout: 25,
    })
    if (resEst.statusCode === 403) {
      return e.json(402, {
        ok: false,
        // `message` é o campo que o SDK do PocketBase mostra no toast;
        // `erro` repete para quem lê o corpo cru.
        message:
          'A carteira da API do Higgsfield está sem saldo — recarregue os créditos e tente de novo.',
        erro: 'A carteira da API do Higgsfield está sem saldo — recarregue os créditos e tente de novo.',
      })
    }
    if (resEst.statusCode === 200) {
      try {
        estimativa = JSON.parse(texto(resEst))
      } catch (_) {}
    }
  } catch (errEst) {
    console.log('imagem_briefing: estimate falhou: ' + String(errEst))
  }

  // ------------------------------------------------------------------
  // 3) GERAR TODAS AS CENAS EM RODÍZIO (não mais cena por cena).
  //
  // Medido 06/12: sete cenas em série levavam 136-148s e a conexão caía no
  // caminho antes da resposta chegar ao navegador ("Something went wrong.").
  // Submetendo todas de uma vez e consultando em rodízio, o total cai para a
  // duração da cena mais lenta (~20-40s).
  // ------------------------------------------------------------------
  const TENTATIVAS = Number(corpo.tentativas || 30)
  const INTERVALO_MS = Number(corpo.intervalo_ms || 3000)
  const PRAZO_MS = Number(corpo.prazo_ms || 150000)

  // Motivos de erro em PORTUGUÊS — o que o Higgsfield devolve de errado vira
  // uma frase que o usuário entende no toast (critério 3 do pedido).
  function motivoEmPortugues(statusHttp, corpoResposta) {
    const corpo = String(corpoResposta || '')
    let motivo = ''
    try {
      const j = JSON.parse(corpo)
      motivo = String((j && (j.message || j.error || j.detail)) || '')
    } catch (_) {}
    if (motivo === '') motivo = corpo.substring(0, 200)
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
    return 'O Higgsfield recusou a cena (HTTP ' + statusHttp + '). ' + motivo
  }

  const resultados = []
  let geradas = 0

  // 3a. Submeter TODAS as cenas de uma vez.
  for (let c = 0; c < cenas.length; c++) {
    const cena = cenas[c]
    const item = { lamina: cena.indice, papel: cena.papel, ok: false }
    try {
      const res = $http.send({
        url: 'https://api.higgsfield.ai/' + modelo,
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        // Ideogram 4.0 (doc oficial): {prompt, aspect_ratio, rendering_speed}.
        // QUALITY rende o texto com mais fidelidade na lâmina tipográfica
        // (fundo liso, texto é todo o conteúdo); DEFAULT basta quando a cena
        // fotográfica domina a lâmina.
        body: JSON.stringify({
          prompt: cena.prompt,
          aspect_ratio: '4:5',
          rendering_speed: cena.tem_cena ? 'DEFAULT' : 'QUALITY',
        }),
        timeout: 40,
      })
      item.submit = res.statusCode
      if (res.statusCode < 200 || res.statusCode >= 300) {
        item.erro = motivoEmPortugues(res.statusCode, texto(res))
        resultados.push(item)
        continue
      }
      let j = null
      try {
        j = JSON.parse(texto(res))
      } catch (_) {}
      if (!j) {
        item.erro = 'A resposta de submissão do Higgsfield não é um JSON válido.'
        resultados.push(item)
        continue
      }
      item.request_id = String(j.request_id || j.id || '')
      item.status_url = String(j.status_url || '')
      if (item.request_id === '') {
        item.erro = 'A submissão do Higgsfield não devolveu request_id.'
      }
    } catch (err) {
      item.erro = 'Falha de rede ao submeter a cena ao Higgsfield: ' + String(err)
    }
    resultados.push(item)
  }

  // 3b. Consultar TODAS em rodízio até cada uma ter URL (ou o prazo acabar).
  const inicio = new Date().getTime()
  for (let t = 0; t < TENTATIVAS; t++) {
    let pendentes = 0
    for (let c = 0; c < resultados.length; c++) {
      const item = resultados[c]
      if (item.ok || item.erro || item.request_id === undefined || item.request_id === '') continue
      pendentes++
      let j = null
      try {
        const urlStatus =
          item.status_url !== '' && item.status_url.indexOf('https://api.higgsfield.ai') === 0
            ? item.status_url
            : 'https://api.higgsfield.ai/requests/' + item.request_id + '/status'
        const res = $http.send({ url: urlStatus, method: 'GET', headers: auth, timeout: 25 })
        if (res.statusCode === 200) {
          try {
            j = JSON.parse(texto(res))
          } catch (_) {}
        } else {
          item.ultimo_status = 'http ' + res.statusCode
        }
      } catch (_) {}

      if (!j) continue
      item.ultimo_status = String(j.status || j.state || '')
      const baixo = item.ultimo_status.toLowerCase()

      // MEDIDO 04/12: a URL vem em images[].url na RAIZ, não em result.
      let candidato = ''
      if (j.images && j.images.length > 0) {
        const im0 = j.images[0]
        candidato = typeof im0 === 'string' ? im0 : im0 && im0.url ? im0.url : ''
      }
      if (candidato === '' && j.result) {
        candidato =
          j.result.url ||
          j.result.image_url ||
          (j.result.images &&
            j.result.images[0] &&
            (j.result.images[0].url || j.result.images[0])) ||
          ''
      }
      if (candidato === '') candidato = j.url || j.image_url || ''

      if (candidato !== '') {
        item.url = String(candidato)
        continue // baixa e grava depois, na seção 3c
      }
      if (baixo === 'failed' || baixo === 'error' || baixo === 'canceled' || baixo === 'nsfw') {
        item.erro =
          'O Higgsfield não conseguiu gerar esta cena (status "' + item.ultimo_status + '").'
        item.ultimo_status = ''
      }
    }
    const faltam = resultados.filter((r) => !r.ok && !r.erro && r.url === undefined).length
    if (faltam === 0 || new Date().getTime() - inicio > PRAZO_MS) break
    if (pendentes > 0) {
      const alvo = new Date().getTime() + INTERVALO_MS
      while (new Date().getTime() < alvo) {}
    }
  }

  // 3c. Baixar e guardar, NA ORDEM das lâminas (o pareamento da montagem usa).
  for (let c = 0; c < resultados.length; c++) {
    const item = resultados[c]
    if (item.erro || item.url === undefined || item.url === '') continue
    const inicioCena = new Date().getTime()
    try {
      const resArq = $http.send({ url: item.url, method: 'GET', timeout: 60 })
      if (resArq.statusCode < 200 || resArq.statusCode >= 300) {
        item.erro = 'O download da cena falhou (HTTP ' + resArq.statusCode + ').'
        continue
      }
      const cena = cenas[c]
      // O ordinal no nome garante a ORDEM que o pareamento da montagem usa.
      const nome =
        'cena-' +
        String(cena.indice).padStart(2, '0') +
        '-' +
        String(item.request_id).substring(0, 8) +
        '.png'
      const arq = $filesystem.fileFromBytes(resArq.body, nome)
      variante.set('arquivos_gerados+', [arq])
      $app.save(variante)
      item.arquivo = nome
      item.ok = true
      item.duracao_ms = new Date().getTime() - inicioCena
      geradas++
    } catch (err) {
      item.erro = 'Falha ao gravar a cena na variante: ' + String(err)
    }
  }

  // Reler os nomes REAIS: o PocketBase prefixa o arquivo com o id do registro.
  let arquivosFinais = []
  try {
    const salvo = $app.findRecordById('variantes', varianteId)
    arquivosFinais = salvo.getStringSlice('arquivos_gerados')
  } catch (_) {}

  // Registra a geração no histórico da variante (conta a cota e a origem).
  try {
    let historico = comoObjeto(variante.get('drive_arquivos')) || {}
    if (typeof historico !== 'object' || Array.isArray(historico)) historico = {}
    const lista = Array.isArray(historico.gerados_local) ? historico.gerados_local : []
    lista.push({
      tipo: 'imagem',
      provedor: 'higgsfield',
      modelo: modelo,
      cenas_pedidas: cenas.length,
      cenas_geradas: geradas,
      estimativa_por_imagem: estimativa,
      origem_chave: origemChave,
      gerado_em: new Date().toISOString(),
    })
    historico.gerados_local = lista
    variante.set('drive_arquivos', historico)
    $app.save(variante)
  } catch (_) {}

  const motivosFalha = resultados
    .filter((r) => !r.ok && r.erro)
    .map((r) => 'lâmina ' + String(r.lamina) + ': ' + r.erro)
  return e.json(200, {
    ok: true,
    variante: varianteId,
    modelo: modelo,
    origem_chave: origemChave,
    cenas_pedidas: cenas.length,
    geradas: geradas,
    falhas: cenas.length - geradas,
    // Motivo REAL de cada falha, em português — o toast lê daqui quando a
    // rodada termina com falhas (critério 3 do pedido).
    motivos_falha: motivosFalha,
    estimativa_por_imagem: estimativa,
    resultados: resultados,
    arquivos: arquivosFinais,
    mensagem: 'Cenas geradas e guardadas na variante. Nada foi publicado.',
  })
})
