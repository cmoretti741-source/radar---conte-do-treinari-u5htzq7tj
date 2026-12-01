// BANCADA DE TESTE — pedido do Carlos em 30/11.
//
// Ele vai analisar UM criativo de cada tipo, aprovar, gerar e dar veredito.
// Para isso a fila precisa nascer limpa e com um card por tipo, apenas na
// conta ce.moretti — 12 cards (tipo x 2 contas) o obrigariam a pular metade.
//
// ATENÇÃO (erro real em 30/11): este arquivo nasceu com funções declaradas no
// TOPO e as rotas não registraram — 404 em todas. O JSVM do Skip executa o
// callback em outro pool e não enxerga função de topo. Por isso tudo aqui vive
// DENTRO de cada handler, repetido quando preciso. Não "otimizar" isso
// subindo helper para o topo: quebra de novo, e quebra em silêncio.
//
// Protegida por chave própria (TESTE_KEY), não por login: quem chama é o
// agente pelo shell.
//
// Nada aqui publica. R-19 do sistema: gera rascunho, nunca publica.

// Confere o cadastro: sem papeis não há montagem, e o card nasce quebrado.
routerAdd('POST', '/backend/v1/teste/tipos', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const tipos = $app.findRecordsByFilter('tipos_criativo', '', 'nome', 0, 0)
  const lista = []
  for (let i = 0; i < tipos.length; i++) {
    const t = tipos[i]
    lista.push({
      id: t.id,
      nome: t.getString('nome'),
      ativo: !!t.getBool('ativo'),
      saida: t.getString('saida'),
      papeis: t.getString('papeis'),
      papeis_com_imagem: t.getString('papeis_com_imagem'),
      tem_skill: String(t.getString('skill') || '').length > 0,
      tem_montagem: String(t.getString('instrucao_montagem') || '').length > 0,
      skill: String(t.getString('skill') || ''),
    })
  }
  return e.json(200, { ok: true, total: lista.length, tipos: lista })
})

// Apaga a fila das áreas Gerar e Aprovar.
//
// Ordem importa: publicações primeiro (apontam para variante), depois
// variantes, depois os lotes de geração que sobraram sem item.
routerAdd('POST', '/backend/v1/teste/limpar_tudo', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  var conta = { publicacoes: 0, variantes: 0, geracoes: 0, disparos: 0, erros: [] }

  var pubs = $app.findRecordsByFilter('publicacoes', '', '', 5000, 0)
  for (var ip = 0; ip < pubs.length; ip++) {
    try {
      $app.delete(pubs[ip])
      conta.publicacoes++
    } catch (errP) {
      conta.erros.push('publicacao ' + pubs[ip].id + ': ' + String(errP).substring(0, 80))
    }
  }

  var vars = $app.findRecordsByFilter('variantes', '', '', 5000, 0)
  for (var iv = 0; iv < vars.length; iv++) {
    try {
      $app.delete(vars[iv])
      conta.variantes++
    } catch (errV) {
      conta.erros.push('variante ' + vars[iv].id + ': ' + String(errV).substring(0, 80))
    }
  }

  var ger = $app.findRecordsByFilter('geracoes', '', '', 5000, 0)
  for (var ig = 0; ig < ger.length; ig++) {
    try {
      $app.delete(ger[ig])
      conta.geracoes++
    } catch (errG) {
      conta.erros.push('geracao ' + ger[ig].id + ': ' + String(errG).substring(0, 80))
    }
  }

  var dis = $app.findRecordsByFilter('disparos', '', '', 5000, 0)
  for (var id = 0; id < dis.length; id++) {
    try {
      $app.delete(dis[id])
      conta.disparos++
    } catch (errD) {
      conta.erros.push('disparo ' + dis[id].id + ': ' + String(errD).substring(0, 80))
    }
  }

  return e.json(200, {
    ok: conta.erros.length === 0,
    apagados: conta,
    mensagem:
      'Fila limpa: ' +
      conta.variantes +
      ' variante(s), ' +
      conta.publicacoes +
      ' publicacao(oes), ' +
      conta.geracoes +
      ' lote(s), ' +
      conta.disparos +
      ' disparo(s). Nenhuma noticia foi apagada.',
  })
})

// Testa o casamento de termo contra o RSS, item por item, e mostra o que
// falhou. Isola se o problema e o termo (nao aparece) ou o codigo (nao casa).
routerAdd('POST', '/backend/v1/teste/casar', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  function semAc(s) {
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
    const b = String(s).toLowerCase()
    for (let i = 0; i < b.length; i++) {
      const c = b.charAt(i)
      out += mapa[c] !== undefined ? mapa[c] : c
    }
    return out
  }

  // Mesma função do motor: termo composto = todas as palavras no item.
  function casaTermo(raiz, alvo) {
    const r = String(raiz || '').trim()
    if (r === '') return false
    const a = String(alvo || '')
    if (r.indexOf(' ') < 0) {
      const esc = r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      if (r.length <= 3) return new RegExp('(^|\\s)' + esc + '(\\s|$)', 'i').test(a)
      return new RegExp('\\b' + esc, 'i').test(a)
    }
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

  const ts = $app.findRecordsByFilter('termos', 'ativo = true', '', 0, 0)
  const termos = []
  for (let i = 0; i < ts.length; i++) termos.push(ts[i].getString('nome'))

  const url = String(corpo.url || '')
  const fs = url !== '' ? [url] : []
  if (fs.length === 0) {
    const fonte = $app.findRecordsByFilter('fontes', 'ativo = true', '', 1, 0)
    if (fonte.length > 0) fs.push(fonte[0].getString('url'))
  }
  if (fs.length === 0) return e.json(200, { ok: false, mensagem: 'sem fonte' })

  let xml = ''
  let status = 0
  try {
    const res = $http.send({
      url: fs[0],
      method: 'GET',
      timeout: 40,
      headers: { 'User-Agent': 'Radar/1.0 (+treinari)' },
    })
    status = res.statusCode
    xml = String(new TextDecoder().decode(new Uint8Array(res.body)))
  } catch (err) {
    return e.json(200, { ok: false, mensagem: 'fetch: ' + String(err).substring(0, 120) })
  }

  const amostra = []
  const contagem = {}
  for (let i = 0; i < termos.length; i++) contagem[termos[i]] = 0

  const blocos = xml.split(/<item[\s>]/i)
  let total = 0
  for (let b = 1; b < blocos.length && total < 30; b++) {
    const bloco = blocos[b]
    function pega(tag) {
      const m = bloco.match(new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>', 'i'))
      if (!m) return ''
      return String(m[1])
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
        .replace(/<[^>]+>/g, ' ')
        .trim()
    }
    const titulo = pega('title')
    if (titulo === '') continue
    total++
    const alvo = semAc(titulo + ' ' + pega('description'))
    const casouCom = []
    for (let t = 0; t < termos.length; t++) {
      const raiz = semAc(termos[t]).trim()
      if (raiz.length < 3) continue
      if (casaTermo(raiz, alvo)) {
        casouCom.push(termos[t])
        contagem[termos[t]]++
      }
    }
    if (amostra.length < 6) amostra.push({ titulo: titulo.substring(0, 80), casou: casouCom })
  }

  return e.json(200, {
    ok: true,
    fonte: fs[0],
    status: status,
    itens_lidos: total,
    termos_ativos: termos,
    contagem: contagem,
    amostra: amostra,
  })
})

// Apaga UMA noticia pelo id. Tive que criar porque o motor so gera para
// noticia NOVA, e para provar o laco de nova tentativa preciso que a mesma
// noticia entre de novo na rodada.
routerAdd('POST', '/backend/v1/teste/apagar_noticia', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')
  const alvo = String(corpo.id || '')
  if (alvo === '') return e.badRequestError('Informe o id.')
  try {
    const r = $app.findRecordById('noticias', alvo)
    const t = r.getString('titulo')
    $app.delete(r)
    return e.json(200, { ok: true, apagado: t })
  } catch (err) {
    return e.json(200, { ok: false, mensagem: String(err).substring(0, 160) })
  }
})

