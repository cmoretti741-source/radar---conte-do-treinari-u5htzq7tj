// ROTA TEMPORÁRIA DE LEITURA — fechar depois.
routerAdd('POST', '/backend/v1/ler/once', (e) => {
  const esperado = $secrets.get('LEITURA_ONCE') || ''
  const body = e.requestInfo().body || {}
  if (esperado === '' || String(body.k || '') !== esperado) return e.forbiddenError('Fechada.')

  function obj(v) {
    if (v === null || v === undefined || v === '') return null
    try {
      const o = JSON.parse(String(v))
      return o && typeof o === 'object' ? o : null
    } catch (_) {
      return null
    }
  }

  // Modo lista: todas as aprovadas, com quantas peças pedem mídia.
  if (body.listar) {
    const todas = $app.findRecordsByFilter('variantes', "status = 'aprovado'", '', 300, 0)
    const saida = []
    for (let i = 0; i < todas.length; i++) {
      const r = todas[i]
      const b = obj(r.get('briefing')) || {}
      const ls = b.laminas || []
      let m = 0
      for (let j = 0; j < ls.length; j++) {
        const im = ls[j].imagem
        if (im && String(im).indexOf('tipografico') < 0 && String(im).length > 20) m++
      }
      let tipoNome = ''
      try {
        tipoNome = $app
          .findRecordById('tipos_criativo', r.getString('tipo_criativo'))
          .getString('nome')
      } catch (_) {}
      saida.push({
        id: r.id,
        gancho: String(r.getString('gancho')).substring(0, 60),
        formato: r.getString('formato'),
        tipo: tipoNome,
        laminas: ls.length,
        com_midia: m,
        tem_briefing: ls.length > 0,
      })
    }
    return e.json(200, { ok: true, total: saida.length, variantes: saida })
  }

  const alvo = String(body.variante || '')
  let v = null
  if (alvo !== '') {
    try {
      v = $app.findRecordById('variantes', alvo)
    } catch (_) {
      v = null
    }
  }
  if (!v) {
    const lista = $app.findRecordsByFilter('variantes', "status = 'aprovado'", '-aprovado_em', 1, 0)
    if (lista.length > 0) v = lista[0]
  }
  if (!v) return e.json(200, { ok: false, mensagem: 'Nenhuma variante aprovada.' })

  const br = obj(v.get('briefing')) || {}
  const laminas = br.laminas || []

  // Só as peças que pedem mídia.
  const comMidia = []
  for (let i = 0; i < laminas.length; i++) {
    const l = laminas[i]
    if (l.imagem && String(l.imagem).indexOf('tipografico') < 0 && String(l.imagem).length > 20) {
      comMidia.push({ n: l.n, papel: l.papel, texto: l.texto, imagem: l.imagem })
    }
  }

  let canal = ''
  let tipo = ''
  let noticia = ''
  try {
    canal = $app.findRecordById('canais', v.getString('canal')).getString('nome')
  } catch (_) {}
  try {
    const t = $app.findRecordById('tipos_criativo', v.getString('tipo_criativo'))
    tipo = t.getString('nome')
  } catch (_) {}
  try {
    noticia = $app.findRecordById('noticias', v.getString('noticia')).getString('titulo')
  } catch (_) {}

  // Conferencia da regra: a skill do tipo ainda cita numero de telefone?
  let skillTemNumero = null
  try {
    const t = $app.findRecordById('tipos_criativo', v.getString('tipo_criativo'))
    const sk = String(t.getString('skill') || '')
    skillTemNumero = {
      tipo: t.getString('nome'),
      tem_wame: sk.indexOf('wa.me') >= 0,
      tem_5511: sk.indexOf('5511939037460') >= 0,
      trecho_cta: (sk.match(/CTA[^\n]{0,160}/) || [''])[0],
      linhas_com_wame: (sk.match(/[^\n]*wa\.me[^\n]*/g) || []).slice(0, 4),
    }
  } catch (_) {}

  return e.json(200, {
    ok: true,
    skill: skillTemNumero,
    variante: v.id,
    gancho: v.getString('gancho'),
    texto: v.getString('texto'),
    hashtags: v.getString('hashtags'),
    formato: v.getString('formato'),
    canal: canal,
    tipo: tipo,
    noticia: noticia,
    saida: br.saida || '',
    unidade: br.unidade || '',
    total_laminas: laminas.length,
    com_midia: comMidia,
    todas: laminas,
  })
})
