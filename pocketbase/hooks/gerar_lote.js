// LOTE DE GERAÇÃO.
//
// Cria o registro do lote e prepara item por item. Nesta etapa o lote:
//   - valida cada variante (aprovada, com tipo, com provedor resolvido)
//   - grava o plano de mídia CONGELADO no item (o que foi decidido na hora)
//   - marca o estado de cada item
//
// O que este hook NÃO faz: chamar provedor de mídia. A chamada ao provedor
// depende do adaptador do nível dele, e cada provedor tem o seu. O lote existe
// para o estado ser retomável — se a chamada falhar no item 7, os 6 anteriores
// continuam registrados (risco "lote grande travar a execução" da spec).
//
// Nada aqui publica. O limite é o Drive (R-34).
routerAdd('POST', '/backend/v1/gerar/lote', (e) => {
  if (!(e.auth && e.auth.id)) return e.unauthorizedError('Precisa estar autenticado.')

  const body = e.requestInfo().body || {}
  const ids = body.variantes || []
  if (!ids.length) return e.badRequestError('Selecione ao menos uma variante.')

  // -----------------------------------------------------------------
  // Helpers INLINE (regra §2 do guia de hooks: nada declarado no topo do
  // arquivo é visível dentro do callback).
  // -----------------------------------------------------------------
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

  // JSONField no JSVM volta como ARRAY DE BYTES (chaves 0,1,2...), nunca como
  // objeto JS. String() devolve o JSON em texto; JSON.parse transforma.
  function comoObjeto(valor) {
    if (valor === null || valor === undefined || valor === '') return null
    try {
      const o = JSON.parse(String(valor))
      return o && typeof o === 'object' ? o : null
    } catch (_) {
      return null
    }
  }

  // Índices carregados uma vez.
  const acoes = $app.findRecordsByFilter('acoes_midia', 'ativo = true', 'ordem', 0, 0)
  const acaoPorChave = {}
  for (let i = 0; i < acoes.length; i++) {
    acaoPorChave[chave(acoes[i].getString('chave'))] = acoes[i]
  }
  const provedores = $app.findRecordsByFilter('provedores', '', '', 0, 0)
  const provPorId = {}
  for (let i = 0; i < provedores.length; i++) provPorId[provedores[i].id] = provedores[i]
  const matriz = $app.findRecordsByFilter('provedor_acao', 'suporta = true', '', 0, 0)
  const capacidade = {}
  for (let i = 0; i < matriz.length; i++) {
    capacidade[matriz[i].getString('acao') + '|' + matriz[i].getString('provedor')] = matriz[i]
  }

  // Cliente do primeiro item (o lote é por cliente).
  let clienteId = ''
  try {
    const primeira = $app.findRecordById('variantes', String(ids[0]))
    const tipoId = primeira.getString('tipo_criativo')
    if (tipoId !== '') {
      const t = $app.findRecordById('tipos_criativo', tipoId)
      clienteId = t.getString('cliente')
    }
  } catch (_) {}

  if (clienteId === '') {
    try {
      const cl = $app.findRecordsByFilter('clientes', "tipo = 'proprio'", '', 1, 0)
      if (cl.length > 0) clienteId = cl[0].id
    } catch (_) {}
  }

  if (clienteId === '') return e.badRequestError('Não consegui identificar o cliente do lote.')

  // -----------------------------------------------------------------
  // Cria o lote.
  // -----------------------------------------------------------------
  const lote = new Record($app.findCollectionByNameOrId('geracoes'))
  lote.set('cliente', clienteId)
  lote.set('responsavel', String((e.auth && e.auth.email) || ''))
  lote.set('status', 'em_andamento')
  lote.set('total', ids.length)
  lote.set('concluidos', 0)
  lote.set('falhas', 0)
  lote.set('itens', [])
  try {
    $app.save(lote)
  } catch (err) {
    return e.badRequestError('Não consegui criar o lote: ' + String(err))
  }

  const itensLote = []
  const resposta = []
  let preparados = 0
  let bloqueados = 0

  for (let v = 0; v < ids.length; v++) {
    const varianteId = String(ids[v])

    let variante
    try {
      variante = $app.findRecordById('variantes', varianteId)
    } catch (_) {
      resposta.push({
        variante: varianteId,
        ok: false,
        estado: 'erro',
        mensagem: 'Variante não encontrada.',
      })
      bloqueados++
      continue
    }

    const gancho = variante.getString('gancho')

    if (variante.getString('status') !== 'aprovado') {
      resposta.push({
        variante: varianteId,
        gancho: gancho,
        ok: false,
        estado: 'bloqueado',
        mensagem: 'Só variante aprovada entra na fila (R-31).',
      })
      bloqueados++
      continue
    }

    // Tipo de criativo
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
          for (let j = 0; j < alvos.length; j++) {
            const c = alvos[j]
            if (nome === c || nome.indexOf(c) === 0 || c.indexOf(nome) === 0) {
              tipo = candidatos[i]
              break
            }
          }
          if (tipo) break
        }
      }
    }
    if (!tipo) {
      resposta.push({
        variante: varianteId,
        gancho: gancho,
        ok: false,
        estado: 'bloqueado',
        mensagem: 'Sem tipo de criativo vinculado.',
      })
      bloqueados++
      continue
    }

    // EXCECAO ARTIGO (saida = "texto"): o produto e o proprio campo texto —
    // nao existe briefing de montagem a jusante, entao a exigencia de
    // instrucoes nao se aplica (v0.0.314).
    const saidaTipo = chave(tipo.getString('saida'))
    const ehArtigoTipo = saidaTipo === 'texto' || chave(tipo.getString('nome')) === 'artigo'

    // Briefing (JSONField volta como array de bytes)
    const briefing = comoObjeto(variante.get('briefing'))
    const temBriefing = !!(briefing && briefing.laminas && briefing.laminas.length > 0)
    if (!temBriefing && !ehArtigoTipo) {
      resposta.push({
        variante: varianteId,
        gancho: gancho,
        ok: false,
        estado: 'sem_instrucoes',
        mensagem: 'As instruções de montagem ainda não foram geradas para esta variante.',
      })
      bloqueados++
      continue
    }

    // Plano de mídia congelado no item.
    const mapa = comoObjeto(tipo.get('midia_por_papel')) || {}
    const excecao = comoObjeto(tipo.get('motor_por_acao')) || {}
    const papeis = String(tipo.getString('papeis') || '')
      .split(/[,\n]/)
      .map(function (p) {
        return p.trim()
      })
      .filter(function (p) {
        return p.length > 0
      })

    const pedidos = []
    const faltando = []
    const clienteDoTipo = tipo.getString('cliente')

    for (let i = 0; i < papeis.length; i++) {
      const papel = papeis[i]
      const k = chave(papel)
      let acaoChave = ''
      const chavesMapa = Object.keys(mapa)
      for (let m = 0; m < chavesMapa.length; m++) {
        if (chave(chavesMapa[m]) === k) {
          acaoChave = String(mapa[chavesMapa[m]] || '')
          break
        }
      }
      if (acaoChave === '') continue

      const acao = acaoPorChave[chave(acaoChave)]
      if (!acao) {
        faltando.push({ papel: papel, acao: acaoChave, motivo: 'Ação inexistente no cadastro.' })
        continue
      }

      let provedorId = ''
      const chavesExc = Object.keys(excecao)
      for (let m = 0; m < chavesExc.length; m++) {
        if (chave(chavesExc[m]) === chave(acao.getString('chave'))) {
          provedorId = String(excecao[chavesExc[m]] || '')
          break
        }
      }

      if (provedorId === '') {
        try {
          const padroes = $app.findRecordsByFilter(
            'provedor_acao_padrao',
            "cliente = '" + clienteDoTipo + "' && acao = '" + acao.id + "' && ativo = true",
            '',
            1,
            0,
          )
          if (padroes.length > 0) provedorId = padroes[0].getString('provedor')
        } catch (_) {}
      }

      if (provedorId === '') {
        faltando.push({
          papel: papel,
          acao: acao.getString('nome'),
          motivo: 'Nenhum provedor padrão para esta ação.',
        })
        continue
      }

      const prov = provPorId[provedorId]
      if (!prov || !prov.getBool('ativo')) {
        faltando.push({ papel: papel, acao: acao.getString('nome'), motivo: 'Provedor inativo.' })
        continue
      }

      const cap = capacidade[acao.id + '|' + provedorId]
      if (!cap) {
        faltando.push({
          papel: papel,
          acao: acao.getString('nome'),
          motivo: 'O provedor não declara suportar esta ação.',
        })
        continue
      }

      pedidos.push({
        papel: papel,
        acao: acao.getString('chave'),
        acao_id: acao.id,
        acao_nome: acao.getString('nome'),
        tipo_saida: acao.getString('tipo_saida'),
        provedor_id: prov.id,
        provedor: prov.getString('nome'),
        nivel: prov.getString('nivel'),
        modelo: cap.getString('modelo_padrao'),
        testado: cap.getString('testado'),
        exige_pessoa_real: cap.getBool('exige_pessoa_real'),
      })
    }

    if (faltando.length > 0) {
      resposta.push({
        variante: varianteId,
        gancho: gancho,
        ok: false,
        estado: 'sem_provedor',
        mensagem:
          'Falta provedor para: ' +
          faltando
            .map(function (f) {
              return f.papel + ' (' + f.acao + ')'
            })
            .join(', '),
      })
      bloqueados++
      continue
    }

    // Item preparado: grava o plano congelado.
    itensLote.push({
      variante: varianteId,
      gancho: gancho,
      tipo: tipo.getString('nome'),
      tipo_id: tipo.id,
      saida: tipo.getString('saida'),
      formato: variante.getString('formato'),
      canal: variante.getString('canal'),
      pedidos: pedidos,
      estado: 'preparado',
    })

    resposta.push({
      variante: varianteId,
      gancho: gancho,
      ok: true,
      estado: 'preparado',
      mensagem:
        pedidos.length +
        ' peça(s) de mídia a gerar. O lote está criado; a geração de cada peça roda no item.',
    })
    preparados++
  }

  // Atualiza o lote com o resultado.
  lote.set('itens', itensLote)
  lote.set('concluidos', 0)
  lote.set('falhas', bloqueados)
  lote.set('status', preparados === 0 ? 'falhou' : bloqueados === 0 ? 'em_andamento' : 'parcial')
  lote.set(
    'observacao',
    preparados +
      ' item(ns) preparado(s), ' +
      bloqueados +
      ' bloqueado(s). Nada publicado: o limite é o Drive.',
  )
  try {
    $app.save(lote)
  } catch (_) {}

  // Vincula a variante ao lote (o campo geracao é a ligação).
  for (let i = 0; i < itensLote.length; i++) {
    try {
      const var_ = $app.findRecordById('variantes', itensLote[i].variante)
      var_.set('geracao', lote.id)
      $app.save(var_)
    } catch (_) {}
  }

  return e.json(200, {
    ok: preparados > 0,
    lote: lote.id,
    preparados: preparados,
    bloqueados: bloqueados,
    itens: resposta,
    mensagem:
      preparados > 0
        ? preparados +
          ' criativo(s) preparado(s). Nada publicado — o limite desta etapa é o Google Drive.'
        : 'Nenhum item estava pronto. Veja o motivo em cada linha.',
  })
})
