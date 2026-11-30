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

  return e.json(200, {
    ok: true,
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