// Testa o saneador do motor com um texto dado: mostra o ANTES e o DEPOIS.
// Existe porque o defeito de conteúdo (emoji, numeração, confissão inventada,
// "linha de produção") só aparecia numa rodada inteira de IA.
routerAdd('POST', '/backend/v1/teste/sanear', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  // Cópia fiel das funções do motor (mesmo comportamento, mesmo handler).
  function limparTextoMotor(t) {
    let s = String(t || '')
    s = s.replace(/^\s{0,3}#{1,6}\s*/gm, '')
    s = s.replace(/\*\*/g, '')
    s = s.replace(/(^|\s)\*(\S)/g, '$1$2').replace(/(\S)\*(\s|$)/g, '$1$2')
    const ROTULO = /^\s*(?:[\u2460-\u2473]|\d{1,2}\s*[\u20e3\ufe0f]?)\s*[.)\-\u2013]?\s*/
    for (let p = 0; p < 4; p++) {
      const antes = s
      s = s.replace(
        new RegExp(
          ROTULO.source +
            '(?:(?:slide|l[aâ]mina|bloco|pe[cç]a|tela|quadro|card|p[aá]gina)\\s*\\d*\\s*[:\u2013\\-]?\\s*)',
          'gim',
        ),
        '',
      )
      s = s.replace(
        /^\s*(?:capa|contexto|leitura|consequ[eê]ncia|virada|assinatura|cta|gancho|problema|fechamento|t[ií]tulo|subt[ií]tulo|fala|texto|corpo|prova|in[ií]cio)\s*[:\u2013\-]\s*/gim,
        '',
      )
      if (s === antes) break
    }
    s = s.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{20E3}\u{2190}-\u{21FF}]/gu, '')
    s = s.replace(/^\s*\d{1,2}\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/gm, '')
    s = s.replace(
      /(?:^|[.!?]\s+|\n)\s*(?:slide|lamina|l[aâ]mina|bloco|tela|quadro|card|pe[cç]a)\s*\d*\s*[\u2013\-:]?\s*/gim,
      function (m0) {
        return /^\s*\n/.test(m0) || m0.indexOf('\n') >= 0 ? '\n' : '. '
      },
    )
    s = s.replace(
      /\b(?:gancho|problema|virada|fechamento|contexto|leitura|consequ[eê]ncia|assinatura|cta|prova|in[ií]cio)\s*\([^)]{1,12}\)\s*[:\u2013\-]\s*/gi,
      '',
    )
    s = s.replace(/\b(?:erro|passo|dica|item)\s*#?\s*\d{1,2}\s*[:\u2013\-]\s*/gi, '')
    s = s.replace(/\s{2,}/g, ' ')
    s = s.replace(/\s+([.,;])/g, '$1')
    s = s.replace(/^\s*[:\-\u2013,;.]+\s*/gm, '')
    const linhas = s.split('\n')
    const saida = []
    for (let i = 0; i < linhas.length; i++) {
      const l = linhas[i].replace(/[ \t]+/g, ' ').trim()
      if (l === '' || l === ':' || l === '-' || l === '\u2013') continue
      saida.push(l)
    }
    return saida.join('\n').trim()
  }

  function sanearMotor(t, fonte) {
    let s = String(t || '')
    const fonteAtual = fonte || { titulo: '', resumo: '' }
    const removidas = []
    const trocas = [
      [/[^.!?\n]*\bdemiss(ã|a)o\s*\?\s*n(ã|a)o\s*[.,!]?\s*/gi, ''],
      [/\bdemiss(õ|o)es?\b/gi, 'adequa\u00e7\u00e3o do headcount'],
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
    s = s.replace(/(^|[.!?]\s+|\n)(\s*)([a-zà-ÿ])/g, function (m0, p1, p2, p3) {
      return p1 + p2 + p3.toUpperCase()
    })
    s = s.replace(/\bsem\s+adequa(ç|c)(ã|a)o\s+do\s+headcount\b/gi, 'sem reduzir o headcount')
    s = s.replace(/\bsem\s+adequar\s+o\s+headcount\b/gi, 'sem reduzir o headcount')
    s = s.replace(/([.!?])\s+\d{1,2}\.\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/g, '$1 ')
    s = s.replace(/\bgemba\b/gi, 'Gemba')
    s = s.replace(/Gemba\s*[\u2013\-—]\s*(o\s+)?Gemba/gi, 'Gemba')
    s = s.replace(/\bGemba\b[^.!?]{0,40}?\bGemba\b/gi, 'Gemba')
    const proibidas = [
      /\b(eu )?(acompanhei|confesso|errei|aprendi|vivi|presenciei)\b/i,
      /\bconfiei\b|\bacreditei\b|\bimaginei\b|\bme fez\b|\bpensei que\b|\bpercebi\b|\bnotei que\b/i,
      /\btentei\b/i,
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
    const anosFonte = {}
    const fonteTxt = String(fonteAtual.titulo || '') + ' ' + String(fonteAtual.resumo || '')
    const achados = fonteTxt.match(/\b(?:19|20)\d{2}\b/g) || []
    for (let a = 0; a < achados.length; a++) anosFonte[achados[a]] = true
    const frases = s.match(/[^.!?\n]+[.!?]+["')\]]?|[^.!?\n]+$/g) || [s]
    const ficam = []
    for (let i = 0; i < frases.length; i++) {
      const f = frases[i]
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
      if (!ruim) ficam.push(f.trim())
      else removidas.push(f.trim())
    }
    return { texto: ficam.join('\n').trim(), removidas: removidas }
  }

  const bruto = String(corpo.texto || '')
  const fonte = { titulo: String(corpo.titulo || ''), resumo: String(corpo.resumo || '') }
  const limpo = limparTextoMotor(bruto)
  const s = sanearMotor(limpo, fonte)
  const conta = function (x) {
    return String(x || '')
      .split(/\s+/)
      .filter(function (p) {
        return p.length > 0
      }).length
  }
  return e.json(200, {
    ok: true,
    antes_palavras: conta(bruto),
    depois_palavras: conta(s.texto),
    depois: s.texto,
    removidas: s.removidas,
  })
})

// Liga/desliga um termo. Só para teste, sempre devolver depois.
routerAdd('POST', '/backend/v1/teste/termo_ativo', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const alvo = String(corpo.nome || '').trim()
  if (alvo === '') {
    const ts = $app.findRecordsByFilter('termos', '', 'prioridade', 0, 0)
    return e.json(200, {
      ok: true,
      termos: ts.map(function (t) {
        return { id: t.id, nome: t.getString('nome'), ativo: !!t.getBool('ativo') }
      }),
    })
  }
  try {
    const t = $app.findFirstRecordByFilter('termos', 'nome = {:n}', { n: alvo })
    t.set('ativo', !!corpo.ativo)
    $app.save(t)
    return e.json(200, { ok: true, nome: t.getString('nome'), ativo: !!t.getBool('ativo') })
  } catch (err) {
    return e.json(200, { ok: false, mensagem: String(err).substring(0, 160) })
  }
})

// Diagnostico da coleta: quais termos estao ativos e por que os itens do RSS
// nao casaram. Foi criada porque o disparo devolveu "0 casaram" em 316 itens e
// nao havia como saber se era termo estreito, termo vazio ou fonte errada.
routerAdd('POST', '/backend/v1/teste/termos', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const ts = $app.findRecordsByFilter('termos', '', 'prioridade', 0, 0)
  const lista = []
  for (let i = 0; i < ts.length; i++) {
    lista.push({
      id: ts[i].id,
      nome: ts[i].getString('nome'),
      ativo: !!ts[i].getBool('ativo'),
      prioridade: ts[i].getInt('prioridade'),
      sinonimos: String(ts[i].get('sinonimos') || ''),
    })
  }
  const fs = $app.findRecordsByFilter('fontes', '', 'nome', 0, 0)
  const fontes = []
  for (let f = 0; f < fs.length; f++) {
    fontes.push({
      nome: fs[f].getString('nome'),
      ativo: !!fs[f].getBool('ativo'),
      ultimo_status: fs[f].getString('ultimo_status'),
      ultima_leitura: fs[f].getString('ultima_leitura'),
    })
  }
  return e.json(200, { ok: true, termos: lista, fontes: fontes })
})

// Liga/desliga um par (rede, tipo) na grade. Só para teste.
routerAdd('POST', '/backend/v1/teste/vinculo_ativo', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const alvo = String(corpo.id || '').trim()
  if (alvo === '') return e.badRequestError('Informe o id do vinculo.')
  try {
    const r = $app.findRecordById('rede_tipos', alvo)
    r.set('ativo', !!corpo.ativo)
    $app.save(r)
    return e.json(200, {
      ok: true,
      id: r.id,
      rede: r.getString('tipo_rede'),
      ativo: !!r.getBool('ativo'),
    })
  } catch (err) {
    return e.json(200, { ok: false, mensagem: String(err).substring(0, 160) })
  }
})

// REPRODUZ o filtro que o motor faz antes de gerar: para cada canal ativo,
// diz qual tipo ele receberia e se a grade autoriza. Serve para provar a regra
// sem precisar da CRON_KEY do motor.
routerAdd('POST', '/backend/v1/teste/simular_grade', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  function semAc(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
  }
  function chaveSimples(s) {
    return semAc(String(s || ''))
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
  }

  let clienteId = ''
  try {
    clienteId = $app.findFirstRecordByFilter('clientes', "tipo = 'proprio'").id
  } catch (_) {
    return e.json(200, { ok: false, mensagem: 'sem cliente' })
  }

  const canais = $app.findRecordsByFilter(
    'canais',
    "cliente = '" + clienteId + "' && ativo = true",
    '',
    0,
    0,
  )
  const tiposAtivos = $app.findRecordsByFilter('tipos_criativo', 'ativo = true', '', 0, 0)
  const vinculos = $app.findRecordsByFilter(
    'rede_tipos',
    "ativo = true && cliente = '" + clienteId + "'",
    '',
    0,
    0,
  )
  const pares = {}
  for (let i = 0; i < vinculos.length; i++) {
    pares[
      chaveSimples(vinculos[i].getString('tipo_rede')) +
        '|' +
        String(vinculos[i].getString('tipo_criativo'))
    ] = true
  }

  // Mesma tabela fixa do motor, para simular o formato preferido de cada rede.
  const preferido = {
    instagram: 'carrossel',
    linkedin: 'artigo',
    facebook: 'estatico',
    youtube: 'artigo',
  }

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

  // REGRA DO CARLOS: cards = canais ligados x criativos ligados por canal.
  // Cada PAR (canal, tipo) é um card — não um card por canal.
  const resultado = []
  let total = 0
  for (let c = 0; c < canais.length; c++) {
    const rede = String(canais[c].getString('tipo_rede') || 'instagram').toLowerCase()
    const rk = chaveSimples(rede)
    const tiposDeste = []
    for (let i = 0; i < tiposAtivos.length; i++) {
      if (pares[rk + '|' + String(tiposAtivos[i].id)]) {
        tiposDeste.push(tiposAtivos[i].getString('nome'))
      }
    }
    total += tiposDeste.length
    resultado.push({
      canal: canais[c].getString('nome'),
      rede: rede,
      criativos_ligados: tiposDeste,
      qtd: tiposDeste.length,
    })
  }

  // Quantas notícias cabem: teto de IA / cards por notícia.
  const TETO = Math.max(8, canais.length * 3)
  const porNoticia = total > 0 ? total : 1
  const noticiasQueCabem = total > 0 ? Math.floor(TETO / porNoticia) : 0

  return e.json(200, {
    ok: true,
    canais_ativos: canais.length,
    cards_por_noticia: total,
    total_cards_rodada: total * noticiasQueCabem,
    noticias_que_cabem: noticiasQueCabem,
    teto_ia: TETO,
    detalhe: resultado,
  })
})

