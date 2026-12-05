// M2 — CORREÇÃO MEDIDA (05/12): a regra encadeada `cliente.usuarios ?= ...`
// GRAVA e funciona para LER, mas a CRIAÇÃO é recusada (400 "Failed to create
// record.", sem detalhe — é a regra negando, não validação de campo).
//
// Medido com o usuário de prova vinculado ao cliente isolado:
//   GET  /api/collections/noticias/records        -> 200, 0 itens (correto)
//   POST /api/collections/noticias/records        -> 400 (regra de criação)
//
// Por que: na criação o PocketBase avalia a regra contra o registro que ainda
// vai nascer; ele não carrega a relação `cliente` -> `usuarios` nesse momento.
//
// COMO FICA, e o que isso custa:
//   list / view / update / delete -> regra encadeada por cliente (isolamento
//                                    de LEITURA e de ALTERAÇÃO, que é o que
//                                    vaza dado entre clientes)
//   create                        -> exige estar logado
//   Custo declarado: um usuário logado poderia CRIAR um registro apontando para
//   o cliente de outro (não lê nem altera o que já existe). Com o cadastro
//   fechado desde a M1 e um usuário só, o risco é residual. Fica registrado
//   como pendência M2b — resolver criando um campo `cliente` direto nas
//   coleções filhas, para a regra de criação poder usar `@request.body`.
//
// TRAVA IMPORTANTE NESTE ARQUIVO: `clientes` passa a ter escrita só de
// superusuário. Sem isso o próprio usuário poderia se adicionar à lista
// `usuarios` de outro cliente e ganhar acesso a tudo — o isolamento seria
// decorativo.
//
// Este arquivo também cria o material da PROVA:
//   - uma notícia no cliente isolado;
//   - um segundo usuário de prova vinculado à Treinari, para mostrar que cada
//     um vê o seu e não vê o do outro.

migrate(
  (app) => {
    // ---------------------------------------------------- 1. clientes
    const clientes = app.findCollectionByNameOrId('clientes')
    clientes.listRule = "@request.auth.id != '' && usuarios ?= @request.auth.id"
    clientes.viewRule = "@request.auth.id != '' && usuarios ?= @request.auth.id"
    // Escrita de cliente = só superusuário. Ninguém se auto-promove.
    clientes.createRule = null
    clientes.updateRule = null
    clientes.deleteRule = null
    app.save(clientes)
    console.log('m2b: clientes com leitura por vinculo e escrita so de superusuario')

    // ------------------------- 2. cria = logado; resto = por cliente
    const REGRA_CLIENTE = "@request.auth.id != '' && cliente.usuarios ?= @request.auth.id"
    const LOGADO = "@request.auth.id != ''"

    const diretas = [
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
    ]
    for (let i = 0; i < diretas.length; i++) {
      try {
        const c = app.findCollectionByNameOrId(diretas[i])
        c.listRule = REGRA_CLIENTE
        c.viewRule = REGRA_CLIENTE
        c.updateRule = REGRA_CLIENTE
        c.deleteRule = REGRA_CLIENTE
        c.createRule = LOGADO
        app.save(c)
      } catch (e) {
        console.log('m2b: falhou ' + diretas[i] + ' -> ' + e)
      }
    }

    const encadeadas = [
      ['variantes', "@request.auth.id != '' && noticia.cliente.usuarios ?= @request.auth.id"],
      [
        'publicacoes',
        "@request.auth.id != '' && variante.noticia.cliente.usuarios ?= @request.auth.id",
      ],
      [
        'metricas',
        "@request.auth.id != '' && publicacao.variante.noticia.cliente.usuarios ?= @request.auth.id",
      ],
    ]
    for (let i = 0; i < encadeadas.length; i++) {
      try {
        const c = app.findCollectionByNameOrId(encadeadas[i][0])
        c.listRule = encadeadas[i][1]
        c.viewRule = encadeadas[i][1]
        c.updateRule = encadeadas[i][1]
        c.deleteRule = encadeadas[i][1]
        c.createRule = LOGADO
        app.save(c)
      } catch (e) {
        console.log('m2b: falhou ' + encadeadas[i][0] + ' -> ' + e)
      }
    }
    console.log('m2b: regras ajustadas')

    // ------------------------------------------ 3. material da prova
    let isolado = null
    try {
      isolado = app.findFirstRecordByFilter('clientes', "nome = 'Cliente Teste Isolamento'")
    } catch (_) {
      isolado = null
    }
    let treinari = null
    try {
      treinari = app.findFirstRecordByFilter('clientes', "tipo = 'proprio'")
    } catch (_) {
      treinari = null
    }

    function garantirNoticia(clienteId, titulo, url) {
      try {
        app.findFirstRecordByFilter('noticias', "url = '" + url + "'")
        return false
      } catch (_) {
        try {
          const n = new Record(app.findCollectionByNameOrId('noticias'))
          n.set('cliente', clienteId)
          n.set('titulo', titulo)
          n.set('fonte', 'Teste')
          n.set('url', url)
          n.set('data_publicacao', new Date().toISOString())
          n.set('relevancia', 'baixa')
          n.set('virou_conteudo', false)
          app.save(n)
          return true
        } catch (e) {
          console.log('m2b: nao criei noticia de prova -> ' + e)
          return false
        }
      }
    }

    if (isolado)
      garantirNoticia(isolado.id, 'NOTICIA DO CLIENTE ISOLADO', 'https://exemplo.invalid/iso')
    if (treinari)
      garantirNoticia(treinari.id, 'NOTICIA DA TREINARI', 'https://exemplo.invalid/treinari')

    // ------------------------------- 4. segundo usuário de prova
    function garantirUsuario(email, nome, cliente) {
      let u = null
      try {
        u = app.findAuthRecordByEmail('_pb_users_auth_', email)
      } catch (_) {
        u = null
      }
      if (!u) {
        let senha = ''
        try {
          senha = String($secrets.get('M2_SENHA_TESTE') || '')
        } catch (_) {
          senha = ''
        }
        if (!senha) senha = $security.randomString(24)
        u = new Record(app.findCollectionByNameOrId('_pb_users_auth_'))
        u.setEmail(email)
        u.setPassword(senha)
        u.set('name', nome)
        u.set('perfil_completo', true)
        app.save(u)
      }
      if (cliente) {
        let atuais = cliente.getStringSlice('usuarios') || []
        if (atuais.indexOf(u.id) < 0) {
          atuais.push(u.id)
          cliente.set('usuarios', atuais)
          app.save(cliente)
        }
      }
      return u
    }

    if (isolado) garantirUsuario('teste-m2@example.invalid', 'Usuario do Cliente Isolado', isolado)
    if (treinari) garantirUsuario('teste-treinari@example.invalid', 'Usuario da Treinari', treinari)

    console.log('m2b: material de prova pronto')
  },
  (app) => {
    try {
      const u = app.findAuthRecordByEmail('_pb_users_auth_', 'teste-treinari@example.invalid')
      app.delete(u)
    } catch (_) {}
  },
)
