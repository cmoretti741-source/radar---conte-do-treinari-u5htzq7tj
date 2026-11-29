// Selecao do post do dia: entre os candidatos aprovados/rascunho do mesmo
// canal e formato, escolhe UM. Decisao do Carlos em 29/11: "nota de IA escolhe
// o melhor".
//
// Mas nota sozinha tem um defeito que os dados dele mostraram na hora: 7 dos 9
// carrosseis eram sobre o MESMO assunto (Trabuco/dolar/juros). A nota escolheria
// bem um deles, e na semana seguinte escolheria outro igual — o perfil viraria
// monotematico. Por isso a escolha tem duas etapas:
//
//   1. DIVERSIDADE (trava dura): assunto que ja saiu nos ultimos N dias nao
//      concorre. "Assunto" e o termo que trouxe a noticia.
//   2. NOTA (desempate): entre assuntos diferentes, ganha a maior nota.
//
// A nota e EXPLICAVEL: cada criterio devolve pontos e um motivo em texto. O
// Carlos tem que poder auditar por que o sistema escolheu aquele post.
routerAdd('POST', '/backend/v1/selecao/escolher', (e) => {
  if (!(e.auth && e.auth.id)) return e.unauthorizedError('Precisa estar autenticado.')

  const body = e.requestInfo().body || {}
  const canalId = String(body.canal || '')
  let formato = String(body.formato || '')
  const diasSemRepetir = typeof body.dias_sem_repetir === 'number' ? body.dias_sem_repetir : 7
  const simular = body.simular === true

  if (!canalId) return e.badRequestError('Informe o canal.')

  // Formato e do CANAL, nao uma escolha solta. O mesmo sistema gera carrossel
  // para Instagram e artigo para LinkedIn; perguntar "qual formato" e deixar
  // a resposta errada criar candidato que nunca vai sair. Se o chamador nao
  // disser, o formato vem do primeiro dia ativo do calendario para aquele canal.
  let redeCanal = ''
  try {
    const c = $app.findRecordById('canais', canalId)
    redeCanal = c.getString('tipo_rede')
  } catch (_) {
    redeCanal = ''
  }
  if (!formato) {
    formato = redeCanal === 'linkedin' ? 'artigo' : 'carrossel'
  }

  function limpar(s) {
    return String(s || '')
      .replace(/\s+/g, ' ')
      .trim()
  }

  // ---------- candidatos ----------
  const filtro =
    "canal = '" +
    canalId +
    "' && formato = '" +
    formato +
    "' && (status = 'aprovado' || status = 'rascunho')"
  let candidatos = []
  try {
    candidatos = $app.findRecordsByFilter('variantes', filtro, '', 0, 0)
  } catch (err) {
    return e.badRequestError('Nao consegui ler os candidatos: ' + String(err))
  }
  if (candidatos.length === 0) {
    return e.json(200, { ok: true, escolhida: null, motivo: 'sem_candidato', avaliadas: [] })
  }

  // ---------- assuntos ja usados recentemente ----------
  const desde = new Date()
  desde.setDate(desde.getDate() - diasSemRepetir)
  const assuntosRecentes = {}
  try {
    const publicadas = $app.findRecordsByFilter(
      'variantes',
      "canal = '" + canalId + "' && status = 'publicado'",
      '-aprovado_em',
      50,
      0,
    )
    for (let i = 0; i < publicadas.length; i++) {
      const v = publicadas[i]
      let not = null
      try {
        not = $app.findRecordById('noticias', v.getString('noticia'))
      } catch (_) {
        not = null
      }
      if (!not) continue
      const quando = new Date(v.getString('aprovado_em') || '')
      if (!isNaN(quando.getTime()) && quando < desde) continue
      assuntosRecentes[not.getString('termo')] = true
    }
  } catch (_) {}

  // ---------- avaliacao de cada candidato ----------
  const avaliadas = []

  for (let i = 0; i < candidatos.length; i++) {
    const v = candidatos[i]
    const gancho = limpar(v.getString('gancho'))
    const texto = limpar(v.getString('texto'))
    const aug = []

    let not = null
    try {
      not = $app.findRecordById('noticias', v.getString('noticia'))
    } catch (_) {
      not = null
    }
    const termo = not ? not.getString('termo') : ''
    const tituloNot = not ? limpar(not.getString('titulo')) : ''
    const resumoNot = not ? limpar(not.getString('resumo')) : ''
    const dataNot = not ? new Date(String(not.getString('data_publicacao'))) : null

    // --- 1. Forca do gancho (0 a 30) ---
    let pGancho = 0
    const tamanhoGancho = gancho.length
    if (tamanhoGancho >= 50 && tamanhoGancho <= 110) {
      pGancho += 12
      aug.push('gancho no tamanho ideal para parar o dedo (50-110 caracteres)')
    } else if (tamanhoGancho > 110) {
      pGancho += 4
      aug.push('gancho longo: ' + tamanhoGancho + ' caracteres')
    } else {
      pGancho += 6
      aug.push('gancho curto: ' + tamanhoGancho + ' caracteres')
    }

    // Contraste, pergunta ou numero no gancho prendem mais.
    const temContraste = /(n[aã]o|mas|por[eé]m|ainda|apesar|em vez)/i.test(gancho)
    const temPergunta = /\?/.test(gancho)
    const temNumero = /\d/.test(gancho)
    if (temContraste) {
      pGancho += 8
      aug.push('gancho com contraste (o oposto do que se espera)')
    }
    if (temPergunta) {
      pGancho += 4
      aug.push('gancho em forma de pergunta')
    }
    if (temNumero) {
      pGancho += 6
      aug.push('gancho com numero concreto')
    }

    // Gancho generico que serviria a qualquer consultor perde ponto.
    const generico = /(5 dicas|como reduzir|saiba mais|descubra|o que voc[eê] precisa)/i.test(
      gancho,
    )
    if (generico) {
      pGancho -= 15
      aug.push('PENALIDADE: gancho generico, serviria a qualquer consultor')
    }

    // --- 2. Frescor da noticia (0 a 20) ---
    let pFrescor = 0
    if (dataNot && !isNaN(dataNot.getTime())) {
      const horas = (new Date().getTime() - dataNot.getTime()) / 3600000
      if (horas <= 24) {
        pFrescor = 20
        aug.push('noticia de hoje')
      } else if (horas <= 48) {
        pFrescor = 14
        aug.push('noticia de ontem')
      } else if (horas <= 96) {
        pFrescor = 7
        aug.push('noticia de 2 a 4 dias')
      } else {
        pFrescor = 2
        aug.push('noticia com mais de 4 dias: perde atualidade')
      }
    }

    // --- 3. Diversidade de assunto (trava dura) ---
    const repete = !!assuntosRecentes[termo]

    // --- 4. Risco de numero inventado (0 a -20) ---
    let pRisco = 0
    const numeros = (texto.match(/\d+([.,]\d+)?%?/g) || []).filter(function (n) {
      return n.length > 1
    })
    const fonte = (tituloNot + ' ' + resumoNot).replace(/\s/g, '')
    let naoConferidos = 0
    for (let n = 0; n < numeros.length && n < 12; n++) {
      const limpo = String(numeros[n]).replace(/[.,]/g, '')
      if (limpo && fonte.indexOf(limpo) < 0) naoConferidos++
    }
    if (naoConferidos > 0) {
      pRisco = -Math.min(20, naoConferidos * 4)
      aug.push(
        'PENALIDADE: ' +
          naoConferidos +
          ' numero(s) no texto que nao aparecem na noticia de origem',
      )
    } else if (numeros.length > 0) {
      pRisco = 4
      aug.push('todos os numeros conferem com a noticia')
    }

    // --- 5. Adequacao ao formato (0 a 10) ---
    let pFormato = 0
    if (formato === 'carrossel') {
      if (texto.length >= 800 && texto.length <= 2400) {
        pFormato = 10
        aug.push('texto com tamanho certo para carrossel')
      } else if (texto.length > 2400) {
        pFormato = 3
        aug.push('texto longo demais para carrossel: ' + texto.length + ' caracteres')
      } else {
        pFormato = 5
      }
    } else {
      pFormato = 6
    }

    // --- 6. CTA presente (0 a 8) ---
    let pCta = 0
    if (/(whatsapp|wa\.me|direct|fale com|converse|diagn[oó]stico)/i.test(texto)) {
      pCta = 8
      aug.push('tem chamada para acao clara')
    } else {
      aug.push('PENALIDADE: sem chamada para acao')
    }

    let total = pGancho + pFrescor + pRisco + pFormato + pCta
    if (total < 0) total = 0

    avaliadas.push({
      variante: v.id,
      gancho: gancho.substring(0, 120),
      noticia: tituloNot.substring(0, 90),
      termo: termo,
      repete_assunto: repete,
      nota: total,
      pontos: { gancho: pGancho, frescor: pFrescor, risco: pRisco, formato: pFormato, cta: pCta },
      motivos: aug,
    })
  }

  // ---------- decisao ----------
  // 1. tira quem repete assunto ja publicado na janela
  const elegiveis = avaliadas.filter(function (a) {
    return !a.repete_assunto
  })
  const pool = elegiveis.length > 0 ? elegiveis : avaliadas
  const motivoPool =
    elegiveis.length > 0
      ? 'entre assuntos diferentes dos ja publicados nos ultimos ' + diasSemRepetir + ' dias'
      : 'ATENCAO: todos repetem assunto recente — escolhi o de maior nota, mas vale diversificar os termos'

  // Empate tem que desempatar por algo com significado, nunca por ordem de
  // leitura do banco. Duas variantes empataram em 62 no teste de 29/11 e a
  // escolha caiu na que veio primeiro — sorte, nao criterio. Agora:
  //   1. nota
  //   2. contrastes diferentes (menos repeticao de formula)
  //   3. noticia mais nova
  //   4. id, so para a escolha ser deterministica
  pool.sort(function (a, b) {
    if (b.nota !== a.nota) return b.nota - a.nota
    const contrasteA = a.motivos.join(' ').match(/contraste/) ? 1 : 0
    const contrasteB = b.motivos.join(' ').match(/contraste/) ? 1 : 0
    if (contrasteB !== contrasteA) return contrasteB - contrasteA
    const frescorA = a.pontos.frescor || 0
    const frescorB = b.pontos.frescor || 0
    if (frescorB !== frescorA) return frescorB - frescorA
    return String(a.variante).localeCompare(String(b.variante))
  })
  const escolhida = pool.length > 0 ? pool[0] : null

  // ---------- aplica (ou so simula) ----------
  if (escolhida && !simular) {
    try {
      const rec = $app.findRecordById('variantes', escolhida.variante)
      rec.set('status', 'aprovado')
      rec.set('aprovado_em', new Date().toISOString())
      $app.save(rec)
    } catch (err) {
      return e.badRequestError('Nao consegui marcar a escolhida: ' + String(err))
    }
  }

  return e.json(200, {
    ok: true,
    simulado: simular,
    escolhida: escolhida,
    motivo: motivoPool,
    total_avaliadas: avaliadas.length,
    repetindo_assunto: elegiveis.length === 0 && avaliadas.length > 0,
    avaliadas: avaliadas.sort(function (a, b) {
      return b.nota - a.nota
    }),
  })
})

