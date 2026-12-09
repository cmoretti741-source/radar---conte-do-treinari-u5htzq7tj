// PORTEIRO DA CRIAÇÃO — #1 do pacote de 09/12 (M2b, a folga que segurava a nota).
//
// O QUE ESTAVA ERRADO (medido 09/12, em produção)
//   Em 16 coleções o `createRule` era apenas "@request.auth.id != ''". Listar,
//   ver, alterar e apagar já exigiam vínculo com o cliente; CRIAR não exigia
//   nada. Então um usuário do cliente A criava uma notícia, um canal ou uma
//   variante apontando para o cliente B: não lia nem alterava o que era do B,
//   mas plantava lixo lá dentro — notícia falsa na fila do outro, calendário
//   desligado, tipo de criativo adulterado.
//
// POR QUE NÃO DÁ PARA RESOLVER NA REGRA DO BANCO
//   Na criação o PocketBase ainda não carrega a relação `cliente.usuarios`
//   (ela só resolve depois de gravar). `createRule` com ela falha com 400 sem
//   detalhe — foi assim que a trava ficou pendente em 05/12.
//
// COMO FUNCIONA
//   O hook é registrado SÓ nas coleções com dono (lista no final do arquivo).
//   Para cada criação, descobre de QUEM é o registro (campo `cliente` direto,
//   ou atravessando a relação, como em `variantes → noticia → cliente`) e
//   confere se o usuário logado está em `clientes.usuarios` daquele cliente.
//
// O QUE NÃO É AFETADO
//   - Superusuário: passa na primeira linha.
//   - Escrita do próprio servidor (motor, agendador, geração): usa `$app.save`
//     e não passa por hook de requisição.
//   - Coleções sem dono (catálogo do produto): não estão na lista.
//
// ARMADILHA APRENDIDA (30/11): função declarada fora do handler NÃO existe
// dentro dele no JSVM do Skip — compila, publica e responde 404/erro. Por isso
// tudo aqui dentro, e todo caminho termina em e.next().
onRecordCreateRequest(
  (e) => {
    if (e.hasSuperuserAuth()) return e.next()

    const auth = e.auth
    if (!auth) return e.next()

    const nome = e.record.collection().name

    function textoId(valor) {
      if (valor === null || valor === undefined) return ''
      if (Array.isArray(valor)) return valor.length > 0 ? String(valor[0]) : ''
      return String(valor)
    }

    // coleção direta -> campo com o cliente
    const DIRETAS = [
      'noticias',
      'termos',
      'fontes',
      'canais',
      'calendario_publicacao',
      'tipos_criativo',
      'marcas',
      'regras_texto',
      'disparos',
      'geracoes',
      'provedor_acao_padrao',
      'rede_tipos',
    ]
    // coleção encadeada -> [campo de relação, coleção do pai]
    const ENCADEADAS = {
      variantes: ['noticia', 'noticias'],
      publicacoes: ['variante', 'variantes'],
      metricas: ['publicacao', 'publicacoes'],
    }

    let clienteId = ''

    if (DIRETAS.indexOf(nome) >= 0) {
      clienteId = textoId(e.record.get('cliente'))
    } else if (ENCADEADAS[nome]) {
      const campo = ENCADEADAS[nome][0]
      const colecao = ENCADEADAS[nome][1]
      const paiId = textoId(e.record.get(campo))
      if (paiId !== '') {
        try {
          const pai = $app.findRecordById(colecao, paiId)
          if (colecao === 'noticias') {
            clienteId = textoId(pai.get('cliente'))
          } else if (colecao === 'variantes') {
            const noticiaId = textoId(pai.get('noticia'))
            if (noticiaId !== '') {
              clienteId = textoId($app.findRecordById('noticias', noticiaId).get('cliente'))
            }
          } else if (colecao === 'publicacoes') {
            const varianteId = textoId(pai.get('variante'))
            if (varianteId !== '') {
              const v = $app.findRecordById('variantes', varianteId)
              const noticiaId = textoId(v.get('noticia'))
              if (noticiaId !== '') {
                clienteId = textoId($app.findRecordById('noticias', noticiaId).get('cliente'))
              }
            }
          }
        } catch (_) {
          return e.badRequestError('O registro referenciado não existe.')
        }
      }
    } else {
      return e.next()
    }

    // Sem cliente no corpo: a validação de campo obrigatório já recusa.
    if (clienteId === '') return e.next()

    // O vínculo é lido do banco, nunca do corpo da requisição.
    let vinculo = null
    try {
      vinculo = $app.findRecordById('clientes', clienteId)
    } catch (_) {
      return e.forbiddenError('Você não tem acesso a este cliente.')
    }

    const usuarios = vinculo.getStringSlice('usuarios') || []
    if (usuarios.indexOf(auth.id) < 0) {
      // A mensagem não confirma que o cliente existe: só nega o acesso.
      return e.forbiddenError('Você não tem acesso a este cliente.')
    }

    return e.next()
  },
  'noticias',
  'termos',
  'fontes',
  'canais',
  'calendario_publicacao',
  'tipos_criativo',
  'marcas',
  'regras_texto',
  'disparos',
  'geracoes',
  'provedor_acao_padrao',
  'rede_tipos',
  'variantes',
  'publicacoes',
  'metricas',
)
