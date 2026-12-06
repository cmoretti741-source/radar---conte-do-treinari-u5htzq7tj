// Motor de um disparo: le fontes ativas, filtra por termos ativos, gera uma
// variante por canal ativo. NUNCA publica. Sempre registra o que fez.
//
// CALENDARIO MANDA (30/11): formato e pilar vem do calendario de publicacao.
// DIA COM MAIS DE UM POST: o agendador manda `posts_do_dia` com todas as linhas
// ativas; cada uma vira um conjunto de variantes, e a variante guarda de qual
// linha veio (`calendario`) e o `horario_previsto`.
//
// Direito autoral: o modelo recebe titulo e resumo, nunca o corpo da materia.
// Todo o codigo vive DENTRO do callback (o JSVM roda o handler em outro VM).
routerAdd('POST', '/backend/v1/disparar', (e) => {
  const cab = e.requestInfo().body || {}
  let chaveCron = ''
  try {
    chaveCron = String($secrets.get('CRON_KEY') || '')
  } catch (_) {
    chaveCron = ''
  }
  const recebida = String(cab.chave || e.request.header.get('X-Radar-Key') || '')
  // O MODO "sanear" não gera nada: recebe texto e devolve o texto limpo. Por
  // isso aceita TESTE_KEY, que é o jeito de eu conferir o saneador REAL sem
  // ter a CRON_KEY do agendador. Qualquer outro modo exige CRON_KEY.
  const ehSanear = String(cab.modo || '') === 'sanear'
  let chaveTeste = ''
  if (ehSanear) {
    try {
      chaveTeste = String($secrets.get('TESTE_KEY') || '')
    } catch (_) {
      chaveTeste = ''
    }
  }
  const autorizado =
    (chaveCron !== '' && recebida === chaveCron) ||
    (ehSanear && chaveTeste !== '' && recebida === chaveTeste)
  if (!autorizado) {
    return e.unauthorizedError('Chave invalida.')
  }

  // ---------------------------------------------------------------------
  // MODO "sanear" — o motor expõe o PRÓPRIO saneador para conferência.
  //
  // MOTIVO (02/12): o saneador existia em dois lugares — aqui e na rota
  // /teste/sanear. São arquivos de hook diferentes, e o Skip não deixa um
  // importar o outro (`require('./local')` não funciona). Resultado: eu
  // corrigia o motor, testava pela rota, e a rota mostrava a versão velha —
  // o teste mentia e eu quase relatei "corrigido" sobre código não corrigido.
  //
  // Agora existe UMA implementação só: a daqui. O /teste/sanear só chama este
  // modo e devolve a resposta. Não há como as duas divergirem.
  //
  // Este modo NÃO gera card, NÃO chama IA e NÃO grava nada: recebe texto e
  // devolve o texto limpo. Por isso aceita TESTE_KEY — o risco de abrir essa
  // chave aqui é nulo comparado a liberá-la para gerar conteúdo.
  // ---------------------------------------------------------------------
  if (String(cab.modo || '') === 'sanear') {
    let chaveT = ''
    try {
      chaveT = String($secrets.get('TESTE_KEY') || '')
    } catch (_) {
      chaveT = ''
    }
    if (chaveT === '' || recebida !== chaveT) {
      return e.unauthorizedError('Chave invalida.')
    }
    // As funções limparTextoMotor/sanearMotor estão declaradas mais abaixo,
    // dentro deste mesmo handler — por isso o modo precisa vir DEPOIS delas.
    // Aqui só sinalizamos; a execução acontece no bloco marcado adiante.
    cab.__modoSanear = true
  }

  let clienteId = String(cab.cliente || '')
  if (clienteId === '') {
    try {
      clienteId = $app.findFirstRecordByFilter('clientes', "tipo = 'proprio'").id
    } catch (_) {
      return e.json(200, { ok: false, motivo: 'sem_cliente', mensagem: 'Nenhum cliente proprio.' })
    }
  }

  const agora = new Date().toISOString()

  function semAcento(s) {
    const mapa = {
      á: 'a',
      à: 'a',
      ã: 'a',
      â: 'a',
      ä: 'a',
      é: 'e',
      è: 'e',
      ê: 'e',
      ë: 'e',
      í: 'i',
      ì: 'i',
      î: 'i',
      ï: 'i',
      ó: 'o',
      ò: 'o',
      õ: 'o',
      ô: 'o',
      ö: 'o',
      ú: 'u',
      ù: 'u',
      û: 'u',
      ü: 'u',
      ç: 'c',
      ñ: 'n',
    }
    let saida = ''
    const baixo = String(s).toLowerCase()
    for (let i = 0; i < baixo.length; i++) {
      const c = baixo.charAt(i)
      saida += mapa[c] !== undefined ? mapa[c] : c
    }
    return saida
  }
  function chave(s) {
    return semAcento(String(s || '')).replace(/[^a-z0-9]/g, '')
  }
  function esc(s) {
    return String(s || '').replace(/'/g, "\\'")
  }

  // ---------------------------------------------------------------- fontes
  const fontes = $app.findRecordsByFilter(
    'fontes',
    "cliente = '" + clienteId + "' && ativo = true",
    '',
    0,
    0,
  )
  const termos = $app.findRecordsByFilter(
    'termos',
    "cliente = '" + clienteId + "' && ativo = true",
    '',
    0,
    0,
  )
  const canais = $app.findRecordsByFilter(
    'canais',
    "cliente = '" + clienteId + "' && ativo = true",
    '',
    0,
    0,
  )

  if (fontes.length === 0) {
    return e.json(200, { ok: false, motivo: 'sem_fonte', mensagem: 'Nenhuma fonte ativa.' })
  }
  if (termos.length === 0) {
    return e.json(200, { ok: false, motivo: 'sem_termo', mensagem: 'Nenhum termo ativo.' })
  }
  if (canais.length === 0) {
    return e.json(200, { ok: false, motivo: 'sem_canal', mensagem: 'Nenhum canal ativo.' })
  }

  // ---------------------------------------------------------------------
  // A GRADE REDE × TIPO MANDA ANTES DE GERAR (regra do Carlos, 01/12).
  //
  // Antes daqui o motor gerava para TODO canal ativo, escolhendo o formato por
  // uma tabela fixa no código (instagram=carrossel, linkedin=artigo...). A
  // grade que o Carlos edita em Configuração > Canais não era consultada —
  // ele desmarcava um tipo e o motor gerava do mesmo jeito.
  //
  // Agora: cada canal só entra se o tipo que ele receberia estiver ligado
  // naquele par (rede, tipo) em `rede_tipos`. Não é validação depois: é o
  // filtro que decide quais cards existem.
  // ---------------------------------------------------------------------
  const tiposAtivos = $app.findRecordsByFilter('tipos_criativo', 'ativo = true', '', 0, 0)
  const vinculosAtivos = $app.findRecordsByFilter(
    'rede_tipos',
    "ativo = true && cliente = '" + clienteId + "'",
    '',
    0,
    0,
  )

  function chaveSimples(s) {
    return semAcento(String(s || ''))
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
  }

  // Conjunto "rede|tipoid" ligado na grade.
  const paresLigados = {}
  for (let v = 0; v < vinculosAtivos.length; v++) {
    paresLigados[
      chaveSimples(vinculosAtivos[v].getString('tipo_rede')) +
        '|' +
        String(vinculosAtivos[v].getString('tipo_criativo'))
    ] = true
  }

  /** O tipo (registro) correspondente ao nome de formato usado na tabela fixa. */
  function tipoDoNome(nome) {
    const alvo = chaveSimples(nome)
    if (alvo === '') return null
    const alvos = alvo === 'reel' ? ['reel', 'reels'] : [alvo]
    for (let i = 0; i < tiposAtivos.length; i++) {
      const n = chaveSimples(tiposAtivos[i].getString('nome'))
      for (let j = 0; j < alvos.length; j++) {
        const c = alvos[j]
        if (n === c || n.indexOf(c) === 0 || c.indexOf(n) === 0) return tiposAtivos[i]
      }
    }
    return null
  }

  /**
   * Primeiro tipo LIGADO para esta rede, tentando o preferido e depois os
   * demais. Devolve null quando a rede não aceita nenhum tipo — aí o canal sai
   * do disparo em vez de nascer um card que a grade proíbe.
   */
  function tipoPermitidoNaRede(rede, preferido) {
    const rk = chaveSimples(rede)
    const tentar = function (nome) {
      const t = tipoDoNome(nome)
      if (t && paresLigados[rk + '|' + String(t.id)]) return t
      return null
    }
    const primeira = tentar(preferido)
    if (primeira) return primeira
    // Preferido recusado: usa qualquer tipo ligado nessa rede, em ordem estável.
    for (let i = 0; i < tiposAtivos.length; i++) {
      if (paresLigados[rk + '|' + String(tiposAtivos[i].id)]) return tiposAtivos[i]
    }
    return null
  }

  // ---------------------------------------------------------------------
  // REGRAS DE TEXTO DA TELA (pedido do Carlos, 01/12)
  //
  // Ele quer treinar a IA sem me chamar: cadastra palavra, frase ou situação
  // em Configuração > Regras de texto e a próxima rodada já obedece.
  //
  // Aqui elas são lidas UMA vez por rodada. As de palavra/frase são aplicadas
  // no texto final; as de situação entram no prompt.
  //
  // Leitura tolerante: se a coleção não existir (ambiente antigo) ou a consulta
  // falhar, a rodada segue com zero regras — treinar a IA não pode derrubar a
  // geração.
  // ---------------------------------------------------------------------
  let regrasTexto = []
  try {
    regrasTexto = $app.findRecordsByFilter(
      'regras_texto',
      "cliente = '" + clienteId + "' && ativo = true",
      'ordem',
      0,
      0,
    )
  } catch (_) {
    regrasTexto = []
  }

  // Separa por natureza: o que se aplica no texto e o que se manda no prompt.
  function regrasParaTipo(tipoNome) {
    const alvoTipo = semAcento(String(tipoNome || '')).toLowerCase()
    const doTexto = []
    const doPrompt = []
    for (let i = 0; i < regrasTexto.length; i++) {
      const r = regrasTexto[i]
      const escopo = String(r.getString('tipos') || '').trim()
      if (escopo !== '') {
        // "carrossel, Reels" — casa por nome normalizado, aceitando prefixo
        // ("Reels" acha "reels"; "filme" acha "filme 3s + carrossel").
        const partes = escopo.split(',')
        let serve = false
        for (let p = 0; p < partes.length; p++) {
          const alvo = semAcento(partes[p].trim())
            .toLowerCase()
            .replace(/[^a-z0-9]/g, '')
          if (alvo === '') continue
          const chaveT = alvoTipo.replace(/[^a-z0-9]/g, '')
          if (chaveT.indexOf(alvo) >= 0) serve = true
        }
        if (!serve) continue
      }
      const alvo = String(r.getString('alvo') || '')
      if (alvo === 'situacao') {
        doPrompt.push({
          tipo: String(r.getString('tipo') || ''),
          termo: r.getString('termo'),
          instrucao: r.getString('instrucao'),
          contexto: r.getString('contexto'),
        })
      } else {
        const termo = String(r.getString('termo') || '').trim()
        if (termo === '') continue
        doTexto.push({
          tipo: String(r.getString('tipo') || ''),
          termo: termo,
          oQueFazer: String(r.getString('o_que_fazer') || 'remover'),
          substituirPor: String(r.getString('substituir_por') || ''),
        })
      }
    }
    return { doTexto: doTexto, doPrompt: doPrompt }
  }

  // Aplica as regras no texto gerado. É a segunda camada: o prompt pede, aqui
  // é garantido. Evita que uma palavra nova do Carlos dependa da IA obedecer.
  // `prosa` (artigo, v0.0.319): a remoção de frase e a limpeza final não
  // podem consumir a quebra que separa parágrafos — sem isso o artigo sai
  // como um bloco único. Nos demais formatos o comportamento é o de sempre.
  function aplicarRegrasTexto(t, tipoNome, prosa) {
    let s = String(t || '')
    const lista = regrasParaTipo(tipoNome).doTexto
    for (let i = 0; i < lista.length; i++) {
      const r = lista[i]
      const alvo = r.termo
      const solto = alvo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      // Palavra: fronteira de palavra (não come pedaço de outra). Frase: busca
      // literal, com espaço tolerante.
      const expr =
        alvo.indexOf(' ') >= 0
          ? new RegExp(solto.replace(/\\?\s+/g, '\\s+'), 'gi')
          : new RegExp('\\b' + solto + '\\b', 'gi')
      if (r.tipo === 'permitida') {
        // "Permitida" não reescreve nada: quem proíbe é a IA. Aqui só não
        // atrapalha.
        continue
      }
      if (r.oQueFazer === 'trocar') {
        s = s.replace(expr, r.substituirPor)
      } else if (r.oQueFazer === 'remover') {
        // Remove a FRASE que contém o termo, não só a palavra: apagar só a
        // palavra deixaria "O é medido" sem sentido.
        const frases = s.split(prosa ? /(?<=[.!?])[ \t]+/ : /(?<=[.!?])\s+/)
        const ficam = []
        for (let f = 0; f < frases.length; f++) {
          expr.lastIndex = 0
          if (expr.test(frases[f])) continue
          ficam.push(frases[f])
        }
        // Em prosa a quebra de parágrafo é o separador: devolve as fatias
        // pelo mesmo separador que as dividiu, não por espaço.
        s = prosa ? ficam.join('\n') : ficam.join(' ')
      }
      // "avisar": nada no texto; já foi no prompt.
    }
    return s
      .replace(prosa ? /[ \t]{2,}/g : /\s{2,}/g, ' ')
      .replace(/[ \t]+([.,;])/g, '$1')
      .replace(/[ \t]*\n[ \t]*/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  }

  // Monta o bloco das regras de SITUAÇÃO para o prompt da IA.
  // Curto de propósito: prompt longo dilui, e ele já carrega a skill inteira.
  function regrasDoPrompt(tipoNome) {
    const lista = regrasParaTipo(tipoNome).doPrompt
    if (lista.length === 0) return ''
    let bloco = '\nREGRAS DO CARLOS (obrigatorias):'
    for (let i = 0; i < lista.length; i++) {
      const r = lista[i]
      const marca = r.tipo === 'permitida' ? '[USE]' : '[PROIBIDO]'
      bloco += '\n' + marca + ' ' + String(r.instrucao || r.termo)
      if (String(r.contexto || '') !== '') bloco += ' (' + r.contexto + ')'
    }
    return bloco
  }

  // ---------------------------------------------------------------- marca
  let marca = null
  try {
    const marcasReg = $app.findRecordsByFilter('marcas', "cliente = '" + clienteId + "'", '', 1, 0)
    if (marcasReg.length > 0) marca = marcasReg[0]
  } catch (_) {
    marca = null
  }

  let regras = ''
  try {
    const regrasRec = $app.findRecordsByFilter('regras_engajamento', '', '', 1, 0)
    if (regrasRec.length > 0) regras = String(regrasRec[0].get('conteudo') || '')
  } catch (_) {
    regras = ''
  }

  // ------------------------------------------------- tipos e skills
  const tiposCriativo = $app.findRecordsByFilter('tipos_criativo', 'ativo = true', '', 0, 0)
  function chaveTipo(s) {
    return semAcento(String(s || '')).replace(/[^a-z0-9]/g, '')
  }
  function acharTipo(formato) {
    const alvo = chaveTipo(formato)
    if (alvo === '') return null
    const alvos = alvo === 'reel' ? ['reel', 'reels'] : [alvo]
    for (let i = 0; i < tiposCriativo.length; i++) {
      const nome = chaveTipo(tiposCriativo[i].getString('nome'))
      for (let j = 0; j < alvos.length; j++) {
        const c = alvos[j]
        if (nome === c || nome.indexOf(c) === 0 || c.indexOf(nome) === 0) {
          return tiposCriativo[i]
        }
      }
    }
    return null
  }
  function tipoPorFormato(formato) {
    const t = acharTipo(formato)
    return t ? t.id : ''
  }
  function skillDoTipo(formato) {
    const t = acharTipo(formato)
    if (!t) return ''
    return String(t.getString('skill') || '')
  }

  // ---------------------------------------------------------------------
  // CASAMENTO DE TERMO — três defeitos antigos, medidos em 01/12:
  //
  // 1. TERMO COMPOSTO NUNCA CASCAVA. "Taxa de juros" exigia a frase exata; a
  //    notícia diz "a taxa de juros subiu" ou "juros". Resultado: 0 casou em
  //    316 itens. Agora cada palavra significativa do termo vale sozinha,
  //    mas só conta quando TODAS aparecem no mesmo item — Assim "Taxa de
  //    juros" casa com "juros" e "taxa" juntos, e não com "taxa" sozinho.
  //
  // 2. TERMO COM NÚMERO NUNCA CASCAVA. "Escala 5x2": o `\b` antes do 5 exige
  //    fronteira de palavra, e em "escala 5x2" o 5 vem depois de espaço — até
  //    aí ok — mas o `\b` depois de "5x2" funcionava e o antes de "5" não,
  //    porque `\b` entre espaço e dígito existe. O furo real é o `x` no meio:
  //    `\b5x2` não casa em "escala 5x2" quando a fonte escreve "5 x 2". Por
  //    isso o termo é normalizado tirando espaço e comparando por conteúdo.
  //
  // 3. Um termo curto como "IA" casava dentro de outra palavra.
  // ---------------------------------------------------------------------
  function casaTermo(raiz, alvo) {
    const r = String(raiz || '').trim()
    if (r === '') return false
    const a = String(alvo || '')

    // Palavra única: fronteira de palavra normal. Termo com menos de 3 letras
    // ("IA") exige espaço antes e depois para não casar dentro de outra.
    if (r.indexOf(' ') < 0) {
      const esc = r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      if (r.length <= 3) {
        return new RegExp('(^|\\s)' + esc + '(\\s|$)', 'i').test(a)
      }
      return new RegExp('\\b' + esc, 'i').test(a)
    }

    // Termo composto: todas as palavras significativas no mesmo item, em
    // qualquer ordem. Palavra de ligação (de, da, do, e, para) é ignorada.
    const ligacao = { de: 1, da: 1, do: 1, das: 1, dos: 1, e: 1, para: 1, com: 1, a: 1, o: 1 }
    const partes = r.split(/\s+/).filter(function (p) {
      return p.length >= 3 && !ligacao[p]
    })
    if (partes.length === 0) return false
    for (let i = 0; i < partes.length; i++) {
      const p = partes[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      if (!new RegExp('\\b' + p, 'i').test(a)) return false
    }
    return true
  }

  // =====================================================================
  // MODO "sanear" — a rota /teste/sanear chama este modo para conferir as
  // regras de texto SEM gerar card. (Correção de 01/12.)
  //
  // Este bloco estava DEPOIS da coleta: o motor lia as 7 fontes, não achava
  // notícia nova, respondia "Nenhuma noticia nova" e retornava — o modo
  // "sanear" nunca era alcançado. A rota de conferência ficava sempre
  // devolvendo a resposta da coleta, e eu concluía que o saneador estava
  // quebrado quando o que estava quebrado era o lugar do bloco.
  //
  // Agora ele é o PRIMEIRO caminho do handler: recebe texto, devolve o texto
  // limpo. Não coleta, não chama IA, não grava nada. Por isso pode aceitar
  // TESTE_KEY — o risco é nulo comparado a liberá-la para gerar conteúdo.
  //
  // As funções limparTextoMotor/sanearMotor estão declaradas mais abaixo,
  // dentro deste mesmo handler: o JSVM suspende a declaração até a chamada,
  // e a chamada acontece aqui, antes da declaração textual. Isso funciona
  // porque `function` é içada no escopo do handler.
  // =====================================================================
  if (cab.__modoSanear) {
    const bruto = String(cab.texto || '')
    const fonte = { titulo: String(cab.titulo || ''), resumo: String(cab.resumo || '') }
    const limpo = limparTextoMotor(bruto)
    // sanearMotor devolve TEXTO (string), não objeto. A primeira versão deste
    // bloco lia `s.texto` e devolvia null — mais uma vez a conferência mentiu
    // sobre o código. A lista de removidas mora na própria função.
    const depois = String(sanearMotor(limpo, fonte) || '')
    const conta = function (x) {
      return String(x || '')
        .split(/\s+/)
        .filter(function (p) {
          return p.length > 0
        }).length
    }
    return e.json(200, {
      ok: true,
      fonte_da_verdade: 'motor_disparar.js',
      antes_palavras: conta(bruto),
      depois_palavras: conta(depois),
      antes: bruto,
      depois: depois,
      removidas: sanearMotor.removidas || [],
    })
  }

  // ---------------------------------------------------------------- leitura
  const gravadas = []
  const funil = []
  const fontesComErro = []

  for (let f = 0; f < fontes.length; f++) {
    const fonte = fontes[f]
    let res
    try {
      res = $http.send({
        url: fonte.getString('url'),
        method: 'GET',
        timeout: 45,
        headers: { 'User-Agent': 'Radar/1.0 (+treinari)' },
      })
    } catch (err) {
      fonte.set('ultimo_status', 'erro')
      fonte.set('leituras_em_erro', fonte.getInt('leituras_em_erro') + 1)
      fonte.set('ultima_leitura', agora)
      try {
        $app.save(fonte)
      } catch (_) {}
      fontesComErro.push(fonte.getString('nome'))
      continue
    }

    if (res.statusCode !== 200) {
      fonte.set('ultimo_status', 'erro')
      fonte.set('leituras_em_erro', fonte.getInt('leituras_em_erro') + 1)
      fonte.set('ultima_leitura', agora)
      try {
        $app.save(fonte)
      } catch (_) {}
      fontesComErro.push(fonte.getString('nome'))
      continue
    }

    fonte.set('ultimo_status', 'ok')
    fonte.set('leituras_em_erro', 0)
    fonte.set('ultima_leitura', agora)
    try {
      $app.save(fonte)
    } catch (_) {}

    let xml = ''
    try {
      xml = String(new TextDecoder().decode(new Uint8Array(res.body)))
    } catch (_) {
      xml = ''
    }

    const itens = []
    const blocos = xml.split(/<item[\s>]/i)
    for (let b = 1; b < blocos.length; b++) {
      const bloco = blocos[b]
      function pega(tag) {
        const m = bloco.match(new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>', 'i'))
        if (!m) return ''
        return String(m[1])
          .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
          .replace(/<[^>]+>/g, '')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .replace(/&nbsp;/g, ' ')
          .trim()
      }
      const titulo = pega('title')
      const link = pega('link')
      if (titulo === '' || link === '') continue
      itens.push({
        titulo: titulo,
        link: link,
        data: pega('pubDate'),
        resumo: pega('description').substring(0, 900),
        fonte: fonte.getString('nome'),
      })
    }

    let casou = 0
    for (let i = 0; i < itens.length; i++) {
      const it = itens[i]
      const alvo = semAcento(it.titulo + ' ' + it.resumo)
      let bateu = false
      let termoUsado = ''
      // O ID do termo que casou: é ele que vai para a relação `termo`.
      let termoIdUsado = ''
      for (let t = 0; t < termos.length && !bateu; t++) {
        const termo = termos[t]
        const nome = String(termo.getString('nome') || '')
        const bases = [nome]
        try {
          const sin = JSON.parse(String(termo.get('sinonimos') || '[]'))
          if (sin && sin.length) {
            for (let s = 0; s < sin.length; s++) bases.push(String(sin[s]))
          }
        } catch (_) {}
        for (let s = 0; s < bases.length; s++) {
          const raiz = semAcento(bases[s])
          if (raiz.length < 3) continue
          if (casaTermo(raiz, alvo)) {
            bateu = true
            termoUsado = nome
            termoIdUsado = termo.id
            break
          }
        }
      }
      if (!bateu) continue

      let existe = []
      try {
        existe = $app.findRecordsByFilter(
          'noticias',
          "cliente = '" + clienteId + "' && url = '" + esc(it.link) + "'",
          '',
          1,
          0,
        )
      } catch (_) {
        existe = []
      }
      if (existe.length > 0) continue

      const rec = new Record($app.findCollectionByNameOrId('noticias'))
      rec.set('cliente', clienteId)
      rec.set('titulo', it.titulo.substring(0, 300))
      rec.set('fonte', it.fonte)
      rec.set('url', it.link)
      rec.set('resumo', it.resumo)
      // `termo` é RELAÇÃO, não texto. Aqui ia o NOME do termo e o PocketBase
      // gravava vazio em silêncio — as 61 notícias antigas estão todas sem
      // termo por isso. O id vem do laço acima, no mesmo passo em que o nome
      // é escolhido.
      if (termoIdUsado !== '') rec.set('termo', termoIdUsado)
      rec.set('relevancia', 'media')
      rec.set('virou_conteudo', false)
      if (it.data) {
        const d = new Date(it.data)
        if (!isNaN(d.getTime())) rec.set('data_publicacao', d.toISOString())
      }
      try {
        $app.save(rec)
        gravadas.push({
          id: rec.id,
          titulo: it.titulo,
          resumo: it.resumo,
          fonte: it.fonte,
          url: it.link,
        })
        casou++
      } catch (_) {}
    }
    funil.push({ fonte: fonte.getString('nome'), itens: itens.length, casaram: casou })
  }

  if (gravadas.length === 0) {
    const disparo = new Record($app.findCollectionByNameOrId('disparos'))
    disparo.set('cliente', clienteId)
    disparo.set('quando', agora)
    disparo.set('noticias', 0)
    disparo.set('variantes', 0)
    disparo.set('origem', String(cab.origem || 'agendador'))
    disparo.set('observacao', 'Nenhuma noticia nova casou com os termos.')
    try {
      $app.save(disparo)
    } catch (_) {}
    return e.json(200, {
      ok: true,
      noticias: 0,
      variantes: 0,
      funil: funil,
      fontes_com_erro: fontesComErro,
      mensagem: 'Nenhuma noticia nova.',
    })
  }

  // ------------------------------------------------------------- geracao
  let formatoDoDia = String(cab.formato_do_dia || '')
  let pilarDoDia = String(cab.pilar_do_dia || '')

  // Canal que a grade descarta não gasta chamada de IA: por isso a conta do
  // teto continua em cima de `canais`, e os pulados são contados à parte.
  const puladosGrade = []

  // Teto de chamadas de IA por rodada. Mantido em max(8, canais*3) por decisão
  // do Carlos (01/12: "não mantenha assim" = não mexer; ele está testando os
  // cards, e o teto é assunto de operação, não deste teste).
  const TETO_IA = Math.max(8, canais.length * 3)
  let chamadas = 0
  let geradas = 0
  const erros = []

  const PILAR_PARA_ANGULO = { prova: 'prova', objecao: 'objecao', autoridade: 'autoridade' }

  // DIAS COM MAIS DE UM POST (pedido do Carlos em 30/11). Cada linha ativa do
  // dia vira um conjunto de variantes com o seu formato e pilar.
  let postsDoDia = []
  try {
    if (cab.posts_do_dia && cab.posts_do_dia.length) {
      for (let i = 0; i < cab.posts_do_dia.length; i++) {
        const p = cab.posts_do_dia[i]
        if (!p) continue
        postsDoDia.push({
          calendario_id: String(p.calendario_id || ''),
          formato: String(p.formato || ''),
          pilar: String(p.pilar || ''),
          horario: String(p.horario || ''),
        })
      }
    }
  } catch (_) {
    postsDoDia = []
  }
  if (postsDoDia.length === 0) {
    postsDoDia.push({ calendario_id: '', formato: formatoDoDia, pilar: pilarDoDia, horario: '' })
  }

  // Tabela padrão por rede, sobrescrita pelo formato/pilar da linha.
  function regrasDoPost(post) {
    const tabela = {
      instagram: { angulo: 'opiniao', publico: 'dono_industria', formato: 'carrossel' },
      linkedin: { angulo: 'autoridade', publico: 'gestor_operacoes', formato: 'artigo' },
      facebook: { angulo: 'prova', publico: 'dono_industria', formato: 'estatico' },
      youtube: { angulo: 'opiniao', publico: 'dono_industria', formato: 'artigo' },
    }
    if (post && (post.formato !== '' || post.pilar !== '')) {
      const redes = Object.keys(tabela)
      for (let i = 0; i < redes.length; i++) {
        const r = tabela[redes[i]]
        if (post.formato !== '') r.formato = post.formato
        if (post.pilar !== '' && PILAR_PARA_ANGULO[post.pilar]) {
          r.angulo = PILAR_PARA_ANGULO[post.pilar]
        }
      }
    }
    return tabela
  }

  const objecaoPorAngulo = {
    objecao: 'reduzir custo e so cortar gente',
    autoridade: 'nao tenho tempo para medir, preciso decidir agora',
    prova: 'ja tentei reduzir custo e o ganho nao se sustentou',
    opiniao: 'o mercado esta ruim, nao e hora de mexer em nada',
  }
  const tagsPorRede = {
    instagram: '#custos #industria #lean #gestao',
    linkedin: '#custos #industria',
    facebook: '#industria #custos',
    youtube: '#industria',
  }

  // ---------------------------------------------------------------------
  // A CONTA É CANAL × CRIATIVO (regra do Carlos, 01/12).
  //
  // Eu tinha feito 1 card por canal: "o Instagram gera carrossel". Errado. Um
  // canal ligado que aceita 5 tipos gera os 5 — carrossel, estático, filme 3s
  // + carrossel, outdoor com voz e Reels. A regra, palavra dele:
  //   "número de canais ligados x número de criativos ligados por canal"
  // Ou seja: cada PAR (canal, tipo) ligado na grade é um card.
  //
  // Aqui os pares são resolvidos UMA vez por rodada, porque a grade não muda
  // no meio dela. Cada par carrega o canal, o tipo e o estilo de escrita.
  // ---------------------------------------------------------------------
  const paresDaRodada = []
  for (let c = 0; c < canais.length; c++) {
    const redeDoCanal = String(canais[c].getString('tipo_rede') || 'instagram').toLowerCase()
    const rk = chaveSimples(redeDoCanal)
    let ligados = 0
    for (let t = 0; t < tiposAtivos.length; t++) {
      if (!paresLigados[rk + '|' + String(tiposAtivos[t].id)]) continue
      ligados++
      paresDaRodada.push({
        canal: canais[c],
        rede: redeDoCanal,
        tipo: tiposAtivos[t],
        nomeTipo: String(tiposAtivos[t].getString('nome') || ''),
      })
    }
    if (ligados === 0) {
      puladosGrade.push({
        canal: canais[c].getString('nome'),
        rede: redeDoCanal,
        formato: '(todos)',
        motivo: 'rede sem tipo ligado na grade',
      })
    }
  }

  // ---------------------------------------------------------------------
  // O CAMPO `formato` É UM SELECT FECHADO (reel, carrossel, estatico, artigo,
  // filme, outdoor). Usar o NOME do tipo ("Reels", "filme 3s + carrossel",
  // "outdoor com voz") fazia o insert falhar com "Invalid value" — medido em
  // 01/12: 3 dos 5 cards nem chegaram a ser gravados.
  //
  // Quem identifica o criativo é `tipo_criativo` (relação). `formato` é só o
  // rótulo curto, então ele é DERIVADO do tipo, nunca o nome dele.
  // ---------------------------------------------------------------------
  function formatoDoTipo(tipo) {
    const n = chaveSimples(String(tipo.getString('nome') || ''))
    if (n.indexOf('reel') === 0) return 'reel'
    if (n.indexOf('estatico') === 0) return 'estatico'
    if (n.indexOf('artigo') === 0) return 'artigo'
    if (n.indexOf('filme') === 0) return 'filme'
    if (n.indexOf('outdoor') === 0) return 'outdoor'
    if (n.indexOf('carrossel') >= 0) return 'carrossel'
    return 'carrossel'
  }

  // =====================================================================
  // LIMPEZA E SANEADOR — portados da bancada para o MOTOR (pedido do Carlos,
  // 02/12). Até aqui eles viviam só no hook de teste, e por isso o texto que
  // saía na rodada real tinha emoji, numeração de lâmina e confissão
  // inventada — coisas que a bancada já corrigia.
  //
  // Todo auxiliar vive DENTRO do handler: o JSVM do Skip executa o callback
  // em outro pool e não enxerga função de topo.
  // =====================================================================

  // Tira marcação e rótulo de estrutura que a IA escreve para si mesma.
  // PROSA (artigo, v0.0.319): manter o limiar de PARÁGRAFO. No formato comum
  // as linhas vazias descem (lâmina é uma linha), no artigo a linha em branco
  // entre parágrafos é o produto — sem ela o texto vira um bloco único.
  function limparTextoMotor(t, prosa) {
    let s = String(t || '')

    // Cabeçalho markdown e negrito
    s = s.replace(/^\s{0,3}#{1,6}\s*/gm, '')
    s = s.replace(/\*\*/g, '')
    s = s.replace(/(^|\s)\*(\S)/g, '$1$2').replace(/(\S)\*(\s|$)/g, '$1$2')

    // Rótulo de bloco no começo da linha: "Capa:", "Slide 3:", "Lâmina 2:",
    // "1️⃣ Capa:", "Bloco 1 –". EM PASSES: um rótulo pode vir depois do outro.
    const ROTULO = /^\s*(?:[\u2460-\u2473]|\d{1,2}\s*[\u20e3\ufe0f]?)\s*[.)\-\u2013]?\s*/
    for (let p = 0; p < 4; p++) {
      const antes = s
      s = s.replace(
        new RegExp(
          ROTULO.source +
            '(?:' +
            '(?:slide|l[aâ]mina|bloco|pe[cç]a|tela|quadro|card|p[aá]gina)' +
            '\\s*\\d*\\s*[:\u2013\\-]?\\s*)',
          'gim',
        ),
        '',
      )
      // "Resultado:" e "O desafio:" escaparam em 01/12 — a lista não os tinha e
      // o artigo antes do rótulo ("O desafio:", "A solução:") também barrava.
      // Rótulo é marcação de estrutura da IA, nunca parte do texto.
      s = s.replace(
        /^\s*(?:o\s+|a\s+|os\s+|as\s+)?(?:capa|contexto|leitura|consequ[eê]ncia|virada|assinatura|cta|gancho|problema|fechamento|t[ií]tulo|subt[ií]tulo|fala|texto|corpo|prova|in[ií]cio|resultado|desafio|solu[cç][aã]o|impacto|dado|n[uú]mero|frase|legenda|narra[cç][aã]o|abertura|conclus[aã]o|resumo)\s*(?:\([^)]{1,12}\))?\s*[:\u2013\-]\s*/gim,
        '',
      )
      if (s === antes) break
    }

    // Emoji e símbolo: no feed é ruído de perfil amador.
    s = s.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{20E3}\u{2190}-\u{21FF}]/gu, '')

    // Número solto que sobrou do emoji ("3️⃣ 3 O aumento..."): o emoji já saiu,
    // mas o dígito ficou. Só no COMEÇO da linha, seguido de espaço + maiúscula,
    // para não comer número no meio de frase ("subiu 3 pontos" é dado).
    s = s.replace(/^\s*\d{1,2}\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/gm, '')

    // "1." SOZINHO NA LINHA (medido 01/12 num Reels: o texto começava com "1.").
    // É o resto da numeração de roteiro: o rótulo saiu, o número ficou na sua
    // própria linha. Aqui o número com pontuação e NADA mais na linha some.
    // Cuidado: só remove a linha quando ela é SÓ o número; "2.500 peças" não entra.
    s = s.replace(new RegExp('^[ \\t]*\\d{1,2}\\s*[.)]\\s*$', 'gm'), '')

    // "1. Reduza o custo" no COMEÇO da linha: numeração de roteiro com o texto
    // na mesma linha. Sai o número, fica a frase. Exige espaço depois do ponto
    // e maiúscula, para não comer "2.500 peças por turno".
    s = s.replace(new RegExp('^[ \\t]*\\d{1,2}[.)]\\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])', 'gm'), '')

    // PREFIXO DE BLOCO DA SKILL (v0.0.357): "B1 -", "B2 –", "B3:" no começo da
    // linha — a IA copia a numeração de bloco da skill para o texto (medido
    // 06/12: "B1 – DEVE MUDAR A DÍVIDA..."). Sai o prefixo, fica o conteúdo;
    // se a linha inteira for só o rótulo, ROTULO_ALTO abaixo a remove.
    s = s.replace(/^\s*B\d{1,2}\s*[:\u2013\-]\s*/gim, '')

    // RÓTULO NO MEIO DO TEXTO (medido 02/12): "Slide 2 – O erro que...",
    // "Gancho (0-3s): Se o motor...", "Problema (3-10s): ...". A limpeza acima
    // só olhava o COMEÇO DA LINHA, e o texto vem em bloco único — então o
    // rótulo que o Carlos não deve ver continuava lá. Aqui ele sai em qualquer
    // posição e a quebra vira ponto final.
    s = s.replace(
      /(?:^|[.!?]\s+|\n)\s*(?:slide|lamina|l[aâ]mina|bloco|tela|quadro|card|pe[cç]a)\s*\d*\s*[\u2013\-:]?\s*/gim,
      function (m0) {
        return /^\s*\n/.test(m0) || m0.indexOf('\n') >= 0 ? '\n' : '. '
      },
    )
    // "Gancho (0-3s):" — rótulo com faixa de tempo entre parênteses.
    s = s.replace(
      /\b(?:gancho|problema|virada|fechamento|contexto|leitura|consequ[eê]ncia|assinatura|cta|prova|in[ií]cio)\s*\([^)]{1,12}\)\s*[:\u2013\-]\s*/gi,
      '',
    )
    // "Erro #1:" e "Passo 2:" — numeração de roteiro.
    s = s.replace(/\b(?:erro|passo|dica|item)\s*#?\s*\d{1,2}\s*[:\u2013\-]\s*/gi, '')
    // Em PROSA, `\s{2,}` casaria `\n\n` e desmontaria o parágrafo: só espaço
    // e tab duplicados viram espaço. Nos demais formatos, como sempre.
    s = s.replace(prosa ? /[ \t]{2,}/g : /\s{2,}/g, ' ')
    s = s.replace(/\s+([.,;])/g, '$1')

    // Sobra de rótulo virou só pontuação
    s = s.replace(/^\s*[:\-\u2013,;.]+\s*/gm, '')

    // Linhas vazias: no formato comum somem (lâmina é uma linha); em PROSA a
    // linha em branco separa parágrafos e é preservada. Resíduo que é só
    // pontuação (:, -, –) continua saindo nos dois casos.
    // RÓTULO ESTRUTURAL EM CAIXA ALTA (v0.0.320 — o Carlos viu CONTEXTO,
    // CONSEQUENCIA, CAMINHO e FECHAMENTO escritos literalmente dentro do texto
    // do artigo). A skill do artigo descreve a estrutura por nome de bloco e a
    // IA copiava os cabeçalhos para a prosa. Em PROSA, linha que é SÓ rótulo em
    // caixa alta (1 a 3 palavras, ":"/"–" opcional) não é conteúdo: sai
    // inteira, e os parágrafos em volta permanecem.
    // v0.0.357 — VALE TAMBÉM FORA DA PROSA: os mesmos rótulos apareceram em
    // estático, carrossel e Reels ("LEITURA", "MECANISMO", "CONTRAPONTO" como
    // linha própria). Linha que é SÓ rótulo em caixa alta nunca é lâmina
    // publicável; a lâmina de verdade tem conteúdo no meio e continua, porque
    // aqui sai apenas a linha pura de rótulo. A preservação de \n\n segue
    // exclusiva do artigo (modo prosa).
    const ROTULO_ALTO = /^[A-ZÁÉÍÓÚÂÊÔÃÕÇÜ]{2,}(?:\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇÜ]{2,}){0,2}\s*[:\u2013\-]?\s*$/
    const linhas = s.split('\n')
    const saida = []
    let vazioSeguido = 0
    for (let i = 0; i < linhas.length; i++) {
      const l = linhas[i].replace(/[ \t]+/g, ' ').trim()
      if (ROTULO_ALTO.test(l)) {
        vazioSeguido = 0
        continue
      }
      if (l === '' || l === ':' || l === '-' || l === '\u2013') {
        if (prosa && l === '') {
          vazioSeguido++
          if (vazioSeguido === 1) saida.push('')
        }
        continue
      }
      vazioSeguido = 0
      saida.push(l)
    }
    return saida.join('\n').trim()
  }

  // SANEADOR — conserta em vez de recusar (lição de 30/11: rejeitar faz a IA
  // devolver a mesma invenção com outras palavras, ou encurtar o texto para
  // fugir do filtro).
  // A notícia vem por PARÂMETRO: o JSVM do Skip executa a função em outro
  // escopo e ela não enxerga o `const` do laço (ReferenceError medido em
  // 02/12 com noticiaAtual).
  function sanearMotor(t, fonte, prosa) {
    let s = String(t || '')
    const fonteAtual = fonte || { titulo: '', resumo: '' }
    // A lista é zerada a cada uso: sem isso ela acumula entre chamadas — o
    // saneador roda uma vez por card na mesma requisição e as removidas de um
    // apareciam no relatório do outro.
    sanearMotor.removidas = []

    // Vocabulário que o Carlos proibiu.
    // Troca com CONCORDÂNCIA: "na linha de produção" virava "na operações"
    // (errado). O artigo é capturado junto e reposto no singular.
    const trocas = [
      // PESSOAS: "demissão/corte de pessoal" vira "adequação do headcount ao
      // volume de trabalho" (regra do Carlos, 02/12). A skill já pede isso, mas
      // instrução em prosa vaza — em 02/12 o texto saiu com "cortar pessoal"
      // mesmo com a regra no ar. Aqui é código.
      // "demissão?" como pergunta retórica ("O caminho é demissão? Não.") vira
      // a própria resposta: dizer "a caminhada é demissão?" é falar em demissão.
      // A pergunta retórica inteira sai. Substituir por texto deixava resto sem
      // sujeito ("O caminho A resposta é adequar..."). Como a frase seguinte já
      // diz o certo ("É adequação do headcount..."), remover basta.
      [/[^.!?\n]*\bdemiss(ã|a)o\s*\?\s*n(ã|a)o\s*[.,!]?\s*/gi, ''],
      // SUBSTANTIVO x VERBO (corrigido 01/12).
      //
      // Dois defeitos medidos na rodada de 01/12:
      //
      // (a) A regra antiga escrevia /\bdemiss(õ|o)es?\b/ — isso casa
      //     "demissões", nunca "demissão". O singular, que é o caso comum,
      //     passava A SALVO do filtro. Corrigido: (ã|a)o para singular e
      //     (õ|o)es para plural.
      //
      // (b) Tudo virava "adequação do headcount", que é SUBSTANTIVO. Onde a
      //     palavra ocupava lugar de VERBO, saía "AJUSTAMOS A ADEQUAÇÃO DO
      //     HEADCOUNT" — frase sem sentido (foi o que saiu no Reels).
      //
      // A ordem importa: o verbo que vem ANTES decide. Não há lookbehind
      // (o goja não garante ES2018), então o verbo é escrito por extenso.
      [
        /\b(fazer|fez|faz|fazem|fazendo|realizar|realizou|realiza|realizando|fui|foi|é|era|eram|ser|pode|podem|podia|poderia|vai|vou|vamos|quer|queria|precisa|precisam|precisava|decidir|decidiu|decide|optar|optou|opta|escolher|escolheu|evitar|evitou|evita|propor|propôs|sugerir|sugeriu|defender|defendeu|aprovar|aprovou|anunciar|anunciou|planejar|planejou|cogitar|cogitou|considerar|considerou|pensar|pensou|falar|falou)\s+(?:em\s+)?(?:a\s+|o\s+|um\s+|uma\s+|as\s+|os\s+)?demiss(ã|a)o\b/gi,
        function (m0, verbo) {
          // "pensar em demissão" e "falar em demissão" pedem o infinitivo com "em".
          if (/^(pensar|pensou|falar|falou)$/i.test(verbo)) {
            return verbo + ' em adequar o headcount'
          }
          return verbo + ' adequar o headcount'
        },
      ],
      [
        /\b(fizeram|fazem|realizaram|decidiram|optaram|escolheram|cogitaram|consideraram|aprovaram|anunciaram|planejaram|defenderam|sugeriram)\s+(?:a\s+|o\s+|as\s+|os\s+)?demiss(õ|o)es\b/gi,
        '$1 adequar o headcount',
      ],
      // VERBO CONJUGADO + "demissão": a troca precisa manter o TEMPO VERBAL.
      // "ajustamos a demissão" → "adequamos o headcount" (não "adequar", que
      // vira infinitivo solto depois da vírgula). Cada forma é escrita por
      // extenso porque não há conjugador aqui.
      [
        /\b(ajustamos|fizemos|realizamos|aplicamos|promovemos|executamos|tomamos|adotamos|optamos\s+por|decidimos\s+por)\s+(?:a\s+|o\s+|uma\s+)?demiss(ã|a)o\b/gi,
        'adequamos o headcount',
      ],
      [
        /\b(ajustou|fez|realizou|aplicou|promoveu|executou|tomou|adotou|optou\s+por|decidiu\s+por)\s+(?:a\s+|o\s+|uma\s+)?demiss(ã|a)o\b/gi,
        'adequou o headcount',
      ],
      [
        /\b(ajustar|fazer|realizar|aplicar|promover|executar|tomar|adotar|optar\s+por|decidir\s+por)\s+(?:a\s+|o\s+|uma\s+)?demiss(ã|a)o\b/gi,
        'adequar o headcount',
      ],
      [
        /\b(ajusta|faz|realiza|aplica|promove|executa|toma|adota|opta\s+por|decide\s+por)\s+(?:a\s+|o\s+|uma\s+)?demiss(ã|a)o\b/gi,
        'adequa o headcount',
      ],
      // "sem demissão" precisa vir ANTES do caso genérico: o certo é o
      // resultado ("sem reduzir o headcount"), não "sem adequação".
      [/\bsem\s+demiss(ã|a)o\b/gi, 'sem reduzir o headcount'],
      [/\bsem\s+demiss(õ|o)es\b/gi, 'sem reduzir o headcount'],
      // Verbo de existência pede substantivo.
      [
        /(\b(?:houve|haverá|havera|havia|terá|tera|tinha|tem|têm)\s+(?:a\s+|o\s+|uma\s+)?)demiss(ã|a)o\b/gi,
        '$1adequa\u00e7\u00e3o do headcount',
      ],
      [
        /(\b(?:houve|haverá|havera|havia|terá|tera|tinha|tem|têm)\s+(?:a\s+|o\s+|as\s+|os\s+)?)demiss(õ|o)es\b/gi,
        '$1adequa\u00e7\u00f5es do headcount',
      ],
      // Resto: substantivo, com plural correto.
      [/\bdemiss(õ|o)es\b/gi, 'adequa\u00e7\u00f5es do headcount'],
      [/\bdemiss(ã|a)o\b/gi, 'adequa\u00e7\u00e3o do headcount'],
      // "demitir 40 pessoas" (medido 01/12): trocar só o verbo deixava o
      // número pendurado — "adequar o headcount 40 pessoas". A quantidade de
      // gente sai junto e a frase ganha o complemento certo.
      [
        /\bdemitir\s+(cerca\s+de\s+)?\d[\d.,]*\s*(mil\s+)?(pessoas|funcion[aá]rios|colaboradores|empregados|trabalhadores)?/gi,
        'adequar o headcount ao volume de trabalho',
      ],
      [
        /\bdemitiu\s+(cerca\s+de\s+)?\d[\d.,]*\s*(mil\s+)?(pessoas|funcion[aá]rios|colaboradores|empregados|trabalhadores)?/gi,
        'adequou o headcount ao volume de trabalho',
      ],
      [/\bdemitir\b/gi, 'adequar o headcount'],
      [/\bdemitiu\b/gi, 'adequou o headcount'],
      [/\bdesligamentos?\b/gi, 'adequa\u00e7\u00e3o do headcount'],
      [/\bcortes?\s+de\s+pessoal\b/gi, 'adequa\u00e7\u00e3o do headcount ao volume de trabalho'],
      [/\bcortar\s+pessoal\b/gi, 'adequar o headcount ao volume de trabalho'],
      [/\bcortando\s+pessoal\b/gi, 'adequando o headcount ao volume de trabalho'],
      [/\bcortes?\s+de\s+equipe\b/gi, 'adequa\u00e7\u00e3o do headcount ao volume de trabalho'],
      [/\bcortar\s+(a\s+)?equipe\b/gi, 'adequar o headcount ao volume de trabalho'],
      [/\bcortei\s+(a\s+)?equipe\b/gi, 'adequei o headcount ao volume de trabalho'],
      [/\bcortar\s+gente\b/gi, 'adequar o headcount ao volume de trabalho'],
      [/\bcortando\s+gente\b/gi, 'adequando o headcount ao volume de trabalho'],
      [
        /\bredu(ç|c)(ã|a)o\s+de\s+(pessoal|equipe|time|quadro)\b/gi,
        'adequa\u00e7\u00e3o do headcount ao volume de trabalho',
      ],
      [
        /\breduzir\s+(a\s+)?(folha|equipe|time|quadro)\b/gi,
        'adequar o headcount ao volume de trabalho',
      ],
      [
        /\benxug(ar|amento)\s+(de\s+)?(quadro|equipe|time|pessoal)\b/gi,
        'adequa\u00e7\u00e3o do headcount',
      ],
      [/\bsem\s+demitir\b/gi, 'sem reduzir o headcount'],
      [/\bsem\s+cortar\s+(gente|pessoal|equipe)\b/gi, 'sem reduzir o headcount'],
      [/\bmandar\s+gente\s+embora\b/gi, 'ajustar o headcount'],
      [/\b(no|na|nos|nas)\s+linhas?\s+de\s+produ[çc][ãa]o/gi, 'no Gemba'],
      [/\b(no|na|nos|nas)\s+linhas?\s+de\s+montagem/gi, 'no Gemba'],
      [/ch[ãa]o de f[áa]brica/gi, 'Gemba'],
      [/linhas? de montagem/gi, 'opera\u00e7\u00e3o'],
      [/linhas? de produ[çc][ãa]o/gi, 'opera\u00e7\u00e3o'],
      [/\bplantas?\b/gi, 'opera\u00e7\u00e3o'],
      [/para quem produz/gi, 'para quem opera'],
      [/donos? de ind[úu]stria/gi, 'donos de opera\u00e7\u00e3o'],
      [/na sua ind[úu]stria/gi, 'na sua opera\u00e7\u00e3o'],
    ]
    for (let i = 0; i < trocas.length; i++) s = s.replace(trocas[i][0], trocas[i][1])

    // MAIÚSCULA depois da troca: "cortar pessoal" no começo da frase virava
    // "adequar o headcount", com minúscula. Sobe a primeira letra de cada
    // frase e de cada linha.
    s = s.replace(/(^|[.!?]\s+|\n)(\s*)([a-zà-ÿ])/g, function (m0, p1, p2, p3) {
      return p1 + p2 + p3.toUpperCase()
    })

    // ================================================================
    // ASSUNTO PROIBIDO — "pessoas" não entra no texto (ordem do Carlos, 01/12)
    //
    // Erro que isto corrige: eu trocava "demissão" por "adequação do headcount
    // ao volume de trabalho". Isso ENSINOU a IA que falar de pessoas era
    // aceitável com outro nome, e ela passou a fabricar o assunto para usar a
    // expressão. Saiu "5 estratégias para reduzir custos sem reduzir o
    // headcount ao volume de trabalho" numa notícia que não falava de gente.
    // Palavra dele: "Não tem nem que tocar no assunto!"
    //
    // Regra: nada de pessoas aparece no texto final — nem demissão, nem
    // headcount, nem a negação. O que sobra vira custo/capacidade.
    //
    // Estas substituições rodam DEPOIS do laço `trocas`, em ordem: primeiro a
    // negação inteira (que precisa sumir com o complemento junto), depois as
    // construções com "volume", e só então o resto.
    // ================================================================

    // A NEGAÇÃO é o mesmo assunto. "sem reduzir o headcount ao volume de
    // trabalho" sai INTEIRA — deixar pedaço pendurado era o que produzia
    // frase sem sentido.
    s = s.replace(
      /\bsem\s+(?:precisar\s+)?(?:reduzir|demitir|cortar|enxugar|diminuir|mexer\s+no)\s+(?:o\s+|a\s+|os\s+|as\s+)?(?:headcount|quadro|equipe|time|pessoal|folha|gente|ningu[eé]m|funcion[aá]rios|colaboradores|trabalhadores)(?:\s+(?:ao|do|de)\s+[^.!?\n]{0,60})?/gi,
      '',
    )
    s = s.replace(/\bsem\s+adequa(ç|c)(ã|a)o\s+do\s+headcount\b/gi, '')
    s = s.replace(/\bsem\s+adequar\s+o\s+headcount\b/gi, '')

    // Construções com "volume de trabalho": custo não tem volume, então a
    // frase inteira vira CAPACIDADE. Vem antes da troca genérica de headcount.
    s = s.replace(
      /\b(adeque|adequar|adequa|adequei|adequou|ajuste|ajustar|ajusta|ajustou|dimensione|dimensionar|reduza|reduzir|reduziu)\s+(?:o\s+|a\s+|as\s+|os\s+)?headcount\s+ao\s+volume\s+(?:de\s+trabalho|real)\b/gi,
      'ajuste a capacidade ao volume real',
    )
    s = s.replace(
      /\b(adequa(ç|c)(ã|a)o|ajuste|redu(ç|c)(ã|a)o|diminui(ç|c)(ã|a)o)\s+do\s+headcount\s+ao\s+volume\s+(?:de\s+trabalho|real)\b/gi,
      'ajuste da capacidade ao volume real',
    )
    s = s.replace(
      /\b(adeque|adequar|ajuste|ajustar|dimensione|dimensionar|reduza|reduzir)\s+(?:o\s+|a\s+)?headcount\b/gi,
      'ajustar a capacidade operacional',
    )
    // A palavra não pode existir: sobra genérica vira capacidade.
    s = s.replace(/\bheadcount\b/gi, 'capacidade operacional')
    // Concordância quebrada pelas trocas.
    s = s.replace(
      /\b(?:n(ã|a)o\s+)?(?:adequa(ç|c)(õ|o)es|ajustes|redu(ç|c)(õ|o)es)\s+d[oa]s?\s+capacidade\s+operacional\b/gi,
      'não corte de custo',
    )
    // "sem ao volume de trabalho" — artigo órfão.
    s = s.replace(/(\\bsem)\s+(?:ao|do|da|de)\s+volume\b/gi, '$1 impacto no volume')

    // Repetição que a troca pode criar.
    s = s.replace(
      /\b(redu(ç|c)(ã|a)o\s+de\s+custo)\s+para\s+(?:reduzir|cortar)\s+(?:o\s+)?custo\b/gi,
      'redução de custo',
    )

    // RESÍDUO DA TROCA: "ajustamos a adequação do headcount" — verbo genérico
    // empilhado com o substantivo que a troca colocou no lugar de um verbo.
    // O texto original dizia "ajustamos a demissão"; a frase certa é
    // "adequamos o headcount". Aqui o verbo genérico cede lugar ao certo.
    s = s.replace(
      /\b(ajustar|ajustou|ajusta|ajustamos|fazer|fez|faz|fazemos|realizar|realizou|realiza|realizamos|aplicar|aplicou|aplica|aplicamos|promover|promoveu|promove|promovemos|executar|executou|executa|executamos)\s+(?:a\s+|o\s+|uma\s+|um\s+)?adequa(ç|c)(ã|a)o\s+do\s+headcount\b/gi,
      'adequar o headcount',
    )
    s = s.replace(
      /\b(ajustamos|fizemos|realizamos|aplicamos|promovemos|executamos)\s+(?:a\s+|o\s+|uma\s+|um\s+)?adequa(ç|c)(ã|a)o\s+do\s+headcount\b/gi,
      'adequamos o headcount',
    )
    s = s.replace(
      /\b(ajustou|fez|realizou|aplicou|promoveu|executou)\s+(?:a\s+|o\s+|uma\s+|um\s+)?adequa(ç|c)(ã|a)o\s+do\s+headcount\b/gi,
      'adequou o headcount',
    )

    // Numeração que sobrou no meio do parágrafo.
    s = s.replace(/([.!?])\s+\d{1,2}\.\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/g, '$1 ')

    // Gemba duplicado pela própria troca.
    s = s.replace(/\bgemba\b/gi, 'Gemba')
    s = s.replace(/Gemba\s*[\u2013\-—]\s*(o\s+)?Gemba/gi, 'Gemba')
    s = s.replace(/\bGemba\b[^.!?]{0,40}?\bGemba\b/gi, 'Gemba')

    // Frases a REMOVER: experiência pessoal inventada e "os outros não sabem".
    const proibidas = [
      /\b(eu )?(acompanhei|confesso|errei|aprendi|vivi|presenciei)\b/i,
      /\bconfiei\b|\bacreditei\b|\bimaginei\b|\bme fez\b|\bpensei que\b|\bpercebi\b|\bnotei que\b/i,
      /\btentei\b/i,
      // "cortei equipe/time/pessoal/gente" é confissão inventada em primeira
      // pessoa — o caso que escapou em 02/12. A ação também entra na regra de
      // pessoas, então a frase sai inteira.
      // NÃO INVENTAR AÇÃO DO AUTOR (regra do Carlos, 02/12): "uma vez eu fiz",
      // "um erro que cometi". A primeira pessoa só pode opinar, nunca relatar
      // experiência vivida. A frase inteira sai.
      /\buma vez\s+(eu\s+)?(fiz|tentei|errei|vi|percebi|aprendi)\b/i,
      /\b(um|o)\s+erro\s+que\s+(eu\s+)?cometi\b/i,
      /\b(eu\s+)?cometi\s+(um\s+|o\s+)?erro\b/i,
      /\bo\s+erro\s+foi\s+(meu|meu\s+erro)\b/i,
      /\bquando\s+eu\s+(fiz|tentei|errei|vi|percebi|mudei|cortei)\b/i,
      /\b(eu\s+)?j[aá]\s+(fiz|tentei|errei|vi|percebi|aprendi|mudei|cortei|reduzi|demiti)\b/i,
      /\bna minha (empresa|opera[cç][aã]o|f[aá]brica|equipe)\b[^.!?]{0,60}?\b(fiz|fizemos|tentei|tentamos|errei|erramos|reduzi|reduzimos)\b/i,
      /\bn[oó]s\s+(j[aá]\s+)?(fizemos|tentamos|erramos|reduzimos|demitimos|cortamos)\b/i,
      /\bcerta vez\b/i,
      /\b(eu\s+)?cortei\s+(a\s+|as\s+|o\s+|os\s+)?(equipes?|times?|pessoal|gente|quadro|folha)\b/i,
      /\b(eu\s+)?demiti\b/i,
      /\b(eu\s+)?reduzi\s+(a\s+)?(equipe|time|pessoal|quadro)\b/i,
      /\bpoucos (sabem|sabia|notou|percebeu)\b/i,
      /\bmuitos (ignoram|n[ãa]o sabem)\b/i,
      /\bningu[ée]m (viu|notou|percebeu)\b/i,
      /\bou[çc]o (a obje[çc][ãa]o|falar)\b/i,
      /\bobje[çc][ãa]o mais comum\b/i,
      /\btalvez porque\b/i,
      /\bpor tr[áa]s disso est[áa]\b/i,
    ]

    // Ano que não está na fonte é invenção: a frase inteira sai.
    const anosFonte = {}
    const fonteTxt = String(fonteAtual.titulo || '') + ' ' + String(fonteAtual.resumo || '')
    const achados = fonteTxt.match(/\b(?:19|20)\d{2}\b/g) || []
    for (let a = 0; a < achados.length; a++) anosFonte[achados[a]] = true

    // A QUEBRA DE LINHA MANDA (corrigido 01/12).
    //
    // A versão anterior fazia s.match(/[^.!?\n]+[.!?]+...|[^.!?\n]+$/) e
    // juntava tudo com '\n'. Dois defeitos:
    //
    // (a) O segundo ramo só casava no FIM da string. Toda linha sem ponto
    //     final — "Reduza o custo" antes de outra linha — não era capturada
    //     e SUMIA inteira. Texto de carrossel e de roteiro é justamente
    //     frase curta sem ponto: perdia-se a primeira lâmina.
    // (b) Juntar com '\n' depois de fatiar por frase transformava
    //     "2.500 peças" em "2.\n500 peças" e quebrava o parágrafo em pedaços.
    //
    // Agora a divisão preserva a linha: separa por quebra, fatia a frase
    // dentro dela, e devolve com o mesmo separador. Frase reprovada sai; as
    // outras ficam onde estavam.
    const blocosLinha = s.split(/(\n)/)
    const montado = []
    for (let b = 0; b < blocosLinha.length; b++) {
      const bloco = blocosLinha[b]
      if (bloco === '\n') {
        montado.push('\n')
        continue
      }
      if (bloco.trim() === '') continue
      const frases = bloco.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [bloco]
      const ficam = []
      for (let i = 0; i < frases.length; i++) {
        const f = frases[i].trim()
        if (f === '') continue
        let ruim = false
        for (let k = 0; k < proibidas.length; k++) {
          if (proibidas[k].test(f)) {
            ruim = true
            break
          }
        }
        if (!ruim) {
          const anos = f.match(/\b(?:19|20)\d{2}\b/g) || []
          for (let an = 0; an < anos.length; an++) {
            if (!anosFonte[anos[an]]) {
              ruim = true
              break
            }
          }
        }
        if (!ruim) ficam.push(f)
        else sanearMotor.removidas.push(f)
      }
      if (ficam.length > 0) montado.push(ficam.join(' '))
    }
    let resultado = montado.join('')
    // Milhar partido pela divisão de frase: "2.500 peças" virava "2. 500".
    // O ponto aqui NÃO termina frase — termina o milhar. Junta de volta.
    resultado = resultado.replace(/(\d)\.\s+(\d{3}\b)/g, '$1.$2')
    // Em PROSA (artigo), a colagem de frase removida não pode colapsar a
    // quebra que separa parágrafos: só espaço/tab duplicado vira espaço.
    resultado = prosa ? resultado.replace(/[ \t]{2,}/g, ' ') : resultado.replace(/[ \t]+/g, ' ')
    resultado = resultado.replace(/[ \t]*\n[ \t]*/g, '\n')
    resultado = resultado.replace(/\n{3,}/g, '\n\n')

    // ================================================================
    // PASSADA FINAL — REDE DE SEGURANÇA (01/12)
    //
    // As trocas acima têm ordem e se atropelam: uma regra antiga devolve
    // "headcount" depois de outra já ter limpado. Em vez de acertar a ordem
    // de 30 regras (frágil, e cada ajuste quebra o anterior), esta passada
    // olha o RESULTADO e garante a única coisa que importa: a palavra não
    // sai daqui.
    //
    // É deliberadamente burra e idempotente. Se tudo já estiver limpo, não
    // faz nada.
    // ================================================================
    // A negação inteira: "sem reduzir o headcount ao volume de trabalho".
    resultado = resultado.replace(
      /\bsem\s+(?:precisar\s+)?(?:reduzir|demitir|cortar|enxugar|diminuir|mexer\s+no)\s+(?:o\s+|a\s+|os\s+|as\s+)?(?:headcount|quadro|equipe|time|pessoal|folha|gente|ningu[eé]m|funcion[aá]rios|colaboradores|trabalhadores)(?:\s+(?:ao|do|de)\s+[^.!?\n]{0,60})?/gi,
      '',
    )
    // Construções com volume: viram capacidade antes de perder o sujeito.
    resultado = resultado.replace(
      /\b(adeque|adequar|adequa|adequei|adequou|adequamos|ajuste|ajustar|ajusta|ajustou|dimensione|dimensionar|reduza|reduzir|reduziu)\s+(?:o\s+|a\s+|as\s+|os\s+)?(?:headcount|custo\s+operacional|capacidade\s+operacional)\s+ao\s+volume\s+(?:de\s+trabalho|real)\b/gi,
      'ajustar a capacidade ao volume real',
    )
    resultado = resultado.replace(
      /\b(adequa(ç|c)(ã|a)o|redu(ç|c)(ã|a)o|diminui(ç|c)(ã|a)o|ajuste)\s+d[oa]\s+(?:headcount|capacidade\s+operacional)\s+ao\s+volume\s+(?:de\s+trabalho|real)\b/gi,
      'ajuste da capacidade ao volume real',
    )
    // "adequações da capacidade operacional" — concordância quebrada.
    resultado = resultado.replace(
      /\b(?:n(ã|a)o\s+)?(?:adequa(ç|c)(õ|o)es|ajustes|redu(ç|c)(õ|o)es)\s+d[oa]s?\s+(?:capacidade\s+operacional|headcount)\b/gi,
      'corte de custo',
    )
    // O substantivo e o verbo, um por um.
    resultado = resultado.replace(/\bheadcount\b/gi, 'custo operacional')
    resultado = resultado.replace(/\bdemiss(õ|o)es\b/gi, 'reduções de custo')
    resultado = resultado.replace(/\bdemiss(ã|a)o\b/gi, 'redução de custo')
    resultado = resultado.replace(/\bdesligamentos?\b/gi, 'redução de custo')
    resultado = resultado.replace(
      /\b(?:reduzir|reduziu|reduzindo|cortar|cortou|cortando|diminuir|diminuiu|enxugar|enxugou)\s+(?:o\s+|a\s+|os\s+|as\s+)?(?:pessoal|gente|equipe|time|quadro|folha\s+de\s+pagamento)\b/gi,
      'reduzir o custo operacional',
    )
    resultado = resultado.replace(
      /\b(?:o|a|os|as)\s+(?:quadro|folha\s+de\s+pagamento)\b/gi,
      'o custo fixo',
    )
    // Repetição e artigo órfão que as trocas deixam.
    resultado = resultado.replace(
      /\b(redu(ç|c)(ã|a)o\s+de\s+custo)\s+para\s+(?:reduzir|cortar)\s+(?:o\s+)?custo\b/gi,
      'redução de custo',
    )
    resultado = resultado.replace(/(\\bsem)\s+(?:ao|do|da|de)\s+volume\b/gi, '$1 impacto no volume')
    // CONCORDÂNCIA que as trocas quebram (medido 01/12 no motor real):
    // "adequação do capacidade operacional", "vai ajuste a capacidade".
    resultado = resultado.replace(/\bdo\s+capacidade\b/gi, 'da capacidade')
    resultado = resultado.replace(/\bno\s+capacidade\b/gi, 'na capacidade')
    resultado = resultado.replace(
      /\b(vai|vão|vamos|irá|irão)\s+(ajuste|redução|corte)\s+(d[ao]s?\s+)?(capacidade|custo)/gi,
      '$1 ajustar $3$4',
    )
    // "Reduzir custos ninguém é possível" — a negação saiu e deixou o sujeito.
    resultado = resultado.replace(/\bningu[eé]m\s+é\s+poss[íi]vel\b/gi, 'é possível')
    // EQUIPE/TIME isolado (medido 01/12: sobrou "equipe" duas vezes num filme).
    // TROCAR, não apagar: apagar deixava a frase sem sujeito ("ajustou o
    // turno." sozinho). "A equipe" vira "a operação", que é o sujeito certo.
    resultado = resultado.replace(/\bsua\s+(?:equipe|time)\b/gi, 'sua operação')
    resultado = resultado.replace(/\bnossa\s+(?:equipe|time)\b/gi, 'nossa operação')
    resultado = resultado.replace(/\bminha\s+(?:equipe|time)\b/gi, 'nossa operação')
    resultado = resultado.replace(/\b(?:a|as|o|os)\s+(?:equipe|time)s?\b/gi, 'a operação')
    resultado = resultado.replace(/\b(?:equipe|time)s?\b/gi, 'operação')
    // RISCO CORRIGIDO (v0.0.319): `\s{2,}` casa com `\n\n` e COLAPSAVA os
    // parágrafos que a instrução de prosa exige, virando o artigo num bloco
    // único. Em PROSA só espaço/tab duplicado vira espaço — a linha em branco
    // sobrevive. Nos demais formatos a linha continua descendo, como sempre.
    resultado = resultado.replace(prosa ? /[ \t]{2,}/g : /\s{2,}/g, ' ')
    resultado = resultado.replace(/[ \t]+([.,;])/g, '$1')
    resultado = resultado.replace(/[ \t]*\n[ \t]*/g, '\n')
    resultado = resultado.replace(/\n{3,}/g, '\n\n')

    // ================================================================
    // OFERTA INVENTADA (ordem do Carlos, 01/12)
    //
    // "A menos que eu peça, não colocar textos do tipo 'Comente EFICIÊNCIA e
    // receba grátis nosso guia prático de redução de custos'."
    //
    // A skill empurrava CTA em todo tipo, e a IA inventava oferta que ninguém
    // pediu — prometendo material que pode não existir. Aqui a frase é
    // REMOVIDA inteira, não reescrita: sobra nenhuma chamada.
    //
    // Remover a frase, e não a linha toda, porque a frase de oferta costuma
    // vir colada na conclusão ("...e pare de perder margem. Comente
    // EFICIÊNCIA e receba o guia"). O que interessa fica.
    // ================================================================
    const OFERTA = [
      // "Comente PALAVRA", "comente 'EFICIÊNCIA'", "escreva X nos comentários".
      /\b(?:comente|comenta|escreva|digite|responda|deixe)\s+(?:nos\s+)?(?:coment[aá]rios\s+)?["'“”«]?[A-ZÀ-Ú][A-ZÀ-Ú\s]{2,20}["'“”«]?\s+(?:e\s+|que\s+)?(?:receba|recebe|ganhe|ganha|leva|levar|te\s+envio|envio|mando)[^.!?\n]{0,120}[.!?]?/gi,
      // "Comente e receba o guia", sem palavra-chave.
      /\b(?:comente|comenta|escreva|digite)\s+(?:nos\s+)?coment[aá]rios?\s+(?:e\s+|que\s+)?(?:receba|recebe|ganhe|ganha|te\s+envio)[^.!?\n]{0,120}[.!?]?/gi,
      // Oferta de material propriamente dita, em qualquer posição.
      /\b(?:receba|recebes|ganhe|baixe|baixa|acesse|solicite|peça|peca|adquira)\s+(?:gr[áa]tis\s+|gratuitamente\s+|o\s+|a\s+|nosso\s+|nossa\s+|um\s+|uma\s+)?(?:guia|e-?book|ebook|planilha|checklist|lista|material|manual|apostila|diagn[óo]stico|mentoria|consultoria\s+gratuita|aula|curso)[^.!?\n]{0,100}[.!?]?/gi,
      // "guia prático/gratuito de X" como isca solta no fim da frase.
      /[,;]?\s*(?:baixe|acesse|solicite|pe[çc]a)?\s*(?:o\s+|nosso\s+)?guia\s+(?:pr[áa]tico\s+|completo\s+|gratuito\s+|gr[áa]tis\s+)?(?:de|para|sobre)\s+[^.!?\n]{0,80}[.!?]?/gi,
      // Chamada para conversar/WhatsApp/link na bio.
      /\b(?:chame|chama|fale|fala|converse|conversa|me\s+chame|me\s+chama)\s+(?:comigo\s+)?(?:no|pelo|via|por)\s+(?:whats\s?app|whats|direct|inbox|telefone)[^.!?\n]{0,80}[.!?]?/gi,
      /\b(?:clique|clica|toque|acesse)\s+(?:no\s+)?(?:link|aqui)\b[^.!?\n]{0,80}[.!?]?/gi,
      /\blink\s+na\s+bio\b[^.!?\n]{0,80}[.!?]?/gi,
      // "salve este post/carrossel", "compartilhe com outros donos".
      /\b(?:salve|salva|guarde|guarda)\s+(?:este|esse)\s+(?:post|carrossel|conte[úu]do|v[íi]deo)[^.!?\n]{0,100}[.!?]?/gi,
      /\b(?:compartilhe|compartilha|envie|envia)\s+(?:com|para)\s+(?:outros|quem|seu|sua|os|as)\s+[^.!?\n]{0,80}[.!?]?/gi,
    ]
    for (let o = 0; o < OFERTA.length; o++) resultado = resultado.replace(OFERTA[o], '')
    // Sobra de pontuação e espaço onde a frase saiu.
    resultado = resultado.replace(/[ \t]{2,}/g, ' ')
    resultado = resultado.replace(/[ \t]+([.,;:!?])/g, '$1')
    resultado = resultado.replace(/([.,;:])\s*([.,;:])/g, '$1')
    resultado = resultado.replace(/[ \t]+$/gm, '')
    resultado = resultado.replace(/\n{3,}/g, '\n\n')

    return resultado.trim()
  }

  const cardsPorNoticia = paresDaRodada.length
  if (cardsPorNoticia === 0) {
    const d0 = new Record($app.findCollectionByNameOrId('disparos'))
    d0.set('cliente', clienteId)
    d0.set('quando', agora)
    d0.set('noticias', gravadas.length)
    d0.set('variantes', 0)
    d0.set('origem', String(cab.origem || 'agendador'))
    d0.set(
      'observacao',
      'Grade Rede x Tipo nao autoriza nenhum par: nenhum card gerado. ' +
        puladosGrade.length +
        ' canal(is) sem tipo ligado.',
    )
    try {
      $app.save(d0)
    } catch (_) {}
    return e.json(200, {
      ok: true,
      noticias: gravadas.length,
      variantes: 0,
      motivo: 'grade_vazia',
      mensagem:
        'Nenhum par canal x criativo ligado na grade. Gere a grade em Configuracao > Canais.',
      pulados_pela_grade: puladosGrade,
      canais_ativos: canais.length,
    })
  }

  const noticiasQueCabem = Math.floor(TETO_IA / cardsPorNoticia)
  let noticiasDeFora = 0
  if (gravadas.length > noticiasQueCabem) {
    noticiasDeFora = gravadas.length - noticiasQueCabem
    erros.push(
      'Custo: cabem ' +
        noticiasQueCabem +
        ' noticia(s) inteira(s) por rodada (' +
        TETO_IA +
        ' chamadas / ' +
        cardsPorNoticia +
        ' cards por noticia). ' +
        noticiasDeFora +
        ' ficaram para a proxima — nenhuma saiu pela metade.',
    )
  }

  const disparo = new Record($app.findCollectionByNameOrId('disparos'))
  disparo.set('cliente', clienteId)
  disparo.set('quando', agora)
  disparo.set('noticias', gravadas.length)
  disparo.set('variantes', 0)
  disparo.set('origem', String(cab.origem || 'agendador'))
  try {
    $app.save(disparo)
  } catch (_) {}

  const doDia = gravadas.slice(0, noticiasQueCabem)

  // UM CONJUNTO POR POST DO DIA.
  for (let pi = 0; pi < postsDoDia.length; pi++) {
    const postAtual = postsDoDia[pi]
    const porRedeDoPost = regrasDoPost(postAtual)

    for (let i = 0; i < doDia.length; i++) {
      if (chamadas + cardsPorNoticia > TETO_IA) {
        erros.push(
          'Parei antes da noticia ' +
            (i + 1) +
            ' no post "' +
            (postAtual.formato || 'padrao') +
            '": passaria do teto de ' +
            TETO_IA +
            '.',
        )
        break
      }
      const noticia = doDia[i]
      // O saneador confere ano contra a fonte: precisa do título e do resumo
      // desta notícia, não da coleção inteira.
      const noticiaAtual = noticia
      const titulo = noticia.titulo
      const resumo = noticia.resumo
      const fonteNome = noticia.fonte

      // UM CARD POR PAR (canal, tipo) LIGADO NA GRADE.
      for (let pc = 0; pc < paresDaRodada.length; pc++) {
        if (chamadas >= TETO_IA) break
        const par = paresDaRodada[pc]
        const canal = par.canal
        const rede = par.rede
        const tipoDoCanal = par.tipo
        // FORMA RESOLVIDA UMA VEZ POR CARD (v0.0.316). formatoDoTipo era
        // chamado 3x espalhado; com o artigo entrando na conta do piso e do
        // prompt, ele virou variável única — se um dia o select mudar,
        // muda em UM lugar.
        const formaCard = formatoDoTipo(tipoDoCanal)
        // EXCECAO ARTIGO (reclamacao do Carlos, 04/12, v0.0.316): o card de
        // artigo saia com frases soltas entre aspas, estilo lamina de
        // carrossel, e com 20-30 palavras — o piso de carrossel/Reels
        // aplicado a um formato cujo produto e PROSA. O artigo e o unico
        // formato aqui cujo campo texto e o que vai ao ar (v0.0.314:
        // aprovacao sem briefing), entao ele recebe pedido proprio de
        // escrita e piso proprio. Nenhum outro formato muda de forma.
        const EH_ARTIGO = formaCard === 'artigo'
        const PISO_ARTIGO = 300
        // INSTRUCAO EXCLUSIVA DO ARTIGO (v0.0.317) — agora VALENDO no prompt e
        // no piso: em v0.0.316 as duas constantes acima foram declaradas mas
        // nunca usadas, e o artigo continuou saindo como antes. O mesmo bloco
        // existe identico em teste_um_por_tipo.js (o JSVM nao deixa um hook
        // importar outro): altere nos DOIS arquivos.
        const INSTRUCAO_ARTIGO =
          'ESTE FORMATO E UM ARTIGO — O PRODUTO E PROSA CORRIDA, NAO LAMINA.\n' +
          'Escreva o artigo FINAL, pronto para publicar no LinkedIn, em prosa corrida,\n' +
          'dividido em paragrafos de 2 a 4 frases, separados por linha em branco.\n' +
          'A estrutura da skill (nomes de bloco como CONTEXTO, CONSEQUENCIA, CAMINHO,\n' +
          'FECHAMENTO, LEITURA, MECANISMO, CONTRAPONTO) orienta APENAS o conteudo:\n' +
          'NUNCA escreva esses rotulos no texto. Nenhum titulo interno, nenhum\n' +
          'cabecalho de secao, nenhuma palavra solta em caixa alta no meio do artigo.\n' +
          'PROIBIDO: frases soltas entre aspas; estilo de lamina de carrossel; uma ideia\n' +
          'curta por linha; numeracao de lamina; bullets de uma frase. Cada paragrafo\n' +
          'desenvolve a ideia com contexto e consequencia, na voz de quem opera a\n' +
          'industria. Minimo 300 palavras. Sem titulo interno, sem marcacao markdown,\n' +
          'sem emoji: apenas os paragrafos do artigo.'
        const formatoEfetivo = par.nomeTipo
        const voz = canal.getString('voz')
        // Angulo e publico continuam vindo da linha do dia/rede: o TIPO muda
        // como o criativo e escrito e montado, nao o publico a que se fala.
        const estilo = porRedeDoPost[rede] || porRedeDoPost.instagram
        const escolha = { angulo: estilo.angulo, publico: estilo.publico }
        const objecao = objecaoPorAngulo[escolha.angulo] || ''

        const sistema =
          'Voce e redator de conteudo B2B sobre industria e custo operacional.\n' +
          'Marca: ' +
          (marca ? marca.getString('nome') : 'Treinari') +
          '\nTom: ' +
          (marca ? String(marca.getString('tom') || '') : '') +
          '\nRegras: ' +
          regras +
          '\nFormato pedido: ' +
          formatoEfetivo +
          '\n' +
          (skillDoTipo(formatoEfetivo)
            ? 'Skill do formato: ' + skillDoTipo(formatoEfetivo) + '\n'
            : '') +
          // REGRA NO PROMPT, ANTES DO JSON (correção do Carlos, 01/12).
          // A regra de pessoas estava só na skill e no saneador. No prompt do
          // modelo não havia nada — por isso ele escrevia "sem reduzir o
          // headcount" à vontade. Curta e imperativa porque prompt longo dilui.
          '\nNUNCA fale de pessoas, emprego, demissao, quadro, equipe, time ou ' +
          'headcount. Nem para negar ("sem reduzir o headcount" tambem e falar ' +
          'do assunto). Se a noticia nao trata disso, nao trate.' +
          // REGRA DE OFERTA (ordem do Carlos, 01/12). A skill empurrava CTA em
          // todo tipo, e a IA inventava oferta que ninguem pediu: "Comente
          // EFICIENCIA e receba gratis nosso guia". Isso promete material que
          // pode nao existir e gasta a atencao de quem le sem retorno.
          '\nNAO OFERECA NADA. Nada de "comente tal palavra", nada de guia, ' +
          'ebook, material gratis, diagnostico gratuito, planilha ou link na ' +
          'bio. Nada de convite para conversar ou chamar no WhatsApp. O texto ' +
          'entrega o conteudo e termina. Se a fonte nao traz uma oferta, nao ' +
          'invete uma.' +
          regrasDoPrompt(formatoEfetivo) +
          // SÓ O ARTIGO recebe o pedido de prosa corrida. Os outros formatos
          // (carrossel, estatico, reel, outdoor) sao laminas/frases curtas e
          // continuam EXATAMENTE como eram.
          (EH_ARTIGO ? '\n' + INSTRUCAO_ARTIGO : '') +
          // NOMES DE BLOCO NAO SAO TEXTO (medido 06/12 — o Carlos viu num
          // card de estatico "B1 – DEVE MUDAR A DÍVIDA..." e "B2 – O DADO: A
          // matéria não traz número específico", e num card de Reels
          // "Problema: ... Virada: ...". A IA copiava para o texto os rotulos
          // internos da skill, inclusive comentando sobre a materia-fonte).
          // VALE PARA TODO FORMATO NAO-PROSA: carrossel, estatico, reel,
          // outdoor e filme. O artigo tem a propria instrucao acima.
          (EH_ARTIGO
            ? ''
            : '\nOs nomes de bloco da skill (B1, B2, B3, CAPA, CONTEXTO, LEITURA,\n' +
              'CONSEQUENCIA, VIRADA, GANCHO, PROBLEMA, FECHAMENTO, ASSINATURA, CTA) sao\n' +
              'APENAS o guia do que cada lamina/fala deve dizer. NUNCA escreva esses\n' +
              'nomes no texto: nenhuma linha comecando com "B1 -", "B2:", "Problema:",\n' +
              '"Virada:", "O DADO:", "A LEITURA:" ou qualquer rotulo de bloco. E\n' +
              'PROIBIDO comentar sobre a materia-fonte dentro do texto ("A materia nao\n' +
              'traz numero" e meta-comentario: nao vai ao ar). Cada linha e o conteudo\n' +
              'final da lamina, pronto para publicar.') +
          '\nResponda SO com JSON: {"gancho":"...","texto":"...","hashtags":"..."}'
        const pedido =
          'NOTICIA\nTitulo: ' +
          titulo +
          '\nFonte: ' +
          fonteNome +
          '\nResumo: ' +
          resumo +
          '\n\nANGULO: ' +
          escolha.angulo +
          '\nOBJECAO A TRATAR: ' +
          objecao +
          '\nPUBLICO: ' +
          escolha.publico +
          '\nVOZ: ' +
          (voz === 'nos' ? 'nos (empresa)' : 'eu (pessoa)')

        let gancho = ''
        let texto = ''
        let hashtags = tagsPorRede[rede] || ''
        let ok = false

        // ATÉ 3 TENTATIVAS POR CARD. Quando o saneador derruba quase tudo, o
        // defeito é de invenção da IA, e pedir de novo com o aviso funciona
        // melhor que publicar o resto mutilado. O teto de IA continua valendo:
        // cada tentativa conta em `chamadas`.
        let aviso = ''
        for (let tent = 1; tent <= 3 && !ok; tent++) {
          if (chamadas >= TETO_IA) break
          const pedidoTentativa =
            aviso === ''
              ? pedido
              : pedido +
                '\n\nATENCAO: a tentativa anterior foi descartada porque ' +
                aviso +
                '. Escreva de novo SEM esse problema: nao invente experiencia pessoal, ' +
                'nao use emoji nem numeracao de lamina, nao fale de pessoas, emprego, ' +
                'demissao, quadro ou equipe (nem para negar: nao escreva "sem reduzir o ' +
                'headcount"), nao mencione "headcount", e trate o assunto sem citar data ' +
                'que nao esteja na noticia.' +
                (EH_ARTIGO
                  ? ' O texto do artigo e PROSA CORRIDA, em paragrafos, com no minimo ' +
                    PISO_ARTIGO +
                    ' palavras — nunca frases soltas entre aspas. Nao escreva rotulos ' +
                    'de estrutura (CONTEXTO, CONSEQUENCIA, CAMINHO, FECHAMENTO) nem ' +
                    'titulos em caixa alta: apenas prosa.'
                  : ' Nao escreva nomes de bloco da skill (B1, B2, B3, CAPA, PROBLEMA, ' +
                    'VIRADA, GANCHO, FECHAMENTO) no texto nem linhas comecando com ' +
                    '"B1 -", "Problema:", "Virada:", "O DADO:" — cada linha e o conteudo ' +
                    'final da lamina, pronto para publicar.')
          try {
            const ai = $ai.chat({
              messages: [
                { role: 'system', content: sistema },
                { role: 'user', content: pedidoTentativa },
              ],
              model: 'fast',
            })
            // $ai.chat devolve no formato OpenAI: o texto está em
            // choices[0].message.content, NÃO em .content. Ler .content dava
            // string vazia e o motor culpava a IA por "não devolver JSON" —
            // as 5 tentativas da rodada de 01/12 falharam exatamente aqui.
            let bruto = ''
            if (ai && ai.choices && ai.choices[0] && ai.choices[0].message) {
              bruto = String(ai.choices[0].message.content || '')
            } else if (ai && ai.content) {
              bruto = String(ai.content)
            }
            chamadas++
            const m = bruto.match(/\{[\s\S]*\}/)
            if (!m) {
              // Guarda o começo da resposta: sem isso o erro diz só "sem JSON" e
              // não dá para saber se a IA recusou, devolveu markdown ou vazio.
              erros.push(
                fonteNome +
                  ' / ' +
                  canal.getString('nome') +
                  ': sem JSON. Inicio da resposta: ' +
                  JSON.stringify(bruto.substring(0, 160)),
              )
            }
            if (m) {
              const j = JSON.parse(m[0])
              // ORDEM IMPORTA: limpa a marcação, SANEIA (remove invenção e
              // vocabulário proibido), e só então mede. Medir antes de sanear
              // aprova texto que o saneador esvazia.
              // ORDEM: limpa marcação -> saneia (invenção e vocabulário do
              // sistema) -> aplica as REGRAS DA TELA do Carlos. Por último,
              // porque é a palavra dele que manda: se ele proibiu "sinergia",
              // nada depois pode reintroduzir.
              // No artigo as três camadas rodam em MODO PROSA: preservam a
              // linha em branco entre parágrafos (v0.0.319).
              gancho = aplicarRegrasTexto(
                sanearMotor(
                  limparTextoMotor(String(j.gancho || ''), EH_ARTIGO),
                  noticiaAtual,
                  EH_ARTIGO,
                ),
                formatoEfetivo,
                EH_ARTIGO,
              )
                .split('\n')[0]
                .substring(0, 200)
              texto = aplicarRegrasTexto(
                sanearMotor(
                  limparTextoMotor(String(j.texto || ''), EH_ARTIGO),
                  noticiaAtual,
                  EH_ARTIGO,
                ),
                formatoEfetivo,
                EH_ARTIGO,
              )
              if (j.hashtags) hashtags = String(j.hashtags)

              // PISO POR TIPO. Estático é UMA frase curta — mas "uma frase" não
              // é "uma palavra": em 01/12 saiu `@IndustriaEficiente` como texto
              // inteiro. Piso de 4 palavras pega isso sem exigir parágrafo.
              const nPalavras = String(texto)
                .split(/\s+/)
                .filter(function (p) {
                  return p.length > 0
                }).length
              const piso = EH_ARTIGO
                ? PISO_ARTIGO
                : formatoDoTipo(tipoDoCanal) === 'estatico'
                  ? 4
                  : formatoDoTipo(tipoDoCanal) === 'outdoor'
                    ? 12
                    : 20
              if (nPalavras < piso) {
                // Texto que o saneador esvaziou perdeu quase tudo para invenção.
                // Antes isso virava card mutilado ("Agora foco em eficiência
                // energética." como outdoor inteiro). Agora a tentativa é
                // DESCARTADA e o laço pede de novo, dizendo o que houve — uma
                // segunda tentativa com o aviso costuma vir sem a invenção.
                aviso =
                  'sobrou ' +
                  nPalavras +
                  ' de ' +
                  piso +
                  ' palavras minimas apos remover invencao ou vocabulario proibido'
                gancho = ''
                texto = ''
                continue
              }
              ok = gancho !== '' && texto !== ''
              if (!ok) aviso = 'a resposta veio sem gancho ou sem texto'
            } else {
              aviso = 'a resposta nao tinha JSON'
            }
          } catch (err) {
            aviso = 'erro ao chamar a IA: ' + String(err).substring(0, 100)
            erros.push(
              fonteNome + ' / ' + canal.getString('nome') + ': ' + String(err).substring(0, 120),
            )
          }
        }

        if (!ok) {
          erros.push(
            fonteNome +
              ' / ' +
              canal.getString('nome') +
              ' (' +
              formatoEfetivo +
              '): 3 tentativas sem texto utilizavel (' +
              aviso +
              ')',
          )
          continue
        }

        const variante = new Record($app.findCollectionByNameOrId('variantes'))
        variante.set('noticia', noticia.id)
        variante.set('canal', canal.id)
        variante.set('voz', voz === 'nos' ? 'nos' : 'eu')
        variante.set('angulo', escolha.angulo)
        variante.set('publico', escolha.publico)
        variante.set('objecao', objecao)
        // PASSADA FINAL, imediatamente antes de gravar (01/12). O saneador já
        // roda na geração, mas medi que "Capa: ..." e "GANCHO: ..." ainda
        // chegaram ao card: o texto gravado não passava por limpeza de novo.
        // Aqui não há como escapar — o que vai para o banco é o que sai daqui.
        // PASSADA FINAL também em MODO PROSA quando o card é artigo: sem isso
        // esta última saneada colapsava `\n\n` e o parágrafo morria aqui
        // (v0.0.319).
        texto = aplicarRegrasTexto(
          sanearMotor(limparTextoMotor(String(texto || ''), EH_ARTIGO), noticiaAtual, EH_ARTIGO),
          formatoEfetivo,
          EH_ARTIGO,
        )
        gancho = aplicarRegrasTexto(
          sanearMotor(limparTextoMotor(String(gancho || ''), EH_ARTIGO), noticiaAtual, EH_ARTIGO),
          formatoEfetivo,
          EH_ARTIGO,
        )
          .split('\n')[0]
          .substring(0, 200)
        variante.set('gancho', gancho)
        variante.set('texto', texto)
        variante.set('hashtags', hashtags)
        variante.set('formato', formatoDoTipo(tipoDoCanal))
        variante.set('status', 'rascunho')
        variante.set('texto_gerado_original', texto)
        variante.set('disparo_id', disparo.id)
        // Tipo é o registro da grade: não se procura de novo por nome.
        variante.set('tipo_criativo', tipoDoCanal.id)
        // De qual linha do calendario veio, e o horario previsto.
        if (postAtual.calendario_id !== '') variante.set('calendario', postAtual.calendario_id)
        if (postAtual.horario !== '') variante.set('horario_previsto', postAtual.horario)

        try {
          $app.save(variante)
          geradas++
        } catch (err) {
          erros.push('salvar variante: ' + String(err).substring(0, 120))
        }
      }
    }
  }

  try {
    const noticiaRec = $app.findRecordById('noticias', doDia[0].id)
    noticiaRec.set('virou_conteudo', true)
    $app.save(noticiaRec)
  } catch (_) {}

  try {
    disparo.set('variantes', geradas)
    const nota = erros.length > 0 ? erros.join(' | ').substring(0, 900) : 'Sem erros.'
    disparo.set('observacao', nota)
    $app.save(disparo)
  } catch (_) {}

  return e.json(200, {
    ok: true,
    noticias: gravadas.length,
    variantes: geradas,
    chamadas_ia: chamadas,
    posts_do_dia: postsDoDia.length,
    formatos: postsDoDia.map(function (p) {
      return p.formato + '/' + p.pilar
    }),
    erros: erros,
    fontes_com_erro: fontesComErro,
    funil: funil,
    // O que a grade Rede × Tipo barrou. Sem isto, "não gerou" parece defeito.
    pulados_pela_grade: puladosGrade,
    canais_ativos: canais.length,
  })
})
