// DISPARO DE TESTE — gera UM criativo de cada tipo ativo, a partir da mesma
// notícia, sem gastar crédito de coleta e sem consumir o limite do dia.
//
// Existe porque o motor normal decide o formato pelo CANAL: Instagram sempre
// vira carrossel, LinkedIn sempre vira artigo. Reel e estático nunca saem de um
// disparo comum — então não havia como o Carlos testar esses dois tipos.
//
// Diferenças em relação ao motor real:
//  - uma chamada de IA por tipo, com o formato FIXO no tipo (não pelo canal)
//  - usa uma notícia JÁ existente (a mais recente), não coleta de novo
//  - não registra em "disparos" nem consome o limite diário
//  - marca cada variante com disparo_id = "teste-<timestamp>" para o Carlos
//    saber o que é teste e poder apagar de uma vez
//
// R-19 do sistema: gera rascunho, nunca publica.
routerAdd('POST', '/backend/v1/teste/um_por_tipo', (e) => {
  if (!(e.auth && e.auth.id)) return e.unauthorizedError('Precisa estar autenticado.')

  const cab = e.requestInfo().body || {}
  const clienteId = String(cab.cliente || '')
  if (!clienteId) return e.badRequestError('Informe o cliente.')

  let cliente
  try {
    cliente = $app.findRecordById('clientes', clienteId)
  } catch (_) {
    return e.notFoundError('Cliente nao encontrado.')
  }

  // Notícia mais recente: o teste é da MONTAGEM, não da coleta.
  let noticiaId = String(cab.noticia || '')
  let noticia = null
  if (noticiaId !== '') {
    try {
      noticia = $app.findRecordById('noticias', noticiaId)
    } catch (_) {
      noticia = null
    }
  }
  if (!noticia) {
    const ns = $app.findRecordsByFilter(
      'noticias',
      "cliente = '" + clienteId + "'",
      '-created',
      1,
      0,
    )
    if (ns.length === 0) {
      return e.badRequestError(
        'Nenhuma noticia cadastrada. Dispare uma coleta antes de testar a montagem.',
      )
    }
    noticia = ns[0]
  }

  // Tipos ativos, na ordem do cadastro. O teste e justamente para ver o que
  // ainda nao saiu: por isso inclui os tipos ainda nao disponiveis na versao
  // (filme, outdoor), que o motor normal nunca produz.
  const tipos = $app.findRecordsByFilter('tipos_criativo', 'ativo = true', 'nome', 0, 0)
  const alvos = []
  for (let i = 0; i < tipos.length; i++) {
    const papeis = String(tipos[i].getString('papeis') || '').trim()
    if (papeis === '') continue
    alvos.push(tipos[i])
  }
  if (alvos.length === 0) {
    return e.badRequestError('Nenhum tipo de criativo ativo com montagem definida.')
  }

  // Canal e marca para a voz: usa o canal ativo de cada tipo, e cai no primeiro.
  const canais = $app.findRecordsByFilter(
    'canais',
    "cliente = '" + clienteId + "' && ativo = true",
    'nome',
    0,
    0,
  )
  if (canais.length === 0) return e.badRequestError('Nenhum canal ativo.')

  // ---------------------------------------------------------------------
  // A GRADE REDE × TIPO MANDA AQUI TAMBÉM (falha apontada pelo Carlos, 01/12).
  //
  // Esta rota gerava tipo × conta sem consultar a grade, e criou um card de
  // ARTIGO no ce.moretti - Instagram — combinação que o Carlos desligou. Ele
  // viu na tela e cobrou: "a chave para Artigo de Instagram está desligada,
  // não podia ter gerado".
  //
  // Rota de teste não é licença para furar regra: se a grade proíbe, o card
  // não nasce. O teste existe para ver o que É PERMITIDO, não para contrariar
  // a configuração dele.
  // ---------------------------------------------------------------------
  const vinculosAtivos = $app.findRecordsByFilter(
    'rede_tipos',
    "ativo = true && cliente = '" + clienteId + "'",
    '',
    0,
    0,
  )

  // Qual canal representa cada tipo: o primeiro cujo formato casa com o tipo.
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
    let out = ''
    const baixo = String(s).toLowerCase()
    for (let i = 0; i < baixo.length; i++) {
      const c = baixo.charAt(i)
      out += mapa[c] !== undefined ? mapa[c] : c
    }
    return out
  }
  function chave(s) {
    return semAcento(String(s || '')).replace(/[^a-z0-9]/g, '')
  }

  const porRede = {
    instagram: { angulo: 'opiniao', publico: 'dono_industria' },
    linkedin: { angulo: 'autoridade', publico: 'gestor_operacoes' },
    facebook: { angulo: 'prova', publico: 'dono_industria' },
    youtube: { angulo: 'opiniao', publico: 'dono_industria' },
  }

  // ---------------------------------------------------------------------
  // ARTIGO NO CAMINHO DE TESTE (v0.0.317 — "não funcionou", 04/12).
  //
  // O rascunho que o Carlos viu com frases soltas entre aspas veio DAQUI: o
  // teste reaproveitava o texto de qualquer variante antiga (ultimo recurso:
  // a mais recente de qualquer formato), e uma lamina de carrossel acabava
  // gravada como texto de artigo. Até a v0.0.316 a correção existiu só no
  // motor_disparar.js — e lá mesmo ficou pela metade (constantes declaradas,
  // nunca aplicadas).
  //
  // O artigo é o unico formato cujo campo texto É o produto final (v0.0.314:
  // aprovacao sem briefing, sem instrucoes de criativo). Então no teste ele
  // nao pode nascer de texto reaproveitado: é gerado pela IA, com a MESMA
  // instrução de escrita e o MESMO piso do motor. Copiado identico de lá —
  // o JSVM nao deixa um hook importar outro (`require('./local')` não
  // funciona); altere nos DOIS arquivos.
  // ---------------------------------------------------------------------
  function INSTRUCAO_ARTIGO() {
    return (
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
    )
  }
  var PISO_ARTIGO = 300

  // Geração do texto do artigo no teste. Retorna null quando a IA nao
  // entrega nada utilizável — aí o teste nem cria o card (melhor nenhum
  // card do que um card com lamina).
  // REGRAS DE TEXTO (SOBERANAS sobre a skill — decisão do Carlos, v0.0.312).
  // Carregadas igual ao motor (motor_disparar.js, mesma coleção e campos):
  // cliente + ativo, ordenadas por `ordem`. As de situação vão ao prompt; as de
  // palavra/frase são aplicadas no texto DEPOIS da IA (a palavra do Carlos
  // manda mesmo se a IA desobedecer). Copiado identico de lá porque este hook
  // nao pode importar o motor — altere nos DOIS arquivos se mudar.
  var regrasTextoTeste = []
  try {
    regrasTextoTeste = $app.findRecordsByFilter(
      'regras_texto',
      "cliente = '" + clienteId + "' && ativo = true",
      'ordem',
      0,
      0,
    )
  } catch (_) {
    regrasTextoTeste = []
  }

  // A regra serve para este tipo? Escopo vazio serve para todo tipo; escopo com
  // nomes casa por prefixo normalizado, como no motor. Recebe a CHAVE do nome
  // do tipo (chave(nomeTipo)) — antes estava presa ao artigo; com a bancada
  // gerando texto de TODO formato quando não há rascunho da mesma notícia
  // (v0.0.321), as regras do Carlos valem para todos.
  function regraServeTipo(r, chaveTipo) {
    const escopo = String(r.getString('tipos') || '').trim()
    if (escopo === '') return true
    const partes = escopo.split(',')
    for (let p = 0; p < partes.length; p++) {
      const alvo = chave(partes[p].trim())
      if (alvo === '') continue
      if (chaveTipo.indexOf(alvo) >= 0 || alvo.indexOf(chaveTipo) >= 0) return true
    }
    return false
  }

  // Bloco de regras de SITUAÇÃO para o prompt — mesma forma do motor
  // (regrasDoPrompt): [USE]/[PROIBIDO] + instrução (ou termo) + contexto.
  function regrasDoPromptTipo(chaveTipo) {
    let bloco = ''
    for (let i = 0; i < regrasTextoTeste.length; i++) {
      const r = regrasTextoTeste[i]
      if (!regraServeTipo(r, chaveTipo)) continue
      if (String(r.getString('alvo') || '') !== 'situacao') continue
      const marca = String(r.getString('tipo') || '') === 'permitida' ? '[USE]' : '[PROIBIDO]'
      bloco += '\n' + marca + ' ' + String(r.getString('instrucao') || r.getString('termo') || '')
      const ctx = String(r.getString('contexto') || '')
      if (ctx !== '') bloco += ' (' + ctx + ')'
    }
    return bloco === '' ? '' : '\nREGRAS DO CARLOS (obrigatorias):' + bloco
  }

  // Aplica as regras de palavra/frase no texto gerado. Com `prosa` (artigo),
  // DIFERENÇA DELIBERADA do motor: NÃO colapsa quebra de linha (`\s{2,}` viraria
  // espaço e desmontaria os parágrafos do artigo). Nos demais formatos, igual
  // ao motor: colapsa.
  function aplicarRegrasTextoTipo(t, chaveTipo, prosa) {
    let s = String(t || '')
    for (let i = 0; i < regrasTextoTeste.length; i++) {
      const r = regrasTextoTeste[i]
      if (!regraServeTipo(r, chaveTipo)) continue
      if (String(r.getString('alvo') || '') === 'situacao') continue
      const termo = String(r.getString('termo') || '').trim()
      if (termo === '' || String(r.getString('tipo') || '') === 'permitida') continue
      const solto = termo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const expr =
        termo.indexOf(' ') >= 0
          ? new RegExp(solto.replace(/\s+/g, '\\s+'), 'gi')
          : new RegExp('\\b' + solto + '\\b', 'gi')
      if (String(r.getString('o_que_fazer') || 'remover') === 'trocar') {
        s = s.replace(expr, String(r.getString('substituir_por') || ''))
      } else {
        // "remover": sai a FRASE inteira que contém o termo, como no motor —
        // apagar só a palavra deixaria "O é medido" sem sentido.
        const frases = s.split(/(?<=[.!?])\s+/)
        const ficam = []
        for (let f = 0; f < frases.length; f++) {
          expr.lastIndex = 0
          if (expr.test(frases[f])) continue
          ficam.push(frases[f])
        }
        s = ficam.join(' ')
      }
    }
    if (!prosa) {
      return s
        .replace(/\s{2,}/g, ' ')
        .replace(/[ \t]+([.,;])/g, '$1')
        .trim()
    }
    return s
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/[ \t]+([.,;])/g, '$1')
      .replace(/[ \t]*\n[ \t]*/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  }

  // Limpador do caminho de teste (v0.0.358): antes era EXCLUSIVO do artigo —
  // os demais formatos iam direto para as regras de texto, sem limpeza alguma,
  // e foi por ai que o rótulo de bloco da skill chegou ao card de teste. Agora
  // roda para TODO formato, com a MESMA flag `prosa` do motor:
  //  - prosa (artigo): preserva PARAGRAFOS (linhas em branco permanecem), tira
  //    só marcacao markdown, numeracao/bullet de lamina, aspas que sobraram
  //    envolvendo uma linha inteira e rótulo estrutural em caixa alta — NAO
  //    junta linhas: quem manda na divisao em paragrafos e a instrucao de
  //    escrita + o piso de 300 palavras.
  //  - fora da prosa: mesmas remocoes, e as linhas descem quando ficam vazias
  //    (lamina e uma linha), exatamente como limparTextoMotor faz no motor.
  function limparProsa(t, prosa) {
    let s = String(t || '')
    s = s.replace(/^#{1,6}\s+/gm, '')
    s = s.replace(/\*\*([^*]+)\*\*/g, '$1')
    s = s.replace(/^\s*[-*]\s+/gm, '')
    s = s.replace(/^\s*\d+[.)]\s+/gm, '')
    s = s.replace(/^\s*["\u201c\u201d]\s*(.*?)\s*["\u201c\u201d]\s*\.?\s*$/gm, '$1')
    // PREFIXO DE BLOCO DA SKILL (v0.0.358 — espelho do motor): "B1 -", "B2 –",
    // "B3:" no começo da linha — a IA copia a numeração de bloco da skill para
    // o texto (medido 06/12: "B1 – DEVE MUDAR A DÍVIDA..."). Sai o prefixo, fica
    // o conteúdo; se a linha inteira for só o rótulo, ROTULO_ALTO abaixo a remove.
    s = s.replace(/^\s*B\d{1,2}\s*[:\u2013\-]\s*/gim, '')
    // RÓTULO ESTRUTURAL EM CAIXA ALTA (v0.0.320 — espelho do motor): linha que
    // é SÓ rótulo em caixa alta (CONTEXTO, CONSEQUENCIA, CAMINHO, FECHAMENTO,
    // até 3 palavras, ":"/"–" opcional) não é conteúdo: sai inteira, e a linha
    // em branco dos parágrafos em volta permanece.
    // v0.0.358 — VALE TAMBÉM FORA DA PROSA (espelho do motor): os mesmos
    // rótulos apareceram em estático, carrossel e Reels ("LEITURA", "MECANISMO",
    // "CONTRAPONTO" como linha própria). Linha que é SÓ rótulo em caixa alta
    // nunca é lâmina publicável; a lâmina de verdade tem conteúdo no meio e
    // continua, porque aqui sai apenas a linha pura de rótulo. A preservação de
    // \n\n segue exclusiva do artigo (modo prosa).
    const ROTULO_ALTO = /^[A-ZÁÉÍÓÚÂÊÔÃÕÇÜ]{2,}(?:\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇÜ]{2,}){0,2}\s*[:\u2013\-]?\s*$/
    const linhas = s.split('\n')
    const ficam = []
    let vazioSeguido = 0
    for (let i = 0; i < linhas.length; i++) {
      const l = linhas[i].replace(/[ \t]+/g, ' ').trim()
      if (ROTULO_ALTO.test(l)) {
        vazioSeguido = 0
        continue
      }
      if (l === '' || l === ':' || l === '-' || l === '\u2013') {
        // PROSA: uma linha em branco separa paragrafos e sobrevive (uma só —
        // em excesso colapsa). FORA DA PROSA: linha vazia some (lamina e uma
        // linha); resíduo que e so pontuacao sai nos dois casos.
        if (prosa && l === '') {
          vazioSeguido++
          if (vazioSeguido === 1) ficam.push('')
        }
        continue
      }
      vazioSeguido = 0
      ficam.push(l)
    }
    s = ficam.join('\n')
    s = s.replace(/[ \t]+/g, ' ')
    s = s.replace(/[ \t]*\n[ \t]*/g, '\n')
    s = s.replace(/\n{3,}/g, '\n\n')
    return s.trim()
  }

  // Geração de texto para QUALQUER formato no caminho de teste (v0.0.321).
  // Antes só o artigo gerava aqui; os demais reaproveitavam texto de variante
  // antiga DE OUTRA NOTÍCIA — e o card exibia uma notícia e falava de outra
  // (bug do Reel: cabeçalho escala 6x1, texto ajuste fiscal). Agora o
  // reaproveito é sempre da mesma notícia (textoDoTipo); sem ele, TODOS os
  // formatos geram agora pela IA, com a notícia que vai no card. O artigo
  // mantém exatamente o comportamento de v0.0.318-320.
  function gerarTextoTeste(noticia, voz, angulo, objecao, tipo, formatoVar) {
    const chaveTipo = chave(tipo.getString('nome'))
    const ehArtigo = formatoVar === 'artigo'
    const sistema =
      'Voce e redator de conteudo B2B sobre industria e custo operacional.\n' +
      'Formato pedido: ' +
      tipo.getString('nome') +
      '\n' +
      'Skill do formato: ' +
      String(tipo.getString('skill') || '') +
      regrasDoPromptTipo(chaveTipo) +
      '\n' +
      '\nNUNCA fale de pessoas, emprego, demissao, quadro, equipe, time ou ' +
      'headcount. Nem para negar ("sem reduzir o headcount" tambem e falar ' +
      'do assunto). Se a noticia nao trata disso, nao trate.' +
      '\nNAO OFERECA NADA. Nada de "comente tal palavra", nada de guia, ' +
      'ebook, material gratis, diagnostico gratuito, planilha ou link na ' +
      'bio. Nada de convite para conversar ou chamar no WhatsApp. O texto ' +
      'entrega o conteudo e termina. Se a fonte nao traz uma oferta, nao ' +
      'invete uma.' +
      // NOMES DE BLOCO NAO SAO TEXTO (v0.0.358 — espelho do motor, 06/12): a IA
      // copiava para o texto os rotulos internos da skill (num estatico, "B1 –
      // DEVE MUDAR A DÍVIDA..." e "B2 – O DADO: ..."; num Reels, "Problema:
      // ... Virada: ..."). SÓ O ARTIGO tem instrucao propria acima; os demais
      // formatos (carrossel, estatico, reel, outdoor e filme) recebem este bloco.
      (ehArtigo
        ? ''
        : '\nOs nomes de bloco da skill (B1, B2, B3, CAPA, CONTEXTO, LEITURA,\n' +
          'CONSEQUENCIA, VIRADA, GANCHO, PROBLEMA, FECHAMENTO, ASSINATURA, CTA) sao\n' +
          'APENAS o guia do que cada lamina/fala deve dizer. NUNCA escreva esses\n' +
          'nomes no texto: nenhuma linha comecando com "B1 -", "B2:", "Problema:",\n' +
          '"Virada:", "O DADO:", "A LEITURA:" ou qualquer rotulo de bloco. E\n' +
          'PROIBIDO comentar sobre a materia-fonte dentro do texto ("A materia nao\n' +
          'traz numero" e meta-comentario: nao vai ao ar). Cada linha e o conteudo\n' +
          'final da lamina, pronto para publicar.') +
      '\n' +
      (ehArtigo ? INSTRUCAO_ARTIGO() + '\n' : '') +
      '\nResponda SO com JSON: {"gancho":"...","texto":"...","hashtags":""}'
    const pedido =
      'NOTICIA\nTitulo: ' +
      noticia.getString('titulo') +
      '\nFonte: ' +
      noticia.getString('fonte') +
      '\nResumo: ' +
      String(noticia.getString('resumo') || '') +
      '\n\nANGULO: ' +
      angulo +
      '\nOBJECAO A TRATAR: ' +
      objecao +
      '\nPUBLICO: dono_industria' +
      '\nVOZ: ' +
      (voz === 'nos' ? 'nos (empresa)' : 'eu (pessoa)')
    let aviso = ''
    for (let tent = 1; tent <= 3; tent++) {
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
            (ehArtigo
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
        let bruto = ''
        if (ai && ai.choices && ai.choices[0] && ai.choices[0].message) {
          bruto = String(ai.choices[0].message.content || '')
        } else if (ai && ai.content) {
          bruto = String(ai.content)
        }
        const m = bruto.match(/\{[\s\S]*\}/)
        if (!m) {
          aviso = 'a resposta nao tinha JSON'
          continue
        }
        const j = JSON.parse(m[0])
        let gancho = String(j.gancho || '')
          .split('\n')[0]
          .substring(0, 200)
        // TODO FORMATO passa pelo limpador, não só o artigo (v0.0.358 — espelho
        // do motor, onde limparTextoMotor roda em gancho e texto de todo card):
        // as laminas de carrossel/estatico/Reels tambem vinham com rótulo de
        // bloco da skill e numeracao. Artigo roda em MODO PROSA (preserva \n\n
        // entre paragrafos); os demais, fora da prosa, como no motor.
        const texto = aplicarRegrasTextoTipo(
          limparProsa(String(j.texto || ''), ehArtigo),
          chaveTipo,
          ehArtigo,
        )
        const ganchoLimpo = aplicarRegrasTextoTipo(
          limparProsa(gancho, ehArtigo),
          chaveTipo,
          ehArtigo,
        )
          .split('\n')[0]
          .substring(0, 200)
        if (ganchoLimpo !== '') gancho = ganchoLimpo
        if (gancho === '' || texto === '') {
          aviso = 'a resposta veio sem gancho ou sem texto'
          continue
        }
        const nPalavras = texto.split(/\s+/).filter(function (p) {
          return p.length > 0
        }).length
        // Piso por formato, como no motor: estático é UMA frase (4), outdoor
        // uma fala curta (12), os demais 20; artigo 300 (prosa).
        const piso = ehArtigo
          ? PISO_ARTIGO
          : formatoVar === 'estatico'
            ? 4
            : formatoVar === 'outdoor'
              ? 12
              : 20
        if (nPalavras < piso) {
          aviso =
            'sobrou ' +
            nPalavras +
            ' de ' +
            piso +
            ' palavras minimas apos remover invencao ou vocabulario proibido'
          continue
        }
        return { gancho: gancho, texto: texto, voz: voz }
      } catch (err) {
        aviso = 'erro ao chamar a IA: ' + String(err).substring(0, 100)
      }
    }
    return null
  }

  // Rascunhos do tipo: reaproveita o texto de uma variante já existente DO
  // MESMO TIPO E DA MESMA NOTÍCIA quando houver. Custa zero e mantém a voz que
  // o Carlos aprovou.
  //
  // VAZAMENTO CORRIGIDO (v0.0.321 — bug do Reel, 04/12): antes este bloco
  // buscava variante por tipo, depois por formato, e por fim "a mais recente de
  // qualquer formato" — SEM filtrar pela notícia. O card era gravado com a
  // notícia mais recente (escala 6x1) e o texto falava de outra (ajuste
  // fiscal). Agora o reaproveito é sempre da mesma notícia; sem texto dela, o
  // formato é gerado agora pela IA (gerarTextoTeste).
  function textoDoTipo(tipoId, formatoChave) {
    // ATENCAO: "variantes" nao aceita sort por "created" (devolve 400
    // "invalid sort field"). Por isso aqui a ordenacao vai vazia e pegamos o
    // primeiro que aparecer — para teste basta um texto de origem.
    const doTipo = $app.findRecordsByFilter(
      'variantes',
      "tipo_criativo = '" + tipoId + "' && noticia = '" + noticia.id + "'",
      '',
      1,
      0,
    )
    if (doTipo.length > 0) {
      const t = String(doTipo[0].getString('texto') || '')
      if (t.length > 120) {
        return {
          gancho: doTipo[0].getString('gancho'),
          texto: t,
          voz: doTipo[0].getString('voz') || 'eu',
          origem: 'reaproveitado de variante do tipo (mesma notícia)',
        }
      }
    }
    // Sem variante do tipo NESTA notícia: usa a de mesmo formato NESTA notícia.
    const doFormato = $app.findRecordsByFilter(
      'variantes',
      "formato = '" + formatoChave + "' && noticia = '" + noticia.id + "'",
      '',
      1,
      0,
    )
    if (doFormato.length > 0) {
      const t = String(doFormato[0].getString('texto') || '')
      if (t.length > 120) {
        return {
          gancho: doFormato[0].getString('gancho'),
          texto: t,
          voz: doFormato[0].getString('voz') || 'eu',
          origem: 'reaproveitado de variante do mesmo formato (mesma notícia)',
        }
      }
    }
    // SEM fallback para variante de outra notícia — era isso que fazia o card
    // exibir uma notícia e o texto falar de outra. Quem cobre este caso agora é
    // a geração pela IA (gerarTextoTeste) com a notícia do próprio card.
    return null
  }

  // ---------------------------------------------------------------------
  // A CONTA MANDA. O teste e TIPO x CONTA, nao TIPO x 1.
  //
  // Antes este laco pegava um canal so por tipo, e o Carlos recebia 6 cards
  // quando esperava 12 (6 tipos x 2 contas). A conta e o que define a voz
  // ("eu" do ce.moretti x "nos" da Treinari): o mesmo tipo em contas diferentes
  // e um criativo diferente, e ele precisa ver os dois.
  //
  // Como a conta e identificada: pelo PREFIXO DO NOME antes de " - ".
  //
  // O campo perfil_ref NAO serve para isso: ele guarda o endereco do perfil
  // ("ce.moretti", "linkedin.com/in/cemoretti"), e dois canais da MESMA conta
  // tem valores diferentes ali. Usar perfil_ref como chave contou 3 contas em
  // vez de 2 e gerou 18 cards em vez de 12.
  // ---------------------------------------------------------------------
  function contaDe(canal) {
    const nome = String(canal.getString('nome') || '').trim()
    const corte = nome.indexOf(' - ')
    const bruto = corte > 0 ? nome.substring(0, corte).trim() : nome
    return bruto !== '' ? bruto : String(canal.getString('perfil_ref') || '').trim()
  }

  // var, nao const: o JSVM do Skip (goja) perde o escopo de const declarado
  // em certos pontos do handler — "contaPorConta is not defined" foi o erro
  // real na primeira tentativa, com o codigo identico.
  var contas = []
  var canalPorConta = {}
  for (let c = 0; c < canais.length; c++) {
    const conta = contaDe(canais[c])
    if (!canalPorConta[conta]) {
      contas.push(conta)
      canalPorConta[conta] = []
    }
    canalPorConta[conta].push(canais[c])
  }
  const marca = 'teste-' + new Date().getTime()
  const criados = []
  const erros = []

  const OBJ_POR_ANGULO = {
    objecao: 'reduzir custo e so cortar gente',
    autoridade: 'nao tenho tempo para medir, preciso decidir agora',
    prova: 'ja tentei reduzir custo e o ganho nao se sustentou',
    opiniao: 'o mercado esta ruim, nao e hora de mexer em nada',
  }

  for (let i = 0; i < alvos.length; i++) {
    const tipo = alvos[i]
    const nomeTipo = tipo.getString('nome')
    const formaChave = chave(nomeTipo)
    const saida = String(tipo.getString('saida') || '').trim() || '1080x1350'
    // Formato gravado na variante: precisa ser UM DOS VALORES do select.
    // "filme 3s + carrossel" e "outdoor com voz" nao casam por chave, entao
    // sao mapeados explicitamente.
    let formatoVar = 'carrossel'
    if (formaChave.indexOf('reel') === 0) formatoVar = 'reel'
    else if (formaChave.indexOf('estatico') === 0) formatoVar = 'estatico'
    else if (formaChave.indexOf('artigo') === 0) formatoVar = 'artigo'
    else if (formaChave.indexOf('carrossel') >= 0) formatoVar = 'carrossel'
    else if (formaChave.indexOf('filme') === 0) formatoVar = 'filme'
    else if (formaChave.indexOf('outdoor') === 0) formatoVar = 'outdoor'

    // TEXTO DO CARD (v0.0.321 — bug do Reel): só reaproveita rascunho DA MESMA
    // NOTÍCIA (textoDoTipo). Artigo nunca reaproveita (v0.0.318) e sem
    // reaproveito TODO formato gera agora pela IA, por conta, com a notícia
    // que vai no cabeçalho do card — nunca texto de outra notícia.
    const basePronta = formatoVar === 'artigo' ? null : textoDoTipo(tipo.id, formatoVar)

    // Redes que a GRADE autoriza para este tipo. Se o tipo não estiver ligado
    // em nenhuma rede, nenhum card dele nasce — em conta nenhuma.
    const redesDoTipo = {}
    for (let vg = 0; vg < vinculosAtivos.length; vg++) {
      if (String(vinculosAtivos[vg].getString('tipo_criativo')) === tipo.id) {
        redesDoTipo[chave(vinculosAtivos[vg].getString('tipo_rede'))] = true
      }
    }
    if (Object.keys(redesDoTipo).length === 0) {
      erros.push(nomeTipo + ': nenhuma rede autorizada na grade')
      continue
    }

    // Um criativo por conta ativa.
    for (let k = 0; k < contas.length; k++) {
      const conta = contas[k]
      const canaisDaConta = canalPorConta[conta] || []
      if (canaisDaConta.length === 0) continue

      // Canal representativo DENTRO da conta, ENTRE OS QUE A GRADE PERMITE:
      // primeiro o que casa com a rede do tipo; se nenhum casar, o primeiro
      // cuja rede esteja autorizada. Sem essa checagem saía Artigo no
      // Instagram, que o Carlos desligou na tela.
      let canal = null
      for (let c = 0; c < canaisDaConta.length; c++) {
        const r = chave(canaisDaConta[c].getString('tipo_rede'))
        if (r === formaChave && redesDoTipo[r]) {
          canal = canaisDaConta[c]
          break
        }
      }
      if (!canal) {
        for (let c = 0; c < canaisDaConta.length; c++) {
          const r = chave(canaisDaConta[c].getString('tipo_rede'))
          if (redesDoTipo[r]) {
            canal = canaisDaConta[c]
            break
          }
        }
      }
      if (!canal) continue

      const rede = canal.getString('tipo_rede')
      if (!redesDoTipo[chave(rede)]) continue
      const escolha = porRede[rede] || porRede.instagram
      // A voz vem do canal (e a marca da conta), nao do texto reaproveitado.
      const vozCanal = String(canal.getString('voz') || '').trim()

      // SEM TEXTO DA MESMA NOTÍCIA: gera agora POR CONTA — a voz ("eu" x "nos")
      // muda o texto, e cada conta tem a sua. Angulo e objecao vem da rede
      // escolhida, como no motor. O artigo sempre passa por aqui (nunca
      // reaproveita); os demais, só quando não há rascunho desta notícia.
      let base = basePronta
      let origemTexto = basePronta ? basePronta.origem : ''
      if (!base) {
        base = gerarTextoTeste(
          noticia,
          vozCanal !== '' ? vozCanal : 'eu',
          escolha.angulo,
          OBJ_POR_ANGULO[escolha.angulo] || OBJ_POR_ANGULO.opiniao,
          tipo,
          formatoVar,
        )
        if (!base) {
          erros.push(nomeTipo + ' / ' + conta + ': a IA nao entregou texto (3 tentativas)')
          continue
        }
        origemTexto =
          formatoVar === 'artigo'
            ? 'gerado agora pela IA (prosa corrida, piso ' + PISO_ARTIGO + ' palavras)'
            : 'gerado agora pela IA com a notícia do card'
      }

      const v = new Record($app.findCollectionByNameOrId('variantes'))
      v.set('noticia', noticia.id)
      v.set('canal', canal.id)
      v.set('voz', vozCanal !== '' ? vozCanal : base.voz || 'eu')
      v.set('angulo', escolha.angulo)
      v.set('publico', escolha.publico)
      v.set('objecao', OBJ_POR_ANGULO[escolha.angulo] || OBJ_POR_ANGULO.opiniao)
      v.set('gancho', String(base.gancho || '').substring(0, 400))
      v.set('texto', base.texto)
      v.set('hashtags', '')
      v.set('formato', formatoVar)
      v.set('tipo_criativo', tipo.id)
      v.set('status', 'rascunho')
      v.set('texto_gerado_original', base.texto)
      v.set('disparo_id', marca)

      try {
        $app.save(v)
        // O BRIEFING NAO E MONTADO AQUI: a montagem chama IA e leva segundos,
        // o que estouraria o tempo desta requisicao. A tela recebe a lista e
        // chama /briefing/gerar um por um, mostrando o progresso.
        criados.push({
          id: v.id,
          tipo: nomeTipo,
          formato: formatoVar,
          saida: saida,
          conta: conta,
          canal: canal.getString('nome'),
          voz: vozCanal !== '' ? vozCanal : base.voz || 'eu',
          origem_texto: origemTexto,
        })
      } catch (err) {
        erros.push(
          nomeTipo +
            ' / ' +
            conta +
            ': nao consegui gravar (' +
            String(err).substring(0, 100) +
            ')',
        )
      }
    }
  }

  return e.json(200, {
    ok: criados.length > 0,
    marca: marca,
    noticia: { titulo: noticia.getString('titulo'), fonte: noticia.getString('fonte') },
    contas: contas,
    tipos: alvos.length,
    criados: criados,
    erros: erros,
    mensagem:
      criados.length +
      ' criativo(s) criado(s): ' +
      alvos.length +
      ' tipo(s) x ' +
      contas.length +
      ' conta(s). Anexe as instruções no card de quem quiser ver montado.',
  })
})

