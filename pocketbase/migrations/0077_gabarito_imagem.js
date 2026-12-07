// GABARITO DA IMAGEM PASSA A MORAR NO BANCO (07/12, complemento da 0076).
//
// O QUE A PROVA MOSTROU
//   A 0076 semeou a receita nos 6 tipos e o gabarito do ElevenLabs. O do
//   Higgsfield não foi semeado porque NÃO EXISTE registro de provedor para ele:
//   a chave vive nos segredos e o adaptador falava direto com a API. Sem
//   provedor, não há onde pendurar o gabarito.
//
//   E havia um segundo erro meu: a ação de imagem se chama "imagem_cena", não
//   "imagem". O adaptador procurava por um nome que não existe.
//
// O QUE ESTA MIGRAÇÃO FAZ
//   1. Registra o Higgsfield como provedor (nível 3, chave nos segredos). É o
//      que ele já é de fato — só não estava declarado.
//   2. Declara as ações que ele atende (imagem_cena) e grava o gabarito.
//   3. Define o Higgsfield como padrão de imagem do cliente, para o plano de
//      mídia e o adaptador apontarem para o mesmo lugar.
//
// Nada disso muda o que sai na imagem: o gabarito semeado é EXATAMENTE o payload
// que o adaptador já mandava. A diferença é que agora é dado editável.
//
// Idempotente: só cria o que falta, só preenche gabarito vazio.
migrate(
  (app) => {
    function lerObjeto(valor) {
      if (valor === null || valor === undefined || valor === '') return null
      try {
        const o = JSON.parse(String(valor))
        return o && typeof o === 'object' ? o : null
      } catch (_) {
        return null
      }
    }

    const GABARITO = {
      modo: 'assincrono',
      url: 'https://api.higgsfield.ai/{{modelo}}',
      metodo: 'POST',
      autenticacao: 'Key {{key_id}}:{{key_secret}}',
      corpo: {
        prompt: '{{prompt}}',
        aspect_ratio: '{{aspect_ratio}}',
        rendering_speed: '{{rendering_speed}}',
      },
      url_status: 'https://api.higgsfield.ai/requests/{{request_id}}/status',
      campo_request_id: 'request_id',
      caminho_arquivo: ['images[0].url', 'result.url', 'result.image_url', 'url'],
      aspect_ratio: '4:5',
      rendering_speed_com_cena: 'DEFAULT',
      rendering_speed_tipografico: 'QUALITY',
      max_cenas: 10,
      tentativas: 30,
      intervalo_ms: 3000,
      prazo_ms: 150000,
      timeout_submissao_s: 40,
      timeout_status_s: 25,
      origem: 'semeado do adaptador de 07/12/2026',
    }

    // ---- 1) Provedor
    let provedor = null
    try {
      const achados = app.findRecordsByFilter('provedores', "nome ~ 'Higgsfield'", '', 1, 0)
      provedor = achados.length > 0 ? achados[0] : null
    } catch (_) {
      provedor = null
    }

    if (!provedor) {
      const col = app.findCollectionByNameOrId('provedores')
      provedor = new Record(col)
      provedor.set('nome', 'Higgsfield')
      provedor.set('nivel', '3')
      provedor.set('ativo', true)
      provedor.set('chave_ref', 'HIGGSFIELD_KEY_ID')
      provedor.set(
        'observacao',
        'Imagem e vídeo. Autentica em duas partes: KEY_ID:KEY_SECRET, ambos nos segredos.',
      )
      provedor.set('config', {
        modelo: 'ideogram/v4.0',
        origem: 'declarado em 07/12 — antes só existia nos segredos',
      })
      app.save(provedor)
      console.log('gabarito imagem: provedor Higgsfield criado')
    }

    // ---- 2) Ações que ele atende
    let acoes = []
    try {
      acoes = app.findRecordsByFilter('acoes_midia', "tipo_saida = 'imagem'", '', 20, 0)
    } catch (_) {
      acoes = []
    }
    // Se não achou por tipo_saida, cai na chave conhecida.
    if (acoes.length === 0) {
      try {
        acoes = app.findRecordsByFilter('acoes_midia', "chave = 'imagem_cena'", '', 1, 0)
      } catch (_) {
        acoes = []
      }
    }

    let semeados = 0
    for (let i = 0; i < acoes.length; i++) {
      const acao = acoes[i]
      let linha = null
      try {
        const achadas = app.findRecordsByFilter(
          'provedor_acao',
          "provedor = '" + provedor.id + "' && acao = '" + acao.id + "'",
          '',
          1,
          0,
        )
        linha = achadas.length > 0 ? achadas[0] : null
      } catch (_) {
        linha = null
      }

      if (!linha) {
        const col = app.findCollectionByNameOrId('provedor_acao')
        linha = new Record(col)
        linha.set('provedor', provedor.id)
        linha.set('acao', acao.id)
        linha.set('suporta', true)
        linha.set('modelo_padrao', 'ideogram/v4.0')
      }

      const atual = lerObjeto(linha.get('requisicao'))
      if (!atual || !atual.url) {
        linha.set('requisicao', GABARITO)
        semeados++
      }
      app.save(linha)
    }

    console.log('gabarito imagem: ' + String(semeados) + ' gabarito(s) semeados')

    // ---- 3) Padrão por cliente (só onde não existe)
    try {
      const clientes = app.findRecordsByFilter('clientes', '', '', 100, 0)
      for (let c = 0; c < clientes.length; c++) {
        const clienteId = clientes[c].id
        for (let i = 0; i < acoes.length; i++) {
          const acao = acoes[i]
          let existe = 0
          try {
            existe = app.findRecordsByFilter(
              'provedor_acao_padrao',
              "cliente = '" + clienteId + "' && acao = '" + acao.id + "'",
              '',
              1,
              0,
            ).length
          } catch (_) {
            existe = 0
          }
          if (existe > 0) continue
          try {
            const col = app.findCollectionByNameOrId('provedor_acao_padrao')
            const novo = new Record(col)
            novo.set('cliente', clienteId)
            novo.set('acao', acao.id)
            novo.set('provedor', provedor.id)
            novo.set('ativo', true)
            app.save(novo)
            console.log('gabarito imagem: padrao criado para o cliente ' + clienteId)
          } catch (err) {
            console.log('gabarito imagem: padrao nao criado: ' + String(err))
          }
        }
      }
    } catch (err) {
      console.log('gabarito imagem: padrao pulado: ' + String(err))
    }
  },
  (app) => {
    // DOWN: não apaga o provedor nem o padrão — são configuração viva, e apagar
    // provedor em uso quebraria a geração. Só o gabarito é removido.
    try {
      const linhas = app.findRecordsByFilter('provedor_acao', '', '', 100, 0)
      for (let i = 0; i < linhas.length; i++) {
        const rec = linhas[i]
        let req = null
        try {
          req = JSON.parse(String(rec.get('requisicao') || 'null'))
        } catch (_) {
          req = null
        }
        if (req && String(req.url || '').indexOf('higgsfield') >= 0) {
          rec.set('requisicao', null)
          app.save(rec)
        }
      }
    } catch (_) {}
  },
)
