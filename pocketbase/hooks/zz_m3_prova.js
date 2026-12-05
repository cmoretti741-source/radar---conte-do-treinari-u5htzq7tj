// PROVA DA M3 — fecha em 410 no mesmo turno.
//
// Cria um registro de variante de teste com um PNG de 1x1 real e devolve o
// caminho do arquivo, para eu testar por curl: sem sessão tem que recusar.
// A limpeza apaga o registro (migration 0071).
//
// NOTA MEDIDA: `$filesystem.fileFromBytes(bytes, name)` recebe DOIS argumentos
// — passar um terceiro (mime) não é aceito e o mime sai vazio, o que faz o
// PocketBase recusar com "mime type must be one of". A extensão do nome é o que
// define o mime.
routerAdd('POST', '/backend/v1/m3/prova', (e) => {
  const body = e.requestInfo().body || {}
  if (String(body.acao || '') !== 'criar') {
    return e.json(400, { ok: false, mensagem: 'acao invalida' })
  }

  let noticia = null
  let canal = null
  try {
    const ns = $app.findRecordsByFilter('noticias', '', '', 1, 0)
    noticia = ns.length > 0 ? ns[0] : null
  } catch (_) {
    noticia = null
  }
  try {
    const cs = $app.findRecordsByFilter('canais', '', '', 1, 0)
    canal = cs.length > 0 ? cs[0] : null
  } catch (_) {
    canal = null
  }
  if (!noticia || !canal) {
    return e.json(200, { ok: false, mensagem: 'sem noticia ou canal' })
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

  // PNG 1x1 válido, em bytes
  const bytes = [
    137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0,
    0, 0, 31, 21, 196, 137, 0, 0, 0, 13, 73, 68, 65, 84, 120, 218, 99, 252, 207, 192, 80, 15, 0, 4,
    133, 1, 128, 132, 169, 140, 33, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
  ]

  let nome = ''
  try {
    const f = $filesystem.fileFromBytes(bytes, 'prova-m3.png')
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
