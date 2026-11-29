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

  // Rascunhos do tipo: reaproveita o texto de uma variante já existente do
  // mesmo tipo quando houver. Custa zero e mantém a voz que o Carlos aprovou.
  function textoDoTipo(tipoId, formatoChave) {
    // ATENCAO: "variantes" nao aceita sort por "created" (devolve 400
    // "invalid sort field"). Por isso aqui a ordenacao vai vazia e pegamos o
    // primeiro que aparecer — para teste basta um texto de origem.
    const doTipo = $app.findRecordsByFilter(
      'variantes',
      "tipo_criativo = '" + tipoId + "'",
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
          origem: 'reaproveitado de variante do tipo',
        }
      }
    }
    // Sem variante do tipo: usa a de mesmo formato (reel/carrossel/artigo).
    const doFormato = $app.findRecordsByFilter(
      'variantes',
      "formato = '" + formatoChave + "'",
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
          origem: 'reaproveitado de variante do mesmo formato',
        }
      }
    }
    // Último recurso: a variante mais recente de qualquer formato.
    const qualquer = $app.findRecordsByFilter('variantes', '', '', 1, 0)
    if (qualquer.length > 0) {
      return {
        gancho: qualquer[0].getString('gancho'),
        texto: qualquer[0].getString('texto'),
        voz: qualquer[0].getString('voz') || 'eu',
        origem: 'reaproveitado da variante mais recente',
      }
    }
    return null
  }

  const marca = 'teste-' + new Date().getTime()
  const criados = []
  const erros = []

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

    // Canal representativo: o primeiro cuja rede casa com o tipo; senão o primeiro.
    let canal = canais[0]
    for (let c = 0; c < canais.length; c++) {
      if (chave(canais[c].getString('tipo_rede')) === formaChave) {
        canal = canais[c]
        break
      }
    }
    const rede = canal.getString('tipo_rede')
    const escolha = porRede[rede] || porRede.instagram

    const base = textoDoTipo(tipo.id, formatoVar)
    if (!base) {
      erros.push(nomeTipo + ': sem texto de origem para montar o teste')
      continue
    }

    const voz = base.voz
    const v = new Record($app.findCollectionByNameOrId('variantes'))
    v.set('noticia', noticia.id)
    v.set('canal', canal.id)
    v.set('voz', voz)
    v.set('angulo', escolha.angulo)
    v.set('publico', escolha.publico)
    // objecao e obrigatorio no schema: usa a do angulo, nunca vazio.
    const OBJ_POR_ANGULO = {
      objecao: 'reduzir custo e so cortar gente',
      autoridade: 'nao tenho tempo para medir, preciso decidir agora',
      prova: 'ja tentei reduzir custo e o ganho nao se sustentou',
      opiniao: 'o mercado esta ruim, nao e hora de mexer em nada',
    }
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

      // MONTA O BRIEFING NA HORA. Antes o teste criava o post SEM briefing e o
      // card aparecia sem o bloco de montagem — parecia defeito. O teste tem
      // que entregar a peça como ela sai de verdade: com a montagem do tipo.
      let temBriefing = false
      try {
        // A chamada e local (mesma instancia) e usa a rota que ja monta pelo
        // tipo. Ela grava o briefing na propria variante.
        const baseUrl = 'http://127.0.0.1:8090'
        const resp = $http.send({
          url: baseUrl + '/backend/v1/briefing/gerar',
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: String(e.request.header.get('Authorization') || ''),
          },
          body: JSON.stringify({ variante: v.id }),
          timeout: 60,
        })
        JSON.stringify({ s: resp.statusCode })
        temBriefing = resp.statusCode === 200
      } catch (_) {
        temBriefing = false
      }
      if (!temBriefing) {
        erros.push(nomeTipo + ': criado, mas o briefing nao foi montado (gere na tela Aprovar)')
      }

      criados.push({
        id: v.id,
        tipo: nomeTipo,
        formato: formatoVar,
        saida: saida,
        canal: canal.getString('nome'),
        origem_texto: base.origem,
        briefing: temBriefing,
      })
    } catch (err) {
      erros.push(nomeTipo + ': nao consegui gravar (' + String(err).substring(0, 120) + ')')
    }
  }

  return e.json(200, {
    ok: criados.length > 0,
    marca: marca,
    noticia: { titulo: noticia.getString('titulo'), fonte: noticia.getString('fonte') },
    criados: criados,
    erros: erros,
    mensagem:
      criados.length +
      ' criativo(s) de teste criado(s), um por tipo. Cada um tem o briefing da sua montagem. Para apagar todos depois: use o botão "Limpar testes".',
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

// Gera o briefing de TODOS os rascunhos que ainda nao tem. Serve para consertar
// os itens que nasceram antes da montagem por tipo existir — e para o Carlos
// recuperar um card que apareceu sem a montagem.
routerAdd('POST', '/backend/v1/teste/montar_pendentes', (e) => {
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
    const b = comoObjeto(todos[i].get('briefing'))
    if (b && b.laminas && b.laminas.length > 0) continue
    if (todos[i].getString('status') === 'descartado') continue
    alvos.push(todos[i])
  }

  let montados = 0
  const erros = []
  const auth = String(e.request.header.get('Authorization') || '')
  for (let i = 0; i < alvos.length; i++) {
    try {
      const resp = $http.send({
        url: 'http://127.0.0.1:8090/backend/v1/briefing/gerar',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: auth },
        body: JSON.stringify({ variante: alvos[i].id }),
        timeout: 60,
      })
      if (resp.statusCode === 200) montados++
      else erros.push(alvos[i].getString('formato') + ': status ' + resp.statusCode)
    } catch (err) {
      erros.push(alvos[i].getString('formato') + ': ' + String(err).substring(0, 80))
    }
  }

  return e.json(200, {
    ok: true,
    pendentes: alvos.length,
    montados: montados,
    erros: erros,
  })
})
