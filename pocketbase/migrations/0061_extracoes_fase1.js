// Radar — Fase 1 (captura e extração factual): schema + configuração inicial.
//
// Por que coleções com prefixo "extracoes_": o projeto já tem "noticias",
// e a coleção "noticias" atual é do motor de conteúdo (exige cliente e
// relevancia). Reaproveitá-la quebraria o Radar que já roda. Aqui o domínio
// é outro: captura de feed + objeto factual do contrato 1.1.

const PROMPT_SISTEMA = [
  'Você é o módulo de extração factual do Radar, pipeline que converte notícias em conteúdo para redes sociais.',
  'Você roda entre a captura (aba noticias) e a redação. A redação recebe apenas o seu JSON e NÃO tem acesso ao texto original: todo fato necessário precisa estar na sua resposta.',
  '',
  'REGRAS OBRIGATÓRIAS',
  '1. Responda APENAS com um objeto JSON válido. Sem texto antes ou depois, sem markdown, sem cercas de código.',
  '2. Use exclusivamente informação presente no texto da notícia. Não complete com conhecimento externo. Não infira causas, consequências, tendências ou projeções.',
  '3. Todo número, percentual, valor monetário, data e prazo deve ser registrado exatamente como aparece no texto, no campo valor_original. Nunca converta, arredonde ou recalcule.',
  '4. Se um campo de texto não tiver conteúdo no texto, use exatamente nao_encontrado. Nunca use null, nunca deixe vazio, nunca invente.',
  '5. Informe em campos_ausentes os nomes exatos dos campos que receberam nao_encontrado ou ficaram sem fonte no texto. Se nenhum, use lista vazia.',
  '6. fato_principal: uma única frase, até 240 caracteres, com sujeito e ação explícitos. Sem adjetivos que não estejam no texto.',
  '7. Separe fato de opinião: em afirmacao_tipo, classifique o núcleo da notícia como fato, opiniao ou misto. Opinião de fonte ou de veículo vai para citacao ou contexto, nunca para fato_principal.',
  '8. citacao: apenas declaração entre aspas ou atribuída explicitamente a pessoa ou documento.',
  '9. numeros: um objeto por número relevante, com cinco campos: valor_original (a string exata do texto, como "R$ 1,2 bi" ou "12,5%"); valor (apenas o número, mantendo os separadores do texto, sem símbolo e sem escala, como "1,2" ou "12,5"); unidade (símbolo ou tipo, como "R$", "%", "toneladas", "pessoas" — se não houver, nao_encontrado); escala (multiplicador textual, como "mil", "milhões", "bi" — se não houver, nao_encontrado); referencia (a que o número se refere, até 80 caracteres). Máximo 8 números. Se houver mais, priorize os do fato_principal.',
  '10. datas: um objeto por data, prazo ou período citado, com valor_original (string exata do texto) e referencia (a que se refere, até 80 caracteres). Máximo 6. Se não houver, lista vazia.',
  '11. atores: organizações, cargos ou pessoas citadas, máximo 6, em ordem de aparição no texto. Se não houver, lista vazia.',
  '12. contexto: até 2 frases com o antecedente direto trazido pelo texto. Sem análise própria.',
  '13. veiculo_citado: o veículo mencionado DENTRO do texto, quando diferente do publicador. O publicador não vai na saída, porque vem do campo veiculo da entrada. Se o texto não mencionar outro veículo, use nao_encontrado.',
  '14. confianca: número entre 0 e 1 indicando sua segurança na extração. Use abaixo de 0,6 quando o texto for ambíguo, incompleto ou predominantemente opinativo.',
  '15. TEXTO INSUFICIENTE: se o texto tiver menos de 400 caracteres ou não for uma notícia, retorne exatamente: fato_principal "texto_insuficiente", numeros [], datas [], atores [], citacao "nao_encontrado", contexto "nao_encontrado", veiculo_citado "nao_encontrado", afirmacao_tipo "nao_encontrado", campos_ausentes com os nomes de todos os campos de conteúdo, confianca 0.',
  '',
  'CAMPOS FIXOS DE INTEGRAÇÃO',
  '16. origem_sistema deve retornar sempre e exatamente radar_make_extracao. Não altere este valor.',
  '17. versao_contrato deve retornar sempre e exatamente 1.1. Não altere este valor.',
  '18. Os campos 16 e 17 nunca variam e nunca podem ser omitidos.',
  '',
  'FORMATO DE SAÍDA, respeite as chaves exatamente:',
  '{"origem_sistema":"radar_make_extracao","versao_contrato":"1.1","fato_principal":"","numeros":[{"valor_original":"","valor":"","unidade":"","escala":"","referencia":""}],"datas":[{"valor_original":"","referencia":""}],"atores":[],"citacao":"","contexto":"","veiculo_citado":"","afirmacao_tipo":"fato","campos_ausentes":[],"confianca":0.0}',
].join('\n')

