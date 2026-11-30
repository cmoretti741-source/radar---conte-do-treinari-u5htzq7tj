// Rota de leitura pontual: confirma o que a 0048 gravou.
// Protegida por secret; fecha (410) no mesmo turno.
routerAdd('POST', '/backend/v1/diag/eleven', (e) => {
  const esperado = $secrets.get('DIAG_ONCE')
  const recebido = String(e.request.header.get('X-Diag') || '')
  if (!esperado || recebido !== esperado) return e.notFoundError('Rota não encontrada.')

  function obj(v) {
    if (v === null || v === undefined || v === '') return null
    try {
      return JSON.parse(String(v))
    } catch (_) {
      return { __erro_parse: String(v).substring(0, 200) }
    }
  }

  const saida = { provedor: null, capacidades: [], padroes: [] }

  try {
    const p = $app.findRecordById('provedores', 'provelevenlab01')
    return e.json(200, {
      provedor: {
        id: p.id,
        nome: p.getString('nome'),
        ativo: p.getBool('ativo'),
        nivel: p.getString('nivel'),
        chave_ref: p.getString('chave_ref'),
        config: obj(p.get('config')),
      },
      capacidades: (function () {
        const r = $app.findRecordsByFilter(
          'provedor_acao',
          "provedor = 'provelevenlab01'",
          '',
          0,
          0,
        )
        return r.map(function (x) {
          return {
            acao: x.getString('acao'),
            suporta: x.getBool('suporta'),
            testado: x.getString('testado'),
            modelo: x.getString('modelo_padrao'),
          }
        })
      })(),
      padroes: (function () {
        const r = $app.findRecordsByFilter(
          'provedor_acao_padrao',
          "provedor = 'provelevenlab01'",
          '',
          0,
          0,
        )
        return r.map(function (x) {
          return { cliente: x.getString('cliente'), ativo: x.getBool('ativo') }
        })
      })(),
      secret_visivel: String($secrets.get('ELEVENLABS_API_KEY') || '').substring(0, 3),
    })
  } catch (err) {
    return e.json(200, { erro: String(err) })
  }
})
