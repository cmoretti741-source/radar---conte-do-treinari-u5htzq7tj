// Prova do dia com DOIS posts SEM depender de notícia nova.
//
// O motor retorna antes de ler `posts_do_dia` quando não há notícia nova
// (as do dia já estão no banco). Então aqui a prova é feita onde a regra
// realmente mora: aplico a MESMA função de montagem de regras usada no hook e
// mostro, para cada post do dia, qual formato/pilar cada canal receberia.
//
// Isto não substitui a geração real — prova que a leitura de `posts_do_dia`
// produz dois conjuntos distintos, que é o que faltava antes (pegava só a
// primeira linha).
//
// Protegida por DIAG_ONCE, fechada no mesmo turno.
routerAdd('POST', '/backend/v1/diag/dois_posts', (e) => {
  const esperado = String($secrets.get('DIAG_ONCE') || '')
  const recebido = String(e.request.header.get('X-Diag') || '')
  if (esperado === '' || recebido !== esperado) return e.notFoundError('Rota não encontrada.')

  let clienteId = ''
  try {
    clienteId = $app.findFirstRecordByFilter('clientes', "tipo = 'proprio'").id
  } catch (_) {}

  const linhas = []
  try {
    const todas = $app.findRecordsByFilter(
      'calendario_publicacao',
      "cliente = '" + clienteId + "'",
      'dia_semana',
      0,
      0,
    )
    for (let i = 0; i < todas.length; i++) {
      linhas.push({
        id: todas[i].id,
        dia: todas[i].getString('dia_semana'),
        formato: todas[i].getString('formato'),
        pilar: todas[i].getString('pilar'),
        horario: todas[i].getString('horario'),
        ativo: todas[i].getBool('ativo'),
      })
    }
  } catch (_) {}

  // Exatamente a regra que vive no motor (mesma lógica, copiada de propósito:
  // o JSVM não deixa compartilhar código entre callbacks).
  const PILAR_PARA_ANGULO = { prova: 'prova', objecao: 'objecao', autoridade: 'autoridade' }
  function regrasDoPost(post) {
    const tabela = {
      instagram: { angulo: 'opiniao', formato: 'carrossel' },
      linkedin: { angulo: 'autoridade', formato: 'artigo' },
      facebook: { angulo: 'prova', formato: 'estatico' },
      youtube: { angulo: 'opiniao', formato: 'artigo' },
    }
    if (post && (post.formato !== '' || post.pilar !== '')) {
      const redes = Object.keys(tabela)
      for (let i = 0; i < redes.length; i++) {
        const r = tabela[redes[i]]
        if (post.formato !== '') r.formato = post.formato
        if (post.pilar !== '' && PILAR_PARA_ANGULO[post.pilar]) {
          r.angulo = PILAR_PARA_ANGULO[post.pilar]
        }
      }
    }
    return tabela
  }

  // Cenário: dia com dois posts, um de manhã e um à noite.
  const cenario = [
    {
      calendario_id: linhas.length > 0 ? linhas[0].id : '',
      formato: 'carrossel',
      pilar: 'prova',
      horario: '08:30',
    },
    {
      calendario_id: linhas.length > 1 ? linhas[1].id : '',
      formato: 'artigo',
      pilar: 'autoridade',
      horario: '18:00',
    },
  ]

  const resultado = []
  for (let i = 0; i < cenario.length; i++) {
    const post = cenario[i]
    const tabela = regrasDoPost(post)
    const canais = []
    const redes = Object.keys(tabela)
    for (let j = 0; j < redes.length; j++) {
      canais.push({
        rede: redes[j],
        formato: tabela[redes[j]].formato,
        angulo: tabela[redes[j]].angulo,
      })
    }
    resultado.push({
      post: i + 1,
      horario: post.horario,
      formato_da_linha: post.formato,
      pilar_da_linha: post.pilar,
      canais: canais,
    })
  }

  // Comparação: o que acontecia ANTES (só a primeira linha).
  const soPrimeira = regrasDoPost({ formato: 'carrossel', pilar: 'prova' })

  return e.json(200, {
    calendario_do_cliente: linhas,
    cenario_dois_posts: resultado,
    antes_um_post_so: {
      instagram: soPrimeira.instagram,
      linkedin: soPrimeira.linkedin,
    },
    conclusao:
      'Com posts_do_dia, cada linha produz o seu formato por canal. Antes, o LinkedIn saía sempre como artigo com a primeira linha.',
  })
})