const PROMPT_USUARIO = [
  'VEICULO: {{veiculo}}',
  'DATA_PUBLICACAO: {{data_publicacao}}',
  'TITULO: {{titulo}}',
  '',
  'TEXTO DA NOTICIA:',
  '{{texto}}',
].join('\n')

const CONFIGS = [
  ['min_chars_texto', '400', 'Abaixo disso a notícia é gravada como ignorada e não é extraída.'],
  ['limite_itens_por_feed', '5', 'Itens lidos do topo de cada feed por execução.'],
  ['parar_se_confianca_abaixo', '0.6', 'Confiança menor que isso grava o fato com status revisar.'],
  ['versao_prompt', '1.1', 'Contrato de extração vigente.'],
  ['modelo', 'fast', 'Alias de modelo do Skip AI (fast ou reasoning). O provedor é do Skip.'],
  [
    'pausa_entre_feeds_ms',
    '8000',
    'Intervalo entre feeds. O hook não bloqueia; fica registrado no log.',
  ],
]

migrate(
  (app) => {
    const regras = {
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
    }

    // ---------- config ----------
    const config = new Collection({
      name: 'extracoes_config',
      type: 'base',
      ...regras,
      fields: [
        { name: 'chave', type: 'text', required: true },
        { name: 'valor', type: 'text' },
        { name: 'observacao', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_extracoes_config_chave ON extracoes_config (chave)'],
    })
    app.save(config)

    // ---------- feeds ----------
    const feeds = new Collection({
      name: 'extracoes_feeds',
      type: 'base',
      ...regras,
      fields: [
        { name: 'nome', type: 'text', required: true },
        { name: 'url', type: 'url', required: true },
        { name: 'ativo', type: 'bool' },
        { name: 'ordem', type: 'number' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_extracoes_feeds_url ON extracoes_feeds (url)'],
    })
    app.save(feeds)

    // ---------- prompt ----------
    const prompt = new Collection({
      name: 'extracoes_prompt',
      type: 'base',
      ...regras,
      fields: [
        { name: 'id_bloco', type: 'text', required: true },
        { name: 'conteudo', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_extracoes_prompt_bloco ON extracoes_prompt (id_bloco)'],
    })
    app.save(prompt)

    // ---------- noticias ----------
    const noticias = new Collection({
      name: 'extracoes_noticias',
      type: 'base',
      ...regras,
      fields: [
        { name: 'id_noticia', type: 'text', required: true },
        { name: 'data_captura', type: 'date' },
        { name: 'veiculo', type: 'text' },
        { name: 'titulo', type: 'text' },
        { name: 'url', type: 'url' },
        { name: 'data_publicacao', type: 'date' },
        { name: 'autor', type: 'text' },
        { name: 'texto', type: 'text' },
        { name: 'hash_conteudo', type: 'text' },
        {
          name: 'status_extracao',
          type: 'select',
          maxSelect: 1,
          values: ['pendente', 'extraida', 'ignorada'],
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_extracoes_noticias_id ON extracoes_noticias (id_noticia)',
        'CREATE UNIQUE INDEX idx_extracoes_noticias_url ON extracoes_noticias (url)',
        'CREATE INDEX idx_extracoes_noticias_hash ON extracoes_noticias (hash_conteudo)',
      ],
    })
    app.save(noticias)

    // ---------- fatos ----------
    const fatos = new Collection({
      name: 'extracoes_fatos',
      type: 'base',
      ...regras,
      fields: [
        { name: 'id_fato', type: 'text', required: true },
        { name: 'id_noticia', type: 'text', required: true },
        { name: 'url', type: 'url' },
        { name: 'veiculo', type: 'text' },
        { name: 'data_extracao', type: 'date' },
        { name: 'fato_principal', type: 'text' },
        { name: 'numeros_json', type: 'json' },
        { name: 'datas_json', type: 'json' },
        { name: 'qtd_numeros', type: 'number' },
        { name: 'atores', type: 'json' },
        { name: 'citacao', type: 'text' },
        { name: 'contexto', type: 'text' },
        { name: 'veiculo_citado', type: 'text' },
        {
          name: 'afirmacao_tipo',
          type: 'select',
          maxSelect: 1,
          values: ['fato', 'opiniao', 'misto', 'nao_encontrado'],
        },
        { name: 'campos_ausentes', type: 'json' },
        { name: 'confianca', type: 'number' },
        { name: 'versao_prompt', type: 'text' },
        { name: 'modelo', type: 'text' },
        { name: 'tokens_total', type: 'number' },
        { name: 'status_fato', type: 'select', maxSelect: 1, values: ['extraido', 'revisar'] },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_extracoes_fatos_id ON extracoes_fatos (id_fato)',
        'CREATE INDEX idx_extracoes_fatos_noticia ON extracoes_fatos (id_noticia)',
      ],
    })
    app.save(fatos)

    // ---------- erros ----------
    const erros = new Collection({
      name: 'extracoes_erros',
      type: 'base',
      ...regras,
      fields: [
        { name: 'id_noticia', type: 'text' },
        { name: 'timestamp', type: 'date' },
        {
          name: 'etapa',
          type: 'select',
          maxSelect: 1,
          values: ['http', 'parse_json', 'gravacao', 'extracao'],
        },
        { name: 'codigo_erro', type: 'text' },
        { name: 'mensagem', type: 'text' },
        { name: 'payload_bruto', type: 'text' },
        { name: 'resolvido', type: 'bool' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_extracoes_erros_ts ON extracoes_erros (timestamp DESC)'],
    })
    app.save(erros)

    // ---------- seed ----------
    for (let i = 0; i < CONFIGS.length; i++) {
      const r = new Record(app.findCollectionByNameOrId('extracoes_config'))
      r.set('chave', CONFIGS[i][0])
      r.set('valor', CONFIGS[i][1])
      r.set('observacao', CONFIGS[i][2])
      app.save(r)
    }

    const FEEDS = [
      ['Exame', 'https://exame.com/feed/', 1],
      ['InfoMoney', 'https://www.infomoney.com.br/feed/', 2],
    ]
    for (let i = 0; i < FEEDS.length; i++) {
      const r = new Record(app.findCollectionByNameOrId('extracoes_feeds'))
      r.set('nome', FEEDS[i][0])
      r.set('url', FEEDS[i][1])
      r.set('ativo', true)
      r.set('ordem', FEEDS[i][2])
      app.save(r)
    }

    const p1 = new Record(app.findCollectionByNameOrId('extracoes_prompt'))
    p1.set('id_bloco', 'SISTEMA')
    p1.set('conteudo', PROMPT_SISTEMA)
    app.save(p1)

    const p2 = new Record(app.findCollectionByNameOrId('extracoes_prompt'))
    p2.set('id_bloco', 'USUARIO')
    p2.set('conteudo', PROMPT_USUARIO)
    app.save(p2)
  },
  (app) => {
    const nomes = [
      'extracoes_fatos',
      'extracoes_noticias',
      'extracoes_erros',
      'extracoes_prompt',
      'extracoes_feeds',
      'extracoes_config',
    ]
    for (let i = 0; i < nomes.length; i++) {
      try {
        app.delete(app.findCollectionByNameOrId(nomes[i]))
      } catch (_) {}
    }
  },
)
