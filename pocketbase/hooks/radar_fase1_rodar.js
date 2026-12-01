// Radar — Fase 1: rota manual POST /backend/v1/fase1/rodar (exige TESTE_KEY).
// Mesma logica do cron. GERADO por work/fase1/gerador.js.
routerAdd('POST', '/backend/v1/fase1/rodar', (e) => {
  function naoEncontrado(v) {
    return v === null || v === undefined || String(v).trim() === ''
      ? 'nao_encontrado'
      : String(v).trim()
  }
  function desfazerEntidades(s) {
    return String(s)
      .replace(/&#(\d+);/g, function (_, n) {
        return String.fromCharCode(parseInt(n, 10))
      })
      .replace(/&#x([0-9a-fA-F]+);/g, function (_, n) {
        return String.fromCharCode(parseInt(n, 16))
      })
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
  }
  function tiraCdata(s) {
    return String(s || '')
      .replace(/<!\[CDATA\[/g, '')
      .replace(/\]\]>/g, '')
  }
  function tiraTagsHtml(s) {
    var t = String(s || '')
    t = t.replace(/<\s*(script|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, ' ')
    t = t.replace(/<\s*br\s*\/?>/gi, ' ')
    t = t.replace(/<\s*\/\s*p\s*>/gi, ' ')
    t = t.replace(/<[^>]*>/g, ' ')
    t = desfazerEntidades(t)
    t = t.replace(/[\s\u00a0]+/g, ' ')
    return t.replace(/^\s+|\s+$/g, '')
  }
  function pegarTag(bloco, tag) {
    var esc = String(tag).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    var re = new RegExp('<' + esc + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\s*/\\s*' + esc + '\\s*>', 'i')
    var m = re.exec(bloco)
    if (!m) return ''
    return tiraCdata(m[1]).replace(/^\s+|\s+$/g, '')
  }
  function parsearItens(xml) {
    var itens = []
    var re = /<\s*item(?:\s[^>]*)?>([\s\S]*?)<\s*\/\s*item\s*>/gi
    var m
    while ((m = re.exec(xml)) !== null) {
      var b = m[1]
      itens.push({
        titulo: tiraTagsHtml(pegarTag(b, 'title')),
        link: pegarTag(b, 'link').replace(/^\s+|\s+$/g, ''),
        description: pegarTag(b, 'description'),
        contentEncoded: pegarTag(b, 'content:encoded'),
        content: pegarTag(b, 'content'),
        pubDate: pegarTag(b, 'pubDate'),
        author: pegarTag(b, 'author') || pegarTag(b, 'dc:creator'),
      })
    }
    return itens
  }
  function textoDoItem(it) {
    var ce = tiraTagsHtml(it.contentEncoded)
    if (ce !== '') return ce
    var de = tiraTagsHtml(it.description)
    if (de !== '') return de
    return tiraTagsHtml(it.content)
  }
  function normalizarTitulo(t) {
    var s = String(t || '').toLowerCase()
    var mapa = {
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
    var out = ''
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i)
      out += mapa[c] !== undefined ? mapa[c] : c
    }
    out = out.replace(/[^a-z0-9 ]/g, ' ')
    out = out.replace(/\s+/g, ' ')
    return out.replace(/^\s+|\s+$/g, '')
  }
  function lerConfig() {
    var cfg = {}
    var recs = $app.findRecordsByFilter('extracoes_config', '', '', 300, 0)
    for (var i = 0; i < recs.length; i++) {
      cfg[recs[i].getString('chave')] = recs[i].getString('valor')
    }
    return cfg
  }
  function registrarErro(idNoticia, etapa, codigo, mensagem, payload) {
    try {
      var col = $app.findCollectionByNameOrId('extracoes_erros')
      var r = new Record(col)
      r.set('id_noticia', String(idNoticia || ''))
      r.set('timestamp', new Date().toISOString())
      r.set('etapa', String(etapa))
      r.set('codigo_erro', String(codigo || ''))
      r.set('mensagem', String(mensagem || '').substring(0, 2000))
      r.set('payload_bruto', String(payload || '').substring(0, 20000))
      r.set('resolvido', false)
      $app.save(r)
    } catch (e) {
      console.error('falha ao gravar erro: ' + e)
    }
  }
  function confiancaNormal(v) {
    var n = Number(v)
    if (isNaN(n)) return 0
    if (n > 1 && n <= 100) n = n / 100
    if (n < 0) n = 0
    if (n > 1) n = 1
    return n
  }
  function comoJson(texto) {
    var t = String(texto || '')
      .replace(/^\s+/, '')
      .replace(/\s+$/, '')
    if (t.indexOf('```') === 0) {
      t = t.replace(/^```[a-zA-Z]*\s*/, '').replace(/\s*```$/, '')
    }
    var ini = t.indexOf('{')
    var fim = t.lastIndexOf('}')
    if (ini > 0 || fim < t.length - 1) {
      if (ini >= 0 && fim > ini) t = t.substring(ini, fim + 1)
    }
    return JSON.parse(t)
  }
  function listaTexto(v) {
    if (v === null || v === undefined) return ''
    if (typeof v === 'string') return v
    try {
      return JSON.stringify(v)
    } catch (_) {
      return String(v)
    }
  }
  function paraData(v) {
    var s = String(v || '').replace(/^\s+|\s+$/g, '')
    if (s === '') return ''
    if (s.indexOf(',') > 0) {
      var d = new Date(s)
      if (!isNaN(d.getTime())) return d.toISOString()
    }
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(s)) {
      var d2 = new Date(s + '-03:00')
      if (!isNaN(d2.getTime())) return d2.toISOString()
    }
    var d3 = new Date(s)
    return isNaN(d3.getTime()) ? '' : d3.toISOString()
  }
  function rodarCaptura() {
    var cfg = lerConfig()
    var minChars = Number(cfg['min_chars_texto'] || 400)
    var limite = Number(cfg['limite_itens_por_feed'] || 5)
    var pausa = Number(cfg['pausa_entre_feeds_ms'] || 8000)
    var corte = Number(cfg['parar_se_confianca_abaixo'] || 0.6)
    var versaoPrompt = String(cfg['versao_prompt'] || '1.1')
    var modelo = String(cfg['modelo'] || 'fast')
    var feeds = $app.findRecordsByFilter('extracoes_feeds', 'ativo = true', 'ordem', 50, 0)
    var resumo = {
      feeds: feeds.length,
      itens: 0,
      gravadas: 0,
      ignoradas: 0,
      promovidas: 0,
      duplicadas: 0,
      fatos: 0,
      erros: 0,
    }
    var blocos = {}
    try {
      var pr = $app.findRecordsByFilter('extracoes_prompt', '', '', 50, 0)
      for (var p = 0; p < pr.length; p++)
        blocos[pr[p].getString('id_bloco')] = pr[p].getString('conteudo')
    } catch (e) {
      registrarErro(
        '',
        'extracao',
        'prompt',
        'Nao consegui ler a colecao extracoes_prompt: ' + e,
        '',
      )
      resumo.erros++
    }
    var promptSistema = blocos['SISTEMA'] || ''
    var promptUsuario = blocos['USUARIO'] || ''
    for (var f = 0; f < feeds.length; f++) {
      var feed = feeds[f]
      var nome = feed.getString('nome')
      var url = feed.getString('url')
      if (f > 0) {
        try {
          console.log('pausa de ' + pausa + 'ms antes de ' + nome)
        } catch (_) {}
      }
      var resposta = null
      try {
        resposta = $http.send({
          url: url,
          method: 'GET',
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
            Accept: 'application/rss+xml, application/xml, text/xml, */*',
          },
          timeout: 30,
        })
      } catch (e) {
        registrarErro('', 'http', 'transporte', 'Falha de transporte em ' + nome + ': ' + e, url)
        resumo.erros++
        continue
      }
      if (!resposta || resposta.statusCode < 200 || resposta.statusCode >= 300) {
        registrarErro(
          '',
          'http',
          String(resposta ? resposta.statusCode : 'sem resposta'),
          'Feed ' + nome + ' respondeu fora de 2xx',
          url,
        )
        resumo.erros++
        continue
      }
      // O corpo chega como ARRAY de bytes (goja []uint8). TextDecoder exige
      // TypedArray: sem o Uint8Array ele lanca TypeError e o XML some.
      var xml = ''
      try {
        if (typeof resposta.body === 'string') {
          xml = resposta.body
        } else if (resposta.body && typeof resposta.body.length === 'number') {
          var n = resposta.body.length
          var u8 = new Uint8Array(n)
          for (var k = 0; k < n; k++) u8[k] = resposta.body[k] & 255
          xml = new TextDecoder('utf-8').decode(u8)
        } else {
          xml = String(resposta.body)
        }
      } catch (e) {
        xml = ''
      }
      if (xml === '' || xml.indexOf('<') < 0) {
        registrarErro(
          '',
          'http',
          'xml_invalido',
          'Feed ' + nome + ' veio vazio ou sem XML',
          String(xml).substring(0, 500),
        )
        resumo.erros++
        continue
      }
      var itens = []
      try {
        itens = parsearItens(xml)
      } catch (e) {
        registrarErro(
          '',
          'http',
          'parse_xml',
          'Nao consegui ler o XML de ' + nome + ': ' + e,
          xml.substring(0, 500),
        )
        resumo.erros++
        continue
      }
      if (itens.length === 0) {
        registrarErro(
          '',
          'http',
          'sem_itens',
          'Feed ' + nome + ' nao trouxe nenhum item',
          xml.substring(0, 500),
        )
        resumo.erros++
        continue
      }
      var usar = itens.length > limite ? itens.slice(0, limite) : itens
      for (var i = 0; i < usar.length; i++) {
        var it = usar[i]
        resumo.itens++
        var texto = textoDoItem(it)
        var agora = new Date().toISOString()
        var idNoticia =
          'not_' + String(new Date().getTime()) + '_' + f + '_' + i + '_' + resumo.itens
        var dataPub = paraData(it.pubDate)
        var existente = null
        try {
          var porUrl = $app.findRecordsByFilter(
            'extracoes_noticias',
            "url = '" + String(it.link).split("'").join('') + "'",
            '',
            1,
            0,
          )
          existente = porUrl.length > 0 ? porUrl[0] : null
        } catch (e) {
          existente = null
        }
        if (existente !== null) {
          var statusAntigo = existente.getString('status_extracao')
          if (statusAntigo !== 'ignorada' || texto.length < minChars) {
            resumo.duplicadas++
            continue
          }
          try {
            existente.set('titulo', it.titulo)
            existente.set('texto', texto)
            if (dataPub !== '') existente.set('data_publicacao', dataPub)
            existente.set('autor', naoEncontrado(it.author))
            existente.set('status_extracao', 'pendente')
            $app.save(existente)
            idNoticia = existente.getString('id_noticia')
            resumo.promovidas++
          } catch (e) {
            registrarErro(
              idNoticia,
              'gravacao',
              'promocao',
              'Nao promovi a linha ignorada: ' + e,
              it.link,
            )
            resumo.erros++
            continue
          }
          var jaGravada = true
        } else {
          var jaGravada = false
        }
        if (!jaGravada && texto.length < minChars) {
          try {
            var colN = $app.findCollectionByNameOrId('extracoes_noticias')
            var rn = new Record(colN)
            rn.set('id_noticia', idNoticia)
            rn.set('data_captura', agora)
            rn.set('veiculo', nome)
            rn.set('titulo', it.titulo)
            rn.set('url', it.link)
            if (dataPub !== '') rn.set('data_publicacao', dataPub)
            rn.set('autor', naoEncontrado(it.author))
            rn.set('texto', texto)
            rn.set('status_extracao', 'ignorada')
            $app.save(rn)
            resumo.ignoradas++
          } catch (e) {
            registrarErro(
              idNoticia,
              'gravacao',
              'noticia_ignorada',
              'Nao gravei a linha ignorada: ' + e,
              it.link,
            )
            resumo.erros++
          }
          continue
        }
        if (!jaGravada) {
          var hashCalc = $security.sha256(normalizarTitulo(it.titulo))
          var jaTemHash = false
          try {
            var porHash = $app.findRecordsByFilter(
              'extracoes_noticias',
              "hash_conteudo = '" + hashCalc + "'",
              '',
              1,
              0,
            )
            jaTemHash = porHash.length > 0
          } catch (e) {
            jaTemHash = false
          }
          if (jaTemHash) {
            resumo.duplicadas++
            continue
          }
        }
        if (!jaGravada) {
          try {
            var colN2 = $app.findCollectionByNameOrId('extracoes_noticias')
            var rn2 = new Record(colN2)
            rn2.set('id_noticia', idNoticia)
            rn2.set('data_captura', agora)
            rn2.set('veiculo', nome)
            rn2.set('titulo', it.titulo)
            rn2.set('url', it.link)
            if (dataPub !== '') rn2.set('data_publicacao', dataPub)
            rn2.set('autor', naoEncontrado(it.author))
            rn2.set('texto', texto)
            rn2.set('hash_conteudo', hashCalc)
            rn2.set('status_extracao', 'pendente')
            $app.save(rn2)
            resumo.gravadas++
          } catch (e) {
            registrarErro(idNoticia, 'gravacao', 'noticia', 'Nao gravei a noticia: ' + e, it.link)
            resumo.erros++
            continue
          }
        }
        if (promptSistema === '' || promptUsuario === '') {
          registrarErro(
            idNoticia,
            'extracao',
            'prompt_vazio',
            'Bloco SISTEMA ou USUARIO vazio em extracoes_prompt',
            '',
          )
          resumo.erros++
          continue
        }
        var entrada = promptUsuario
          .split('{{veiculo}}')
          .join(nome)
          .split('{{data_publicacao}}')
          .join(dataPub === '' ? 'nao_encontrado' : dataPub)
          .split('{{titulo}}')
          .join(it.titulo)
          .split('{{texto}}')
          .join(texto)
        var respostaIA = null
        try {
          respostaIA = $ai.chat({
            model: 'fast',
            messages: [
              { role: 'system', content: promptSistema },
              { role: 'user', content: entrada },
            ],
          })
        } catch (e) {
          registrarErro(
            idNoticia,
            'extracao',
            'modelo',
            'A chamada ao modelo falhou: ' + e,
            texto.substring(0, 500),
          )
          resumo.erros++
          continue
        }
        var conteudo = ''
        try {
          conteudo = respostaIA.choices[0].message.content
        } catch (e) {
          conteudo = ''
        }
        if (conteudo === '') {
          registrarErro(
            idNoticia,
            'extracao',
            'resposta_vazia',
            'O modelo nao devolveu conteudo',
            JSON.stringify(respostaIA).substring(0, 1000),
          )
          resumo.erros++
          continue
        }
        var fato = null
        try {
          fato = comoJson(conteudo)
        } catch (e) {
          registrarErro(
            idNoticia,
            'parse_json',
            'json',
            'Resposta nao e JSON valido: ' + e,
            conteudo.substring(0, 1500),
          )
          resumo.erros++
          continue
        }
        var conf = confiancaNormal(fato.confianca)
        var statusFato = conf < corte ? 'revisar' : 'extraido'
        var tokensTotal = 0
        try {
          var u = respostaIA.usage
          if (u) tokensTotal = Number(u.prompt_tokens || 0) + Number(u.completion_tokens || 0)
        } catch (e) {
          tokensTotal = 0
        }
        var numeros = fato.numeros
        var datas = fato.datas
        var qtdNumeros = 0
        try {
          qtdNumeros = Array.isArray(numeros) ? numeros.length : 0
        } catch (e) {
          qtdNumeros = 0
        }
        try {
          var colF = $app.findCollectionByNameOrId('extracoes_fatos')
          var rf = new Record(colF)
          rf.set(
            'id_fato',
            'fato_' + String(new Date().getTime()) + '_' + f + '_' + i + '_' + resumo.fatos,
          )
          rf.set('id_noticia', idNoticia)
          rf.set('url', it.link)
          rf.set('veiculo', nome)
          rf.set('data_extracao', new Date().toISOString())
          rf.set('fato_principal', String(fato.fato_principal || naoEncontrado('')))
          rf.set('numeros_json', listaTexto(numeros === undefined ? [] : numeros))
          rf.set('datas_json', listaTexto(datas === undefined ? [] : datas))
          rf.set('qtd_numeros', qtdNumeros)
          rf.set('atores', listaTexto(fato.atores === undefined ? [] : fato.atores))
          rf.set('citacao', String(fato.citacao || naoEncontrado('')))
          rf.set('contexto', String(fato.contexto || naoEncontrado('')))
          rf.set('veiculo_citado', String(fato.veiculo_citado || naoEncontrado('')))
          rf.set('afirmacao_tipo', String(fato.afirmacao_tipo || naoEncontrado('')))
          rf.set(
            'campos_ausentes',
            listaTexto(fato.campos_ausentes === undefined ? [] : fato.campos_ausentes),
          )
          rf.set('confianca', conf)
          rf.set('versao_prompt', versaoPrompt)
          rf.set('modelo', modelo)
          rf.set('tokens_total', tokensTotal)
          rf.set('status_fato', statusFato)
          $app.save(rf)
          resumo.fatos++
        } catch (e) {
          registrarErro(
            idNoticia,
            'gravacao',
            'fato',
            'Nao gravei o fato: ' + e,
            conteudo.substring(0, 1000),
          )
          resumo.erros++
          continue
        }
        try {
          var nt = $app.findFirstRecordByFilter(
            'extracoes_noticias',
            "id_noticia = '" + idNoticia + "'",
          )
          nt.set('status_extracao', 'extraida')
          $app.save(nt)
        } catch (e) {
          registrarErro(idNoticia, 'gravacao', 'status_noticia', 'Nao atualizei o status: ' + e, '')
          resumo.erros++
        }
      }
    }
    return resumo
  }
  const esperada = $secrets.get('TESTE_KEY') || ''
  const corpo = e.requestInfo().body || {}
  const enviada = String(corpo.chave || '')
  if (esperada === '' || enviada !== esperada) {
    return e.json(401, { ok: false, erro: 'chave invalida' })
  }
  // SONDA: quando corpo.sonda=true, busca os feeds e devolve o que o pod recebe,
  // sem gravar nada. Serve para separar "feed nao responde" de "parse quebrou".
  if (corpo.sonda === true) {
    const alvos = ['https://exame.com/feed/', 'https://www.infomoney.com.br/feed/']
    const saida = []
    for (let i = 0; i < alvos.length; i++) {
      const d = { url: alvos[i] }
      try {
        const r2 = $http.send({
          url: alvos[i],
          method: 'GET',
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
            Accept: 'application/rss+xml, application/xml, text/xml, */*',
          },
          timeout: 30,
        })
        d.status = r2.statusCode
        d.tipoBody = Object.prototype.toString.call(r2.body)
        d.tamanho = r2.body && r2.body.length !== undefined ? r2.body.length : -1
        let t = ''
        try {
          if (typeof r2.body === 'string') t = r2.body
          else if (r2.body && r2.body.length !== undefined)
            t = new TextDecoder('utf-8').decode(r2.body)
        } catch (e) {
          t = 'ERRO decode: ' + e
        }
        d.texto = String(t).substring(0, 300)
        d.tamanhoTexto = String(t).length
        try {
          d.headers = JSON.stringify(r2.headers).substring(0, 400)
        } catch (_) {}
      } catch (err) {
        d.erro = String(err)
      }
      saida.push(d)
    }
    return e.json(200, { ok: true, sonda: saida })
  }
  try {
    const r = rodarCaptura()
    // Diagnostico: devolve os ultimos erros gravados, para nao precisar abrir a tela.
    let ultimos = []
    try {
      const es = $app.findRecordsByFilter('extracoes_erros', '', '-created', 5, 0)
      for (let i = 0; i < es.length; i++) {
        ultimos.push({
          etapa: es[i].getString('etapa'),
          codigo: es[i].getString('codigo_erro'),
          mensagem: es[i].getString('mensagem'),
        })
      }
    } catch (_) {}
    return e.json(200, { ok: true, resumo: r, erros: ultimos })
  } catch (err) {
    try {
      registrarErro('', 'extracao', 'fatal', String(err), '')
    } catch (_) {}
    return e.json(500, { ok: false, erro: String(err) })
  }
})
