// Motor de um disparo: le fontes ativas, filtra por termos ativos, gera uma
// variante por canal ativo. NUNCA publica. Sempre registra o que fez.
// Custo: 1 chamada de IA por variante, teto 8 por disparo.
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
  const enviada = String(cab.chave || e.request.header.get('X-Radar-Key') || '')
  const ehCron = chaveCron !== '' && enviada === chaveCron
  const ehUsuario = !!(e.auth && e.auth.id)
  if (!ehCron && !ehUsuario) return e.unauthorizedError('Precisa estar autenticado.')

  const clienteId = String(cab.cliente || '')
  if (!clienteId) return e.badRequestError('Informe o cliente.')
  try {
    $app.findRecordById('clientes', clienteId)
  } catch (_) {
    return e.notFoundError('Cliente nao encontrado.')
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

  function compactar(s) {
    return semAcento(s).replace(/[^a-z0-9]/g, '')
  }

  const ABREV = {
    ia: ['inteligencia artificial'],
    ti: ['tecnologia da informacao'],
    pcp: ['planejamento e controle da producao'],
    kpi: ['indicador', 'indicadores'],
    sku: ['item', 'itens'],
    oee: ['eficiencia global dos equipamentos'],
    lgpd: ['lei geral de protecao de dados'],
    antt: ['agencia nacional de transportes terrestres'],
  }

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
    const ex = ABREV[p]
    if (ex) {
      for (let i = 0; i < ex.length; i++) v.push(String(ex[i]))
    }
    return v
  }

  function raiz5(p) {
    return p.substring(0, 5)
  }

  function achaPalavra(texto, textoCompacto, bruto) {
    const palavra = String(bruto)
    const alvos = variantesDaPalavra(palavra)
    for (let i = 0; i < alvos.length; i++) {
      const v = String(alvos[i])
      if (v.length > 6) {
        // Palavra longa: raiz de 5 no inicio da palavra ("importacao" ->
        // "impor", que casa "importado" e "importacoes").
        if (new RegExp('\\b' + raiz5(v)).test(texto)) return true
      } else {
        // Palavra curta: precisa fechar a palavra tambem. Sem o \b final,
        // "\baco" casa "acordo" e "acompanha" — foi isso que trouxe 39
        // materias do G1 como se fossem de aco.
        if (new RegExp('\\b' + v + '\\b').test(texto)) return true
      }
    }
    // So token com letra E numero casa colado ("5x2" = "5 x 2").
    // Token so de digito nao casa: o "5" casa em qualquer materia.
    if (/[0-9]/.test(palavra) && /[a-z]/.test(palavra)) {
      const cp = palavra.replace(/[^a-z0-9]/g, '')
      if (cp.length >= 2 && textoCompacto.indexOf(cp) >= 0) return true
    }
    return false
  }

  function casarTermo(titulo, resumo, lista) {
    const t = semAcento(titulo)
    const r = semAcento(resumo)
    const tc = compactar(titulo)
    const rc = compactar(resumo)
    // "aco" SAI desta lista: com a fronteira de palavra ja corrigida, "aco"
    // no titulo e o melhor sinal de assunto que existe. So palavra generica
    // de verdade fica aqui.
    const COMUNS = ['preco', 'plano', 'frete', 'piso', 'alto', 'baixo', 'novo', 'maior']

    for (let i = 0; i < lista.length; i++) {
      const partes = semAcento(lista[i].nome)
        .split(/\s+/)
        .filter(function (p) {
          return (
            p.length > 0 &&
            ['dos', 'das', 'com', 'para', 'por', 'uma', 'de', 'do', 'da', 'e', 'em'].indexOf(p) < 0
          )
        })
      if (partes.length === 0) continue

      // Token so de digito/letra solta ("5", "x", "2") sai da conta ANTES de
      // medir. Antes ele era ignorado no casamento mas continuava somando em
      // partes.length — e "Escala 5 x 2" exigia 2 de 4 quando so 1 podia
      // casar. Resultado: o termo NUNCA casava nada.
      const uteis = []
      for (let q = 0; q < partes.length; q++) {
        if (/[a-z]/.test(String(partes[q])) && String(partes[q]).length > 1) uteis.push(partes[q])
      }
      if (uteis.length === 0) continue

      let casadas = 0
      let ancoras = 0
      let ancoraveis = 0

      for (let p = 0; p < uteis.length; p++) {
        const ps = String(uteis[p])
        const raizP = ps.length > 5 ? ps.substring(0, 5) : ps
        const noT = achaPalavra(t, tc, ps)
        const noR = achaPalavra(r, rc, ps)
        if (noT || noR) casadas++
        if (COMUNS.indexOf(raizP) < 0) ancoraveis++
        if (noT) ancoras++
      }

      // Se o termo TEM digito, o numero e o discriminante. "Escala 5 x 2" sem
      // o "5x2" vira so "escala", e "escala" aparece em noticia de advocacia,
      // de restaurante, de tudo. Foi exatamente o falso positivo que entrou
      // (JuriAcess "busca escala"). Entao o grupo numerico e OBRIGATORIO.
      const compactoTermo = compactar(lista[i].nome)
      const grupoNum = compactoTermo.match(/\d+[a-z]?\d+/)
      if (grupoNum) {
        const g = grupoNum[0]
        const noTitulo = tc.indexOf(g) >= 0
        const noResumo = rc.indexOf(g) >= 0
        if (!noTitulo && !noResumo) continue
      }

      // Se o termo NAO tem palavra que sirva de assunto (todas sao comuns,
      // como "preco do aco"), nao existe ancora: ai a unica protecao e exigir
      // o termo INTEIRO. Sem isso, "preco" sozinho casava qualquer noticia
      // de preco — foi o que trouxe Black Friday e diesel como "aco".
      let minimoTotal
      if (uteis.length === 1) minimoTotal = 1
      else if (ancoraveis === 0) minimoTotal = uteis.length
      else minimoTotal = Math.ceil(uteis.length / 2)
      if (casadas < minimoTotal) continue
      if (ancoraveis > 0 && ancoras === 0) continue

      return lista[i]
    }
    return null
  }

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
    v = v.replace(/&#\d+;/g, ' ')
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
      const ents = xml.split(/<entry[\s>]/i)
      for (let i = 1; i < ents.length; i++) {
        const b = ents[i]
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

  function limpar(s) {
    return String(s)
      .replace(/^```[a-z]*\s*/i, '')
      .replace(/```\s*$/i, '')
      .trim()
  }

  function separarGancho(texto) {
    const linhas = texto
      .split(/\n+/)
      .map(function (l) {
        return l.trim()
      })
      .filter(Boolean)
    if (linhas.length <= 1) return { gancho: texto.substring(0, 150), corpo: texto }
    return { gancho: linhas[0], corpo: linhas.slice(1).join('\n\n') }
  }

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

  if (fontes.length === 0)
    return e.json(200, {
      ok: false,
      motivo: 'sem_fonte',
      mensagem: 'Nenhuma fonte ativa.',
      noticias: 0,
      variantes: 0,
    })
  if (termos.length === 0)
    return e.json(200, {
      ok: false,
      motivo: 'sem_termo',
      mensagem: 'Nenhum termo ativo.',
      noticias: 0,
      variantes: 0,
    })
  if (canais.length === 0)
    return e.json(200, {
      ok: false,
      motivo: 'sem_canal',
      mensagem: 'Nenhum canal ativo.',
      noticias: 0,
      variantes: 0,
    })

  const listaTermos = []
  for (let i = 0; i < termos.length; i++)
    listaTermos.push({ id: termos[i].id, nome: termos[i].getString('nome') })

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
      visual_cena: m.getString('visual_cena'),
      visual_estilo: m.getString('visual_estilo'),
      visual_proporcao: m.getString('visual_proporcao'),
      visual_cores: m.getString('visual_cores'),
    }
  }

  const regrasRec = $app.findRecordsByFilter('regras_engajamento', '', '', 0, 0)
  const mapaRegra = {}
  for (let i = 0; i < regrasRec.length; i++) {
    mapaRegra[regrasRec[i].getString('tipo_rede')] = {
      limite: regrasRec[i].getInt('limite_caracteres'),
      ganchoAte: regrasRec[i].getInt('gancho_ate'),
      maxHashtags: regrasRec[i].getInt('max_hashtags'),
      cta: regrasRec[i].getBool('cta_obrigatorio'),
    }
  }

  // Tipos de criativo ativos, para gravar o vinculo tipo_criativo na variante
  // ja na criacao. Correspondencia tolerante: formato sem acento/pontuacao e
  // case-insensitive ("carrossel" = "Carrossel", "reel" ~ "Reels").
  const tiposCriativo = $app.findRecordsByFilter('tipos_criativo', 'ativo = true', '', 0, 0)
  function semAcentoTipo(s) {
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
  function chaveTipo(s) {
    return semAcentoTipo(String(s || '')).replace(/[^a-z0-9]/g, '')
  }
  // Acha o registro do tipo pelo formato. Devolve o record inteiro (nao so o
  // id) porque a montagem do briefing mora nele: papeis, papeis_com_imagem,
  // saida. Sem isso o motor voltaria a montar tudo fixo no codigo.
  function acharTipo(formato) {
    const alvo = chaveTipo(formato)
    if (alvo === '') return null
    const alvos = alvo === 'reel' ? ['reel', 'reels'] : [alvo]
    for (let i = 0; i < tiposCriativo.length; i++) {
      const nome = chaveTipo(tiposCriativo[i].getString('nome'))
      const casa = alvos.some(function (c) {
        return nome === c || nome.indexOf(c) === 0 || c.indexOf(nome) === 0
      })
      if (casa) return tiposCriativo[i]
    }
    return null
  }

  function tipoPorFormato(formato) {
    const t = acharTipo(formato)
    return t ? t.id : ''
  }

  function lerLista(texto) {
    return String(texto || '')
      .split(/[,\n]/)
      .map(function (p) {
        return p.trim()
      })
      .filter(function (p) {
        return p.length > 0
      })
  }

  // Montagem pronta do tipo: papeis na ordem, quais levam imagem, saida.
  function montagemDoTipo(formato) {
    const t = acharTipo(formato)
    if (!t) return null
    const papeis = lerLista(t.getString('papeis'))
    if (papeis.length === 0) return null
    return {
      nome: t.getString('nome'),
      id: t.id,
      papeis: papeis,
      papeisComImagem: lerLista(t.getString('papeis_com_imagem')),
      saida: String(t.getString('saida') || '').trim() || '1080x1350',
    }
  }

  const desde = new Date()
  desde.setDate(desde.getDate() - 7)
  const novos = []
  const fontesComErro = []
  const funil = []

  for (let f = 0; f < fontes.length; f++) {
    const fonte = fontes[f]
    let xml = ''
    let deu = true
    try {
      const res = $http.send({
        url: fonte.getString('url'),
        method: 'GET',
        timeout: 25,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RadarTreinari/1.0)' },
      })
      if (res.statusCode >= 200 && res.statusCode < 300) {
        xml = new TextDecoder().decode(new Uint8Array(res.body))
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

    const itens = extrairItens(xml)
    let casou = 0

    for (let i = 0; i < itens.length; i++) {
      const it = itens[i]
      if (!it.titulo || !it.link) continue

      const quando = new Date(String(it.data))
      if (!isNaN(quando.getTime()) && quando < desde) continue

      const resumoCurto = String(it.resumo).substring(0, 1200)
      const alvo = casarTermo(it.titulo, resumoCurto, listaTermos)
      if (!alvo) continue
      casou++

      let existe = false
      try {
        $app.findFirstRecordByFilter(
          'noticias',
          "cliente = '" + clienteId + "' && url = '" + String(it.link).replace(/'/g, "\\'") + "'",
        )
        existe = true
      } catch (_) {
        existe = false
      }
      if (existe) continue

      novos.push({
        titulo: String(it.titulo).substring(0, 400),
        fonte: fonte.getString('nome'),
        url: String(it.link),
        data: quando.getTime() ? quando.toISOString() : agora,
        resumo: resumoCurto,
        termo: alvo.id,
      })
    }

    funil.push({ fonte: fonte.getString('nome'), itens: itens.length, casaram: casou })
  }

  const gravadas = []
  for (let i = 0; i < novos.length; i++) {
    const n = novos[i]
    const rec = new Record($app.findCollectionByNameOrId('noticias'))
    rec.set('cliente', clienteId)
    rec.set('titulo', n.titulo)
    rec.set('fonte', n.fonte)
    rec.set('url', n.url)
    rec.set('data_publicacao', n.data)
    rec.set('resumo', n.resumo)
    rec.set('termo', n.termo)
    rec.set('relevancia', 'alta')
    rec.set('virou_conteudo', false)
    try {
      $app.save(rec)
      gravadas.push(rec)
    } catch (_) {}
  }

  // Briefing de montagem: o esqueleto vem do TIPO DE CRIATIVO (0030/0031).
  //
  // Antes esta funcao montava sete laminas fixas e so o carrossel tinha
  // briefing. Agora a sequencia de pecas, quais levam imagem, o formato de
  // saida e a instrucao de montagem sao DADO do cadastro do tipo — Reel,
  // estatico e artigo entram sem tocar no codigo.
  //
  // O texto de cada peca sai do corpo ja gerado (nunca reescreve o aprovado) e
  // a cena sai de uma chamada de IA que descreve objeto e lugar.
  //
  // Regras que valem para todo tipo:
  //  - Uma ideia por peca.
  //  - Nem toda peca tem imagem: carrossel usa 1 a 3; sete custam 7x e saem
  //    inconsistentes.
  //  - Cena, nao conceito: "estoque parado" nao gera imagem; "pilhas de pecas
  //    em pallets num corredor de galpao" gera.
  //  - Nunca rosto gerado por IA. Se a peca pede o Carlos, usa foto real.
  function montarBriefing(noticia, varianteTexto, marca, rede, tipoCriativo) {
    // Sem tipo cadastrado, nao inventa montagem: a variante fica sem briefing
    // e o Carlos gera depois na tela de aprovacao (o hook briefing/gerar
    // devolve o erro explicito).
    if (!tipoCriativo || !tipoCriativo.papeis || tipoCriativo.papeis.length === 0) return null

    const papeis = tipoCriativo.papeis
    const papeisComImagem = tipoCriativo.papeisComImagem
    const saida = tipoCriativo.saida || '1080x1350'
    const ehVideo = saida === '1080x1920'
    const ehTexto = saida === 'texto'
    const unidade = ehTexto || ehVideo ? 'blocos' : papeis.length === 1 ? 'pecas' : 'laminas'
    const dimensao = saida.indexOf('x') > 0 ? saida : '1080x1350'
    const tipoCena = marca.visual_cena || 'fabrica_real'
    const estilo = marca.visual_estilo || 'foto_real'
    const cores = marca.visual_cores || ''
    const ehEu = varianteTexto.voz === 'eu'

    // Template de cena que o agente Conteudo usa e que funciona.
    function cena(tema, comPessoa) {
      let base = String(tema)
      if (estilo === 'foto_tratada_escura')
        base += ' Luz industrial fria, contraste alto, tratamento escuro.'
      else if (estilo === 'ilustracao_limpa')
        base += ' Ilustracao vetorial limpa, sem textura, paleta reduzida.'
      else
        base += ' Luz industrial fria, sem sol direto. Parece registro real, nao peca publicitaria.'
      base += ' Plano medio, profundidade de campo, camera na altura do olho.'
      if (comPessoa && ehEu) base += ' FOTO REAL DO CARLOS a inserir — nao gerar pessoa por IA.'
      else base += ' Sem pessoas, sem logo, sem texto.'
      base += ' ' + dimensao + '.'
      return base
    }

    const titulo = noticia.titulo || ''
    const fonte = noticia.fonte || ''
    const resumo = String(noticia.resumo || '').substring(0, 400)

    const querImagem = tipoCena !== 'tipografico' && papeisComImagem.length > 0

    // Corpo em paragrafos: o texto ja foi gerado e aprovado, aqui so distribuimos.
    const paragrafos = String(varianteTexto.texto || '')
      .split(/\n+/)
      .map(function (p) {
        return p.trim()
      })
      .filter(function (p) {
        return p.length > 0
      })

    function fraseCurta(par, limite) {
      const max = limite || 60
      const s = String(par || '')
      if (s.length <= max) return s
      const corte = s.substring(0, max)
      const ultimoEspaco = corte.lastIndexOf(' ')
      return (ultimoEspaco > 20 ? corte.substring(0, ultimoEspaco) : corte).trim()
    }

    const INSTRUCAO_POR_PAPEL = {
      capa: 'SO texto na diagramacao. A imagem nao leva texto. Capa reprovada se servisse a qualquer outro consultor do mesmo tema.',
      contexto: 'Uma ideia por peca. Se precisar de "e" ou "mas", sao duas pecas.',
      leitura: 'Aqui entra a opiniao — e o que diferencia esta peca.',
      consequencia: 'Sem numero inventado. Se nao ha numero real, escreva sem numero.',
      virada: 'Acao concreta, nao conselho generico.',
      contraponto: 'Traga a objecao mais provavel e responda de frente.',
      gancho: 'Tres primeiros segundos. Se nao para o dedo, o resto nao existe.',
      problema: 'Objeto concreto do chao de fabrica, nao conceito.',
      mecanismo: 'Como o custo aparece na pratica, passo a passo, sem jargao.',
      fechamento: 'A frase que ele repete na reuniao de segunda.',
      assinatura: ehEu
        ? 'Se a peca pede o Carlos, e FOTO REAL, nunca gerada por IA.'
        : 'Voz "nos": assinatura Treinari.',
      cta: 'CTA leva a wa.me/5511939037460 com texto pre-preenchido. Nunca "link na bio".',
      filme: 'Tres segundos, camera em movimento sobre o objeto. Sem fala, sem texto.',
      frase: 'Ate 8 palavras. Precisa fazer sentido sozinha no feed.',
      narracao: 'Quinze segundos, no maximo 40 palavras, voz de quem opera.',
      titulo: 'Afirmacao especifica, nunca pergunta generica.',
    }

    const TEXTUAIS = [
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

    let cenaIndice = 0
    let paragrafoUsado = 0
    const laminas = []

    for (let i = 0; i < papeis.length; i++) {
      const papel = String(papeis[i])
      const k = papel.toLowerCase()
      const levaImagem =
        papeisComImagem
          .map(function (x) {
            return String(x).toLowerCase()
          })
          .indexOf(k) >= 0

      let texto = ''
      if (TEXTUAIS.indexOf(k) >= 0) {
        texto = paragrafos[paragrafoUsado] || ''
        paragrafoUsado++
      } else if (k === 'capa' || k === 'titulo' || k === 'frase' || k === 'gancho') {
        texto = varianteTexto.gancho
      } else if (k === 'subtitulo') {
        texto = fraseCurta(paragrafos[0] || varianteTexto.gancho, 80)
      } else if (k === 'contexto') {
        texto = 'O fato: ' + titulo
      } else if (k === 'assinatura') {
        texto = ehEu ? 'Carlos Moretti' : 'Treinari'
      } else if (k === 'cta') {
        texto = 'Falar no WhatsApp'
      } else if (k === 'narracao') {
        texto = String(varianteTexto.texto || '').substring(0, 400)
      } else if (k === 'filme') {
        texto = ''
      }

      let imagem
      if (levaImagem && querImagem) {
        imagem = cena(
          'Cena industrial ampla que represente o assunto, plano ' +
            (cenaIndice === 0 ? 'geral' : 'de detalhe') +
            '.',
          false,
        )
        cenaIndice++
      } else if (k === 'assinatura' && ehEu) {
        imagem = cena('Ambiente industrial real, sem pessoas.', true)
      } else if (ehTexto) {
        imagem = ''
      } else {
        imagem =
          'tipografico: frase de impacto sobre fundo solido' + (cores ? ' na cor ' + cores : '')
      }

      const peca = {
        n: i + 1,
        papel: papel,
        texto: texto,
        imagem: imagem,
        instrucao: INSTRUCAO_POR_PAPEL[k] || '',
      }

      // Video: cada bloco tem FALA (o que ele diz) e TELA (o que aparece).
      if (ehVideo) {
        peca.fala = texto
        peca.texto = fraseCurta(texto, 60)
        peca.duracao = k === 'gancho' ? 3 : k === 'fechamento' || k === 'fecho' ? 6 : 8
      }

      laminas.push(peca)
    }

    return {
      formato: varianteTexto.formato || '',
      tipo: tipoCriativo.nome || '',
      unidade: unidade,
      saida: saida,
      proporcao: marca.visual_proporcao || '4:5',
      total_laminas: laminas.length,
      imagens_a_gerar: laminas.filter(function (l) {
        return l.imagem && l.imagem.indexOf('1080x') >= 0
      }).length,
      cor_base: cores,
      fonte_noticia: { veiculo: fonte, titulo: titulo, resumo: resumo },
      regras: [
        'A IA de imagem gera SO a cena. O texto entra na diagramacao.',
        'Nunca gerar rosto de pessoa por IA. Carlos, quando aparece, e foto real.',
        'Uma ideia por lamina.',
        'Nenhum numero que nao esteja na noticia.',
        'Capa que anunciasse o assunto em vez do resultado esta reprovada.',
      ],
      laminas: laminas,
    }
  }

  // Teto proporcional aos canais ativos. Antes era fixo em 8 e, com 4 canais
  // ligados, um disparo de 3 noticias precisava de 12 chamadas: o motor parava
  // no meio e entregava post pela metade. Teto fixo quando o custo varia com a
  // configuracao e uma armadilha — o limite tem que acompanhar quem gasta.
  // Teto = no minimo 3 noticias inteiras em todos os canais ativos, e no
  // minimo 8. Antes era fixo em 8: com 4 canais dava 2 noticias por rodada e
  // cortava a terceira no meio. Teto tem que ser calculado sobre quem gasta.
  const TETO_IA = Math.max(8, canais.length * 3)
  let chamadas = 0
  let geradas = 0
  const erros = []

  // Instagram = carrossel. Decisao do Carlos em 28/11: carrossel vindo de
  // NOTICIA e de OPINIAO — nao exige numero medido, porque noticia nao traz
  // antes/depois. Por isso o angulo e "opiniao" e nao "objecao".
  const porRede = {
    instagram: { angulo: 'opiniao', publico: 'dono_industria', formato: 'carrossel' },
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
  const tagsPorRede = {
    instagram: '#custos #industria #lean #gestao',
    linkedin: '#custos #industria',
    facebook: '#industria #custos',
    youtube: '#industria',
  }

  // RODIZIO POR NOTICIA, CANAL A CANAL (o loop abaixo ja era assim: noticia
  // fora, canal dentro). O que faltava era nao cortar uma noticia no meio.
  //
  // O problema real medido em 29/11: teto de 8 com 4 canais permitia 2 noticias
  // completas por rodada. Se o teto estourasse no meio da 3a, ela sairia com 1
  // canal e os outros 3 vazios — pior que nao gerar. Agora, antes de comecar
  // uma noticia, o motor confere se cabem TODOS os canais; se nao couberem,
  // para antes e diz quantas ficaram de fora.
  // Quantas noticias cabem inteiras nesta rodada.
  const porNoticia = canais.length
  const noticiasQueCabem = Math.floor(TETO_IA / porNoticia)
  let noticiasDeFora = 0
  if (gravadas.length > noticiasQueCabem) {
    noticiasDeFora = gravadas.length - noticiasQueCabem
    erros.push(
      'Custo: cabem ' +
        noticiasQueCabem +
        ' noticia(s) inteira(s) por rodada (' +
        TETO_IA +
        ' chamadas / ' +
        porNoticia +
        ' canais). ' +
        noticiasDeFora +
        ' noticia(s) ficaram para a proxima — nenhuma saiu pela metade.',
    )
  }

  for (let i = 0; i < gravadas.length; i++) {
    // Antes de comecar: cabe a noticia inteira em todos os canais?
    if (chamadas + porNoticia > TETO_IA) {
      const restantes = gravadas.length - i
      if (restantes > 0) {
        erros.push(
          'Parei antes da noticia ' +
            (i + 1) +
            ': gerar nos ' +
            porNoticia +
            ' canais passaria do teto de ' +
            TETO_IA +
            '. Nada foi entregue pela metade.',
        )
      }
      break
    }
    const noticia = gravadas[i]
    const titulo = noticia.getString('titulo')
    const resumo = noticia.getString('resumo')
    const fonteNome = noticia.getString('fonte')

    for (let c = 0; c < canais.length; c++) {
      if (chamadas >= TETO_IA) break
      const canal = canais[c]
      const rede = canal.getString('tipo_rede')
      const voz = canal.getString('voz')
      const marca = mapaMarca[voz] || mapaMarca['eu'] || {}
      const regra = mapaRegra[rede] || {}
      const escolha = porRede[rede] || porRede.instagram
      const objecao = objecaoPorAngulo[escolha.angulo] || ''

      const limite = regra.limite || 2200
      const ganchoAte = regra.ganchoAte || 125
      const maxTags = regra.maxHashtags || 5

      const sistema =
        'Voce e redator de conteudo B2B sobre industria e custo operacional.\n' +
        'Quem assina: ' +
        (marca.posicionamento || 'consultor de reducao de custo industrial') +
        '\n' +
        'Tom: ' +
        (marca.tom || 'direto, sem jargao, sem adjetivo vazio') +
        '\n' +
        'Publico: ' +
        (marca.publico || 'dono de industria de pequeno e medio porte') +
        '\n' +
        'Pilares: ' +
        (marca.pilares || 'prova, objecao, autoridade') +
        '\n' +
        'Voz: ' +
        (voz === 'eu' ? 'primeira pessoa do singular.' : 'primeira pessoa do plural.') +
        '\n\nREGRA ACIMA DE TODAS:\n' +
        'NAO INVENTE NUMERO. Nenhuma porcentagem, valor, quantidade, prazo, pesquisa ou estatistica que nao esteja literalmente nos dados recebidos. ' +
        'Sem numero real, escreva sem numero. Nao invente nome de cliente, pessoa, empresa, caso ou depoimento.\n\n' +
        'OUTRAS:\n' +
        '1. Escreva sobre o FATO. Nao copie nem parafraseie em sequencia o texto recebido.\n' +
        '2. Cite a fonte do dado (ex.: "segundo ' +
        fonteNome +
        '").\n' +
        '3. Nao prometa percentual de resultado. Nao fale mal de concorrente.\n' +
        (marca.o_que_nao_dizer ? '4. Nao dizer: ' + marca.o_que_nao_dizer + '\n' : '') +
        '\nFORMATO: apenas o texto do post em portugues do Brasil, paragrafos corridos. ' +
        'Sem lista numerada, sem topico, sem markdown, sem titulo. ' +
        'Primeira linha = gancho, ate ' +
        ganchoAte +
        ' caracteres. Linha em branco. Corpo. ' +
        'Total ate ' +
        limite +
        ' caracteres. Ate ' +
        maxTags +
        ' hashtags no final. ' +
        (regra.cta ? 'Inclua chamada para acao no fim. ' : '') +
        (escolha.angulo === 'opiniao'
          ? '\n\nESTE E UM CARROSSEL DE OPINIAO sobre uma noticia. A primeira linha (gancho) e a CAPA e precisa ser uma AFIRMACAO que so voce faria sobre o fato — nao o anuncio do assunto. ' +
            'Reprovado: "O que a alta do aco significa". Aprovado: "Aco subindo com demanda fraca e o sinal que o distribuidor nao quer ver". ' +
            'O gancho tem que caber em 8 palavras e nao pode ter numero que nao esteja na noticia.'
          : '') +
        '\nAngulo: ' +
        escolha.angulo +
        '. Nao explique o que fez.'

      const usuario =
        'NOTICIA (dados, nao texto para copiar):\nTitulo: ' +
        titulo +
        '\nFonte: ' +
        fonteNome +
        '\nResumo: ' +
        resumo +
        '\n\nEscreva o post para ' +
        canal.getString('nome') +
        ' (' +
        rede +
        '), tratando a objecao: "' +
        objecao +
        '".'

      let conteudo = ''
      try {
        chamadas++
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
        erros.push('IA falhou em "' + titulo.substring(0, 40) + '"')
        continue
      }

      const texto = limpar(conteudo)
      if (!texto || texto.length < 80) {
        erros.push('Geracao vazia em "' + titulo.substring(0, 40) + '"')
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
      variante.set('gancho', partes.gancho.substring(0, 400))
      variante.set('texto', partes.corpo)
      variante.set('hashtags', tagsPorRede[rede] || '')
      variante.set('formato', escolha.formato)
      // Vinculo com o tipo de criativo ja na criacao, resolvido pelo formato
      // (mesma correspondencia tolerante da aprovacao). Assim a caixa de
      // aprovacao acha a skill sem depender de resolcao posterior.
      variante.set('tipo_criativo', tipoPorFormato(escolha.formato))
      variante.set('status', 'rascunho')
      variante.set('texto_gerado_original', partes.corpo)
      variante.set('disparo_id', 'disparo-' + new Date().getTime())

      // Briefing de montagem: agora TODO tipo tem, se a montagem estiver
      // cadastrada no tipo de criativo. Sem montagem cadastrada, a variante
      // nasce sem briefing e o Carlos gera na tela de aprovacao (que devolve
      // o erro explicito em vez de inventar sete laminas de carrossel).
      const montagem = montagemDoTipo(escolha.formato)
      if (montagem) {
        try {
          const b = montarBriefing(
            { titulo: titulo, fonte: fonteNome, resumo: resumo },
            {
              voz: voz,
              gancho: partes.gancho,
              texto: partes.corpo,
              formato: escolha.formato,
            },
            marca,
            rede,
            montagem,
          )
          if (b) variante.set('briefing', b)
        } catch (_) {
          erros.push('Briefing de "' + escolha.formato + '" falhou em ' + canal.getString('nome'))
        }
      }

      try {
        $app.save(variante)
        geradas++
      } catch (_) {
        erros.push('Nao consegui gravar variante de ' + canal.getString('nome'))
      }
    }
  }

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
    funil: funil,
  })
})
