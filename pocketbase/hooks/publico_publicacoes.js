// Rota publica do visitante. NAO le colecao com as regras do usuario: monta a
// resposta aqui, campo por campo, e so inclui publicacao de cliente marcado como
// publico. Rascunho, metrica, configuracao e base de marca nunca saem por aqui.
routerAdd('GET', '/backend/v1/publico/publicacoes', (e) => {
  const itens = []

  const clientesPublicos = $app.findRecordsByFilter('clientes', 'publico = true', '', 0, 0)
  const idsPublicos = []
  for (let i = 0; i < clientesPublicos.length; i++) {
    idsPublicos.push(clientesPublicos[i].id)
  }

  const pubs = $app.findRecordsByFilter('publicacoes', 'status = "ok"', '-publicado_em', 50, 0)

  for (let i = 0; i < pubs.length; i++) {
    const p = pubs[i]

    let variante
    try {
      variante = $app.findRecordById('variantes', p.getString('variante'))
    } catch (_) {
      continue
    }

    let noticia
    try {
      noticia = $app.findRecordById('noticias', variante.getString('noticia'))
    } catch (_) {
      continue
    }

    // So cliente marcado como publico.
    if (idsPublicos.indexOf(noticia.getString('cliente')) < 0) continue

    let nomeCanal = ''
    try {
      nomeCanal = $app.findRecordById('canais', p.getString('canal')).getString('nome')
    } catch (_) {
      nomeCanal = ''
    }

    itens.push({
      id: p.id,
      titulo: noticia.getString('titulo'),
      texto: variante.getString('texto'),
      gancho: variante.getString('gancho'),
      formato: variante.getString('formato'),
      angulo: variante.getString('angulo'),
      hashtags: variante.getString('hashtags'),
      publicado_em: p.getString('publicado_em'),
      canal: nomeCanal,
      url_post: p.getString('url_post'),
    })
  }

  return e.json(200, { itens: itens })
})
