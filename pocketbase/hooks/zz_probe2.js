// SONDA — mostra a resposta BRUTA da IA, para descobrir por que a skill nova
// devolve texto curto ou sem JSON. Temporária: apagar junto com a bancada.
routerAdd('POST', '/backend/v1/teste/bruto', (e) => {
  const corpo = e.requestInfo().body || {}
  let k = ''
  try {
    k = String($secrets.get('TESTE_KEY') || '')
  } catch (_) {
    k = ''
  }
  if (k === '' || String(corpo.chave || '') !== k) return e.unauthorizedError('x')

  const ns = $app.findRecordsByFilter('noticias', '', '-created', 1, 0)
  const n = ns[0]
  const tipos = $app.findRecordsByFilter('tipos_criativo', "nome = 'Artigo'", '', 1, 0)
  const skill = String(tipos[0].getString('skill') || '')

  const sistema =
    'Voce escreve artigos. Siga a Skill abaixo:\n' +
    skill +
    '\n\nExecute as ETAPAS internamente. NAO escreva a tabela, NAO mostre o gate. ' +
    'Responda SO JSON: {"gancho":"...","texto":"...","hashtags":"..."}'

  const pedido =
    'NOTICIA\nTitulo: ' +
    n.getString('titulo') +
    '\nFonte: ' +
    n.getString('fonte') +
    '\nResumo: ' +
    n.getString('resumo') +
    '\n\nEscreva o artigo.'

  var bruto = ''
  var erro = ''
  try {
    const ai = $ai.chat({
      model: 'fast',
      messages: [
        { role: 'system', content: sistema },
        { role: 'user', content: pedido },
      ],
    })
    if (ai && ai.choices && ai.choices[0] && ai.choices[0].message) {
      bruto = String(ai.choices[0].message.content || '')
    }
  } catch (err) {
    erro = String(err).substring(0, 300)
  }

  return e.json(200, {
    erro: erro,
    tamanho: bruto.length,
    inicio: bruto.substring(0, 1500),
    fim: bruto.substring(Math.max(0, bruto.length - 700)),
  })
})
