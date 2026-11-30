// Rota de teste única: cria (ou reaproveita) uma variante aprovada de outdoor
// e devolve o id, para eu poder exercitar /backend/v1/gerar/narracao de fora.
// Protegida por secret e fechada no mesmo turno.
routerAdd('POST', '/backend/v1/diag/prep', (e) => {
  const esperado = $secrets.get('DIAG_ONCE')
  const recebido = String(e.request.header.get('X-Diag') || '')
  if (!esperado || recebido !== esperado) return e.notFoundError('Rota não encontrada.')

  function obj(v) {
    if (v === null || v === undefined || v === '') return null
    try {
      return JSON.parse(String(v))
    } catch (_) {
      return null
    }
  }

  const out = { passos: [] }

  // Cliente
  let cliente
  try {
    cliente = app_cliente()
  } catch (_) {
    cliente = null
  }
  function app_cliente() {
    const r = $app.findRecordsByFilter('clientes', "tipo = 'proprio'", '', 1, 0)
    return r.length > 0 ? r[0] : null
  }
  if (!cliente) {
    const todos = $app.findRecordsByFilter('clientes', '', '', 1, 0)
    cliente = todos.length > 0 ? todos[0] : null
  }
  if (!cliente) return e.json(400, { erro: 'Nenhum cliente cadastrado.' })
  out.cliente = { id: cliente.id, nome: cliente.getString('nome') }

  // Tipo outdoor
  let tipo
  try {
    const r = $app.findRecordsByFilter(
      'tipos_criativo',
      "cliente = '" + cliente.id + "' && nome = 'outdoor com voz'",
      '',
      1,
      0,
    )
    tipo = r.length > 0 ? r[0] : null
  } catch (_) {
    tipo = null
  }
  if (!tipo) return e.json(400, { erro: 'Tipo "outdoor com voz" não existe para este cliente.' })
  out.tipo = {
    id: tipo.id,
    ativo: tipo.getBool('ativo'),
    disponivel: tipo.getBool('disponivel_na_versao'),
    papeis: tipo.getString('papeis'),
    mapa: obj(tipo.get('midia_por_papel')),
  }

  // Um canal qualquer (a variante exige canal).
  const canais = $app.findRecordsByFilter('canais', '', '', 1, 0)
  if (canais.length === 0) return e.json(400, { erro: 'Nenhum canal cadastrado.' })
  const canal = canais[0]
  out.canal = { id: canal.id, nome: canal.getString('nome') }

  // Uma notícia qualquer (a variante exige notícia).
  const noticias = $app.findRecordsByFilter('noticias', '', '-created', 1, 0)
  if (noticias.length === 0) return e.json(400, { erro: 'Nenhuma notícia cadastrada.' })
  const noticia = noticias[0]
  out.noticia = { id: noticia.id, titulo: noticia.getString('titulo') }

  // Reaproveita se já existir uma variante de teste.
  let variante = null
  try {
    const r = $app.findRecordsByFilter(
      'variantes',
      "noticia = '" + noticia.id + "' && gancho ~ 'OUTDOOR TESTE'",
      '',
      1,
      0,
    )
    variante = r.length > 0 ? r[0] : null
  } catch (_) {
    variante = null
  }

  const NARRACAO =
    'Quarenta por cento do custo da sua fábrica está no retrabalho. ' +
    'A gente mede antes e depois. Reduzir custo não é cortar gente.'

  if (!variante) {
    variante = new Record($app.findCollectionByNameOrId('variantes'))
    variante.set('noticia', noticia.id)
    variante.set('canal', canal.id)
    variante.set('voz', 'nos')
    variante.set('angulo', 'prova')
    variante.set('publico', 'dono_industria')
    variante.set('objecao', 'reducao de custo e corte de gente')
    variante.set('gancho', 'OUTDOOR TESTE')
    variante.set('texto', NARRACAO)
    variante.set('formato', 'outdoor')
    variante.set('tipo_criativo', tipo.id)
    variante.set('status', 'aprovado')
    variante.set('aprovado_em', new Date().toISOString())
    variante.set('briefing', {
      laminas: [
        { papel: 'frase', ordem: 1, texto: '40% do custo\nestá no retrabalho' },
        { papel: 'narracao', ordem: 2, texto: NARRACAO },
      ],
    })
    app_save(variante)
    out.variante_criada = true
  } else {
    // Reaproveitada: garante aprovada e com briefing.
    variante.set('status', 'aprovado')
    variante.set('tipo_criativo', tipo.id)
    variante.set('formato', 'outdoor')
    app_save(variante)
    out.variante_criada = false
  }
  function app_save(r) {
    $app.save(r)
  }

  out.variante = { id: variante.id, status: variante.getString('status') }
  return e.json(200, out)
})
