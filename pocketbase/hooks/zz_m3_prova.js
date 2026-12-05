// PROVA DA M3 — fecha em 410 no mesmo turno.
//
// Cria um registro de variante de teste com um arquivo pequeno, devolve o
// caminho do arquivo, e deixa eu testar por curl: sem sessão tem que dar 403;
// com sessão do cliente dono, 200. Não altera dado real: cria e apaga o
// próprio registro na limpeza (0071).
routerAdd('POST', '/backend/v1/m3/prova', (e) => {
  const body = e.requestInfo().body || {}
  if (String(body.acao || '') !== 'criar') {
    return e.json(400, { ok: false, mensagem: 'acao invalida' })
  }

  // precisa de uma notícia e um canal reais para satisfazer os obrigatórios
  let noticia = null
  let canal = null
  try {
    noticia = $app.findFirstRecordByFilter('noticias', '', '-created')
  } catch (_) {
    return e.json(200, { ok: false, mensagem: 'sem noticia' })
  }
  try {
    canal = $app.findFirstRecordByFilter('canais', '', '')
  } catch (_) {
    return e.json(200, { ok: false, mensagem: 'sem canal' })
  }

  const col = $app.findCollectionByNameOrId('variantes')
  let rec = null
  try {
    rec = $app.findFirstRecordByFilter('variantes', "gancho = 'PROVA M3 ARQUIVO PROTEGIDO'")
  } catch (_) {
    rec = null
  }
  if (!rec) {
    rec = new Record(col)
    rec.set('noticia', noticia.id)
    rec.set('canal', canal.id)
    rec.set('voz', 'eu')
    rec.set('angulo', 'prova')
    rec.set('publico', 'dono_industria')
    rec.set('objecao', 'prova')
    rec.set('gancho', 'PROVA M3 ARQUIVO PROTEGIDO')
    rec.set('texto', 'arquivo de prova do isolamento de midia')
    rec.set('formato', 'estatico')
    rec.set('status', 'rascunho')
    rec.set('disparo_id', 'prova-m3')
    $app.save(rec)
  }

  // grava um arquivo pequeno no campo protegido
  const conteudo = 'arquivo de prova M3'
  let nome = ''
  try {
    const f = $filesystem.fileFromBytes(
      Array.from(new TextEncoder().encode(conteudo)),
      'prova-m3.txt',
      'text/plain',
    )
    const rec2 = $app.findRecordById('variantes', rec.id)
    rec2.set('arquivos_gerados', [f])
    $app.save(rec2)
    const nomes = $app.findRecordById('variantes', rec.id).getStringSlice('arquivos_gerados')
    nome = nomes.length > 0 ? nomes[0] : ''
  } catch (err) {
    return e.json(200, { ok: false, mensagem: 'falha ao gravar arquivo: ' + err })
  }

  return e.json(200, {
    ok: true,
    variante: rec.id,
    arquivo: nome,
    caminho: '/api/files/variantes/' + rec.id + '/' + nome,
  })
})
