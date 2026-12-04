// PLANO DE MÍDIA de um conjunto de variantes.
//
// Responde, antes de qualquer geração: o que vai ser gerado, por qual
// provedor, e o que está faltando. É o passo que evita descobrir o problema
// no arquivo pronto (R-33 da spec).
//
// Cascata de resolução (spec §5):
//   1) motor_por_acao do tipo de criativo
//   2) provedor_acao_padrao da ação, no cliente
//   3) filtro: provedor ativo + suporta=true + testado='ok'
//   4) nada -> "sem provedor", dizendo qual papel e qual ação faltam
//
// Nenhum nome de provedor aparece aqui: só id, nome vindo do cadastro e ação.
routerAdd('POST', '/backend/v1/midia/plano', (e) => {
  if (!(e.auth && e.auth.id)) return e.unauthorizedError('Precisa estar autenticado.')

  const body = e.requestInfo().body || {}
  const ids = body.variantes || []
  if (!ids.length) return e.badRequestError('Selecione ao menos uma variante.')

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

  // JSONField no JSVM volta como ARRAY DE BYTES, nao como objeto JS:
  // rec.get('midia_por_papel') tem chaves 0,1,2... e nunca .capa.
  // String(valor) devolve o JSON em texto; JSON.parse transforma em objeto.
  function comoObjeto(valor) {
    if (valor === null || valor === undefined || valor === '') return null
    try {
      const o = JSON.parse(String(valor))
      return o && typeof o === 'object' ? o : null
    } catch (_) {
      return null
    }
  }

  // ---------------------------------------------------------------
  // Índices: ações por chave, provedores por id, matriz por par.
  // Carregados uma vez, não por variante.
  // ---------------------------------------------------------------
  const acoesTodas = $app.findRecordsByFilter('acoes_midia', 'ativo = true', 'ordem', 0, 0)
  const acaoPorChave = {}
  const acaoPorId = {}
  for (let i = 0; i < acoesTodas.length; i++) {
    const a = acoesTodas[i]
    acaoPorChave[chave(a.getString('chave'))] = a
    acaoPorId[a.id] = a
  }

  const provedores = $app.findRecordsByFilter('provedores', 'ativo = true', '', 0, 0)
  const provPorId = {}
  for (let i = 0; i < provedores.length; i++) provPorId[provedores[i].id] = provedores[i]

  // Matriz: só o que suporta.
  const matriz = $app.findRecordsByFilter('provedor_acao', 'suporta = true', '', 0, 0)
  const capacidade = {} // "acaoId|provedorId" -> registro
  const porAcao = {} // acaoId -> [registro]
  for (let i = 0; i < matriz.length; i++) {
    const m = matriz[i]
    const aId = m.getString('acao')
    const pId = m.getString('provedor')
    if (!provPorId[pId]) continue // provedor inativo
    capacidade[aId + '|' + pId] = m
    if (!porAcao[aId]) porAcao[aId] = []
    porAcao[aId].push(m)
  }

  const saida = []
  const resumo = {} // acaoId -> { pecas, provedores: {id: nome} }

  for (let v = 0; v < ids.length; v++) {
    const varianteId = String(ids[v])
    let variante
    try {
      variante = $app.findRecordById('variantes', varianteId)
    } catch (_) {
      saida.push({ variante: varianteId, erro: 'Variante não encontrada.' })
      continue
    }

    const status = variante.getString('status')
    if (status !== 'aprovado') {
      saida.push({
        variante: varianteId,
        gancho: variante.getString('gancho'),
        status: 'nao_aprovada',
        erro: 'Só variante aprovada entra na fila de geração (R-31).',
      })
      continue
    }

    // Já gravada no Drive: avisa, não bloqueia de vez (R-32 exige confirmação
    // explícita na tela, então aqui só sinalizamos).
    const jaNoDrive = String(variante.getString('drive_pasta') || '') !== ''

    // Tipo de criativo: vínculo direto; sem ele, pelo formato.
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
      saida.push({
        variante: varianteId,
        gancho: variante.getString('gancho'),
        status: 'sem_tipo',
        erro: 'Sem tipo de criativo vinculado e nenhum tipo ativo casa com o formato.',
      })
      continue
    }

    // Briefing montado? JSONField volta como array de bytes.
    // EXCECAO ARTIGO (saida = "texto"): o produto e o proprio campo texto —
    // nao existe briefing de montagem a jusante. Um artigo aprovado sem
    // briefing NAO bloqueia e NAO aparece como "sem instrucoes".
    const saidaTipo = chave(tipo.getString('saida'))
    const ehArtigo = saidaTipo === 'texto' || chave(tipo.getString('nome')) === 'artigo'
    const briefing = comoObjeto(variante.get('briefing'))
    const temBriefing = (briefing && briefing.laminas && briefing.laminas.length > 0) || ehArtigo

    // -------------------------------------------------------------
    // Quais papéis pedem mídia, e de qual ação.
    // Lê midia_por_papel do tipo. Papel vazio = tipográfico: NÃO é
    // pendência, e é isso que impede 4 imagens inúteis por carrossel.
    // -------------------------------------------------------------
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

    const pedidos = [] // {papel, acaoId, acaoNome, provedor, motivo}
    const faltando = []

    for (let i = 0; i < papeis.length; i++) {
      const papel = papeis[i]
      const k = chave(papel)
      let acaoChave = ''
      // Procura o papel no mapa por chave normalizada.
      const chavesMapa = Object.keys(mapa)
      for (let m = 0; m < chavesMapa.length; m++) {
        if (chave(chavesMapa[m]) === k) {
          acaoChave = String(mapa[chavesMapa[m]] || '')
          break
        }
      }
      if (acaoChave === '') continue // tipográfico

      const acao = acaoPorChave[chave(acaoChave)]
      if (!acao) {
        faltando.push({
          papel: papel,
          acao: acaoChave,
          motivo: 'A ação "' + acaoChave + '" não existe no cadastro de ações.',
        })
        continue
      }

      // Degrau 1: exceção do tipo.
      let provedorId = ''
      const chavesExc = Object.keys(excecao)
      for (let m = 0; m < chavesExc.length; m++) {
        if (chave(chavesExc[m]) === chave(acao.getString('chave'))) {
          provedorId = String(excecao[chavesExc[m]] || '')
          break
        }
      }

      // Degrau 2: padrão do cliente para a ação.
      if (provedorId === '') {
        try {
          const clienteId = tipo.getString('cliente')
          const padroes = $app.findRecordsByFilter(
            'provedor_acao_padrao',
            "cliente = '" + clienteId + "' && acao = '" + acao.id + "' && ativo = true",
            '',
            1,
            0,
          )
          if (padroes.length > 0) provedorId = padroes[0].getString('provedor')
        } catch (_) {}
      }

      if (provedorId === '') {
        // Tem alguém capaz? Se tem, falta escolher. Se não tem, falta o provedor.
        const capazes = porAcao[acao.id] || []
        faltando.push({
          papel: papel,
          acao: acao.getString('nome'),
          acao_id: acao.id,
          motivo:
            capazes.length === 0
              ? 'Nenhum provedor cadastrado executa "' + acao.getString('nome') + '".'
              : 'Nenhum provedor padrão para "' +
                acao.getString('nome') +
                '". Cadastre o padrão em Configuração.',
          candidatos: capazes.map(function (m) {
            return provPorId[m.getString('provedor')]
              ? provPorId[m.getString('provedor')].getString('nome')
              : '?'
          }),
        })
        continue
      }

      const prov = provPorId[provedorId]
      if (!prov) {
        faltando.push({
          papel: papel,
          acao: acao.getString('nome'),
          motivo: 'O provedor configurado para esta ação está inativo.',
        })
        continue
      }

      // Degrau 3: filtro. Tem que suportar. E, se a regra existir, testado.
      const cap = capacidade[acao.id + '|' + provedorId]
      if (!cap) {
        faltando.push({
          papel: papel,
          acao: acao.getString('nome'),
          motivo: 'O provedor "' + prov.getString('nome') + '" não declara suportar esta ação.',
        })
        continue
      }

      const testado = cap.getString('testado')
      const temChave = String(prov.getString('chave_ref') || '') !== ''

      pedidos.push({
        papel: papel,
        acao: acao.getString('chave'),
        acao_nome: acao.getString('nome'),
        tipo_saida: acao.getString('tipo_saida'),
        provedor: prov.getString('nome'),
        provedor_id: prov.id,
        modelo: cap.getString('modelo_padrao'),
        nivel: prov.getString('nivel'),
        testado: testado,
        tem_chave: temChave,
        exige_pessoa_real: cap.getBool('exige_pessoa_real'),
      })

      const k2 = acao.id
      if (!resumo[k2]) {
        resumo[k2] = {
          acao: acao.getString('nome'),
          acao_chave: acao.getString('chave'),
          pecas: 0,
          provedor: prov.getString('nome'),
        }
      }
      resumo[k2].pecas++
    }

    // Estado do item: o mais grave primeiro.
    let estado = 'pendente'
    const avisos = []
    let erro = ''

    if (faltando.length > 0) {
      estado = 'sem_provedor'
      erro =
        'Faltam ' +
        faltando.length +
        ' definição(ões) de provedor: ' +
        faltando
          .map(function (f) {
            return f.papel + ' (' + f.acao + ')'
          })
          .join(', ') +
        '.'
    } else if (!temBriefing) {
      estado = 'sem_instrucoes'
      erro = 'As instruções de montagem ainda não foram geradas para esta variante.'
    } else {
      // Chave e teste viram aviso, não bloqueio: a tela mostra antes de gerar.
      for (let i = 0; i < pedidos.length; i++) {
        const p = pedidos[i]
        if (!p.tem_chave) {
          avisos.push('O provedor "' + p.provedor + '" está sem chave configurada.')
        }
        if (p.testado !== 'ok') {
          avisos.push(
            'A combinação "' +
              p.provedor +
              ' + ' +
              p.acao_nome +
              '" ainda não foi testada com sucesso.',
          )
        }
      }
      estado = 'pronto_para_gerar'
    }

    saida.push({
      variante: varianteId,
      gancho: variante.getString('gancho'),
      formato: variante.getString('formato'),
      tipo: tipo.getString('nome'),
      tipo_id: tipo.id,
      saida: tipo.getString('saida'),
      tem_briefing: temBriefing,
      ja_no_drive: jaNoDrive,
      drive_pasta: variante.getString('drive_pasta'),
      estado: estado,
      erro: erro,
      pedidos: pedidos,
      faltando: faltando,
      avisos: avisos,
    })
  }

  // Resumo do lote inteiro, para a tela mostrar a conta antes de gerar.
  const resumoLista = Object.keys(resumo).map(function (k) {
    return resumo[k]
  })

  return e.json(200, {
    ok: true,
    total: ids.length,
    itens: saida,
    resumo: resumoLista,
    bloqueados: saida.filter(function (i) {
      return i.estado === 'sem_provedor' || i.estado === 'sem_instrucoes' || i.erro
    }).length,
    prontos: saida.filter(function (i) {
      return i.estado === 'pronto_para_gerar'
    }).length,
  })
})