// Liga/desliga um canal. Usada para testar o vinculo rede x tipo sem abrir a
// tela; sempre desligar de volta no fim do teste.
routerAdd('POST', '/backend/v1/teste/canal_ativo', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const alvo = String(corpo.id || '').trim()
  if (alvo === '') return e.badRequestError('Informe o id do canal.')
  try {
    const c = $app.findRecordById('canais', alvo)
    c.set('ativo', !!corpo.ativo)
    $app.save(c)
    return e.json(200, {
      ok: true,
      id: c.id,
      nome: c.getString('nome'),
      ativo: !!c.getBool('ativo'),
    })
  } catch (err) {
    return e.json(200, { ok: false, mensagem: String(err).substring(0, 160) })
  }
})

// Lista o vinculo rede x tipo de criativo como ele esta no banco.
routerAdd('POST', '/backend/v1/teste/vinculos', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const rs = $app.findRecordsByFilter('rede_tipos', '', 'tipo_rede', 0, 0)
  const lista = []
  for (let i = 0; i < rs.length; i++) {
    const r = rs[i]
    let nomeTipo = ''
    try {
      nomeTipo = $app
        .findRecordById('tipos_criativo', r.getString('tipo_criativo'))
        .getString('nome')
    } catch (_) {
      nomeTipo = '(tipo apagado)'
    }
    lista.push({
      id: r.id,
      rede: r.getString('tipo_rede'),
      tipo: nomeTipo,
      ativo: !!r.getBool('ativo'),
    })
  }
  return e.json(200, { ok: true, total: lista.length, vinculos: lista })
})

// Mostra o que cada rede aceita hoje, para conferir o vinculo rede x tipo.
routerAdd('POST', '/backend/v1/teste/regras', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const rs = $app.findRecordsByFilter('regras_engajamento', '', 'tipo_rede', 0, 0)
  const lista = []
  for (let i = 0; i < rs.length; i++) {
    const r = rs[i]
    lista.push({
      id: r.id,
      tipo_rede: r.getString('tipo_rede'),

      limite_caracteres: r.getInt('limite_caracteres'),
      gancho_ate: r.getInt('gancho_ate'),
    })
  }
  return e.json(200, { ok: true, total: lista.length, regras: lista })
})

// Lista os canais cadastrados: rede, voz e conta.
routerAdd('POST', '/backend/v1/teste/canais', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const cs = $app.findRecordsByFilter('canais', '', 'nome', 0, 0)
  const lista = []
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i]
    lista.push({
      id: c.id,
      nome: c.getString('nome'),
      tipo_rede: c.getString('tipo_rede'),
      voz: c.getString('voz'),
      ativo: !!c.getBool('ativo'),
      perfil_ref: c.getString('perfil_ref'),
    })
  }
  return e.json(200, { ok: true, total: lista.length, canais: lista })
})

// Baixa o CORPO da matéria a partir da URL e diz quanto texto conseguiu.
//
// MOTIVO: a coleta guarda só titulo+description do RSS (52 a 208 palavras).
// A Skill do Artigo pede 600 a 900. Sem baixar a matéria, a IA inventa a
// diferença. Esta rota mede o que é possível por portal, antes de decidir.
routerAdd('POST', '/backend/v1/teste/baixar', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const url = String(corpo.url || '').trim()
  if (url === '') return e.badRequestError('Informe a url.')

  var status = 0
  var html = ''
  var erro = ''
  try {
    const res = $http.send({
      url: url,
      method: 'GET',
      timeout: 25,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'pt-BR,pt;q=0.9',
      },
    })
    status = res.statusCode
    if (res.body && res.body.length) {
      html = String(new TextDecoder().decode(new Uint8Array(res.body)))
    }
  } catch (err) {
    erro = String(err).substring(0, 200)
  }

  function extrair(h) {
    var s = String(h || '')
    s = s.replace(/<script[\s\S]*?<\/script>/gi, ' ')
    s = s.replace(/<style[\s\S]*?<\/style>/gi, ' ')
    s = s.replace(/<!--[\s\S]*?-->/g, ' ')
    var ps = s.match(/<p[^>]*>([\s\S]*?)<\/p>/gi) || []
    var out = []
    for (var i = 0; i < ps.length; i++) {
      var t = ps[i].replace(/<[^>]+>/g, ' ')
      t = t
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/\s+/g, ' ')
        .trim()
      if (t.length >= 60) out.push(t)
    }
    return out
  }

  const paragrafos = extrair(html)
  const texto = paragrafos.join('\n\n')
  const palavras = texto.split(/\s+/).filter(function (p) {
    return p.length > 0
  }).length
  const resumo = String(corpo.resumo || '')
  const palavrasResumo = resumo.split(/\s+/).filter(function (p) {
    return p.length > 0
  }).length

  return e.json(200, {
    ok: status === 200 && palavras > 50,
    url: url,
    status: status,
    erro: erro,
    html_bytes: html.length,
    paragrafos: paragrafos.length,
    palavras_corpo: palavras,
    palavras_resumo: palavrasResumo,
    ganho: palavras - palavrasResumo,
    inicio: texto.substring(0, 400),
  })
})

// Lista as notícias coletadas com o tamanho do resumo.
//
// Serve para escolher fonte com substância: a coleta traz só titulo+description
// do RSS, então o resumo é TUDO que a IA tem. Notícia de 52 palavras só
// sustenta texto curto — medido em 01/12.
routerAdd('POST', '/backend/v1/teste/noticias', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const ns = $app.findRecordsByFilter('noticias', '', '-created', 100, 0)
  const lista = []
  for (let i = 0; i < ns.length; i++) {
    const n = ns[i]
    const res = String(n.getString('resumo') || '')
    lista.push({
      id: n.id,
      titulo: n.getString('titulo'),
      fonte: n.getString('fonte'),
      url: n.getString('url'),
      palavras_resumo: res.split(/\s+/).filter(function (p) {
        return p.length > 0
      }).length,
      resumo: res,
    })
  }
  lista.sort(function (a, b) {
    return b.palavras_resumo - a.palavras_resumo
  })
  return e.json(200, { ok: true, total: lista.length, noticias: lista })
})

// Lista o que está na fila, para conferência sem login.
routerAdd('POST', '/backend/v1/teste/fila', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const vars = $app.findRecordsByFilter('variantes', '', '-created', 200, 0)
  const lista = []
  for (let i = 0; i < vars.length; i++) {
    const r = vars[i]
    var tipoNome = ''
    var canalNome = ''
    try {
      tipoNome = $app
        .findRecordById('tipos_criativo', r.getString('tipo_criativo'))
        .getString('nome')
    } catch (_) {}
    try {
      canalNome = $app.findRecordById('canais', r.getString('canal')).getString('nome')
    } catch (_) {}
    const tx = String(r.getString('texto') || '')
    lista.push({
      id: r.id,
      tipo: tipoNome,
      formato: r.getString('formato'),
      canal: canalNome,
      status: r.getString('status'),
      palavras: tx.split(/\s+/).filter(function (p) {
        return p.length > 0
      }).length,
      tem_briefing: String(r.get('briefing') || '').length > 2,
      gancho: String(r.getString('gancho') || '').substring(0, 80),
      texto_inicio: tx.substring(0, 160),
      noticia_titulo: (function () {
        try {
          return $app.findRecordById('noticias', r.getString('noticia')).getString('titulo')
        } catch (_) {
          return ''
        }
      })(),
      noticia_veiculo: (function () {
        try {
          return $app.findRecordById('noticias', r.getString('noticia')).getString('fonte')
        } catch (_) {
          return ''
        }
      })(),
      noticia_url: (function () {
        try {
          return $app.findRecordById('noticias', r.getString('noticia')).getString('url')
        } catch (_) {
          return ''
        }
      })(),
      noticia_resumo: (function () {
        try {
          return $app.findRecordById('noticias', r.getString('noticia')).getString('resumo')
        } catch (_) {
          return ''
        }
      })(),
      saida: (function () {
        try {
          return $app
            .findRecordById('tipos_criativo', r.getString('tipo_criativo'))
            .getString('saida')
        } catch (_) {
          return ''
        }
      })(),
    })
  }
  return e.json(200, { ok: true, total: lista.length, fila: lista })
})

// Troca a Skill de um tipo. Usado quando a skill escrita permite alucinação e
// precisa ser corrigida — o Carlos pediu em 30/11 depois de pegar o artigo
// inventando "errei ao ajustar a capacidade" e negando fato que a fonte dava.
routerAdd('POST', '/backend/v1/teste/skill', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const nome = String(corpo.tipo || '').trim()
  const nova = String(corpo.skill || '')
  if (nome === '' || nova === '') return e.badRequestError('Informe tipo e skill.')
  if (nova.length > 5000) {
    return e.json(200, {
      ok: false,
      mensagem: 'A skill tem ' + nova.length + ' caracteres; o campo aceita no maximo 5000.',
    })
  }

  var tipo = null
  const tipos = $app.findRecordsByFilter('tipos_criativo', '', 'nome', 0, 0)
  for (let i = 0; i < tipos.length; i++) {
    if (tipos[i].getString('nome') === nome) {
      tipo = tipos[i]
      break
    }
  }
  if (!tipo) return e.json(200, { ok: false, mensagem: 'Tipo nao encontrado: ' + nome })

  const antes = String(tipo.getString('skill') || '').length
  tipo.set('skill', nova)
  try {
    $app.save(tipo)
  } catch (err) {
    return e.json(200, { ok: false, mensagem: String(err).substring(0, 200) })
  }
  return e.json(200, {
    ok: true,
    tipo: nome,
    chars_antes: antes,
    chars_agora: nova.length,
  })
})

