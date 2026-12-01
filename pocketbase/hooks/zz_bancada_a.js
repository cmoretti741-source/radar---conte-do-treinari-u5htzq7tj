// BANCADA DE TESTE — pedido do Carlos em 30/11.
//
// Ele vai analisar UM criativo de cada tipo, aprovar, gerar e dar veredito.
// Para isso a fila precisa nascer limpa e com um card por tipo, apenas na
// conta ce.moretti.
//
// ┌───────────────────────────────────────────────────────────────────────┐
// │ DIVIDIDA EM 4 ARQUIVOS (02/12): a, b, c e d.                          │
// │                                                                       │
// │ O arquivo único passou de 75 mil caracteres e a ferramenta de escrita │
// │ TRUNCAVA o conteúdo — o que corromperia a bancada em silêncio, e um   │
// │ arquivo de hook quebrado derruba as rotas sem avisar. Dividir foi o   │
// │ jeito de subir tudo inteiro. As 21 rotas estão somadas nas 4 partes.  │
// └───────────────────────────────────────────────────────────────────────┘
//
// ATENÇÃO (erro real em 30/11): este arquivo nasceu com funções declaradas no
// TOPO e as rotas não registraram — 404 em todas. O JSVM do Skip executa o
// callback em outro pool e não enxerga função de topo. Por isso tudo aqui vive
// DENTRO de cada handler. Não "otimizar" isso subindo helper para o topo:
// quebra de novo, e quebra em silêncio.
//
// REGRA QUE VALE NAS QUATRO PARTES (02/12): rota de teste NÃO tem cópia de
// lógica do motor. Cópia diverge, e quando diverge o teste mente. Quando
// precisar testar algo do motor, o motor expõe um MODO e a rota só chama.
//
// Protegida por chave própria (TESTE_KEY), não por login.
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
// Ordem importa: publicações primeiro, depois variantes, depois os lotes.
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

// Testa o casamento de termo contra o RSS, item por item.
// Isola se o problema e o termo (nao aparece) ou o codigo (nao casa).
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

// Apaga UMA noticia pelo id. O motor só gera para notícia NOVA, então para
// provar o laço de nova tentativa a mesma notícia precisa entrar de novo.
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

// Testa o saneador REAL do motor com um texto dado.
//
// ANTES esta rota tinha uma CÓPIA das funções de limpeza e saneamento. Bug
// garantido: eu corrigia o motor, testava aqui, e aqui mostrava a versão
// velha — o teste mentia. Em 02/12 isso quase virou um relato de "corrigido"
// sobre código que não estava corrigido.
//
// AGORA não existe cópia: chama /backend/v1/disparar em modo "sanear", que
// roda as funções do próprio motor e devolve o texto limpo.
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

  let res
  try {
    res = $http.send({
      url: 'https://radar-conteudo-treinari-41232.shrd01.internal.goskip.dev/backend/v1/disparar',
      method: 'POST',
      timeout: 60,
      headers: { 'Content-Type': 'application/json', 'X-Radar-Key': esperada },
      body: JSON.stringify({
        chave: esperada,
        modo: 'sanear',
        texto: String(corpo.texto || ''),
        titulo: String(corpo.titulo || ''),
        resumo: String(corpo.resumo || ''),
      }),
    })
  } catch (err) {
    return e.json(200, {
      ok: false,
      mensagem: 'motor nao respondeu: ' + String(err).substring(0, 140),
    })
  }
  if (res.statusCode !== 200) {
    return e.json(200, { ok: false, mensagem: 'motor respondeu ' + res.statusCode })
  }
  let saida = {}
  try {
    saida = JSON.parse(new TextDecoder().decode(new Uint8Array(res.body)))
  } catch (_) {
    return e.json(200, { ok: false, mensagem: 'resposta do motor nao e JSON' })
  }
  return e.json(200, saida)
})
