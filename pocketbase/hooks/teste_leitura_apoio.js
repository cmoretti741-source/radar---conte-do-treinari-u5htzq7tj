// LEITURA DE APOIO — substitui /teste/plano_midia e /teste/briefing (10/12/2026).
//
// Estas duas eram as unicas rotas de teste que eu ainda usava: conferir, antes de
// gerar, o plano de midia de uma variante e o briefing montado. As duas GRAVAM
// nada — mas aceitavam a chave fixa TESTE_KEY, que e o que o bloqueio 1 fecha.
//
// AQUI ELAS EXIGEM SESSAO. Quem tem a chave de teste nao le mais nada; quem
// esta logado no painel continua com a mesma informacao para diagnosticar.
//
// O que NAO foi trazido: nada que grave, apague, chame provedor ou rode IA.
routerAdd('POST', '/backend/v1/teste/plano_midia', (e) => {
  if (!(e.auth && e.auth.id)) return e.unauthorizedError('Precisa estar autenticado.')

  const body = e.requestInfo().body || {}
  const ids = body.variantes || []
  if (!ids.length) return e.badRequestError('Informe as variantes.')

  function comoObjeto(valor) {
    if (valor === null || valor === undefined || valor === '') return null
    try {
      const o = JSON.parse(String(valor))
      return o && typeof o === 'object' ? o : null
    } catch (_) {
      return null
    }
  }

  const linhas = []
  for (let i = 0; i < ids.length; i++) {
    let v = null
    try {
      v = $app.findRecordById('variantes', String(ids[i]))
    } catch (_) {
      linhas.push({ variante: String(ids[i]), erro: 'Variante não encontrada.' })
      continue
    }

    let tipo = null
    const tipoId = v.getString('tipo_criativo')
    if (tipoId !== '') {
      try {
        tipo = $app.findRecordById('tipos_criativo', tipoId)
      } catch (_) {
        tipo = null
      }
    }

    // So leitura: o que o tipo pede de midia e quais provedores existem para a
    // acao. A resolucao completa (padrao por cliente, matriz) e /midia/plano;
    // aqui o objetivo e responder "este tipo pede imagem em quais papeis?".
    let mapa = {}
    if (tipo) mapa = comoObjeto(tipo.get('midia_por_papel')) || {}

    const papeis = tipo
      ? String(tipo.getString('papeis') || '')
          .split(/[,\n]/)
          .map(function (p) {
            return p.trim()
          })
          .filter(function (p) {
            return p.length > 0
          })
      : []

    linhas.push({
      variante: v.id,
      gancho: v.getString('gancho'),
      status: v.getString('status'),
      formato: v.getString('formato'),
      tipo: tipo ? tipo.getString('nome') : '',
      saida: tipo ? tipo.getString('saida') : '',
      papeis: papeis,
      midia_por_papel: mapa,
      tem_briefing: !!(comoObjeto(v.get('briefing')) || {}).laminas,
    })
  }

  return e.json(200, { ok: true, total: linhas.length, itens: linhas })
})

routerAdd('POST', '/backend/v1/teste/briefing', (e) => {
  if (!(e.auth && e.auth.id)) return e.unauthorizedError('Precisa estar autenticado.')

  const body = e.requestInfo().body || {}
  const varianteId = String(body.variante || '')
  if (!varianteId) return e.badRequestError('Informe a variante.')

  let v = null
  try {
    v = $app.findRecordById('variantes', varianteId)
  } catch (_) {
    return e.notFoundError('Variante não encontrada.')
  }

  function comoObjeto(valor) {
    if (valor === null || valor === undefined || valor === '') return null
    try {
      const o = JSON.parse(String(valor))
      return o && typeof o === 'object' ? o : null
    } catch (_) {
      return null
    }
  }

  const briefing = comoObjeto(v.get('briefing'))
  return e.json(200, {
    ok: true,
    variante: v.id,
    gancho: v.getString('gancho'),
    status: v.getString('status'),
    tem_briefing: !!(briefing && briefing.laminas && briefing.laminas.length > 0),
    laminas: briefing && briefing.laminas ? briefing.laminas.length : 0,
    briefing: briefing,
  })
})