// Apaga os criativos de teste (disparo_id comecando com "teste-"). O Carlos
// pediu para testar sem sujar a fila: isto e a saida.
routerAdd('POST', '/backend/v1/teste/limpar', (e) => {
  if (!(e.auth && e.auth.id)) return e.unauthorizedError('Precisa estar autenticado.')
  const cab = e.requestInfo().body || {}
  const clienteId = String(cab.cliente || '')
  if (!clienteId) return e.badRequestError('Informe o cliente.')

  // Seguranca: so apaga o que tem marca de teste. Sem o filtro certo, o botao
  // "Limpar testes" apagaria trabalho real — por isso a lista e conferida item
  // por item antes de qualquer exclusao.
  const todos = $app.findRecordsByFilter('variantes', '', '', 2000, 0)
  let apagados = 0
  let poupados = 0
  for (let i = 0; i < todos.length; i++) {
    const marca = String(todos[i].getString('disparo_id') || '')
    if (marca.indexOf('teste-') !== 0) {
      poupados++
      continue
    }
    try {
      $app.delete(todos[i])
      apagados++
    } catch (_) {}
  }
  return e.json(200, { ok: true, apagados: apagados, poupados: poupados })
})

// Lista os criativos que existem mas nao tem briefing montado.
//
// A MONTAGEM NAO ACONTECE AQUI: $http.send para localhost nao alcanca o proprio
// PocketBase dentro do Skip Cloud (a chamada sai e nao volta). Quem monta e a
// tela, chamando /briefing/gerar uma variante por vez — assim o Carlos ve o
// progresso e nenhuma requisicao estoura o tempo.
routerAdd('POST', '/backend/v1/teste/pendentes', (e) => {
  if (!(e.auth && e.auth.id)) return e.unauthorizedError('Precisa estar autenticado.')
  const cab = e.requestInfo().body || {}
  const clienteId = String(cab.cliente || '')
  if (!clienteId) return e.badRequestError('Informe o cliente.')

  function comoObjeto(valor) {
    if (valor === null || valor === undefined || valor === '') return null
    try {
      return JSON.parse(String(valor))
    } catch (_) {
      return null
    }
  }

  const todos = $app.findRecordsByFilter('variantes', '', '', 2000, 0)
  const alvos = []
  for (let i = 0; i < todos.length; i++) {
    const rec = todos[i]
    if (rec.getString('status') === 'descartado') continue
    const b = comoObjeto(rec.get('briefing'))
    if (b && b.laminas && b.laminas.length > 0) continue
    alvos.push({
      id: rec.id,
      formato: rec.getString('formato'),
      tipo: rec.getString('tipo_criativo'),
      status: rec.getString('status'),
    })
  }

  return e.json(200, { ok: true, total: alvos.length, pendentes: alvos })
})
