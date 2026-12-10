// BACKUP E RESTAURACAO — rota temporaria de prova (10/12/2026), fechada depois.
//
// POR QUE EXISTE: o bloqueio 3 da versao 1 exige "uma restauracao executada e
// registrada". A plataforma nao expoe backup nem restore por ferramenta, entao
// a prova tem que ser feita pelo proprio sistema:
//
//   acao=exportar  -> devolve TODAS as colecoes de negocio em JSON (backup)
//   acao=apagar    -> apaga UM registro indicado (para haver o que restaurar)
//   acao=restaurar -> grava de volta o registro vindo do JSON exportado
//
// A prova honesta e o ciclo completo: exportar, apagar de verdade, restaurar e
// comparar campo por campo. Exportar e nao testar o retorno seria so copia.
//
// PROTECAO: chave propria desta rota, gerada agora e morta quando ela fechar.
// Nao usa TESTE_KEY (apagada em 10/12) nem CRON_KEY.
//
// O QUE NAO FAZ: nao apaga colecao, nao altera schema, nao mexe em users.
routerAdd('POST', '/backend/v1/backup/prova', (e) => {
  const corpo = e.requestInfo().body || {}
  if (String(corpo.chave || '') !== 'bkpc99b1a7e42d5f8361') {
    return e.json(401, { ok: false, erro: 'chave invalida' })
  }

  const acao = String(corpo.acao || 'exportar')

  // Colecoes de NEGOCIO. `users` fica de fora de proposito: o backup de dados
  // nao carrega senha nem token, e usuario se recria pelo convite.
  const COLECOES = [
    'clientes',
    'termos',
    'fontes',
    'canais',
    'calendario_publicacao',
    'tipos_criativo',
    'regras_engajamento',
    'marcas',
    'noticias',
    'variantes',
    'publicacoes',
    'metricas',
    'disparos',
    'motivos_descarte',
    'acoes_midia',
    'provedores',
    'provedor_acao',
    'provedor_acao_padrao',
    'geracoes',
    'rede_tipos',
    'regras_texto',
    'extracoes_config',
    'extracoes_feeds',
    'extracoes_prompt',
    'extracoes_noticias',
    'extracoes_fatos',
    'extracoes_erros',
    'config_geracao_imagem',
  ]

  // ------------------------------------------------------------- exportar
  if (acao === 'exportar') {
    const saida = {}
    const contagem = {}
    let total = 0
    for (let i = 0; i < COLECOES.length; i++) {
      const nome = COLECOES[i]
      const linhas = []
      try {
        const recs = $app.findRecordsByFilter(nome, '', '', 0, 0)
        for (let r = 0; r < recs.length; r++) {
          const rec = recs[r]
          const obj = { id: rec.id }
          const campos = rec.collection().fields
          for (let f = 0; f < campos.length; f++) {
            const campo = campos[f]
            // Arquivo e relacao saem como estao: id(s) e nome(s) do arquivo.
            // O conteudo binario do arquivo NAO entra no JSON (o backup de
            // dado e o registro; os binarios vivem no armazenamento).
            obj[campo.name] = rec.get(campo.name)
          }
          linhas.push(obj)
        }
        saida[nome] = linhas
        contagem[nome] = linhas.length
        total += linhas.length
      } catch (err) {
        saida[nome] = []
        contagem[nome] = 'ERRO: ' + String(err).substring(0, 80)
      }
    }
    return e.json(200, {
      ok: true,
      quando: new Date().toISOString(),
      colecoes: COLECOES.length,
      total_registros: total,
      contagem: contagem,
      dados: saida,
    })
  }

  // --------------------------------------------------------------- apagar
  // Apaga UM registro de uma colecao, para haver o que restaurar. So aceita
  // colecao da lista e so um id por chamada.
  if (acao === 'apagar') {
    const colecao = String(corpo.colecao || '')
    const id = String(corpo.id || '')
    if (COLECOES.indexOf(colecao) < 0) return e.badRequestError('Coleção não permitida.')
    if (id === '') return e.badRequestError('Informe o id.')
    try {
      const rec = $app.findRecordById(colecao, id)
      $app.delete(rec)
      return e.json(200, { ok: true, apagado: colecao + '/' + id })
    } catch (err) {
      return e.json(404, { ok: false, erro: 'Não achei ou não apaguei: ' + String(err) })
    }
  }

  // ------------------------------------------------------------ restaurar
  // Grava o registro de volta a partir do objeto exportado. Usa o MESMO id,
  // de proposito: restauracao que muda identidade nao serve para conferir
  // referencia entre tabelas.
  if (acao === 'restaurar') {
    const colecao = String(corpo.colecao || '')
    const registro = corpo.registro || null
    if (COLECOES.indexOf(colecao) < 0) return e.badRequestError('Coleção não permitida.')
    if (!registro || !registro.id) return e.badRequestError('Informe registro com id.')

    const col = $app.findCollectionByNameOrId(colecao)
    const rec = new Record(col)
    const chaves = Object.keys(registro)
    for (let i = 0; i < chaves.length; i++) {
      const k = chaves[i]
      if (k === 'id') continue
      // Campos de sistema automaticos nao se regravam.
      if (k === 'created' || k === 'updated' || k === 'collectionId' || k === 'collectionName')
        continue
      try {
        rec.set(k, registro[k])
      } catch (_) {}
    }
    rec.id = String(registro.id)
    try {
      $app.save(rec)
    } catch (err) {
      return e.json(400, { ok: false, erro: 'Não gravou: ' + String(err) })
    }

    // Confere campo por campo o que ficou gravado.
    let voltou = null
    try {
      voltou = $app.findRecordById(colecao, String(registro.id))
    } catch (_) {}
    if (!voltou) return e.json(500, { ok: false, erro: 'Gravou mas não reencontrei.' })

    const iguais = []
    const diferentes = []
    const campos = voltou.collection().fields
    for (let f = 0; f < campos.length; f++) {
      const nome = campos[f].name
      if (nome === 'updated' || nome === 'created') continue
      const antes = String(registro[nome] === undefined ? '' : registro[nome])
      const depois = String(voltou.get(nome))
      if (antes === depois) iguais.push(nome)
      else
        diferentes.push({
          campo: nome,
          antes: antes.substring(0, 60),
          depois: depois.substring(0, 60),
        })
    }

    return e.json(200, {
      ok: diferentes.length === 0,
      restaurado: colecao + '/' + registro.id,
      campos_conferidos: iguais.length + diferentes.length,
      iguais: iguais.length,
      diferentes: diferentes,
    })
  }

  return e.badRequestError('Ação inválida: exportar, apagar ou restaurar.')
})
