// Gera o BRIEFING de montagem de uma variante, conforme o TIPO DE CRIATIVO.
//
// Antes este hook era "briefing do carrossel" e montava sete lâminas fixas para
// qualquer coisa. Agora a montagem vem do cadastro do tipo:
//
//  tipos_criativo.papeis           -> a sequência de peças, na ordem
//  tipos_criativo.papeis_com_imagem-> quais peças levam cena gerada por IA
//  tipos_criativo.saida            -> formato de entrega (1080x1350, 1080x1920, texto)
//  tipos_criativo.receita          -> a RECEITA (07/12): instrução por papel,
//                                     tetos de palavra e proibições, como DADO
//
// Isso torna o briefing DADO, não código: um tipo novo entra pela Configuração.
//
// Compatibilidade: o array de peças continua se chamando "laminas" porque o
// horário de gravação e os briefings antigos já usam esse nome. A unidade de
// cada montagem vai em "unidade" (lâminas, blocos, peças).
//
// Regras de montagem (agente Conteúdo, 28/11) que valem para todo tipo:
//  - a IA de imagem gera a LÂMINA INTEIRA: cena + texto exato entre aspas +
//    tipografia por atributos + posição no terço inferior
//  - cena é objeto concreto + lugar + luz + enquadramento, nunca conceito
//  - rosto de pessoa nunca é gerado por IA
//  - nenhum número que não esteja na fonte
routerAdd('POST', '/backend/v1/briefing/gerar', (e) => {
  if (!(e.auth && e.auth.id)) return e.unauthorizedError('Precisa estar autenticado.')

  const cab = e.requestInfo().body || {}
  const varianteId = String(cab.variante || '')
  if (!varianteId) return e.badRequestError('Informe a variante.')

  // Peças que o Carlos escreveu à mão voltam intactas.
  const preservar = cab.preservar && cab.preservar.length ? cab.preservar : []
  const mapaPreservado = {}
  for (let i = 0; i < preservar.length; i++) {
    const p = preservar[i]
    if (p && typeof p.n === 'number') mapaPreservado[String(p.n)] = p
  }

  let variante
  try {
    variante = $app.findRecordById('variantes', varianteId)
  } catch (_) {
    return e.notFoundError('Variante nao encontrada.')
  }

  let noticia = null
  try {
    noticia = $app.findRecordById('noticias', variante.getString('noticia'))
  } catch (_) {
    noticia = null
  }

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

  // ---------------------------------------------------------------------
  // Tipo de criativo: pelo vínculo direto; sem ele, pelo formato.
  // ---------------------------------------------------------------------
  let tipo = null
  const tipoId = variante.getString('tipo_criativo')
  if (tipoId !== '') {
    try {
      tipo = $app.findRecordById('tipos_criativo', tipoId)
    } catch (_) {
      tipo = null
    }
  }
  if (!tipo) {
    const alvo = chave(variante.getString('formato'))
    if (alvo !== '') {
      const candidatos = $app.findRecordsByFilter('tipos_criativo', 'ativo = true', '', 0, 0)
      for (let i = 0; i < candidatos.length; i++) {
        const nome = chave(candidatos[i].getString('nome'))
        const alvos = alvo === 'reel' ? ['reel', 'reels'] : [alvo]
        if (
          alvos.some(function (c) {
            return nome === c || nome.indexOf(c) === 0 || c.indexOf(nome) === 0
          })
        ) {
          tipo = candidatos[i]
          break
        }
      }
    }
  }

  // Sem tipo cadastrado não há montagem: devolve erro explícito em vez de
  // inventar sete lâminas de carrossel para um artigo.
  if (!tipo) {
    return e.badRequestError(
      'Esta variante não tem tipo de criativo vinculado, e nenhum tipo ativo casa com o formato "' +
        variante.getString('formato') +
        '". Cadastre a montagem do tipo antes de gerar o briefing.',
    )
  }

  function lista(texto) {
    return String(texto || '')
      .split(/[,\n]/)
      .map(function (p) {
        return p.trim()
      })
      .filter(function (p) {
        return p.length > 0
      })
  }

  const papeis = lista(tipo.getString('papeis'))
  if (papeis.length === 0) {
    return e.badRequestError(
      'O tipo "' +
        tipo.getString('nome') +
        '" ainda não tem a montagem definida (campo Peças, na Configuração).',
    )
  }
  const papeisComImagem = lista(tipo.getString('papeis_com_imagem'))
  const saida = String(tipo.getString('saida') || '').trim() || '1080x1350'

  // SKILL DO TIPO — a instrução de como o criativo é escrito. Até 29/11 ela só
  // era copiada para "instruções para o criativo" na aprovação, sem influenciar
  // a montagem: o Carlos escrevia a regra e ela não valia. Agora vai como
  // instrução da IA que monta, então estrutura, proibições e tom do cadastro
  // passam a valer de verdade. A seção "## Montagem" da skill é a montagem.
  const skill = String(tipo.getString('skill') || '').trim()

  // ---------------------------------------------------------------------
  // RECEITA DO TIPO (pedido do Carlos, 07/12)
  //
  // Até aqui, a instrução de cada peça e os tetos de palavra estavam ESCRITOS
  // AQUI, no código. Como o Radar é produto único (vários clientes no mesmo
  // sistema), cada cliente com regra própria exigia publicação de código para
  // todos. A receita passou a ser DADO do tipo, editável na Configuração.
  //
  // Compatibilidade: campo vazio = usa o padrão do código abaixo. Assim a
  // migração entra sem depender de ordem de deploy, e apagar a receita de um
  // tipo não derruba a geração.
  // ---------------------------------------------------------------------
  function lerObjeto(valor) {
    if (valor === null || valor === undefined || valor === '') return null
    try {
      const o = JSON.parse(String(valor))
      return o && typeof o === 'object' && !Array.isArray(o) ? o : null
    } catch (_) {
      return null
    }
  }

  const receita = lerObjeto(tipo.get ? tipo.get('receita') : null) || {}
  const receitaVersao = Number(tipo.get ? tipo.get('receita_versao') : 0) || 0

  // A instrução de um papel pode VARIAR por voz ("eu" x "nós"): a assinatura do
  // perfil pessoal é foto real, a da empresa é a marca. Na receita, o valor é
  // string (vale para as duas vozes) ou objeto {eu: '...', nos: '...'}.
  const vozDaVariante = variante.getString('voz') === 'nos' ? 'nos' : 'eu'

  function resolveInstrucao(valor) {
    if (valor === null || valor === undefined) return ''
    if (typeof valor === 'string') return valor.trim()
    if (typeof valor === 'object' && !Array.isArray(valor)) {
      const porVoz = valor[vozDaVariante]
      if (typeof porVoz === 'string' && porVoz.trim() !== '') return porVoz.trim()
      return ''
    }
    return ''
  }

  function instrucaoDaReceita(papel) {
    const mapa = receita.instrucao_por_papel
    if (!mapa || typeof mapa !== 'object') return ''
    const alvo = chave(papel)
    const nomes = Object.keys(mapa)
    for (let i = 0; i < nomes.length; i++) {
      if (chave(nomes[i]) === alvo) return resolveInstrucao(mapa[nomes[i]])
    }
    return ''
  }

  const dist =
    receita.distribuicao && typeof receita.distribuicao === 'object' ? receita.distribuicao : {}
  function numero(nomeCampo, padrao) {
    const v = Number(dist[nomeCampo])
    return isNaN(v) || v <= 0 ? padrao : v
  }
  const MAX_PALAVRAS_PECA = numero('max_palavras_peca', 25)
  const MAX_PALAVRAS_TELA = numero('max_palavras_tela', 8)
  const MAX_CARACTERE_FRASE = numero('max_palavras_frase', 120)
  const DURACAO_PADRAO = numero('duracao_padrao_s', 8)
  const DURACAO_ABERTURA = numero('duracao_abertura_s', 3)
  const DURACAO_FECHO = numero('duracao_fecho_s', 6)

  const proibicoesReceita = Array.isArray(receita.proibicoes) ? receita.proibicoes : []

  const ehVideo = saida === '1080x1920'
  const ehTexto = saida === 'texto'
  // Unidade é o que a montagem tem: blocos (texto/vídeo), peças (uma ou duas) ou
  // lâminas (sequência de feed). Outdoor tem 2 peças, não 2 lâminas.
  const unidade = ehTexto ? 'blocos' : ehVideo ? 'blocos' : papeis.length <= 2 ? 'peças' : 'lâminas'

  // ---------------------------------------------------------------------
  // Marca: visual (cena, estilo, proporção, cores) da voz da variante.
  // ---------------------------------------------------------------------
  let marca = {}
  try {
    const canalRec = $app.findRecordById('canais', variante.getString('canal'))
    const voz = canalRec.getString('voz')
    const ms = $app.findRecordsByFilter('marcas', "voz = '" + voz + "'", '', 1, 0)
    if (ms.length > 0) {
      const m = ms[0]
      marca = {
        visual_cena: m.getString('visual_cena'),
        visual_estilo: m.getString('visual_estilo'),
        visual_proporcao: m.getString('visual_proporcao'),
        visual_cores: m.getString('visual_cores'),
      }
    }
  } catch (_) {}

  const vozVar = variante.getString('voz')
  const gancho = variante.getString('gancho')
  const textoCorpo = variante.getString('texto')
  const angulo = variante.getString('angulo')
  const tituloNoticia = noticia ? noticia.getString('titulo') : ''
  const fonteNoticia = noticia ? noticia.getString('fonte') : ''
  const resumoNoticia = noticia ? String(noticia.getString('resumo')).substring(0, 400) : ''

  const tipoCena = marca.visual_cena || 'fabrica_real'
  const estilo = marca.visual_estilo || 'foto_real'
  const cores = marca.visual_cores || ''
  const ehEu = vozVar === 'eu'
  const querImagem = tipoCena !== 'tipografico' && papeisComImagem.length > 0
  // Quantas cenas a IA deve descrever: uma por peça que leva imagem (mesmo
  // critério de levaImagem, mais abaixo). Era referenciado no prompt sem
  // definição — "quantasCenas is not defined" derrubava o caminho principal.
  const quantasCenas = papeis.filter(function (p) {
    return papeisComImagem.map(chave).indexOf(chave(p)) >= 0
  }).length

  // Proporção vem da saída do tipo, não da marca: o Reel é 9:16 por definição.
  const dimensao = saida.indexOf('x') > 0 ? saida : '1080x1350'

  function montarCena(objeto, comPessoa) {
    const partes = []
    partes.push(String(objeto || '').trim())
    if (!ehEu || !comPessoa) partes.push('ambiente de fabrica real, sem pessoas')
    if (estilo) partes.push('estilo ' + estilo)
    if (cores) partes.push('cores ' + cores)
    if (dimensao) partes.push('enquadramento ' + dimensao)
    return partes
      .filter(function (p) {
        return String(p).trim() !== ''
      })
      .join(', ')
  }

  // Corpo do texto em ideias. O texto já foi aprovado: aqui só distribuímos.
  const paragrafos = textoCorpo
    .split(/\n+/)
    .map(function (p) {
      return p.trim()
    })
    .filter(function (p) {
      return p.length > 0
    })

  // Frase curta para a tela, tirada do próprio parágrafo. Nunca inventa.
  function fraseCurta(par, limite) {
    const max = limite || 60
    const pontos = String(par).split(/(?<=[.!?])\s+/)
    let frase = pontos.length > 0 ? pontos[0] : String(par)
    if (frase.length <= max) return frase
    const corte = frase.substring(0, max)
    const ultimoEspaco = corte.lastIndexOf(' ')
    return (ultimoEspaco > 20 ? corte.substring(0, ultimoEspaco) : corte).trim()
  }

  // Texto de TELA em vídeo: corta por palavra, não por caractere.
  function ateNPalavras(par, n) {
    const palavras = String(par || '')
      .trim()
      .split(/\s+/)
      .filter(function (p) {
        return p.length > 0
      })
    if (palavras.length <= n) return palavras.join(' ')
    return palavras.slice(0, n).join(' ')
  }

  // Parágrafos que já viraram alguma peça. Usado para o fecho não repetir.
  const usados = []

  // Quantas peças de conteúdo (as que não são capa nem CTA) existem.
  // Papéis que recebem um PARÁGRAFO do corpo aprovado, em ordem. Vem da receita
  // quando ela define; sem receita, usa a lista que já estava no código.
  const PAPEIS_CONTEUDO_PADRAO = [
    'leitura',
    'consequencia',
    'virada',
    'mecanismo',
    'contraponto',
    'problema',
    'fecho',
    'fechamento',
    'narracao',
  ]
  function papeisDeConteudo() {
    const daReceita = receita.papeis_conteudo
    if (!Array.isArray(daReceita) || daReceita.length === 0) return PAPEIS_CONTEUDO_PADRAO
    const saidaR = []
    for (let i = 0; i < daReceita.length; i++) {
      const c = chave(daReceita[i])
      if (c !== '') saidaR.push(c)
    }
    return saidaR.length > 0 ? saidaR : PAPEIS_CONTEUDO_PADRAO
  }

  const papeisConteudo = papeis.filter(function (p) {
    return papeisDeConteudo().indexOf(chave(p)) >= 0
  })

  const ideias = []
  for (let i = 0; i < papeisConteudo.length; i++) {
    ideias.push(paragrafos[i] !== undefined ? paragrafos[i] : '')
  }

  // ---------------------------------------------------------------------
  // Cenas: uma por peça que leva imagem, descritas por IA (objeto e lugar).
  //
  // A chamada de IA das cenas FOI FUNDIDA com a da distribuição (07/12):
  // eram duas chamadas "reasoning" em série, ~100s cada, e o total passava
  // dos ~200s que a conexão aceita — o navegador recebia "Something went
  // wrong." e o briefing nunca chegava (mesmo defeito das cenas em série
  // corrigido na v0.0.363, agora no briefing). Hoje é UMA chamada, modelo
  // "fast", que devolve peças E cenas no mesmo JSON; se falhar, o briefing
  // sai mesmo assim pela distribuição por parágrafo e pelas cenas fixas.
  // ---------------------------------------------------------------------
  let cenasIA = []
  let motivoFalhaIA = ''

  let indiceCena = 0
  function cenaDoPapel(alternativa) {
    const bruta = cenasIA.length > indiceCena ? cenasIA[indiceCena] : alternativa
    indiceCena++
    return montarCena(bruta, false)
  }
  function cenaFixa() {
    return montarCena('Corredor de galpao industrial com estrutura metalica ao fundo.', false)
  }

  // Texto de cada peça, conforme o papel que ela cumpre.
  const TEXTO_POR_PAPEL = {
    capa: function () {
      return gancho
    },
    titulo: function () {
      return gancho
    },
    subtitulo: function () {
      // O subtitulo diz o que o leitor leva embora. NAO pode repetir o gancho
      // nem repetir um paragrafo que ja virou outro bloco — era o que
      // acontecia: subtitulo e "leitura" saiam identicos.
      // Usa o primeiro paragrafo que sobrou depois dos papeis de conteudo.
      const sobra = paragrafos[papeisConteudo.length]
      if (sobra && sobra.trim() !== gancho) return fraseCurta(sobra.trim(), MAX_CARACTERE_FRASE)
      return ''
    },
    contexto: function () {
      return 'O fato: ' + tituloNoticia
    },
    leitura: function () {
      return ideias[0] || 'O que isso significa para quem opera'
    },
    consequencia: function () {
      return ideias[1] || 'O custo de ignorar'
    },
    virada: function () {
      // v5 do carrossel: a peça virada NÃO existe mais — o cta absorve a
      // ação concreta + chamada. Mantido só para tipos antigos que ainda
      // listem virada no cadastro.
      return ideias[2] || 'O que fazer diferente'
    },
    mecanismo: function () {
      return ideias[0] || ''
    },
    contraponto: function () {
      return ideias[1] || ''
    },
    problema: function () {
      return ideias[0] || 'O que a operacao gasta sem perceber'
    },
    fecho: function () {
      // O fecho é a SÍNTESE: pega o último parágrafo do corpo, que é onde o
      // texto conclui. Se ele já tiver virado outro bloco, deixa genérico em
      // vez de repetir.
      const ultimo = paragrafos.length > 0 ? paragrafos[paragrafos.length - 1] : ''
      if (ultimo && usados.indexOf(ultimo) < 0) return ultimo
      return 'Minha leitura como quem esta no chao de fabrica'
    },
    fechamento: function () {
      return ideias[2] || 'Minha leitura como quem esta no chao de fabrica'
    },
    assinatura: function () {
      // v5 do carrossel: a peça assinatura NÃO existe mais — SEM foto do
      // Carlos (real ou gerada por IA) e SEM nome "Carlos Moretti"/"Treinari"
      // em texto de imagem. Mantido só para tipos antigos que ainda listem
      // assinatura; devolve vazio para não renderizar nada.
      return ''
    },
    cta: function () {
      // v5 do carrossel: o cta absorve a virada — AÇÃO CONCRETA + CHAMADA.
      const acao = ideias[2] || ideias[1] || ''
      return acao !== '' ? acao + ' Chama no WhatsApp.' : 'Chama no WhatsApp.'
    },
    frase: function () {
      return gancho
    },
    gancho: function () {
      return gancho
    },
    filme: function () {
      return ''
    },
    narracao: function () {
      return textoCorpo.substring(0, 400)
    },
  }

  // Reserva do código: usada quando o tipo ainda não tem receita cadastrada.
  // A receita do tipo, quando existe, vence este mapa (ver instrucaoDaReceita).
  const INSTRUCAO_POR_PAPEL = {
    capa: 'A imagem nao leva texto. Capa reprovada se servisse a qualquer outro consultor do mesmo tema.',
    contexto: 'Uma ideia por peca. Se precisar de "e" ou "mas", sao duas pecas.',
    leitura: 'Aqui entra a opiniao — e o que diferencia esta peca.',
    consequencia: 'Sem numero inventado. Se nao ha numero real, escreva sem numero.',
    virada:
      'Acao concreta, nao conselho generico. (No carrossel v5 esta peca nao existe mais — o cta absorve a acao + a chamada.)',
    contraponto: 'Traga a objecao mais provavel e responda de frente.',
    gancho: 'Tres primeiros segundos. Se nao para o dedo, o resto nao existe.',
    problema: 'Objeto concreto do chao de fabrica, nao conceito.',
    fechamento: 'A frase que ele repete na reuniao de segunda.',
    // v5 do carrossel: assinatura ELIMINADA — nunca usar. SEM foto do Carlos
    // (real ou gerada por IA), SEM nome "Carlos Moretti"/"Treinari" em texto
    // de imagem.
    assinatura:
      'PECA ELIMINADA no carrossel v5 — nunca usar. Sem foto do Carlos (real ou gerada por IA) e sem nome "Carlos Moretti"/"Treinari" renderizado em imagem.',
    // Nunca o numero do WhatsApp na propria imagem: a lamina leva a chamada
    // em texto, e o contato vive fora da peca (legenda, bio, comentario).
    // v5 do carrossel: o cta absorve a virada — acao concreta + chamada.
    cta: 'Fecha com ACAO CONCRETA + CHAMADA em TEXTO. Proibido numero de telefone, link ou @ na imagem.',
    filme: 'Tres segundos, camera em movimento sobre o objeto. Sem fala, sem texto.',
    frase: 'Ate 8 palavras. Precisa fazer sentido sozinha no feed.',
    narracao: 'Quinze segundos, no maximo 40 palavras, voz de quem opera.',
    titulo: 'Afirmacao especifica, nunca pergunta generica.',
    mecanismo: 'Como o custo aparece na pratica, passo a passo, sem jargao.',
  }

  function textoDoPapel(papel, indiceConteudo) {
    const k = chave(papel)
    if (papeisDeConteudo().indexOf(k) >= 0) {
      // Papéis de conteúdo: cada um pega o próximo parágrafo na ordem, para não
      // repetir a mesma ideia em peças diferentes.
      const par = paragrafos[indiceConteudo]
      if (par) return par
    }
    const fn = TEXTO_POR_PAPEL[k]
    return fn ? fn() : ''
  }

  // ---------------------------------------------------------------------
  // DISTRIBUICAO PELA SKILL
  //
  // Antes, o texto era jogado nas pecas em ordem de paragrafo: a Skill do tipo
  // dizia "capa com o resultado, uma ideia por lamina, ate 25 palavras", e nada
  // disso era lido. Agora a IA recebe a Skill e o texto APROVADO e decide o que
  // vai em cada peca, seguindo a estrutura cadastrada.
  //
  // Limites de proposito: a IA NAO reescreve o post aprovado e NAO inventa
  // fato. Ela so escolhe e condensa o que ja esta la. Se a chamada falhar,
  // cai na distribuicao por paragrafo de antes — nunca fica sem peca.
  // ---------------------------------------------------------------------
  let distribuicao = {}
  const podePedirIA = skill !== '' || querImagem
  if (podePedirIA && paragrafos.length > 0 && papeis.length > 1) {
    try {
      const pedidoDist =
        'Voce monta um criativo a partir de um texto JA APROVADO. Nao reescreva o texto, ' +
        'nao invente fato, nao crie numero. Apenas escolha e condense o que ja existe.\n\n' +
        (skill !== ''
          ? '## Como este tipo de criativo e escrito (regras do dono)\n' + skill + '\n\n'
          : '') +
        (proibicoesReceita.length > 0
          ? '## Proibicoes do dono\n' +
            proibicoesReceita
              .map(function (r, i) {
                return i + 1 + '. ' + String(r)
              })
              .join('\n') +
            '\n\n'
          : '') +
        '## Pecas, na ordem\n' +
        papeis
          .map(function (p, i) {
            return i + 1 + '. ' + p + (instrucaoDaReceita(p) ? ' — ' + instrucaoDaReceita(p) : '')
          })
          .join('\n') +
        '\n\n' +
        '## Texto aprovado (fonte unica)\n' +
        String(textoCorpo || '').substring(0, 3000) +
        '\n\n' +
        '## Gancho aprovado\n' +
        gancho +
        '\n\n' +
        (querImagem
          ? '## Cenas\n' +
            'Descreva ' +
            quantasCenas +
            ' imagens para este criativo de Instagram. ' +
            'Cada entrada do array "cenas": objeto concreto + lugar + luz + enquadramento. ' +
            'Nunca conceito, nunca metafora, nunca pessoa. Na ordem das pecas que levam imagem.\n\n'
          : '') +
        'Devolva APENAS um JSON valido, sem comentario, sem bloco de codigo:\n' +
        (querImagem
          ? '{"pecas":[{"n":1,"texto":"..."}],"cenas":["objeto concreto, lugar, luz, enquadramento"]}\n'
          : '{"pecas":[{"n":1,"texto":"..."}]}\n') +
        'Uma entrada por peca, na ordem acima. ' +
        // TEXTO vs PECA DE FEED: o teto de 25 palavras existe para lamina, onde
        // texto longo nao se le. Aplicado a um artigo, ele picava o paragrafo no
        // meio da frase e o "artigo" saia com cara de carrossel — foi o defeito
        // que o Carlos viu em 30/11. Em artigo, o bloco e paragrafo COMPLETO.
        (ehTexto
          ? 'Este tipo e TEXTO CORRIDO, nao peca de feed. Cada "texto" e um paragrafo ' +
            'COMPLETO, com as frases inteiras: nunca cortado no meio, nunca resumido. ' +
            'Siga a estrutura da Skill (paragrafos de 2 a 3 linhas) e NAO aplique limite ' +
            'de palavras por bloco. '
          : 'Cada "texto" respeita o limite de palavras que a Skill define para aquela ' +
            'peca. Se a Skill nao define, use no maximo ' +
            MAX_PALAVRAS_PECA +
            ' palavras, exceto nos papeis ' +
            'de estrutura (titulo, subtitulo, contexto, cta). ') +
        'Para pecas sem texto (filme), devolva string vazia. Portugues do Brasil.'
      // Modelo "fast", nao "reasoning": duas reasoning em serie passavam de
      // 200s e a conexao caia antes da resposta (broken pipe no log de
      // 07/12, "Something went wrong." no navegador). A tarefa aqui e
      // escolher/condensar texto e descrever cenas — nao planejamento longo.
      const rDist = $ai.chat({
        model: 'fast',
        messages: [{ role: 'user', content: pedidoDist }],
      })
      let txtDist = ''
      if (rDist && rDist.choices && rDist.choices[0] && rDist.choices[0].message) {
        txtDist = String(rDist.choices[0].message.content || '')
      }
      txtDist = txtDist
        .replace(/^```[a-z]*\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim()
      const ini = txtDist.indexOf('{')
      const fim = txtDist.lastIndexOf('}')
      if (ini >= 0 && fim > ini) {
        const obj = JSON.parse(txtDist.substring(ini, fim + 1))
        const arr = (obj && obj.pecas) || []
        for (let d = 0; d < arr.length; d++) {
          const item = arr[d]
          if (!item) continue
          const n = Number(item.n)
          if (!isNaN(n) && n >= 1 && n <= papeis.length) {
            distribuicao[n] = String(item.texto === undefined ? '' : item.texto).trim()
          }
        }
        // Cenas no MESMO JSON: uma por peça que leva imagem, na ordem.
        if (querImagem && Array.isArray(obj.cenas)) {
          cenasIA = obj.cenas
            .map(function (l) {
              return String(l || '')
                .replace(/^[-*\d.\s)]+/, '')
                .replace(/^Cena \d+\s*[:\-]\s*/i, '')
                .trim()
            })
            .filter(function (l) {
              return l.length > 20
            })
        }
      }
    } catch (errIA) {
      // Falha da IA NÃO derruba o briefing: cai na distribuição por parágrafo
      // e nas cenas fixas. O motivo real volta em português para o card
      // (aviso_ia) — nunca um "Something went wrong" cru.
      distribuicao = {}
      cenasIA = []
      motivoFalhaIA =
        'A IA não respondeu à montagem (' +
        String((errIA && (errIA.message || errIA.error)) || errIA || 'erro desconhecido').substring(
          0,
          160,
        ) +
        '). O briefing saiu pelo caminho de reserva, sem a distribuição pela Skill.'
    }
  }

  // A lâmina gera imagem? DEFAULT DO CARLOS (09/12): TODA lâmina gera —
  // inclusive a tipográfica, que vira peça tipográfica no Higgsfield (fundo
  // liso + texto, prompt já implementado). Exceções: narracao/fala (são
  // ÁUDIO, não imagem) e texto corrido (artigo, cujo produto é o texto).
  // Precisa ter conteúdo (texto ou imagem) — é o mesmo critério dos espelhos
  // geraImagem em src/lib/higgsfield.ts e gerar_imagem_briefing.js.
  function geraImagemLaminaDe(papel, texto, imagem) {
    const k = chave(papel)
    if (ehTexto || k === 'narracao' || k === 'fala') return false
    return String(texto || '') !== '' || String(imagem || '') !== ''
  }

  const pecas = []
  let conteudoUsado = 0
  for (let i = 0; i < papeis.length; i++) {
    const papel = papeis[i]
    const k = chave(papel)
    const levaImagem = papeisComImagem.map(chave).indexOf(k) >= 0

    const textual = papeisDeConteudo()
    if (textual.indexOf(k) >= 0) conteudoUsado++

    // O que a IA distribuiu (seguindo a Skill) vence a distribuicao por
    // paragrafo. Vazio na distribuicao cai no texto por papel — o card nunca
    // fica sem peca por falha da IA.
    const textoPorSkill =
      distribuicao[String(i + 1)] !== undefined ? distribuicao[String(i + 1)] : ''
    const texto = textoPorSkill !== '' ? textoPorSkill : textoDoPapel(papel, conteudoUsado - 1)
    if (texto && usados.indexOf(texto) < 0) usados.push(texto)

    let imagem
    if (levaImagem && querImagem) {
      imagem = cenaDoPapel('Corredor de galpao industrial com estrutura metalica ao fundo.')
    } else if (k === 'assinatura' && ehEu) {
      imagem = montarCena('Ambiente industrial real, sem pessoas.', true)
    } else if (ehTexto) {
      // Artigo e texto puro: nao ha imagem em bloco nenhum.
      imagem = ''
    } else if (k === 'narracao' || k === 'fala') {
      // Narracao e AUDIO, nao imagem: no outdoor com voz ela e locutada, nao
      // diagramada. Antes saia como "tipografico", que nao quer dizer nada.
      imagem = ''
    } else {
      imagem =
        'tipografico: frase de impacto sobre fundo solido' + (cores ? ' na cor ' + cores : '')
    }

    // DEFAULT DO CARLOS (09/12): TODA lamina gera imagem no Higgsfield —
    // inclusive a tipografica, que vira peca tipografica (fundo liso + texto,
    // prompt ja implementado). Excecoes: narracao/fala (e AUDIO, nao imagem) e
    // texto corrido (artigo, cujo produto e o proprio texto).
    const geraImagemLamina = geraImagemLaminaDe(papel, texto, imagem)

    const peca = {
      n: i + 1,
      papel: papel,
      texto: texto,
      imagem: imagem,
      gera_imagem: geraImagemLamina,
      // Receita do tipo vence o mapa do código; sem receita, cai no mapa.
      instrucao: instrucaoDaReceita(papel) || INSTRUCAO_POR_PAPEL[k] || '',
    }

    // Vídeo: cada bloco ganha a FALA (o que ele diz) e a TELA (o que aparece).
    // A tela é curta de propósito: texto longo em vídeo não se lê em 2
    // segundos. Oito palavras é o teto prático e era o que o briefing de Reel
    // prometia — antes saía o parágrafo inteiro repetido na tela.
    if (ehVideo) {
      peca.fala = texto
      peca.texto = ateNPalavras(texto, MAX_PALAVRAS_TELA)
      peca.duracao =
        k === 'gancho'
          ? DURACAO_ABERTURA
          : k === 'fechamento' || k === 'fecho'
            ? DURACAO_FECHO
            : DURACAO_PADRAO
    }

    pecas.push(peca)
  }

  // Devolve a peça preservada, se o Carlos escreveu nela.
  function comPreservado(ls) {
    const saidaP = []
    for (let i = 0; i < ls.length; i++) {
      const atual = ls[i]
      const antiga = mapaPreservado[String(atual.n)]
      if (antiga) {
        const papelJunta = antiga.papel || atual.papel
        const textoJunta = antiga.texto !== undefined ? antiga.texto : atual.texto
        const imagemJunta = antiga.imagem !== undefined ? antiga.imagem : atual.imagem
        // A peça preservada segue o MESMO default: também vira imagem
        // (mesmo que o texto/imagem dela tenham vindo do Carlos).
        const junta = {
          n: atual.n,
          papel: papelJunta,
          texto: textoJunta,
          imagem: imagemJunta,
          instrucao: antiga.instrucao !== undefined ? antiga.instrucao : atual.instrucao,
          gera_imagem: geraImagemLaminaDe(papelJunta, textoJunta, imagemJunta),
          preservada: true,
        }
        if (atual.fala !== undefined)
          junta.fala = antiga.fala !== undefined ? antiga.fala : atual.fala
        if (atual.duracao !== undefined)
          junta.duracao = antiga.duracao !== undefined ? antiga.duracao : atual.duracao
        saidaP.push(junta)
      } else {
        saidaP.push(atual)
      }
    }
    return saidaP
  }

  const pecasFinais = comPreservado(pecas)

  const briefing = {
    formato: variante.getString('formato'),
    tipo: tipo.getString('nome'),
    tipo_id: tipo.id,
    unidade: unidade,
    saida: saida,
    total_laminas: pecasFinais.length,
    // Com o novo default, a tipográfica TAMBÉM gera — a contagem segue a
    // própria flag de cada lâmina, não mais a convenção "tipografico:".
    imagens_a_gerar: pecasFinais.filter(function (l) {
      return l.gera_imagem === true
    }).length,
    cor_base: cores,
    angulo: angulo,
    voz: vozVar,
    fonte_noticia: { veiculo: fonteNoticia, titulo: tituloNoticia, resumo: resumoNoticia },
    // Regras do briefing: as que o dono mantém na receita entram PRIMEIRO (são
    // dele), e as de desenho vêm depois. Sem receita, sai igual ao de antes.
    regras: proibicoesReceita
      .filter(function (r) {
        return String(r || '').trim() !== ''
      })
      .concat([
        'A IA de imagem gera a lamina inteira: cena, texto exato entre aspas, tipografia e posicao.',
        'Nunca gerar rosto de pessoa por IA. Carlos, quando aparece, e foto real.',
        'Uma ideia por peca.',
        'Nenhum numero que nao esteja na noticia.',
        'Capa que anunciasse o assunto em vez do resultado esta reprovada.',
      ]),
    // De onde saiu a montagem: a tela mostra e o Carlos sabe se a Skill do
    // tipo foi aplicada nesta geracao.
    skill_aplicada: skill !== '' && Object.keys(distribuicao).length > 0,
    skill_nome: tipo.getString('nome'),
    // Por que a distribuição pela Skill não aconteceu, quando não aconteceu
    // (IA fora do ar, sem crédito, JSON malformado). Vai em português para o
    // card — nunca "Something went wrong" cru.
    aviso_ia: motivoFalhaIA,
    // Com que versão da receita esta peça foi montada: mudar a receita amanhã
    // não reescreve o que já foi aprovado — só quem sabe qual versão valia.
    receita_versao: receitaVersao,
    laminas: pecasFinais,
  }

  variante.set('briefing', briefing)
  try {
    $app.save(variante)
  } catch (err) {
    return e.badRequestError(
      'Não consegui salvar o briefing: ' + String(err && err.message ? err.message : err),
    )
  }

  return e.json(200, {
    ok: true,
    briefing: briefing,
    // Motivo de falha da IA, se houve — o card mostra em português.
    aviso_ia: motivoFalhaIA,
  })
})
