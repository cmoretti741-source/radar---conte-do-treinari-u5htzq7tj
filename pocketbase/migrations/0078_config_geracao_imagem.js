// GERAÇÃO DE IMAGEM COMO DADO — pedido do Carlos, 08/12: os elementos de
// geração de criativo (template do prompt de imagem, cores e tipografia da
// marca, parâmetros da chamada ao Higgsfield) saem do código e viram registro
// em /painel/config, aba Geração de imagem.
//
// É a MESMA receita que já estava em três lugares espelhados
// (gerar_imagem_briefing.js, gerar_peca_teste.js e src/lib/higgsfield.ts) — a
// partir daqui a fonte de verdade é ESTA coleção e o código só lê.
//
// O valor semeado é EXATAMENTE o template que os três caminhos usavam, com UMA
// exceção: "minimal subtle warm gold accents" vira proibição explícita de
// linhas, formas e ornamentos decorativos no fundo das lâminas tipográficas
// (pedido do Carlos para endurecer o trecho vago).
//
// Idempotente: em banco vazio cria a coleção e semeia; em banco com registro,
// nada.
migrate(
  (app) => {
    // ---- 1) Coleção ------------------------------------------------------
    // Campos text longos usam max (chars), NÃO maxSize (o TextField ignora
    // maxSize e deixa o default de 5000) — padrão das skills (20.000 chars).
    let col = null
    try {
      col = app.findCollectionByNameOrId('config_geracao_imagem')
    } catch (_) {
      col = null
    }
    if (!col) {
      col = new Collection({
        name: 'config_geracao_imagem',
        type: 'base',
        listRule: "@request.auth.id != ''",
        viewRule: "@request.auth.id != ''",
        createRule: "@request.auth.id != ''",
        updateRule: "@request.auth.id != ''",
        deleteRule: "@request.auth.id != ''",
        fields: [
          { name: 'nome', type: 'text', max: 200 },
          { name: 'template_com_cena', type: 'text', max: 20000 },
          { name: 'template_tipografico', type: 'text', max: 20000 },
          { name: 'template_texto', type: 'text', max: 20000 },
          { name: 'template_fecho', type: 'text', max: 20000 },
          { name: 'cor_fundo', type: 'text', max: 60 },
          { name: 'cor_destaque', type: 'text', max: 60 },
          { name: 'cor_texto', type: 'text', max: 60 },
          { name: 'tipografia_peso', type: 'text', max: 60 },
          { name: 'tipografia_estilo', type: 'text', max: 60 },
          { name: 'tipografia_caixa_alta', type: 'bool' },
          { name: 'tipografia_descricao', type: 'text', max: 300 },
          { name: 'posicao_texto', type: 'text', max: 120 },
          { name: 'modelo_padrao', type: 'text', max: 120 },
          { name: 'aspect_ratio', type: 'text', max: 20 },
          { name: 'rendering_speed_com_cena', type: 'text', max: 30 },
          { name: 'rendering_speed_tipografico', type: 'text', max: 30 },
          { name: 'observacao', type: 'text', max: 2000 },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE INDEX idx_cfgimg_nome ON config_geracao_imagem (nome)'],
      })
      app.save(col)
      console.log('config_geracao_imagem: coleção criada')
    }

    // ---- 2) Campos de EXCEÇÃO por tipo de criativo ----------------------
    // Preenchido, sobrepõe o global só para aquele tipo. Opcional por campo:
    // vazio = usa o global.
    const tipos = app.findCollectionByNameOrId('tipos_criativo')
    function garanteCampo(nome, construtor) {
      if (tipos.fields.getByName(nome)) return
      tipos.fields.add(construtor)
    }
    garanteCampo('img_modelo', new TextField({ name: 'img_modelo', max: 120 }))
    garanteCampo('img_aspect_ratio', new TextField({ name: 'img_aspect_ratio', max: 20 }))
    garanteCampo('img_rendering_speed', new TextField({ name: 'img_rendering_speed', max: 30 }))
    app.save(tipos)
    console.log('config_geracao_imagem: exceção por tipo verificada em tipos_criativo')

    // ---- 3) Seed: um registro único com os valores ATUAIS do código ----
    try {
      const existentes = app.findRecordsByFilter('config_geracao_imagem', '', '', 1, 0)
      if (existentes.length > 0) {
        console.log('config_geracao_imagem: registro já existe — nada semeado')
        return
      }
    } catch (_) {}

    const rec = new Record(app.findCollectionByNameOrId('config_geracao_imagem'))
    rec.set('nome', 'Geração de imagem — Treinari')
    rec.set(
      'template_com_cena',
      'Editorial vertical {aspect_ratio} Instagram post. Scene: {cena}. ' +
        'Brand palette: deep black {cor_fundo}, warm gold {cor_destaque} and off-white; ' +
        'cinematic soft light.',
    )
    rec.set(
      'template_tipografico',
      'Editorial vertical {aspect_ratio} Instagram post. Flat solid {cor_fundo} background, ' +
        'smooth even lighting, no photographic scene, no decorative lines, shapes or ornaments ' +
        'in the background.',
    )
    rec.set(
      'template_texto',
      'Render the exact Portuguese text "{texto}" in {tipografia}, {posicao_texto}, ' +
        'high contrast against a calm area of the background. Spell every word and accent ' +
        'exactly as written, complete words, sharp and legible, no cropped text.',
    )
    rec.set(
      'template_fecho',
      'No other text anywhere in the image: no logo, no numbers, no watermark, no address, ' +
        'no phone, no link, no signature.',
    )
    rec.set('cor_fundo', '#1a1a1a')
    rec.set('cor_destaque', '#c8a165')
    rec.set('cor_texto', 'white')
    rec.set('tipografia_peso', 'bold')
    rec.set('tipografia_estilo', 'condensed sans-serif')
    rec.set('tipografia_caixa_alta', true)
    rec.set('tipografia_descricao', 'large')
    rec.set('posicao_texto', 'lower third of the frame')
    rec.set('modelo_padrao', 'ideogram/v4.0')
    rec.set('aspect_ratio', '4:5')
    rec.set('rendering_speed_com_cena', 'DEFAULT')
    rec.set('rendering_speed_tipografico', 'QUALITY')
    rec.set(
      'observacao',
      'Registro único da geração de imagem. A edição em /painel/config troca o que ' +
        'era fixo no código — sem deploy, sem mexer no adaptador.',
    )
    app.save(rec)
    console.log('config_geracao_imagem: registro semeado')
  },
  (app) => {
    // DOWN: só apaga a coleção nova. Os campos de exceção em tipos_criativo
    // ficam — remover campo de tipo pode quebrar briefing gravado.
    try {
      const col = app.findCollectionByNameOrId('config_geracao_imagem')
      app.delete(col)
    } catch (_) {}
  },
)
