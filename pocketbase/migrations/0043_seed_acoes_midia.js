// Seed das ações de mídia e do mapa de papéis por tipo.
//
// As ações são o vocabulário mínimo que os seis tipos cadastrados precisam.
// Nenhum nome de provedor aparece aqui: quem executa cada ação é cadastro.
//
// IDs fixos para o seed ser idempotente e para o mapa de papéis poder apontar
// para a ação sem depender da ordem de criação.
migrate(
  (app) => {
    const ACOES = [
      {
        id: 'acaoimgcena0001',
        chave: 'imagem_cena',
        nome: 'Imagem de cena',
        tipo_saida: 'imagem',
        descricao: 'Ilustração de objeto, lugar ou situação. Nunca rosto de pessoa.',
        ordem: 1,
      },
      {
        id: 'acaovideocena01',
        chave: 'video_cena',
        nome: 'Vídeo de cena',
        tipo_saida: 'video',
        descricao: 'Movimento de câmera sobre objeto ou lugar. Sem pessoa.',
        ordem: 2,
      },
      {
        id: 'acaovideopess01',
        chave: 'video_pessoa',
        nome: 'Vídeo de pessoa',
        tipo_saida: 'video',
        descricao: 'Uma pessoa falando para a câmera. Exige foto real como origem.',
        ordem: 3,
      },
      {
        id: 'acaonarracao001',
        chave: 'narracao',
        nome: 'Narração',
        tipo_saida: 'audio',
        descricao: 'Voz sintética sobre o texto aprovado.',
        ordem: 4,
      },
      {
        id: 'acaomusica00001',
        chave: 'musica',
        nome: 'Música',
        tipo_saida: 'audio',
        descricao: 'Trilha de fundo, quando o tipo pedir.',
        ordem: 5,
      },
      {
        id: 'acaoefeito00001',
        chave: 'efeito',
        nome: 'Efeito sonoro',
        tipo_saida: 'audio',
        descricao: 'Som pontual de transição ou ambiente.',
        ordem: 6,
      },
      {
        id: 'acaotexto000001',
        chave: 'texto',
        nome: 'Texto e roteiro',
        tipo_saida: 'texto',
        descricao: 'Redação, roteiro e distribuição nas peças.',
        ordem: 7,
      },
    ]

    for (let i = 0; i < ACOES.length; i++) {
      const a = ACOES[i]
      let existe
      try {
        existe = app.findRecordById('acoes_midia', a.id)
      } catch (_) {
        existe = null
      }
      if (existe) continue
      const rec = new Record(app.findCollectionByNameOrId('acoes_midia'))
      rec.set('id', a.id)
      rec.set('chave', a.chave)
      rec.set('nome', a.nome)
      rec.set('tipo_saida', a.tipo_saida)
      rec.set('descricao', a.descricao)
      rec.set('ordem', a.ordem)
      rec.set('ativo', true)
      app.save(rec)
    }

    // ------------------------------------------------------------------
    // midia_por_papel dos seis tipos.
    //
    // Os tipos foram cadastrados antes de existir a noção de ação de mídia.
    // Aqui eles recebem o mapa que já era implícito em papeis_com_imagem,
    // e cada papel tipográfico fica com string vazia.
    //
    // Só grava em quem está vazio: não sobrescreve o que o Carlos editou.
    // ------------------------------------------------------------------
    const MAPA = {
      carrossel: {
        capa: 'imagem_cena',
        contexto: 'imagem_cena',
        leitura: '',
        consequencia: 'imagem_cena',
        virada: '',
        assinatura: '',
        cta: '',
      },
      estatico: { capa: 'imagem_cena' },
      Artigo: {
        titulo: '',
        subtitulo: '',
        contexto: '',
        leitura: '',
        mecanismo: '',
        contraponto: '',
        fecho: '',
      },
      Reels: {
        gancho: 'video_cena',
        problema: 'video_cena',
        virada: '',
        fechamento: '',
      },
      'filme 3s + carrossel': {
        filme: 'video_cena',
        capa: 'imagem_cena',
        contexto: '',
        leitura: '',
        consequencia: 'imagem_cena',
        virada: '',
        assinatura: '',
        cta: '',
      },
      'outdoor com voz': { frase: 'imagem_cena', narracao: 'narracao' },
    }

    const nomes = Object.keys(MAPA)
    for (let i = 0; i < nomes.length; i++) {
      const nome = nomes[i]
      let rec
      try {
        rec = app.findFirstRecordByData('tipos_criativo', 'nome', nome)
      } catch (_) {
        continue
      }
      if (!rec) continue
      const atual = rec.get('midia_por_papel')
      // Só preenche quando está vazio (objeto sem chave ou null).
      const vazio = !atual || Object.keys(atual || {}).length === 0
      if (vazio) {
        rec.set('midia_por_papel', MAPA[nome])
        app.save(rec)
      }
    }
  },
  (app) => {
    // Dado de configuracao: reverter nao apaga o que o usuario escreveu.
  },
)