// Devolve o texto COMPLETO de uma variante, para leitura e conferência sem
// login. A rota "fila" corta em 160 caracteres de propósito (é lista).
routerAdd('POST', '/backend/v1/teste/texto', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const id = String(corpo.id || '').trim()
  if (id === '') return e.badRequestError('Informe o id.')
  var rec = null
  try {
    rec = $app.findRecordById('variantes', id)
  } catch (err) {
    return e.json(200, { ok: false, mensagem: 'Nao encontrei a variante.' })
  }
  return e.json(200, {
    ok: true,
    id: rec.id,
    status: rec.getString('status'),
    gancho: rec.getString('gancho'),
    texto: rec.getString('texto'),
    hashtags: rec.getString('hashtags'),
    formato: rec.getString('formato'),
  })
})

// Grava texto e gancho numa variante existente, SEM gerar nada.
//
// Existe porque o Carlos disse (30/11) que os textos da primeira rodada eram
// melhores que os regenerados, e a saída certa não é gerar de novo: é formatar
// o que ele já aprovou. Aqui o texto entra como ele mandou, sem passar por IA.
routerAdd('POST', '/backend/v1/teste/gravar', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const id = String(corpo.id || '').trim()
  if (id === '') return e.badRequestError('Informe o id.')
  var rec = null
  try {
    rec = $app.findRecordById('variantes', id)
  } catch (err) {
    return e.json(200, { ok: false, mensagem: 'Nao encontrei a variante.' })
  }

  if (corpo.texto !== undefined) rec.set('texto', String(corpo.texto))
  if (corpo.gancho !== undefined) rec.set('gancho', String(corpo.gancho))
  if (corpo.hashtags !== undefined) rec.set('hashtags', String(corpo.hashtags))
  if (corpo.status !== undefined) rec.set('status', String(corpo.status))

  try {
    $app.save(rec)
  } catch (err2) {
    return e.json(200, { ok: false, mensagem: String(err2).substring(0, 200) })
  }
  const tx = String(rec.getString('texto') || '')
  return e.json(200, {
    ok: true,
    id: rec.id,
    status: rec.getString('status'),
    chars: tx.length,
    palavras: tx.split(/\s+/).filter(function (p) {
      return p.length > 0
    }).length,
    gancho: rec.getString('gancho'),
  })
})

// Apaga UMA variante pelo id. Serve para tirar um card ruim da fila sem
// limpar tudo e gerar de novo.
routerAdd('POST', '/backend/v1/teste/apagar', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  const alvo = String(corpo.id || '').trim()
  if (alvo === '') return e.badRequestError('Informe o id.')
  try {
    $app.delete($app.findRecordById('variantes', alvo))
  } catch (err) {
    return e.json(200, { ok: false, mensagem: String(err).substring(0, 160) })
  }
  return e.json(200, { ok: true, apagado: alvo })
})

