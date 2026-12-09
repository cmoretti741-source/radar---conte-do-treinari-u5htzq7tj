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

  // ------------------------------------------------------------------
  // CONFIG DE GERAÇÃO DE IMAGEM (aba "Geração de imagem" em /painel/config).
  //
  // Templates de prompt, cores da marca, tipografia, posição do texto, modelo,
  // aspect_ratio e rendering_speed viram DADO na coleção config_geracao_imagem.
  // A exceção POR TIPO DE CRIATIVO (tipos_criativo.imagem_*) sobrepõe o global
  // quando preenchida. Sem registro, o fallback é o template hardcode de
  // sempre — o comportamento não muda no lançamento.
  // ------------------------------------------------------------------
  function lerCamposConfig(rec) {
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
      modelo_padrao: String(rec.getString('modelo_padrao') || ''),
      aspect_ratio: String(rec.getString('aspect_ratio') || ''),
      rendering_speed_com_cena: String(rec.getString('rendering_speed_com_cena') || ''),
      rendering_speed_tipografico: String(rec.getString('rendering_speed_tipografico') || ''),
    }
  }

  let cfgImagem = null
  try {
    const cfgs = $app.findRecordsByFilter('config_geracao_imagem', '', '', 1, 0)
    if (cfgs.length > 0) cfgImagem = lerCamposConfig(cfgs[0])
  } catch (_) {
    cfgImagem = null
  }

  let excecaoTipo = null
  try {
    const tipoId = variante.getString('tipo_criativo')
    if (tipoId !== '') {
      const t = $app.findRecordById('tipos_criativo', tipoId)
      const exc = {
        modelo_padrao: String(t.getString('imagem_modelo') || ''),
        aspect_ratio: String(t.getString('imagem_aspect_ratio') || ''),
        rendering_speed_com_cena: String(t.getString('imagem_rendering_speed_com_cena') || ''),
        rendering_speed_tipografico: String(
          t.getString('imagem_rendering_speed_tipografico') || '',
        ),
      }
      if (
        exc.modelo_padrao !== '' ||
        exc.aspect_ratio !== '' ||
        exc.rendering_speed_com_cena !== '' ||
        exc.rendering_speed_tipografico !== ''
      )
        excecaoTipo = exc
    }
  } catch (_) {
    excecaoTipo = null
  }

  // Preenche {placeholder} — apenas os nomes conhecidos; o que sobra fica cru
  // (a tela de configuração valida antes de salvar).
  function preencherPlaceholders(tpl, valores) {
    let saida = String(tpl === null || tpl === undefined ? '' : tpl)
    const nomes = Object.keys(valores)
    for (let i = 0; i < nomes.length; i++) {
      saida = saida.split('{' + nomes[i] + '}').join(String(valores[nomes[i]]))
    }
    return saida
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
  // Prompt estrutural em INGLÊS com o template da config (aba "Geração de
  // imagem"). Fallback: o bloco hardcode de sempre (idêntico ao TEMPLATE_PADRAO
  // de src/lib/configImagem.ts). Espelho de montarPromptImagem em
  // src/lib/higgsfield.ts.
  // ------------------------------------------------------------------
  function montarPromptImagemPadrao(cena, textoLamina) {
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
          'smooth even lighting, no photographic scene, no decorative lines, shapes or ornaments ' +
          'in the background. Generous line spacing between 1.4 and 1.6, wide margins, ' +
          'few words per line, lots of breathing room — typographic layout only.',
      )
    }
    if (textoLamina !== '') {
      partes.push(
        'Render the exact Portuguese text ' +
          textoLamina +
          ' in bold condensed white sans-serif, all caps, large, lower third of the frame, ' +
          'high contrast against a calm area of the background. Spell every word and accent ' +
          'exactly as written, complete words, sharp and legible, no cropped text, generous ' +
          'line spacing.',
      )
    }
    partes.push(
      'No other text anywhere in the image: no logo, no numbers, no watermark, no address, ' +
        'no phone, no link, no signature, no person, no face, no brand name rendered as text.',
    )
    return partes.join(' ')
  }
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
      const cfg = comoObjeto(provs[i].get('config')) || {}
      // O cadastro do provedor declara o NOME do segredo, nunca o valor.
      const ref = String(provs[i].getString('chave_ref') || '')
      if (ref !== '') {
        refId = ref
        refSecret = ref + '_SECRET'
      }
      if (modelo === '' && String(cfg.modelo || '') !== '') modelo = String(cfg.modelo)
      origemChave = 'provedor:' + provs[i].getString('nome')
      break
    }
  } catch (_) {}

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
  // Modelo ÚNICO de texto-em-cena exposto na API da conta (verificado na doc
  // oficial): Ideogram 4.0. O provedor cadastrado ainda pode sobrescrever via
  // cfg.modelo / corpo.modelo, mas o padrão nunca volta a ser o soul/v2.
  if (modelo === '') modelo = 'ideogram/v4.0'

  // ------------------------------------------------------------------
  // 1b) GABARITO DA CHAMADA — pedido do Carlos, 07/12.
  //
  // Endereço, método, autenticação, o que vai no corpo, por onde vem o
  // resultado e os tetos de espera passam a ser DADO (provedor_acao.requisicao),
  // editável na tela de Motores. Sem gabarito cadastrado, o adaptador usa os
  // valores que já estavam no código — a migração entra sem depender de deploy.
  //
  // O que NÃO é gabarito e continua no código, de propósito: a MONTAGEM do
  // prompt (é desenho de produto, não parâmetro de fornecedor) e as regras de
  // segurança (R-31, R-33).
  // ------------------------------------------------------------------
  function lerJson(valor) {
    if (valor === null || valor === undefined || valor === '') return null
    try {
      const o = JSON.parse(String(valor))
      return o && typeof o === 'object' ? o : null
    } catch (_) {
      return null
    }
  }

  // A ação de imagem é encontrada pela CHAVE ('imagem_cena'), nunca por id
  // fixo: id muda entre cópias do banco. MEDIDO 07/12: a chave é "imagem_cena";
  // procurar por "imagem" devolvia zero e o gabarito nunca era encontrado.
  let gabarito = null
  try {
    const acoes = $app.findRecordsByFilter('acoes_midia', "chave = 'imagem_cena'", '', 1, 0)
    if (acoes.length > 0) {
      const linhas = $app.findRecordsByFilter(
        'provedor_acao',
        "suporta = true && acao = '" + acoes[0].id + "'",
        '',
        4,
        0,
      )
      // Prioriza o gabarito do provedor que está em uso nesta chamada.
      for (let i = 0; i < linhas.length; i++) {
        const l = linhas[i]
        let nomeP = ''
        try {
          nomeP = $app.findRecordById('provedores', l.getString('provedor')).getString('nome')
        } catch (_) {
          nomeP = ''
        }
        if (origemChave.indexOf(nomeP) >= 0 || nomeP.toLowerCase().indexOf('higgsfield') >= 0) {
          gabarito = lerJson(l.get('requisicao'))
          if (gabarito) break
        }
      }
      if (!gabarito && linhas.length > 0) gabarito = lerJson(linhas[0].get('requisicao'))
    }
  } catch (_) {
    gabarito = null
  }

  // Troca {{chave}} no gabarito. Só as chaves conhecidas viram valor; o resto
  // vai vazio — nunca sobra um {{...}} cru no que é enviado ao provedor.
  //
  // ARMADILHA MEDIDA 07/12: substituir dentro do JSON já serializado quebra o
  // corpo quando o valor tem aspas — o texto da lâmina tem. Por isso o corpo é
  // preenchido na ESTRUTURA (objeto), e só depois serializado uma única vez.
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
      // Valor inteiro é um único marcador: devolve o valor CRU, preservando
      // número/booleano do gabarito.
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
  // 2) Parâmetros EFETIVOS da chamada: exceção do tipo > config global >
  //    gabarito do provedor > valores hardcode de sempre. A config vira a
  //    fonte de verdade editável; o gabarito (Motores) continua valendo se a
  //    config não tiver o campo.
  // ------------------------------------------------------------------
  const ASPECT =
    (excecaoTipo && excecaoTipo.aspect_ratio) ||
    (cfgImagem && cfgImagem.aspect_ratio) ||
    (gabarito && gabarito.aspect_ratio ? String(gabarito.aspect_ratio) : '') ||
    '4:5'
  const SPEED_COM_CENA =
    (excecaoTipo && excecaoTipo.rendering_speed_com_cena) ||
    (cfgImagem && cfgImagem.rendering_speed_com_cena) ||
    (gabarito && gabarito.rendering_speed_com_cena
      ? String(gabarito.rendering_speed_com_cena)
      : '') ||
    'DEFAULT'
  const SPEED_TIPOGRAFICO =
    (excecaoTipo && excecaoTipo.rendering_speed_tipografico) ||
    (cfgImagem && cfgImagem.rendering_speed_tipografico) ||
    (gabarito && gabarito.rendering_speed_tipografico
      ? String(gabarito.rendering_speed_tipografico)
      : '') ||
    'QUALITY'
  if (modelo === '' && excecaoTipo && excecaoTipo.modelo_padrao !== '')
    modelo = excecaoTipo.modelo_padrao
  if (modelo === '' && cfgImagem && cfgImagem.modelo_padrao !== '') modelo = cfgImagem.modelo_padrao
  if (modelo === '') modelo = 'ideogram/v4.0'

  const URL_SUBMISSAO =
    gabarito && gabarito.url
      ? preencherTexto(gabarito.url, { modelo: modelo })
      : 'https://api.higgsfield.ai/' + modelo
  const URL_STATUS =
    gabarito && gabarito.url_status
      ? gabarito.url_status
      : 'https://api.higgsfield.ai/requests/{{request_id}}/status'
  const MAX_CENAS_GAB =
    gabarito && Number(gabarito.max_cenas) > 0 ? Number(gabarito.max_cenas) : MAX_CENAS
  const CAMINHOS_ARQUIVO =
    gabarito && Array.isArray(gabarito.caminho_arquivo) && gabarito.caminho_arquivo.length > 0
      ? gabarito.caminho_arquivo
      : ['images[0].url', 'result.url', 'result.image_url', 'url']

  // Cabeçalho de autenticação: o GABARITO diz o FORMATO ("Key {{key_id}}:{{key_secret}}"),
  // e os VALORES entram sempre do cofre. Assim o campo "autenticação" da tela de
  // Motores funciona de verdade e continua sem segredo: o que fica gravado é o
  // marcador, nunca a chave.
  let valorAuth = 'Key ' + keyId + ':' + keySecret
  if (gabarito && gabarito.autenticacao) {
    valorAuth = preencherTexto(String(gabarito.autenticacao), {
      key_id: keyId,
      key_secret: keySecret,
    })
  }
  const auth = { Authorization: valorAuth }

  // ------------------------------------------------------------------
  // 2b) Prompt com TEMPLATE da config. Fallback: o bloco hardcode de sempre
  //     (identical ao TEMPLATE_PADRAO de src/lib/configImagem.ts).
  // ------------------------------------------------------------------
  const TIPOLinha = cfgImagem
    ? [
        cfgImagem.tipografia_peso,
        cfgImagem.tipografia_estilo,
        cfgImagem.tipografia_caixa_alta ? 'all caps' : '',
        cfgImagem.tipografia_descricao,
      ]
        .filter(function (p) {
          return String(p || '') !== ''
        })
        .join(' ')
    : ''
  function variaveisDoPrompt(cenaDescrita, textoLamina) {
    return {
      cena: cenaDescrita,
      // O texto EXATO da lâmina entre aspas — a única coisa em português no
      // prompt. Mesma regra de aspasTextoLamina em src/lib/configImagem.ts: as
      // aspas entram AQUI, e o template_texto da config NÃO tem aspas.
      texto: '"' + String(textoLamina || '').trim() + '"',
      tipografia: TIPOLinha,
      posicao_texto: cfgImagem ? cfgImagem.posicao_texto : '',
      cor_fundo: cfgImagem ? cfgImagem.cor_fundo : '',
      cor_destaque: cfgImagem ? cfgImagem.cor_destaque : '',
      cor_texto: cfgImagem ? cfgImagem.cor_texto : '',
      aspect_ratio: ASPECT,
    }
  }

  function montarPromptImagem(cena, textoLamina) {
    if (!cfgImagem) return montarPromptImagemPadrao(cena, textoLamina)
    const valores = variaveisDoPrompt(cena, textoLamina)
    const partes = []
    partes.push(
      preencherPlaceholders(
        cena !== '' ? cfgImagem.template_com_cena : cfgImagem.template_tipografico,
        valores,
      ),
    )
    if (textoLamina !== '') partes.push(preencherPlaceholders(cfgImagem.template_texto, valores))
    partes.push(cfgImagem.template_fecho)
    return partes
      .filter(function (p) {
        return String(p || '') !== ''
      })
      .join(' ')
  }

  // ------------------------------------------------------------------
  // 3) Lista de cenas, NA ORDEM das lâminas.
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

  if (cenas.length > MAX_CENAS_GAB) {
    return e.badRequestError(
      'O briefing pede ' + cenas.length + ' cenas e o teto por chamada é ' + MAX_CENAS_GAB + '.',
    )
  }

  // Cada cena custa crédito: mede antes de gastar.
  let estimativa = null
  try {
    const resEst = $http.send({
      url: 'https://api.higgsfield.ai/estimate/' + modelo,
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: cenas[0].prompt, aspect_ratio: ASPECT }),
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

  // TETO ABSOLUTO de segurança da rodada: mesmo que TENTATIVAS x INTERVALO_MS
  // passe disso, o loop de rodízio PARA e devolve o que houve até ali (com o
  // motivo por cena). É o que impede a requisição de ficar ~22 min presa e o
  // navegador receber "Something went wrong." — o prazo da conexão é menor
  // que isso e a rodada inteira se perdia, com cenas_geradas: 0.
  const TETO_RODADA_MS = 240000
  const inicioRodada = new Date().getTime()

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
      // Corpo e endereço vêm do gabarito; sem gabarito, o payload conhecido.
      // QUALITY rende o texto com mais fidelidade na lâmina tipográfica (fundo
      // liso, texto é todo o conteúdo); DEFAULT basta quando a cena fotográfica
      // domina a lâmina.
      const velocidade = cena.tem_cena ? SPEED_COM_CENA : SPEED_TIPOGRAFICO
      const corpoEnvio =
        gabarito && gabarito.corpo
          ? preencherObjeto(gabarito.corpo, {
              prompt: cena.prompt,
              aspect_ratio: ASPECT,
              rendering_speed: velocidade,
            })
          : { prompt: cena.prompt, aspect_ratio: ASPECT, rendering_speed: velocidade }

      const res = $http.send({
        url: URL_SUBMISSAO,
        method: gabarito && gabarito.metodo ? String(gabarito.metodo) : 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify(corpoEnvio),
        timeout:
          gabarito && Number(gabarito.timeout_submissao_s) > 0
            ? Number(gabarito.timeout_submissao_s)
            : 40,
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
            : preencherTexto(URL_STATUS, { request_id: item.request_id })
        const res = $http.send({
          url: urlStatus,
          method: 'GET',
          headers: auth,
          timeout:
            gabarito && Number(gabarito.timeout_status_s) > 0
              ? Number(gabarito.timeout_status_s)
              : 25,
        })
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

      // MEDIDO 04/12: a URL vem em images[].url na RAIZ, não em result. Os
      // caminhos vêm do gabarito, na ordem; o primeiro que resolver vence.
      function pegar(obj, caminho) {
        let atual = obj
        const partes = String(caminho || '').split('.')
        for (let p = 0; p < partes.length; p++) {
          let passo = partes[p]
          let indice = -1
          const colch = passo.indexOf('[')
          if (colch >= 0) {
            indice = Number(String(passo.substring(colch + 1)).replace(']', ''))
            passo = passo.substring(0, colch)
          }
          if (passo !== '') {
            if (atual === null || atual === undefined) return ''
            atual = atual[passo]
          }
          if (indice >= 0) {
            if (!atual || atual.length === undefined || atual.length <= indice) return ''
            atual = atual[indice]
          }
        }
        if (atual === null || atual === undefined) return ''
        if (typeof atual === 'string') return atual
        if (atual && atual.url) return String(atual.url)
        return ''
      }
      let candidato = ''
      for (let k = 0; k < CAMINHOS_ARQUIVO.length; k++) {
        candidato = pegar(j, CAMINHOS_ARQUIVO[k])
        if (candidato !== '') break
      }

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
    // TETO da rodada: sair fora do while-busy e devolver o que houve, com o
    // motivo por cena. Sem isto, a requisição fica presa dezenas de minutos
    // e a conexão cai antes de qualquer motivo chegar ao toast.
    if (new Date().getTime() - inicioRodada > TETO_RODADA_MS) break
    if (pendentes > 0) {
      const alvo = new Date().getTime() + INTERVALO_MS
      while (new Date().getTime() < alvo) {}
    }
  }

  // O que NÃO veio a URL até aqui, mas saiu da rodada SEM motivo: era o caso
  // "cenas_geradas: 0" sem explicação nenhuma. A frase fecha o buraco —
  // com números que o usuário consegue conferir.
  for (let c = 0; c < resultados.length; c++) {
    const item = resultados[c]
    if (item.ok || item.erro) continue
    if (item.url !== undefined && item.url !== '') continue
    item.erro =
      'A cena não ficou pronta no prazo da rodada (' +
      Math.round((new Date().getTime() - inicioRodada) / 1000) +
      's no Higgsfield). Tente de novo — as cenas já submetidas continuam no Higgsfield.'
  }

  // Motivos de falha em português — entram na resposta E no registro. O final
  // vale é recalculado DEPOIS do 3c (download/gravação também falha).
  function motivosDeFalha() {
    return resultados
      .filter((r) => !r.ok && r.erro)
      .map((r) => 'lâmina ' + String(r.lamina) + ': ' + r.erro)
  }
  let motivosFalha = motivosDeFalha()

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
    motivosFalha = motivosDeFalha()
    if (motivosFalha.length > 0) {
      // Motivo REAL de cada falha, DENTRO do registro: quem lê a variante
      // depois (ou o banco, que truncava o JSON) vê o porquê do 0/7 sem
      // depender do toast da rodada. Primeiros 3 motivos — o mesmo resumo
      // que o toast mostra, em campo de leitura fácil.
      historico.motivos_falha = motivosFalha
    }
    variante.set('drive_arquivos', historico)
    $app.save(variante)
  } catch (_) {}
  motivosFalha = motivosDeFalha()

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
