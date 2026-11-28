// Motor de um disparo: busca as fontes ativas, filtra pelos termos ativos e
// gera uma variante por canal ativo. Nunca publica. Sempre grava o que fez.
//
// Custo: uma chamada de IA por variante gerada. Por isso o teto por disparo —
// o gasto fica previsivel mesmo com muitas noticias novas.
//
// Regra de direito autoral (R-15/R-16 da spec): o modelo recebe titulo e resumo
// da materia, NUNCA o corpo. Nao e para reescrever a materia: e para escrever
// sobre o fato.
//
// IMPORTANTE: todo o codigo vive DENTRO do callback. O JSVM do PocketBase executa
// o handler em outro pool de VM, entao funcao declarada no topo do arquivo
// existe na hora de registrar e nao existe na hora de rodar.
routerAdd('POST', '/backend/v1/disparar', (e) => {
  // O motor gasta credito de IA: nao pode ser publico. Aceita duas origens:
  // usuario autenticado (a tela) ou a chave do agendador (o cron).
  const cab = e.requestInfo().body || {}
  let chaveCron = ''
  try {
    chaveCron = String($secrets.get('CRON_KEY') || '')
  } catch (_) {
    chaveCron = ''
  }
  const enviada = String(cab.chave || e.request.header.get('X-Radar-Key') || '')
  const ehCron = chaveCron !== '' && enviada === chaveCron
  const ehUsuario = e.auth && e.auth.id

  if (!ehCron && !ehUsuario) {
    return e.unauthorizedError('Precisa estar autenticado.')
  }

  const body = e.requestInfo().body || {}
  const clienteId = String(body.cliente || '')

  if (!clienteId) return e.badRequestError('Informe o cliente.')

  try {
    $app.findRecordById('clientes', clienteId)
  } catch (_) {
    return e.notFoundError('Cliente nao encontrado.')
  }

  // ---------- helpers inline ----------
  function pegarTag(bloco, tag) {
    const re = new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>', 'i')
    const m = bloco.match(re)
    if (!m) return ''
    let v = m[1]
    v = v.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    v = v.replace(/<[^>]+>/g, ' ')
    v = v.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    v = v
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&nbsp;/g, ' ')
    return v.replace(/\s+/g, ' ').trim()
  }

  function extrairItens(xml) {
    const itens = []
    const blocos = xml.split(/<item[\s>]/i)
    for (let i = 1; i < blocos.length; i++) {
      const b = blocos[i]
      itens.push({
        titulo: pegarTag(b, 'title'),
        link: pegarTag(b, 'link'),
        data: pegarTag(b, 'pubDate'),
        resumo: pegarTag(b, 'description'),
      })
    }
    if (itens.length === 0) {
      const entradas = xml.split(/<entry[\s>]/i)
      for (let i = 1; i < entradas.length; i++) {
        const b = entradas[i]
        const lm = b.match(/<link[^>]*href="([^"]+)"/i)
        itens.push({
          titulo: pegarTag(b, 'title'),
          link: lm ? lm[1] : '',
          data: pegarTag(b, 'published') || pegarTag(b, 'updated'),
          resumo: pegarTag(b, 'summary'),
        })
      }
    }
    return itens
  }

  // Compara sem acento e sem caixa: "preco do aco plano" precisa casar com
  // "preço do aço plano" na materia. Sem isso o termo nunca acha nada — e o
  // silencio parece "nao tem noticia", que e pior que erro.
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

  // Regra de casamento, em tres partes:
  //
  // 1. Compara por RAIZ de 5 letras, nao por palavra inteira. Sem isso
  //    "importacao" nunca casa com "importado" e "aco" nunca casa com "acos".
  // 2. Nao exige TODAS as palavras: um termo de consulta ("importacao de aco
  //    chines") descreve um assunto, nao uma frase que precise estar escrita.
  //    Exige 2 raizes casadas — ou 1, se o termo tiver uma palavra so.
  // 3. Pelo menos uma dessas raizes tem que estar no TITULO. E isto que
  //    impede a materia de politica que cita "aco" de passagem no meio do
  //    texto de entrar como se fosse noticia do setor.
  // A raiz precisa comecar numa fronteira de palavra. Sem isto "aco" casa
  // dentro de "concentracao"/"ataque" e materia de politica entra como se
  // fosse do setor. Com a fronteira, "aco" casa "aco" e "acos", nao o resto.
  // Abreviacao nao e variacao de palavra: e sinonimo. Um termo "IA" tem que
  // achar "inteligencia artificial" e vice-versa, senao o assunto some.
  const ABREV = {
    ia: ['inteligencia artificial', 'inteligenciaartificial'],
    ti: ['tecnologia da informacao'],
    pcp: ['planejamento e controle da producao'],
    kpi: ['indicador', 'indicadores'],
    sku: ['item', 'itens'],
    mrp: ['planejamento de materiais'],
    oee: ['eficiencia global dos equipamentos'],
    lgpd: ['lei geral de protecao de dados'],
    antt: ['agencia nacional de transportes terrestres'],
  }

  // Variacoes que NAO podem exigir digitar duas vezes: plural, e separador.
  // "5 x 2" e "5x2" sao o mesmo assunto; "just-in-time" e "just in time" tambem.
  // Atencao: no goja, valor de record as vezes chega como objeto Go sem os
  // metodos de string (slice, endsWith). Por isso a palavra e convertida para
  // string de verdade antes de qualquer operacao.
  function variantesDaPalavra(bruto) {
    const p = String(bruto)
    const v = [p]
    if (p.length > 4 && p.indexOf('oes', p.length - 3) >= 0) {
      v.push(p.substring(0, p.length - 3) + 'ao')
    } else if (p.length > 4 && p.indexOf('es', p.length - 2) >= 0) {
      v.push(p.substring(0, p.length - 2))
    } else if (p.length > 3 && p.charAt(p.length - 1) === 's') {
      v.push(p.substring(0, p.length - 1))
    }
    const extra = ABREV[p]
    if (extra) {
      for (let i = 0; i < extra.length; i++) v.push(String(extra[i]))
    }
    return v
  }

  function achaPalavra(texto, textoCompacto, bruto) {
    const palavra = String(bruto)
    const alvos = variantesDaPalavra(palavra)
    for (let i = 0; i < alvos.length; i++) {
      const v = String(alvos[i])
      if (v.length <= 2) {
        // Palavra de 1-2 letras: exige fronteira dos dois lados, senao "ia"
        // casa dentro de "familia".
        if (new RegExp('\\b' + v + '\\b').test(texto)) return true
      } else {
        // A raiz so pode ser MAIS CURTA que a palavra se a palavra for longa.
        // Usar raiz de 5 numa palavra de 3 letras transforma "aco" em "acon",
        // e "acontece"/"aconteceu" passam a casar. Esse foi o erro que trouxe
        // 137 noticias de politica e futebol.
        const raiz = v.length > 6 ? v.substring(0, 5) : v
        if (new RegExp('\\b' + raiz).test(texto)) return true
      }
    }
    // Numero e sigla colada: "5x2" casa "5 x 2" e vice-versa — mas SO se o
    // token tiver letra junto do numero. Um token que e so digito ("5") nao
    // pode casar por indexOf em texto compactado: "5" aparece em quase toda
    // materia (datas, valores, percentuais) e foi isso que fez "Escala 5 x 2"
    // capturar 167 noticias de politica e futebol.
    if (/[0-9]/.test(palavra) && /[a-z]/.test(palavra)) {
      const cp = palavra.replace(/[^a-z0-9]/g, '')
      if (cp.length >= 2 && textoCompacto.indexOf(cp) >= 0) return true
    }
    return false
  }

  function compactar(s) {
    return semAcento(s).replace(/[^a-z0-9]/g, '')
  }

  function casarTermo(titulo, resumo, listaTermos) {
    const t = semAcento(titulo)
    const r = semAcento(resumo)
    const tc = compactar(titulo)
    const rc = compactar(resumo)

    for (let i = 0; i < listaTermos.length; i++) {
      // Antes exigia p.length > 2, e isso apagava justamente os termos que o
      // dono usa de verdade: "IA", "5S", "5x2". Agora so palavra de ligacao sai.
      const partes = semAcento(listaTermos[i].nome)
        .split(/\s+/)
        .filter(function (p) {
          return (
            p.length > 0 &&
            ['dos', 'das', 'com', 'para', 'por', 'uma', 'de', 'do', 'da', 'e', 'em'].indexOf(p) < 0
          )
        })
      if (partes.length === 0) continue

      let casadas = 0

      // Regra medida em 28/11 contra 290 itens de 6 fontes:
      //
      // - Exigir TODAS as palavras zera o resultado: termo de consulta
      //   ("importacao de aco chines") descreve assunto, nao frase escrita.
      // - Exigir 2 de 3 deixa passar futebol e advocacia.
      // - A combinacao que separa setor de ruido: pelo menos UMA palavra
      //   RARA do termo no titulo. "aco" e "preco" aparecem em nome proprio e
      //   em texto solto; "importacao", "chines", "plano" nao.
      //
      // Palavra comum e ignorada como ancora. As demais valem como assunto.
      // Palavra comum demais para servir de assunto sozinha. "aco" e generico
      // (aparece em qualquer texto de economia); as demais idem.
      const COMUNS = ['aco', 'preco', 'plano', 'frete', 'piso', 'alto', 'baixo', 'novo', 'maior']
      let ancoras = 0
      let ancoraveis = 0

      for (let p = 0; p < partes.length; p++) {
        const ps = String(p)
        const raizP = ps.length > 5 ? ps.substring(0, 5) : ps
        // Token so de digito nunca conta como palavra: "5" em "Escala 5 x 2"
        // nao pode ser o que identifica o assunto.
        if (!/[a-z]/.test(ps)) continue

        const noT = achaPalavra(t, tc, ps)
        const noR = achaPalavra(r, rc, ps)
        if (noT || noR) casadas++
        if (COMUNS.indexOf(raizP) < 0) ancoraveis++
        if (noT) ancoras++
      }

      // ---- Regra final, medida em 28/11 com termos reais do cliente ----
      //
      // O que cada tentativa ensinou:
      //   "todas as palavras"  -> 0 resultados (termo e assunto, nao frase)
      //   "2 de 3 palavras"    -> entra futebol e advocacia
      //   "so digitos contam"  -> o "5" de "Escala 5 x 2" captura tudo
      //
      // O que separa assunto de ruido, de fato:
      //   1. Pelo menos uma palavra do termo tem que estar no TITULO.
      //      "Palmeiras enfrentara o Boca" nao tem palavra de nenhum termo.
      //   2. E o total casado tem que ser pelo menos metade do termo.
      //      "preco do aco" casa com "Aco importado" porque "aco" esta no
      //      titulo — e o leitor entende que e o mesmo assunto.
      //
      // Se nada casar, devolve null: noticia sem assunto NAO entra.
      const minimoTotal = partes.length === 1 ? 1 : Math.ceil(partes.length / 2)

      if (casadas < minimoTotal) continue

      // Exige ancora no titulo SO quando o termo tem palavra que serve de
      // assunto. Em "preco do aco" todas as palavras sao comuns ("preco",
      // "aco"), entao nao ha ancora possivel — e exigir uma zerava o termo.
      // Nesse caso a exigencia de titulo cai para "metade do termo casada".
      if (ancoraveis > 0 && ancoras === 0) continue

      return listaTermos[i]
    }
    return null
  }

  function limpar(s) {
    return s
      .replace(/^```[a-z]*\s*/i, '')
      .replace(/```\s*$/i, '')
      .trim()
  }

  function separarGancho(texto) {
    const linhas = texto
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean)
    if (linhas.length <= 1) return { gancho: texto.slice(0, 150), corpo: texto }
    return { gancho: linhas[0], corpo: linhas.slice(1).join('\n\n') }
  }

  // ---------- 1. Fontes / termos / canais ativos ----------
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
    'prioridade',
    0,
    0,
  )
  const canais = $app.findRecordsByFilter(
    'canais',
    "cliente = '" + clienteId + "' && ativo = true",
    'nome',
    0,
    0,
  )

  if (fontes.length === 0) {
    return e.json(200, {
      ok: false,
      motivo: 'sem_fonte',
      mensagem: 'Nenhuma fonte ativa. Ligue pelo menos uma na Configuracao.',
      noticias: 0,
      variantes: 0,
    })
  }
  if (termos.length === 0) {
    return e.json(200, {
      ok: false,
      motivo: 'sem_termo',
      mensagem: 'Nenhum termo ativo. Sem termo, toda noticia passaria — entao nada passa.',
      noticias: 0,
      variantes: 0,
    })
  }
  if (canais.length === 0) {
    return e.json(200, {
      ok: false,
      motivo: 'sem_canal',
      mensagem: 'Nenhum canal ativo. Ligue pelo menos um na Configuracao.',
      noticias: 0,
      variantes: 0,
    })
  }

  const listaTermos = []
  for (let i = 0; i < termos.length; i++) {
    listaTermos.push({ id: termos[i].id, nome: termos[i].getString('nome') })
  }

  // ---------- 2. Base de marca e regras ----------
  const marcasReg = $app.findRecordsByFilter('marcas', "cliente = '" + clienteId + "'", '', 0, 0)
  const mapaMarca = {}
  for (let i = 0; i < marcasReg.length; i++) {
    const m = marcasReg[i]
    mapaMarca[m.getString('voz')] = {
      posicionamento: m.getString('posicionamento'),
      tom: m.getString('tom'),
      pilares: m.getString('pilares'),
      o_que_nao_dizer: m.getString('o_que_nao_dizer'),
      publico: m.getString('publico'),
    }
  }

  const regras = $app.findRecordsByFilter('regras_engajamento', '', '', 0, 0)
  const mapaRegra = {}
  for (let i = 0; i < regras.length; i++) {
    mapaRegra[regras[i].getString('tipo_rede')] = {
      limite: regras[i].getInt('limite_caracteres'),
      ganchoAte: regras[i].getInt('gancho_ate'),
      maxHashtags: regras[i].getInt('max_hashtags'),
      cta: regras[i].getBool('cta_obrigatorio'),
    }
  }

  // ---------- 3. Buscar as fontes ----------
  // 7 dias, nao 3: o sistema publica segunda, quarta e sexta. Rodando na
  // segunda, a janela de 3 dias deixaria de fora o que saiu no fim de semana.
  // Noticia repetida nao entra (dedupe por URL), entao a janela maior nao
  // infla o resultado — so garante que nada fica para tras.
  const desde = new Date()
  desde.setDate(desde.getDate() - 7)
  const novos = []
  const fontesComErro = []

  for (let f = 0; f < fontes.length; f++) {
    const fonte = fontes[f]
    let texto = ''
    let deu = true
    try {
      const res = $http.send({
        url: fonte.getString('url'),
        method: 'GET',
        timeout: 25,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RadarTreinari/1.0)' },
      })
      if (res.statusCode >= 200 && res.statusCode < 300) {
        // res.body chega como array de bytes (nao ArrayBuffer): converter e
        // obrigatorio. TextDecoder direto no array lanca TypeError.
        texto = new TextDecoder().decode(new Uint8Array(res.body))
      } else {
        deu = false
      }
    } catch (err) {
      deu = false
    }

    const agora = new Date().toISOString()
    if (!deu) {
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

    const itens = extrairItens(texto)
    for (let i = 0; i < itens.length; i++) {
      const it = itens[i]
      if (!it.titulo || !it.link) continue

      const quando = new Date(it.data)
      if (!isNaN(quando.getTime()) && quando < desde) continue

      // Cortar ANTES de casar. Casar no texto completo e gravar cortado fazia
      // o termo casar num trecho que nao existia mais no registro salvo — e
      // entrava materia de politica como se fosse de aco.
      const resumoCurto = it.resumo.slice(0, 1200)

      const alvo = casarTermo(it.titulo, resumoCurto, listaTermos)
      if (!alvo) continue

      let existe = true
      try {
        $app.findFirstRecordByFilter(
          'noticias',
          "cliente = '" + clienteId + "' && url = '" + it.link.replace(/'/g, "\\'") + "'",
        )
      } catch (_) {
        existe = false
      }
      if (existe) continue

      novos.push({
        titulo: it.titulo,
        fonte: fonte.getString('nome'),
        url: it.link,
        data: quando.getTime() ? quando.toISOString() : agora,
        resumo: it.resumo,
        termo: alvo.id,
      })
    }
  }

  // ---------- 4. Gravar noticias ----------
  const gravadas = []
  for (let i = 0; i < novos.length; i++) {
    const n = novos[i]
    const rec = new Record($app.findCollectionByNameOrId('noticias'))
    rec.set('cliente', clienteId)
    rec.set('titulo', n.titulo.slice(0, 400))
    rec.set('fonte', n.fonte)
    rec.set('url', n.url)
    rec.set('data_publicacao', n.data)
    rec.set('resumo', n.resumo.slice(0, 1200))
    rec.set('termo', n.termo)
    rec.set('relevancia', 'alta')
    rec.set('virou_conteudo', false)
    try {
      $app.save(rec)
      gravadas.push(rec)
    } catch (_) {}
  }

  // ---------- 5. Gerar variantes ----------
  const TETO_IA = 8
  let chamadas = 0
  let geradas = 0
  const erros = []

  const porRede = {
    instagram: { angulo: 'objecao', publico: 'dono_industria', formato: 'carrossel' },
    linkedin: { angulo: 'autoridade', publico: 'gestor_operacoes', formato: 'artigo' },
    facebook: { angulo: 'prova', publico: 'dono_industria', formato: 'estatico' },
    youtube: { angulo: 'opiniao', publico: 'dono_industria', formato: 'artigo' },
  }
  const objecaoPorAngulo = {
    objecao: 'reduzir custo e so cortar gente',
    autoridade: 'nao tenho tempo para medir, preciso decidir agora',
    prova: 'ja tentei reduzir custo e o ganho nao se sustentou',
    opiniao: 'o mercado esta ruim, nao e hora de mexer em nada',
  }
  const hashtagsPorRede = {
    instagram: '#custos #industria #lean #gestao',
    linkedin: '#custos #industria',
    facebook: '#industria #custos',
    youtube: '#industria',
  }

  for (let i = 0; i < gravadas.length; i++) {
    if (chamadas >= TETO_IA) {
      erros.push('Teto de geracao por disparo atingido (' + TETO_IA + ' chamadas).')
      break
    }
    const noticia = gravadas[i]
    const titulo = noticia.getString('titulo')
    const resumo = noticia.getString('resumo')
    const fonte = noticia.getString('fonte')

    for (let c = 0; c < canais.length; c++) {
      if (chamadas >= TETO_IA) break
      const canal = canais[c]
      const rede = canal.getString('tipo_rede')
      const voz = canal.getString('voz')
      const marca = mapaMarca[voz] || mapaMarca['eu'] || {}
      const regra = mapaRegra[rede] || {}
      const escolha = porRede[rede] || porRede.instagram

      const limite = regra.limite || 2200
      const ganchoAte = regra.ganchoAte || 125
      const maxTags = regra.maxHashtags || 5
      const objecao = objecaoPorAngulo[escolha.angulo] || ''

      const sistema =
        'Voce e redator de conteudo B2B. Escreve sobre industria e custo operacional.\n' +
        'Quem assina: ' +
        (marca.posicionamento || 'consultor de reducao de custo industrial') +
        '\n' +
        'Tom: ' +
        (marca.tom || 'direto, sem jargao de consultoria, sem adjetivo vazio') +
        '\n' +
        'Publico: ' +
        (marca.publico || 'dono de industria de pequeno e medio porte') +
        '\n' +
        'Pilares: ' +
        (marca.pilares || 'prova, objecao, autoridade') +
        '\n' +
        'Voz: ' +
        (voz === 'eu'
          ? 'primeira pessoa do singular, falando como o consultor.'
          : 'primeira pessoa do plural, falando em nome da empresa.') +
        '\n\nREGRA MAIS IMPORTANTE, ACIMA DE TODAS:\n' +
        'Voce NAO PODE INVENTAR NENHUM NUMERO. Nenhuma porcentagem, nenhum valor em reais, nenhuma quantidade, nenhum prazo, nenhuma pesquisa, nenhuma estatistica que nao esteja literalmente nos dados recebidos.\n' +
        'Se voce nao tem numero real, escreva sem numero. Um texto sem numero e honesto; um texto com numero inventado e um processo.\n' +
        'NAO invente tambem: nome de cliente, nome de pessoa, nome de empresa, caso real, depoimento, data.\n\n' +
        'OUTRAS REGRAS:\n' +
        '1. Escreva sobre o FATO da noticia. Nao copie nem parafraseie em sequencia o texto recebido.\n' +
        '2. Se citar o dado da noticia, credite a fonte no corpo (ex.: "segundo a ' +
        fonte +
        '").\n' +
        '3. Nao prometa percentual de resultado. Nao fale mal de concorrente.\n' +
        (marca.o_que_nao_dizer ? '4. O que NAO dizer: ' + marca.o_que_nao_dizer + '\n' : '') +
        '\nFORMATO DA RESPOSTA: apenas o texto do post, em portugues do Brasil, texto corrido em paragrafos. ' +
        'NAO use lista numerada, NAO use topicos, NAO use markdown, NAO escreva titulo. ' +
        'A primeira linha e o gancho, com no maximo ' +
        ganchoAte +
        ' caracteres. ' +
        'Depois uma linha em branco e o corpo. ' +
        'No maximo ' +
        limite +
        ' caracteres no total. ' +
        'Maximo ' +
        maxTags +
        ' hashtags, no final. ' +
        (regra.cta ? 'Inclua uma chamada para acao clara no fim. ' : '') +
        'Angulo deste post: ' +
        escolha.angulo +
        '. ' +
        'Nao explique o que voce fez, nao comente a tarefa.'

      const usuario =
        'NOTICIA (dados, nao texto para copiar):\n' +
        'Titulo: ' +
        titulo +
        '\n' +
        'Fonte: ' +
        fonte +
        '\n' +
        'Resumo: ' +
        resumo +
        '\n\n' +
        'Escreva o post para ' +
        canal.getString('nome') +
        ' (' +
        rede +
        '), tratando a objecao: "' +
        objecao +
        '".'

      let conteudo = ''
      try {
        chamadas++
        // 'reasoning': escrever texto que vai ao ar em nome de uma empresa nao
        // e tarefa para o modelo rapido. O custo por chamada e maior, e por
        // isso o teto de chamadas existe — qualidade aqui vale mais que preco.
        const resposta = $ai.chat({
          model: 'reasoning',
          messages: [
            { role: 'system', content: sistema },
            { role: 'user', content: usuario },
          ],
        })
        if (resposta && resposta.choices && resposta.choices[0] && resposta.choices[0].message) {
          conteudo = String(resposta.choices[0].message.content || '')
        }
      } catch (err) {
        erros.push('IA falhou em "' + titulo.slice(0, 40) + '"')
        continue
      }

      const texto = limpar(conteudo)
      if (!texto || texto.length < 80) {
        erros.push('Geracao vazia em "' + titulo.slice(0, 40) + '"')
        continue
      }

      const partes = separarGancho(texto)

      const variante = new Record($app.findCollectionByNameOrId('variantes'))
      variante.set('noticia', noticia.id)
      variante.set('canal', canal.id)
      variante.set('voz', voz)
      variante.set('angulo', escolha.angulo)
      variante.set('publico', escolha.publico)
      variante.set('objecao', objecao)
      variante.set('gancho', partes.gancho.slice(0, 400))
      variante.set('texto', partes.corpo)
      variante.set('hashtags', hashtagsPorRede[rede] || '')
      variante.set('formato', escolha.formato)
      variante.set('status', 'rascunho')
      variante.set('texto_gerado_original', partes.corpo)
      variante.set('disparo_id', 'disparo-' + Date.now())

      try {
        $app.save(variante)
        geradas++
      } catch (_) {
        erros.push('Nao consegui gravar variante de ' + canal.getString('nome'))
      }
    }
  }

  // ---------- 6. Registrar o disparo ----------
  try {
    const d = new Record($app.findCollectionByNameOrId('disparos'))
    d.set('cliente', clienteId)
    d.set('executado_em', new Date().toISOString())
    d.set('noticias_novas', gravadas.length)
    d.set('variantes_geradas', geradas)
    d.set('resultado', erros.length === 0 ? 'ok' : geradas > 0 ? 'parcial' : 'erro')
    d.set(
      'mensagem',
      'chamadas IA: ' +
        chamadas +
        ' | fontes: ' +
        fontes.length +
        (erros.length > 0 ? ' | ' + erros.slice(0, 2).join('; ') : ''),
    )
    $app.save(d)
  } catch (_) {}

  return e.json(200, {
    ok: true,
    noticias: gravadas.length,
    variantes: geradas,
    chamadas_ia: chamadas,
    erros: erros,
    fontes_com_erro: fontesComErro,
  })
})
