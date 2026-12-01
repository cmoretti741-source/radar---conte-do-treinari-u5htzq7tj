// VÍNCULO REDE × TIPO DE CRIATIVO — N:M, como dado, não como texto solto.
//
// O QUE ESTAVA ERRADO (apontado pelo Carlos, 01/12):
// a regra de rede já dizia o que cada rede aceita, mas num campo de TEXTO:
//   regras_engajamento.formatos_permitidos = "artigo LinkedIn, carrossel, estatico"
// Três problemas nisso:
//   1. Texto solto não é vínculo: nada impede digitar "artigo Linkedin" com
//      outro acento, ou "reels" no plural, e a regra deixa de casar em silêncio.
//   2. O nome usado não era o nome do tipo. O tipo se chama "Artigo"; a regra
//      dizia "artigo LinkedIn". Comparação por nome já falhava hoje.
//   3. O código que gera o criativo NUNCA leu esse campo. Quem decidia o canal
//      do artigo era um "se formato = artigo" escrito na mão — e foi por isso
//      que eu fiquei tentando adivinhar a regra em vez de consultá-la.
//
// O QUE ESTA MIGRATION FAZ:
//   - cria a coleção `rede_tipos` (junção): tipo_rede (select) + tipo_criativo
//     (relation) + ativo. A chave é o par; o mesmo tipo em duas redes são dois
//     registros, e desligar numa rede não desliga na outra.
//   - semeia a partir da própria regra que ele já tinha, casando por nome
//     tolerante a acento e plural, e registra o que não casar em vez de
//     inventar.
//   - mantém `formatos_permitidos` no banco (histórico e leitura humana), mas
//     quem manda passa a ser a tabela.
//
// Por que N:M e não um campo de lista no tipo: um tipo aparece em várias redes
// e uma rede aceita vários tipos. Com lista dentro do tipo, desligar um tipo
// numa rede exigiria reescrever o registro do tipo inteiro.
migrate(
  (app) => {
    // ---------------------------------------------------------------
    // 1. A coleção de junção
    // ---------------------------------------------------------------
    const tiposCol = app.findCollectionByNameOrId('tipos_criativo')
    const clientesCol = app.findCollectionByNameOrId('clientes')

    let redeTipos
    try {
      redeTipos = app.findCollectionByNameOrId('rede_tipos')
    } catch (_) {
      redeTipos = new Collection({
        name: 'rede_tipos',
        type: 'base',
        listRule: "@request.auth.id != ''",
        viewRule: "@request.auth.id != ''",
        createRule: "@request.auth.id != ''",
        updateRule: "@request.auth.id != ''",
        deleteRule: "@request.auth.id != ''",
        fields: [
          {
            name: 'cliente',
            type: 'relation',
            required: true,
            collectionId: clientesCol.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          {
            name: 'tipo_rede',
            type: 'select',
            required: true,
            values: ['instagram', 'linkedin', 'facebook', 'youtube'],
            maxSelect: 1,
          },
          {
            name: 'tipo_criativo',
            type: 'relation',
            required: true,
            collectionId: tiposCol.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'ativo', type: 'bool' },
          // Por que este par existe. Fica gravado para quem editar depois
          // saber se foi decisão dele ou semeadura da migração.
          { name: 'observacao', type: 'text', max: 500 },
        ],
        // O par é único: o mesmo tipo na mesma rede não se repete.
        indexes: [
          'CREATE UNIQUE INDEX idx_rede_tipos_par ON rede_tipos (cliente, tipo_rede, tipo_criativo)',
        ],
      })
      app.save(redeTipos)
    }

    // ---------------------------------------------------------------
    // 2. Semear a partir da regra que ele já tinha
    // ---------------------------------------------------------------
    // Comparação tolerante: acento fora, minúsculo, e plural no fim cai.
    // "artigo LinkedIn" -> "artigo", "Reels" -> "reel", "carrossel " -> "carrossel".
    function norm(x) {
      let s = String(x || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
      // Descarta qualificador: "artigo linkedin" e "video youtube" viram o tipo.
      // O nome do tipo é a primeira palavra significativa.
      const qualificadores = ['linkedin', 'instagram', 'facebook', 'youtube']
      for (let q = 0; q < qualificadores.length; q++) {
        s = s.replace(new RegExp('\\s+' + qualificadores[q] + '\\b', 'g'), '')
      }
      // Plural simples no fim da palavra: reels -> reel, estaticos -> estatico.
      s = s.replace(/\b([a-z]+?)(s|es)$/, function (m, raiz) {
        return raiz.length > 3 ? raiz : m
      })
      return s.replace(/\s+/g, ' ').trim()
    }

    // Um cliente "proprio" é o dono dos dados (Treinari).
    let clienteId = ''
    try {
      clienteId = app.findFirstRecordByFilter('clientes', "tipo = 'proprio'").id
    } catch (_) {
      clienteId = ''
    }

    const tipos = app.findRecordsByFilter('tipos_criativo', '', 'nome', 0, 0)
    const porNome = {}
    for (let i = 0; i < tipos.length; i++) {
      porNome[norm(tipos[i].getString('nome'))] = tipos[i]
    }

    const regras = app.findRecordsByFilter('regras_engajamento', '', 'tipo_rede', 0, 0)
    const naoCasaram = []

    for (let r = 0; r < regras.length; r++) {
      const rede = String(regras[r].getString('tipo_rede') || '').trim()
      const bruto = String(regras[r].getString('formatos_permitidos') || '')
      if (rede === '' || bruto === '') continue

      const pedacos = bruto.split(',')
      for (let p = 0; p < pedacos.length; p++) {
        const nomePedido = String(pedacos[p] || '').trim()
        if (nomePedido === '') continue

        const tipo = porNome[norm(nomePedido)]
        if (!tipo) {
          naoCasaram.push(rede + ': ' + nomePedido)
          continue
        }

        // Já existe esse par? (rodar a migration de novo não duplica)
        let existe = null
        try {
          existe = app.findFirstRecordByFilter(
            'rede_tipos',
            "cliente = '" +
              clienteId +
              "' && tipo_rede = '" +
              rede +
              "' && tipo_criativo = '" +
              tipo.id +
              "'",
          )
        } catch (_) {
          existe = null
        }
        if (existe) continue

        const reg = new Record(redeTipos)
        reg.set('cliente', clienteId)
        reg.set('tipo_rede', rede)
        reg.set('tipo_criativo', tipo.id)
        reg.set('ativo', true)
        reg.set(
          'observacao',
          'Semeado da regra da rede: "' +
            bruto +
            '". Edite aqui para decidir o que publica em cada rede.',
        )
        app.save(reg)
      }
    }

    // O que a regra pedia e não existe como tipo fica visível no log da
    // migration: melhor um aviso do que um vínculo inventado.
    if (naoCasaram.length > 0) {
      console.log('rede_tipos: sem tipo correspondente -> ' + naoCasaram.join(' | '))
    }
  },
  (app) => {
    // A coleção é dado de configuração: reverter não apaga o vínculo.
  },
)