// Cria UM criativo do tipo pedido, só na conta ce.moretti.
routerAdd('POST', '/backend/v1/teste/um_tipo', (e) => {
  const corpo = e.requestInfo().body || {}
  let esperada = ''
  try {
    esperada = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    esperada = ''
  }
  const recebida = String(corpo.chave || e.request.header.get('X-Teste-Key') || '')
  if (esperada === '' || recebida !== esperada) return e.unauthorizedError('Chave invalida.')

  // ---- helpers, todos DENTRO do handler (ver aviso no topo do arquivo)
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
    const baixo = String(s || '').toLowerCase()
    for (let i = 0; i < baixo.length; i++) {
      const c = baixo.charAt(i)
      out += mapa[c] !== undefined ? mapa[c] : c
    }
    return out
  }
  function chave(s) {
    return semAcento(String(s || '')).replace(/[^a-z0-9]/g, '')
  }

  const alvoNome = String(corpo.tipo || '').trim()
  if (alvoNome === '') return e.badRequestError('Informe o tipo.')
  const contaAlvo = String(corpo.conta || 'ce.moretti').trim()
  const marcaTeste = String(corpo.marca || 'teste-ce').trim()

  let clienteId = ''
  try {
    clienteId = $app.findFirstRecordByFilter('clientes', "tipo = 'proprio'").id
  } catch (_) {
    return e.json(200, { ok: false, mensagem: 'Nenhum cliente proprio cadastrado.' })
  }

  // Tipo pedido, entre os ativos.
  var tipo = null
  const tipos = $app.findRecordsByFilter('tipos_criativo', 'ativo = true', 'nome', 0, 0)
  for (let i = 0; i < tipos.length; i++) {
    if (chave(tipos[i].getString('nome')) === chave(alvoNome)) {
      tipo = tipos[i]
      break
    }
  }
  if (!tipo) {
    return e.json(200, {
      ok: false,
      mensagem: 'O tipo "' + alvoNome + '" nao esta ativo ou nao existe.',
      ativos: tipos.map(function (t) {
        return t.getString('nome')
      }),
    })
  }

  const papeis = String(tipo.getString('papeis') || '').trim()
  if (papeis === '') {
    return e.json(200, { ok: false, mensagem: 'O tipo "' + alvoNome + '" nao tem montagem.' })
  }

  // Notícia: a pedida no corpo, senão a mais recente.
  // Poder escolher importa — a coleta traz resumo curto e a notícia grande
  // sustenta texto maior (medido em 01/12).
  var noticia = null
  const pedida = String(corpo.noticia || '').trim()
  if (pedida !== '') {
    try {
      noticia = $app.findRecordById('noticias', pedida)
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
    if (ns.length > 0) noticia = ns[0]
  }
  if (!noticia) {
    return e.json(200, { ok: false, mensagem: 'Nenhuma noticia cadastrada.' })
  }

  // Canais DA CONTA. O nome segue o padrão "<conta> - <rede>".
  const canais = $app.findRecordsByFilter(
    'canais',
    "cliente = '" + clienteId + "' && ativo = true",
    'nome',
    0,
    0,
  )
  const daConta = []
  for (let c = 0; c < canais.length; c++) {
    const nome = String(canais[c].getString('nome') || '')
    const corte = nome.indexOf(' - ')
    const contaNome = (corte > 0 ? nome.substring(0, corte) : nome).trim()
    if (chave(contaNome) === chave(contaAlvo)) daConta.push(canais[c])
  }
  if (daConta.length === 0) {
    const todas = []
    for (let c2 = 0; c2 < canais.length; c2++) todas.push(canais[c2].getString('nome'))
    return e.json(200, {
      ok: false,
      mensagem: 'Nenhum canal ativo da conta "' + contaAlvo + '".',
      canais_ativos: todas,
    })
  }

  // Canal representativo: o primeiro cuja rede casa com o tipo; senão o primeiro.
  const formaChave = chave(tipo.getString('nome'))
  var canal = daConta[0]
  for (let c3 = 0; c3 < daConta.length; c3++) {
    const redeC = chave(daConta[c3].getString('tipo_rede'))
    if (redeC === formaChave || (formaChave.indexOf('reel') === 0 && redeC === 'reel')) {
      canal = daConta[c3]
      break
    }
  }

  // Formato gravado na variante: precisa ser UM DOS VALORES do select.
  var formatoVar = 'carrossel'
  if (formaChave.indexOf('reel') === 0) formatoVar = 'reel'
  else if (formaChave.indexOf('estatico') === 0) formatoVar = 'estatico'
  else if (formaChave.indexOf('artigo') === 0 || formaChave.indexOf('texto') === 0)
    formatoVar = 'artigo'
  else if (formaChave.indexOf('carrossel') >= 0) formatoVar = 'carrossel'
  else if (formaChave.indexOf('filme') === 0) formatoVar = 'filme'
  else if (formaChave.indexOf('outdoor') === 0) formatoVar = 'outdoor'

  const porRede = {
    instagram: { angulo: 'opiniao', publico: 'dono_industria' },
    linkedin: { angulo: 'autoridade', publico: 'gestor_operacoes' },
    facebook: { angulo: 'prova', publico: 'dono_industria' },
    youtube: { angulo: 'opiniao', publico: 'dono_industria' },
  }
  const rede = String(canal.getString('tipo_rede') || 'instagram').toLowerCase()
  const escolha = porRede[rede] || porRede.instagram
  const voz = String(canal.getString('voz') || 'eu')

  const OBJ = {
    objecao: 'reduzir custo e so cortar gente',
    autoridade: 'nao tenho tempo para medir, preciso decidir agora',
    prova: 'ja tentei reduzir custo e o ganho nao se sustentou',
    opiniao: 'o mercado esta ruim, nao e hora de mexer em nada',
  }
  const objecao = OBJ[escolha.angulo] || OBJ.opiniao

  var marca = null
  try {
    const ms = $app.findRecordsByFilter('marcas', "voz = '" + voz + "'", '', 1, 0)
    if (ms.length > 0) marca = ms[0]
  } catch (_) {}

  var regras = ''
  try {
    const rr = $app.findRecordsByFilter('regras_engajamento', '', '', 1, 0)
    if (rr.length > 0) regras = String(rr[0].get('conteudo') || '')
  } catch (_) {}

  const skill = String(tipo.getString('skill') || '')
  const montagem = String(tipo.getString('instrucao_montagem') || '')

  const sistema =
    'Voce e redator de conteudo B2B sobre industria e custo operacional.\n' +
    'Marca: ' +
    (marca ? marca.getString('nome') : 'Treinari') +
    '\n' +
    'Tom: ' +
    (marca ? String(marca.getString('tom') || '') : '') +
    '\n' +
    'Regras: ' +
    regras +
    '\n' +
    'Formato pedido: ' +
    formatoVar +
    '\n' +
    (skill ? 'Skill do formato:\n' + skill + '\n' : '') +
    (montagem ? 'Montagem: ' + montagem + '\n' : '') +
    // A Skill manda montar tabela de extração e passar por um gate de dez
    // itens. Isso é PROCESSO INTERNO: se ela devolver a tabela, o gate ou o
    // raciocínio, não sobra JSON e o card não nasce (foi o que aconteceu na
    // primeira tentativa com a skill nova, em 30/11 — "sem JSON na resposta").
    '\n\nIMPORTANTE: execute as ETAPAS da Skill internamente. NAO escreva a tabela ' +
    'de extracao, NAO mostre o gate, NAO explique o raciocinio, NAO comente. ' +
    'Sua resposta inteira e um unico objeto JSON, sem texto antes ou depois, sem ' +
    'bloco de codigo:\n' +
    '{"gancho":"...","texto":"...","hashtags":"..."}\n' +
    'O campo "texto" leva o artigo completo ja pronto para publicar, com titulo, ' +
    'subtitulo e paragrafos separados por quebra de linha dupla.\n' +
    // TITULO EM CAMPO PROPRIO (01/12). Antes o titulo vinha emendado no
    // primeiro paragrafo do texto — "…revisão imediata de custos Gestão de
    // custos operacionais ganha urgência…" — e nenhuma limpeza por regex
    // acertava sempre, porque adivinhar onde o titulo termina é chute. Como
    // campo, ele vem separado e o codigo so o dobra no texto. O LinkedIn usa
    // o inicio do texto como manchete: com titulo colado, ele mostra o titulo
    // e o primeiro paragrafo emendados.
    (formatoVar === 'artigo'
      ? 'Quando o formato for artigo, acrescente tambem os campos "titulo" e ' +
        '"subtitulo": {"gancho":"...","titulo":"...","subtitulo":"...",' +
        '"texto":"...","hashtags":"..."}. No "texto" NAO repita o titulo nem o ' +
        'subtitulo: ele comeca no primeiro paragrafo.'
      : '')

  const pedido =
    'NOTICIA\nTitulo: ' +
    noticia.getString('titulo') +
    '\nFonte: ' +
    noticia.getString('fonte') +
    '\nResumo: ' +
    noticia.getString('resumo') +
    (corpoMateria !== '' ? '\n\nCORPO DA MATERIA (fonte principal):\n' + corpoMateria : '') +
    '\n\nANGULO: ' +
    escolha.angulo +
    '\nOBJECAO A TRATAR: ' +
    objecao +
    '\nPUBLICO: ' +
    escolha.publico +
    '\nVOZ: ' +
    (voz === 'nos' ? 'nos (empresa)' : 'eu (pessoa)') +
    '\n\nEscreva o texto DESTE tipo de criativo, respeitando a Skill acima. ' +
    'Nenhum numero que nao esteja na noticia. Nunca copie frase da materia.' +
    (maximoPalavras > 0
      ? '\n\nLIMITE DE TAMANHO: no maximo ' +
        maximoPalavras +
        ' palavras. A materia acima e a UNICA fonte de fato, e ela tem ' +
        fontePalavras +
        ' palavras. Se nao houver materia suficiente para chegar perto desse ' +
        'limite, escreva MENOS. Texto curto e verdadeiro vale mais que texto ' +
        'longo com invencao. Nunca preencha espaco com historia, exemplo ' +
        'inventado ou diagnostico que a materia nao da.'
      : '')

  // ---------------------------------------------------------------------
  // LIMPEZA DO TEXTO
  //
  // A IA escreve com marcação de markdown e rótulo de estrutura ("**titulo**",
  // "Capa:", "Slide 2:", "1️⃣ GANCHO"). Isso faz sentido no rascunho dela e
  // NÃO faz sentido no card: o Carlos lê o post, não o roteiro. Aqui a marcação
  // sai e fica só o texto que vai ser publicado.
  // ---------------------------------------------------------------------
  function limparTexto(t) {
    let s = String(t || '')

    // Cabeçalho de markdown e negrito
    s = s.replace(/^\s{0,3}#{1,6}\s*/gm, '')
    s = s.replace(/\*\*/g, '')
    s = s.replace(/(^|\s)\*(\S)/g, '$1$2').replace(/(\S)\*(\s|$)/g, '$1$2')

    // Rótulo de estrutura no começo da linha: "Capa:", "Slide 3:", "Slide 3 -",
    // "Lâmina 2:", "Bloco 1:", "Título:", "Fala:", "Tela:", "GANCHO (0-3s):"
    //
    // EM PASSES: "Slide 1 – Capa:" tem DOIS rótulos em sequência. Uma passada
    // remove "Slide 1 –" e deixa "Capa:" na frente, que o mesmo regex do início
    // de linha não pega de novo. Por isso repete até não mudar mais.
    const rotulo =
      /^\s*(capa|slide|l[aâ]mina|bloco|pe[cç]a|t[ií]tulo|subt[ií]tulo|fala|tela|texto|gancho|problema|virada|fechamento|contexto|leitura|mecanismo|contraponto|fecho|cta|narra[cç][aã]o)\s*(\(\s*[0-9]+\s*[-\u2013]\s*[0-9]+\s*s\s*\))?\s*[:\-\u2013]\s*/gim
    const numLista = /^\s*\d+\s*[\u20e3\ufe0f]?\s*[.)\-\u2013]?\s*/gm
    for (let passo = 0; passo < 4; passo++) {
      const antes = s
      s = s.replace(rotulo, '').replace(numLista, '')
      if (s === antes) break
    }

    // Numeração e emoji de lista no começo da linha: "1.", "1)", "1️⃣"
    s = s.replace(/^\s*\d+\s*[\u20e3\ufe0f]?\s*[.)\-\u2013]?\s*/gm, '')

    // EMOJI: símbolo não vai para o post. A IA usa "📉", "✅", "👉" para dar
    // ênfase no rascunho, e no feed isso é ruído de perfil amador.
    s = s.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{20E3}\u{2190}-\u{21FF}]/gu, '')

    // Sobra de rótulo: "**:", ":" ou "-" no começo da linha (o rótulo saiu mas
    // a pontuação dele ficou).
    s = s.replace(/^\s*[:\-\u2013,;.]+\s*/gm, '')

    // Linhas que sobraram vazias ou só com símbolo
    const linhas = s.split('\n')
    const saida = []
    for (let i = 0; i < linhas.length; i++) {
      const l = linhas[i].replace(/\s+/g, ' ').trim()
      if (l === '' || l === ':' || l === '-') continue
      saida.push(l)
    }

    // TEXTO CORRIDO vs PEÇA DE FEED. Na peça cada linha é uma lâmina, e a
    // quebra é informação. No artigo a quebra é acidente do rascunho: a IA
    // devolve uma frase por linha e o texto sai picado, com um parágrafo de
    // 12 palavras. Aqui as frases voltam a formar parágrafo de verdade.
    // A variável ehTexto é do briefing_gerar; aqui o critério é o formato.
    if (formatoVar === 'artigo') return agruparEmParagrafos(saida.join(' '))

    return saida.join('\n').trim()
  }

  /**
   * Agrupa frases em parágrafos de 3 (2 a 4), para o artigo ler como artigo.
   *
   * Determinístico de propósito: não reescreve nada, só decide onde respirar.
   * Quebra por fim de frase e junta de três em três — o resultado é o mesmo
   * texto, com parágrafos de tamanho de leitura.
   */
  function agruparEmParagrafos(t) {
    const bruto = String(t || '')
      .replace(/\s+/g, ' ')
      .trim()
    if (bruto === '') return ''
    // Divide em frases sem perder o ponto.
    const frases = bruto.match(/[^.!?]+[.!?]+["')\]]?|[^.!?]+$/g) || [bruto]
    const porPar = 3
    const paragrafos = []
    for (let i = 0; i < frases.length; i += porPar) {
      const grupo = frases
        .slice(i, i + porPar)
        .map(function (f) {
          return f.trim()
        })
        .filter(function (f) {
          return f.length > 0
        })
        .join(' ')
      if (grupo !== '') paragrafos.push(grupo)
    }
    return paragrafos.join('\n\n')
  }

  // ---------------------------------------------------------------------
  // VERIFICADOR DE INVENÇÃO — em CÓDIGO, não em instrução.
  //
  // Histórico: 30/11, quatro rodadas ajustando a Skill do Artigo e a IA
  // continuou escapando. Cada correção em prosa fechava uma brecha e a
  // seguinte aparecia com outras palavras ("poucos sabem" virou "pouco
  // notou"). Instrução de prompt é boa para tom; não é confiável para
  // proibição. Aqui a proibição vira teste: se o texto casar, não passa.
  //
  // O caso que originou isto: o artigo narrou "a equipe de compras decide
  // renegociar todos os contratos... o processo de aprovação pode atrasar as
  // entregas... o custo de oportunidade supera o ganho". Nada disso estava
  // na matéria nem em caso registrado — era história plausível, sem número,
  // que passava por todos os filtros anteriores.
  // ---------------------------------------------------------------------
  function acharProibidos(t) {
    const txt = String(t || '').toLowerCase()
    const achados = []

    function tem(rotulo, padrao) {
      if (padrao.test(txt)) achados.push(rotulo)
    }

    // 1. Vocabulário que ele proibiu (pedido de 30/11: usar Gemba)
    tem('diz "chão de fábrica"', /ch[ãa]o de f[áa]brica/)
    tem('diz "planta"', /\bplanta\b|\bplantas\b/)
    tem('diz "linha de montagem/produção"', /linhas? de (montagem|produ[çc][ãa]o)/)
    tem('diz "para quem produz"', /para quem produz/)
    tem('fala só de indústria', /\bdonos? de ind[úu]stria\b|\bna sua ind[úu]stria\b/)

    // 2. "Os outros não sabem/notaram" — a mesma alucinação com palavras novas
    tem(
      'afirma o que os outros sabem',
      /(poucos|muitos|ningu[ée]m) (sabem|sabe|sabia|notou|notam|percebeu|percebem|viu|veem|ignora|ignoram)/,
    )

    // 3. Experiência pessoal inventada
    tem(
      'inventa experiência pessoal',
      /\beu (acompanhei|vi|errei|aprendi|percebi|vivi)\b|\bvejo que\b|\bou[çc]o\b|\bconfesso\b|\bcerta vez\b|\bum cliente me disse\b/,
    )

    // 4. Motivo atribuído a terceiro
    tem(
      'atribui motivo a terceiro',
      /talvez (porque|pela|por)\b|provavelmente (por|porque)\b|por tr[áa]s disso est[áa]/,
    )

    // 5. Apresentar comportamento como típico/geral
    tem(
      'generaliza comportamento',
      /(a|uma) obje[çc][ãa]o mais comum\b|a rea[çc][ãa]o t[íi]pica\b|todo mundo (faz|pensa)\b|costuma ser (assim|o)/,
    )

    return achados
  }

  // ---------------------------------------------------------------------
  // SANEADOR — conserta em vez de recusar.
  //
  // Lição de 30/11: rejeitar e pedir de novo NÃO funcionou. A IA reescrevia o
  // texto inteiro e voltava com a mesma invenção em outras palavras, ou
  // encurtava para fugir do filtro (o artigo caiu de 350 para 160 palavras).
  // Quatro tentativas seguidas falharam assim.
  //
  // Agora: o que é mecânico se conserta no lugar, sem consultar a IA.
  //  - vocabulário proibido → substituição direta
  //  - frase com experiência pessoal inventada → sai inteira
  //  - frase que afirma o que os outros sabem → sai inteira
  // O que sobrar e ainda casar vira rejeição de verdade, com o motivo.
  // ---------------------------------------------------------------------
  function sanear(t) {
    let s = String(t || '')
    // Registro do que foi removido por inventar: sem isso a remoção é
    // silenciosa e o texto parece ter sido escrito assim.
    sanear.removidas = sanear.removidas || []
    const trocas = [
      [/ch[ãa]o de f[áa]brica/gi, 'Gemba'],
      [/linhas? de montagem/gi, 'opera\u00e7\u00f5es'],
      [/linhas? de produ[çc][ãa]o/gi, 'opera\u00e7\u00f5es'],
      [/\bplantas?\b/gi, 'opera\u00e7\u00e3o'],
      [/para quem produz/gi, 'para quem opera'],
      [/donos? de ind[úu]stria/gi, 'donos de opera\u00e7\u00e3o'],
      [/na sua ind[úu]stria/gi, 'na sua opera\u00e7\u00e3o'],
    ]
    // Numeração que sobrou no meio do parágrafo: a IA numerou os blocos e o
    // texto virou "2. No Gemba... 3. A primeira reação..." dentro do corpo.
    s = s.replace(/([.!?])\s+\d{1,2}\.\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/g, '$1 ')
    s = s.replace(/^\s*\d{1,2}\.\s+/, '')

    // "Gemba – Gemba": a substituição de "chão de fábrica" por Gemba casou com
    // uma frase que já dizia Gemba e duplicou o termo.
    s = s.replace(/\bgemba\b/gi, 'Gemba')
    s = s.replace(/Gemba\s*[–\-—]\s*(o\s+)?Gemba/gi, 'Gemba')
    s = s.replace(/\bGemba\b[^.!?]{0,40}?\bGemba\b/gi, 'Gemba')

    for (let i = 0; i < trocas.length; i++) s = s.replace(trocas[i][0], trocas[i][1])

    // Frases a REMOVER: experiência pessoal inventada e "os outros não sabem".
    const proibidas = [
      /\b(eu )?(acompanhei|confesso|errei|aprendi|vivi|presenciei)\b/i,
      // "Confiei que a taxa estivesse estável, mas o salto me fez rever" —
      // confissão inventada em primeira pessoa que passou pelo filtro de
      // 01/12 porque o verbo não estava na lista. Formas no passado/futuro do
      // próprio autor também são experiência inventada.
      /\bconfiei\b|\bacreditei\b|\bimaginei\b|\bme fez\b|\bpensei que\b|\bpercebi\b|\bnotei que\b/i,
      /\bpoucos (sabem|sabia|notou|percebeu)\b/i,
      /\bmuitos (ignoram|n[ãa]o sabem)\b/i,
      /\bningu[ée]m (viu|notou|percebeu)\b/i,
      /\bou[çc]o (a obje[çc][ãa]o|falar)\b/i,
      /\bobje[çc][ãa]o mais comum\b/i,
      /\btalvez porque\b/i,
      /\bpor tr[áa]s disso est[áa]\b/i,
    ]
    // ANO QUE NÃO ESTÁ NA FONTE É INVENÇÃO (01/12).
    //
    // O artigo escreveu "a taxa média de crédito empresarial, setembro de
    // 2023, atingiu 24,37% ao ano". A matéria do Valor cita 2016, 2020 e 2026
    // — 2023 não aparece em lugar nenhum. Pior: o mesmo parágrafo dizia "desde
    // 2016", contradizendo a data que ele próprio inventou.
    //
    // Data errada num texto que fala de números é o erro que mais destrói a
    // confiança de quem lê, e não adianta pedir à IA para não fazer: ela faz.
    // Aqui a regra é mecânica — se o ano não está na fonte, a frase sai.
    const anosFonte = {}
    const textoFonte =
      String(noticia.getString('titulo') || '') +
      ' ' +
      String(noticia.getString('resumo') || '') +
      ' ' +
      String(corpoMateria || '')
    const achadosFonte = textoFonte.match(/\b(?:19|20)\d{2}\b/g) || []
    for (let af = 0; af < achadosFonte.length; af++) anosFonte[achadosFonte[af]] = true

    const frases = s.match(/[^.!?\n]+[.!?]+["')\]]?|[^.!?\n]+$/g) || [s]
    const ficam = []
    for (let i = 0; i < frases.length; i++) {
      const f = frases[i]
      let ruim = false
      for (let k = 0; k < proibidas.length; k++) {
        if (proibidas[k].test(f)) {
          ruim = true
          break
        }
      }
      // Ano inventado: a frase toda sai. Cortar só o ano deixaria a frase
      // afirmando um período que não existe na matéria.
      if (!ruim) {
        const anosFrase = f.match(/\b(?:19|20)\d{2}\b/g) || []
        for (let an = 0; an < anosFrase.length; an++) {
          if (!anosFonte[anosFrase[an]]) {
            ruim = true
            break
          }
        }
      }
      if (!ruim) ficam.push(f.trim())
      else sanear.removidas.push(f.trim())
    }
    // NÃO junta tudo ainda: a montagem de parágrafos acontece no fim, depois
    // do corte pelo teto. Juntar aqui já foi motivo de o artigo sair em bloco
    // único, sem espaço entre parágrafos (visto em 01/12).
    return ficam.join('\n').trim()
  }

  // Tamanho mínimo de texto útil por tipo. Estático é uma frase (a Skill pede
  // até 8 palavras), então 4 é o piso; o resto precisa de corpo de verdade.
  // Um "texto" de 1 palavra é a IA falhando, não um criativo.
  var minimoPalavras = 25
  var maximoPalavras = 0 // 0 = sem teto
  if (formatoVar === 'outdoor') minimoPalavras = 18
  else if (formatoVar === 'estatico') minimoPalavras = 4
  else if (formatoVar === 'artigo') {
    // ---------------------------------------------------------------------
    // TAMANHO DERIVADO DA FONTE — não de um número fixo escolhido por mim.
    //
    // REGRA DO CARLOS (01/12), palavra dele: "Melhor texto pequeno do que
    // texto grande e inventado!!" Ela manda acima de qualquer outra.
    //
    // O conflito que isto resolve: a Skill do Artigo pede 600 a 900 palavras,
    // mas a coleta traz só o `description` do RSS (52 a 208 palavras). Exigir
    // 600 com 52 de fonte obriga a inventar ~550 — o que a própria Skill
    // proíbe. Medido em 01/12: com piso 520, quatro tentativas falharam e a
    // que mais rendeu deu 171 palavras.
    //
    // Agora o TETO é 3x a fonte, entre 150 e 700. Fonte de 192 -> até 576.
    // Fonte de 52 -> até 156. O texto não é empurrado a inventar para
    // alcançar tamanho, e o teto de 700 é o da própria Skill dele.
    // ---------------------------------------------------------------------
    // Com o corpo baixado a fonte é o corpo; sem ele, o resumo. O teto vem de
    // quem de fato alimenta a IA — foi assim que o artigo saía em 219 palavras
    // com 192 de resumo, enquanto o corpo do Valor tinha 1.554.
    var fontePalavras =
      corpoPalavras > 0
        ? corpoPalavras
        : String(noticia.getString('resumo') || '')
            .split(/\s+/)
            .filter(function (p) {
              return p.length > 0
            }).length
    if (fontePalavras < 10) fontePalavras = 10
    // 3x a fonte, entre 150 e 900 (900 é o teto da Skill dele).
    maximoPalavras = Math.min(900, Math.max(150, fontePalavras * 3))
    minimoPalavras = Math.min(150, maximoPalavras)
  }

  // ---------------------------------------------------------------------
  // TÍTULO EM LINHA PRÓPRIA PARA O LINKEDIN (achado do pacote, 01/12).
  //
  // O pacote de 9 arquivos mostrou que o texto gravado vinha com o título
  // colado no primeiro parágrafo:
  //   "Juros de crédito empresarial chegam a 24,37% e ampliam risco para o
  //    estoque de fim de ano O aumento dos custos financeiros exige..."
  // O LinkedIn usa o começo do texto como manchete: colado, ele mostra título
  // e parágrafo emendados.
  //
  // Adivinhar onde o título termina, por regex, é chute — e chute erra. Por
  // isso título e subtítulo passaram a vir em CAMPO PRÓPRIO no pedido à IA, e
  // aqui só se organiza o que veio.
  // ---------------------------------------------------------------------
  // Formata o artigo para o LinkedIn: TITULO (linha propria), subtitulo,
  // paragrafos e CTA. Nao reescreve nada — so organiza o que a IA devolveu.
  //
  // titulo e subtitulo vem em CAMPO PROPRIO (ver o pedido a IA). Se vierem
  // vazios, tenta ler do proprio texto; se o texto vier em bloco unico, repara
  // o titulo emendado como ultimo recurso.
  function montarArtigo(t, titulo, subtitulo) {
    var corpo = String(t || '')
      .replace(/\r/g, '')
      .trim()
    var tit = String(titulo || '')
      .replace(/\s+/g, ' ')
      .trim()
    var sub = String(subtitulo || '')
      .replace(/\s+/g, ' ')
      .trim()
    if (corpo === '') return ''

    // 1. Corta frase final incompleta (o corte pelo teto deixa texto sem fim).
    if (!/[.!?…]["')\]]?\s*$/.test(corpo)) {
      var ultimoFim = Math.max(
        corpo.lastIndexOf('.'),
        corpo.lastIndexOf('!'),
        corpo.lastIndexOf('?'),
      )
      if (ultimoFim > corpo.length * 0.5) corpo = corpo.substring(0, ultimoFim + 1)
    }

    // 2. Tira do texto o titulo/subtitulo que a IA repetiu no inicio. A
    //    comparacao e por palavras, nao por texto igual: a IA muda uma virgula
    //    e a repeticao passaria.
    function normaliza(x) {
      return String(x || '')
        .toLowerCase()
        .replace(/[^a-z0-9à-ÿ ]+/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    }
    var corpoNorm = normaliza(corpo)
    if (tit !== '' && corpoNorm.indexOf(normaliza(tit)) === 0) {
      corpo = corpo.substring(normaliza(tit).length).replace(/^[\s.:;,-]+/, '')
    }

    // 3. Paragrafos: 2 a 3 frases cada, linha em branco entre eles.
    var bruto = corpo.replace(/\s+/g, ' ').trim()
    var frases = bruto.match(/[^.!?]+[.!?]+["')\]]?|[^.!?]+$/g) || [bruto]
    var blocos = []
    for (var bi = 0; bi < frases.length; bi += 2) {
      var g2 = frases
        .slice(bi, bi + 2)
        .map(function (x) {
          return x.trim()
        })
        .filter(function (x) {
          return x.length > 0
        })
        .join(' ')
      if (g2 !== '') blocos.push(g2)
    }

    // 4. Remonta: titulo, subtitulo, corpo.
    var saida = []
    if (tit !== '') saida.push(tit)
    if (sub !== '') saida.push(sub)
    saida.push(blocos.join('\n\n'))
    return saida
      .join('\n\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  }

  // ---------------------------------------------------------------------
  // ARTIGO É SÓ PARA O LINKEDIN (decisão do Carlos, 01/12).
  //
  // Antes o card pegava o primeiro canal da conta, que era o Instagram. Um
  // artigo de 600 palavras não tem lugar no feed do Instagram — e ele foi
  // claro: "não faremos artigos para o Instagram".
  //
  // Aqui o canal é trocado pelo canal de rede `linkedin` da mesma conta. Se a
  // conta não tiver LinkedIn, o tipo é recusado em vez de sair no canal errado.
  // ---------------------------------------------------------------------
  // ---------------------------------------------------------------------
  // QUEM DECIDE O CANAL É O VÍNCULO REDE × TIPO, não uma regra no código.
  //
  // Antes daqui existia "se artigo então LinkedIn", escrito na mão, porque o
  // vínculo real estava num campo de texto que ninguém lia. O Carlos apontou
  // o certo em 01/12: é ele quem decide o que publica em cada rede, então
  // essa decisão tem que ser TABELA e o gerador tem que CONSULTAR.
  //
  // Agora: lê `rede_tipos` ativo para este tipo e só considera os canais da
  // conta cuja rede está na lista. Nada de chute — e se o tipo não estiver
  // ligado a nenhuma rede desta conta, o card não nasce e a mensagem diz
  // exatamente o que ligar.
  // ---------------------------------------------------------------------
  const vinculos = $app.findRecordsByFilter(
    'rede_tipos',
    "cliente = '" + clienteId + "' && tipo_criativo = '" + tipo.id + "' && ativo = true",
    '',
    0,
    0,
  )
  const redesPermitidas = []
  for (let vi = 0; vi < vinculos.length; vi++) {
    const rd = chave(vinculos[vi].getString('tipo_rede'))
    if (rd !== '' && redesPermitidas.indexOf(rd) < 0) redesPermitidas.push(rd)
  }

  if (redesPermitidas.length === 0) {
    // Nenhum vínculo: o tipo existe mas não está ligado a rede nenhuma. Dizer
    // isso é mais útil que dizer "sem canal": o conserto é na aba Rede x Tipos.
    return e.json(200, {
      ok: false,
      mensagem:
        'O tipo "' +
        tipo.getString('nome') +
        '" nao esta ligado a nenhuma rede. Ligue em Configuracao > Rede x Tipos (ex.: Artigo -> LinkedIn).',
      sem_vinculo: true,
    })
  }

  const daContaPermitidos = []
  for (let cp = 0; cp < daConta.length; cp++) {
    if (redesPermitidas.indexOf(chave(daConta[cp].getString('tipo_rede'))) >= 0) {
      daContaPermitidos.push(daConta[cp])
    }
  }

  if (daContaPermitidos.length === 0) {
    return e.json(200, {
      ok: false,
      mensagem:
        'A conta "' +
        contaAlvo +
        '" nao tem canal ativo em nenhuma das redes que aceitam "' +
        tipo.getString('nome') +
        '" (' +
        redesPermitidas.join(', ') +
        '). Ative o canal em Configuracao > Canais.',
      redes_que_aceitam: redesPermitidas,
    })
  }

  // Preferência de canal: o formato do tipo casa com o nome da rede
  // (artigo->linkedin, reel->instagram) e, entre iguais, o primeiro ativo.
  var canalOk = daContaPermitidos[0]
  for (let ck = 0; ck < daContaPermitidos.length; ck++) {
    if (chave(daContaPermitidos[ck].getString('tipo_rede')) === formaChave) {
      canalOk = daContaPermitidos[ck]
      break
    }
  }
  canal = canalOk

  // ---------------------------------------------------------------------
  // ARTIGO USA O CORPO DA MATÉRIA (decisão do Carlos, 01/12).
  //
  // A coleta guarda só titulo+description do RSS (52 a 208 palavras), e a
  // Skill pede 600 a 900. Sem o corpo, a IA inventa a diferença.
  //
  // Medido em 01/12 com a rota /teste/baixar:
  //   Valor  -> 200, 1.554 palavras de corpo
  //   G1     -> 200,   389 palavras
  //   UOL    -> 403 (EdgeSuite bloqueia leitura automatica)
  // Por isso a falha não é fatal: sem corpo, cai no resumo e o texto sai
  // curto — o que é a regra dele ("melhor pequeno que inventado").
  // ---------------------------------------------------------------------
  var corpoMateria = ''
  var corpoPalavras = 0
  var downloadStatus = 0
  if (formatoVar === 'artigo') {
    try {
      const res = $http.send({
        url: noticia.getString('url'),
        method: 'GET',
        timeout: 25,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Language': 'pt-BR,pt;q=0.9',
        },
      })
      downloadStatus = res.statusCode
      if (res.statusCode === 200 && res.body && res.body.length) {
        var html = String(new TextDecoder().decode(new Uint8Array(res.body)))
        html = html.replace(/<script[\s\S]*?<\/script>/gi, ' ')
        html = html.replace(/<style[\s\S]*?<\/style>/gi, ' ')
        html = html.replace(/<!--[\s\S]*?-->/g, ' ')
        var ps = html.match(/<p[^>]*>([\s\S]*?)<\/p>/gi) || []
        var blocos = []
        for (var pi2 = 0; pi2 < ps.length; pi2++) {
          var tx = ps[pi2]
            .replace(/<[^>]+>/g, ' ')
            .replace(/&nbsp;/g, ' ')
            .replace(/&amp;/g, '&')
            .replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'")
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/\s+/g, ' ')
            .trim()
          if (tx.length >= 60) blocos.push(tx)
        }
        corpoMateria = blocos.join('\n\n')
        corpoPalavras = corpoMateria.split(/\s+/).filter(function (p) {
          return p.length > 0
        }).length
      }
    } catch (_) {
      corpoMateria = ''
      corpoPalavras = 0
    }
  }

  var gancho = ''
  var texto = ''
  var hashtags = '#custos #industria'
  var erroIA = ''
  var tentativa = 0
  var tentativas = 0

  // Até 4 tentativas: a IA às vezes devolve JSON quebrado ou texto curto
  // demais. Com a Skill pedindo 600 a 900 palavras, o texto curto ficou mais
  // frequente — e cada tentativa custa uma chamada, mas um card vazio custa
  // mais caro.
  while (tentativa < 4) {
    tentativa++
    tentativas = tentativa
    try {
      const ai = $ai.chat({
        messages: [
          { role: 'system', content: sistema },
          { role: 'user', content: pedido },
        ],
        model: 'fast',
      })
      // A resposta é formato OpenAI: o texto vive em choices[0].message.content.
      // Ler "ai.content" devolve undefined e o card nasce vazio — descoberto na
      // sonda de 30/11, que mostrou as chaves reais da resposta.
      let bruto = ''
      if (ai && ai.choices && ai.choices[0] && ai.choices[0].message) {
        bruto = String(ai.choices[0].message.content || '')
      } else if (ai && ai.content) {
        bruto = String(ai.content)
      }
      const m = bruto.match(/\{[\s\S]*\}/)
      if (!m) {
        erroIA = 'sem JSON na resposta (tentativa ' + tentativa + ')'
        continue
      }
      const j = JSON.parse(m[0])
      const g0 = limparTexto(j.gancho || '').split('\n')[0] || ''
      // ARTIGO: o titulo e o subtitulo vem em campo proprio. Se vierem dentro
      // do texto (a IA as vezes repete), montarArtigo tira. Isso precisa
      // acontecer ANTES do saneador, porque o saneador corta frase por frase e
      // perderia a linha do titulo.
      let t0 = limparTexto(j.texto || '')
      if (formatoVar === 'artigo') {
        // Título: se a IA não devolveu o campo, usa o GANCHO. O gancho já é a
        // afirmação de abertura e é fato — melhor reaproveitar do que publicar
        // artigo sem manchete, que foi o que saiu quando o campo voltou vazio.
        var tituloFinal = String(j.titulo || '').trim()
        if (tituloFinal === '') tituloFinal = String(j.gancho || '').trim()
        if (tituloFinal !== '') t0 = tituloFinal + '\n\n' + t0
        var subFinal = String(j.subtitulo || '').trim()
        if (subFinal !== '') {
          const linhas0 = t0.split('\n\n')
          linhas0.splice(1, 0, subFinal)
          t0 = linhas0.join('\n\n')
        }
      }
      // Passa o saneador ANTES de medir e antes de verificar: o que é mecânico
      // se conserta aqui, e só o que sobrar vira rejeição.
      const g = sanear(g0)
      let t = sanear(t0)
      // ESTÁTICO É UMA FRASE SÓ: a peça inteira é a frase. Quando a IA devolve
      // o texto vazio ou só uma palavra, o gancho É o texto — não faz sentido
      // recusar um card cujo conteúdo é, por definição, uma linha.
      // ESTÁTICO É UMA FRASE, NÃO UM ARTIGO. A Skill dele pede até 8 palavras
      // e uma frase que funcione sozinha no feed. Sem TETO, a IA devolvia 187
      // palavras — o formato virou texto corrido (visto em 01/12).
      if (formatoVar === 'estatico') {
        const conta = function (x) {
          return String(x || '')
            .split(/\s+/)
            .filter(function (p) {
              return p.length > 0
            }).length
        }
        // Texto longo demais: a frase é o GANCHO. Gancho também longo: corta
        // na primeira frase e, se ainda passar, corta por palavra.
        if (conta(t) > 12) t = conta(g) > 0 ? g : t
        if (conta(t) > 12) {
          const primeira = (t.match(/[^.!?]+[.!?]?/) || [t])[0].trim()
          t = conta(primeira) > 0 && conta(primeira) <= 12 ? primeira : t
        }
        if (conta(t) > 12) {
          t = t
            .split(/\s+/)
            .slice(0, 10)
            .join(' ')
            .replace(/[,;:]$/, '')
        }
      }
      const palavras = t.split(/\s+/).filter(function (p) {
        return p.length > 0
      }).length
      if (g === '' || palavras < minimoPalavras) {
        erroIA =
          'texto fraco: ' +
          palavras +
          ' palavra(s), minimo ' +
          minimoPalavras +
          ' (tentativa ' +
          tentativa +
          ')'
        continue
      }

      // TETO: texto que passa do que a fonte sustenta é texto inventado.
      // A regra do Carlos manda reduzir, não recusar — então aqui o excesso
      // NÃO invalida a tentativa: o texto volta e é cortado depois, mantendo
      // só as frases que couberem no teto. Recusar seria trocar texto bom por
      // texto novo, e o novo é pior (lição de 30/11).

      // O VERIFICADOR MANDA: texto com invenção não passa, mesmo que esteja
      // bonito e no tamanho certo. Tenta de novo; se as três tentativas
      // falharem, o card não nasce e a resposta diz exatamente o que casou.
      const proibidos = acharProibidos(g + '\n' + t)
      if (proibidos.length > 0) {
        erroIA = 'invencao detectada: ' + proibidos.join('; ') + ' (tentativa ' + tentativa + ')'
        continue
      }
      gancho = g.substring(0, 400)
      texto = t

      // CORTE PELO TETO, sem nova chamada de IA. Remove as últimas frases até
      // caber em maximoPalavras. A ordem é mantida e nada é reescrito: o texto
      // fica menor, nunca diferente.
      if (maximoPalavras > 0) {
        var conta = function (x) {
          return String(x || '')
            .split(/\s+/)
            .filter(function (pp) {
              return pp.length > 0
            }).length
        }
        if (conta(texto) > maximoPalavras) {
          var fr = texto.match(/[^.!?\n]+[.!?]+["')\]]?|[^.!?\n]+$/g) || [texto]
          var ficam = []
          var soma = 0
          for (var fi = 0; fi < fr.length; fi++) {
            var pedaco = fr[fi].trim()
            var n = conta(pedaco)
            if (soma + n > maximoPalavras) break
            ficam.push(pedaco)
            soma += n
          }
          // join com quebra, não com espaço: preservar a estrutura para o
          // agrupamento em parágrafos que acontece logo abaixo.
          if (ficam.length > 0) texto = ficam.join('\n')
        }
      }

      // ---------------------------------------------------------------------
      // PARÁGRAFOS — a última coisa, depois de limpar, sanear e cortar.
      //
      // Precisa ser aqui porque as etapas anteriores juntam texto em linha
      // única para poder filtrar frase por frase. Fazer o agrupamento antes
      // devolvia o artigo em bloco maciço, sem espaço entre parágrafos: foi
      // exatamente o que o Carlos viu na tela em 01/12.
      //
      // Artigo sai com 2 a 3 frases por parágrafo, linha em branco entre eles.
      // Peça de feed mantém a linha como uma lâmina.
      // ---------------------------------------------------------------------
      if (formatoVar === 'artigo') {
        const bruto2 = String(texto || '')
          .replace(/\s+/g, ' ')
          .trim()
        const fs2 = bruto2.match(/[^.!?]+[.!?]+["')\]]?|[^.!?]+$/g) || [bruto2]
        const blocos = []
        for (let bi = 0; bi < fs2.length; bi += 2) {
          const g2 = fs2
            .slice(bi, bi + 2)
            .map(function (x) {
              return x.trim()
            })
            .filter(function (x) {
              return x.length > 0
            })
            .join(' ')
          if (g2 !== '') blocos.push(g2)
        }
        texto = blocos.join('\n\n')
        // Título em linha própria, subtítulo e CTA — o LinkedIn usa o começo
        // do texto como manchete. Título e subtítulo vêm em campo próprio.
        // titulo/subtitulo já foram coladas no topo de t0 (antes do saneador).
        texto = montarArtigo(texto, '', '')
      }

      if (j.hashtags) hashtags = String(j.hashtags)
      erroIA = ''
      break
    } catch (errAi) {
      erroIA = 'EXCECAO: ' + String(errAi).substring(0, 200)
    }
  }

  // Sem texto a IA falhou: devolve o motivo em vez de tentar gravar um card
  // vazio (o banco recusa e o erro verdadeiro se perde).
  if (gancho === '' || texto === '') {
    return e.json(200, {
      ok: false,
      mensagem: 'A IA nao devolveu texto utilizavel.',
      erro_ia: erroIA,
      tipo: tipo.getString('nome'),
      modelo_usado: 'fast',
    })
  }

  const v = new Record($app.findCollectionByNameOrId('variantes'))
  v.set('noticia', noticia.id)
  v.set('canal', canal.id)
  v.set('voz', voz === 'nos' ? 'nos' : 'eu')
  v.set('angulo', escolha.angulo)
  v.set('publico', escolha.publico)
  v.set('objecao', objecao)
  v.set('gancho', gancho)
  v.set('texto', texto)
  v.set('hashtags', hashtags)
  v.set('formato', formatoVar)
  v.set('tipo_criativo', tipo.id)
  v.set('status', 'rascunho')
  v.set('texto_gerado_original', texto)
  v.set('disparo_id', marcaTeste)

  try {
    $app.save(v)
  } catch (errSave) {
    return e.json(200, {
      ok: false,
      mensagem: 'Nao consegui gravar: ' + String(errSave).substring(0, 160),
    })
  }

  // Conferência na própria resposta: o texto que ficou gravado, para o agente
  // ver se a limpeza funcionou antes de dizer ao Carlos que está pronto.
  var textoFinal = String(v.getString('texto') || '')

  return e.json(200, {
    ok: true,
    id: v.id,
    tipo: tipo.getString('nome'),
    formato: formatoVar,
    conta: contaAlvo,
    canal: canal.getString('nome'),
    voz: voz,
    saida: tipo.getString('saida'),
    pecas: papeis.split(',').length,
    palavras_texto: texto.split(/\s+/).filter(function (p) {
      return p.length > 0
    }).length,
    gancho: gancho,
    erro_ia: erroIA,
    tentativas: tentativas,
    noticia: noticia.getString('titulo'),
    noticia_id: noticia.id,
    canal_rede: canal.getString('tipo_rede'),
    corpo_materia_palavras: corpoPalavras,
    download_status: downloadStatus,
    // Frases que o verificador removeu: sem isso a remoção é silenciosa e
    // parece que a IA escreveu pouco por conta própria.
    removidas_por_invencao: (function () {
      try {
        var rr = sanear.removidas || []
        sanear.removidas = []
        return rr
      } catch (_) {
        return []
      }
    })(),
    noticia_resumo_palavras: String(noticia.getString('resumo') || '')
      .split(/\s+/)
      .filter(function (p) {
        return p.length > 0
      }).length,
    texto_final: textoFinal.substring(0, 400),
  })
})