// Consulta seca: so as notas, sem marcar nada. Serve para o Carlos auditar.
routerAdd('GET', '/backend/v1/selecao/notas', (e) => {
  if (!(e.auth && e.auth.id)) return e.unauthorizedError('Precisa estar autenticado.')
  const canalId = String(e.request.url.query().get('canal') || '')
  const formato = String(e.request.url.query().get('formato') || 'carrossel')
  if (!canalId) return e.badRequestError('Informe o canal.')

  const filtro =
    "canal = '" +
    canalId +
    "' && formato = '" +
    formato +
    "' && (status = 'aprovado' || status = 'rascunho')"
  let candidatos = []
  try {
    candidatos = $app.findRecordsByFilter('variantes', filtro, '', 0, 0)
  } catch (_) {
    candidatos = []
  }

  const resumo = []
  for (let i = 0; i < candidatos.length; i++) {
    const v = candidatos[i]
    const gancho = String(v.getString('gancho') || '')
      .replace(/\s+/g, ' ')
      .trim()
    const texto = String(v.getString('texto') || '')
    let not = null
    try {
      not = $app.findRecordById('noticias', v.getString('noticia'))
    } catch (_) {
      not = null
    }
    const dataNot = not ? new Date(String(not.getString('data_publicacao'))) : null
    const horas =
      dataNot && !isNaN(dataNot.getTime())
        ? (new Date().getTime() - dataNot.getTime()) / 3600000
        : 999
    resumo.push({
      id: v.id,
      gancho: gancho.substring(0, 90),
      termo: not ? not.getString('termo') : '',
      horas_desde_noticia: Math.round(horas),
      tamanho_texto: texto.length,
      tem_numero_no_gancho: /\d/.test(gancho),
      tem_contraste: /(n[aã]o|mas|ainda|apesar|em vez)/i.test(gancho),
    })
  }
  resumo.sort(function (a, b) {
    return a.horas_desde_noticia - b.horas_desde_noticia
  })
  return e.json(200, { ok: true, candidatos: resumo })
})
