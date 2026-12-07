// RECEITA DO TIPO E GABARITO DO PROVEDOR (pedido do Carlos, 07/12).
//
// O PROBLEMA
//   Instrução de peça, teto de palavras, modelo de imagem, proporção e ajuste de
//   voz estavam ESCRITOS NO CÓDIGO. Como o Radar passa a ser produto único
//   (vários clientes no mesmo sistema), cada cliente que quisesse regra própria
//   exigia publicação de código para todos. Cinco clientes, cinco exceções.
//
// O QUE ESTA MIGRAÇÃO FAZ — só estrutura. NÃO muda comportamento:
//
//   1. tipos_criativo.receita        (JSON)  -> a receita do tipo como DADO:
//        instrucao_por_papel : {papel: frase | {eu, nos}} — o que cada peça faz
//        distribuicao        : tetos de palavra e durações
//        proibicoes          : o que a IA nunca pode fazer
//        papeis_conteudo     : quais papéis recebem parágrafo do corpo
//      Semeada com o texto EXATO que hoje está em INSTRUCAO_POR_PAPEL, então o
//      briefing sai igual ao de hoje. Quem quiser mudar, edita na tela.
//
//   2. tipos_criativo.receita_versao (number) -> versão da receita. Regra que
//      já gerou peça não é sobrescrita em silêncio: a peça guarda a versão com
//      que foi montada.
//
//   3. provedor_acao.requisicao      (JSON)  -> o gabarito da chamada ao
//      fornecedor: endereço, método, autenticação, corpo, campos de espera.
//      O adaptador passa a LER isso em vez de carregar constante no código.
//      Alimentado para ElevenLabs (narração) e Higgsfield (imagem).
//
// POR QUE ESTA MIGRAÇÃO NÃO PODE QUEBRAR NADA
//   Os hooks leem o campo NOVO e, se ele estiver vazio, usam o valor que já
//   estava no código. Assim a migração entra sem depender de ordem de deploy, e
//   a receita pode ser apagada de um tipo sem derrubar a geração.
//
// Idempotente: só grava receita onde não há receita.
migrate(
  (app) => {
    // ------------------------------------------------------------------
    // 1) Campos novos
    // ------------------------------------------------------------------
    const tipos = app.findCollectionByNameOrId('tipos_criativo')
    try {
      tipos.fields.add(new JSONField({ name: 'receita', maxSize: 200000 }))
    } catch (err) {
      console.log('receita: campo receita ja existe — seguindo')
    }
    try {
      tipos.fields.add(new NumberField({ name: 'receita_versao' }))
    } catch (err) {
      console.log('receita: campo receita_versao ja existe — seguindo')
    }
    app.save(tipos)

    const pa = app.findCollectionByNameOrId('provedor_acao')
    try {
      pa.fields.add(new JSONField({ name: 'requisicao', maxSize: 200000 }))
    } catch (err) {
      console.log('receita: campo requisicao ja existe — seguindo')
    }
    app.save(pa)

    // ------------------------------------------------------------------
    // 2) Receita semeada = o texto que hoje está no hook
    // ------------------------------------------------------------------
    // A instrução de assinatura era condicional à voz ("eu" = foto real,
    // "nos" = assinatura Treinari). Na receita vira objeto {eu, nos} — o hook
    // escolhe pela voz da variante, com o texto EXATO de cada caso.
    const INSTRUCAO = {
      capa: 'A imagem nao leva texto. Capa reprovada se servisse a qualquer outro consultor do mesmo tema.',
      contexto: 'Uma ideia por peca. Se precisar de "e" ou "mas", sao duas pecas.',
      leitura: 'Aqui entra a opiniao — e o que diferencia esta peca.',
      consequencia: 'Sem numero inventado. Se nao ha numero real, escreva sem numero.',
      virada: 'Acao concreta, nao conselho generico.',
      contraponto: 'Traga a objecao mais provavel e responda de frente.',
      gancho: 'Tres primeiros segundos. Se nao para o dedo, o resto nao existe.',
      problema: 'Objeto concreto do chao de fabrica, nao conceito.',
      fechamento: 'A frase que ele repete na reuniao de segunda.',
      assinatura: {
        eu: 'Se a peca pede o Carlos, e FOTO REAL, nunca gerada por IA.',
        nos: 'Voz "nos": assinatura Treinari.',
      },
      cta: 'CTA e chamada em TEXTO na peca. Proibido numero de telefone, link ou @ na imagem.',
      filme: 'Tres segundos, camera em movimento sobre o objeto. Sem fala, sem texto.',
      frase: 'Ate 8 palavras. Precisa fazer sentido sozinha no feed.',
      narracao: 'Quinze segundos, no maximo 40 palavras, voz de quem opera.',
      titulo: 'Afirmacao especifica, nunca pergunta generica.',
      mecanismo: 'Como o custo aparece na pratica, passo a passo, sem jargao.',
      fala: 'Frase curta, uma ideia por respiracao, portugues falado.',
      fecho: 'A sintese: a frase que fica.',
    }

    const DISTRIBUICAO = {
      max_palavras_peca: 25,
      max_palavras_tela: 8,
      max_palavras_frase: 120,
      duracao_padrao_s: 8,
      duracao_abertura_s: 3,
      duracao_fecho_s: 6,
    }

    const PROIBICOES = [
      'Nao reescreva o texto aprovado: escolha e condense o que ja existe.',
      'Nunca invente fato, numero, data ou nome.',
      'Nunca escreva numero de telefone, link, @ ou QR code dentro da imagem.',
      'Nunca gere rosto de pessoa por IA.',
    ]

    const PAPEIS_CONTEUDO = [
      'leitura',
      'consequencia',
      'virada',
      'mecanismo',
      'contraponto',
      'problema',
      'fecho',
      'fechamento',
      'narracao',
    ]

    let semeados = 0
    let tipos_
    try {
      tipos_ = app.findRecordsByFilter('tipos_criativo', '', '', 0, 0)
    } catch (err) {
      console.log('receita: tipos_criativo indisponivel, nada a semear: ' + String(err))
      return
    }

    for (let i = 0; i < tipos_.length; i++) {
      const t = tipos_[i]
      let atual = null
      try {
        const bruto = t.get('receita')
        if (bruto !== null && bruto !== undefined && String(bruto) !== '') {
          atual = JSON.parse(String(bruto))
        }
      } catch (_) {
        atual = null
      }
      if (atual && typeof atual === 'object' && atual.instrucao_por_papel) continue

      t.set('receita', {
        instrucao_por_papel: INSTRUCAO,
        distribuicao: DISTRIBUICAO,
        proibicoes: PROIBICOES,
        papeis_conteudo: PAPEIS_CONTEUDO,
        origem: 'semeada da versao do codigo de 07/12/2026',
      })
      t.set('receita_versao', 1)
      app.save(t)
      semeados++
    }

    console.log('receita: ' + String(semeados) + ' tipo(s) semeados, versao 1')

    // ------------------------------------------------------------------
    // 3) Gabarito do provedor — ElevenLabs (narração) e Higgsfield (imagem)
    // ------------------------------------------------------------------
    const GABARITO_ELEVEN = {
      modo: 'direto',
      url: 'https://api.elevenlabs.io/v1/text-to-speech/{{voice_id}}',
      metodo: 'POST',
      cabecalhos: {
        'xi-api-key': '{{chave}}',
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      corpo: {
        text: '{{texto}}',
        model_id: '{{modelo}}',
        voice_settings: {
          stability: '{{voz.stability}}',
          similarity_boost: '{{voz.similarity_boost}}',
          style: '{{voz.style}}',
          use_speaker_boost: '{{voz.use_speaker_boost}}',
          speed: '{{voz.speed}}',
        },
      },
      modelo: 'eleven_multilingual_v2',
      limite_caracteres: 2000,
      timeout_s: 60,
      origem: 'semeado do adaptador de 07/12/2026',
    }

    const GABARITO_HIGGS = {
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

    // Grava o gabarito APENAS onde está vazio: se o Carlos já editou, não toca.
    // A ação é encontrada pela CHAVE, nunca por id fixo: id muda entre cópias.
    let gabaritos = 0
    const acoes = {}
    try {
      const achadas = app.findRecordsByFilter('acoes_midia', '', '', 0, 0)
      for (let i = 0; i < achadas.length; i++) {
        acoes[String(achadas[i].getString('chave'))] = achadas[i].id
      }
    } catch (err) {
      console.log('receita: acoes_midia indisponivel, sem gabarito: ' + String(err))
      return
    }

    let linhas
    try {
      linhas = app.findRecordsByFilter('provedor_acao', 'suporta = true', '', 0, 0)
    } catch (err) {
      console.log('receita: provedor_acao indisponivel: ' + String(err))
      return
    }

    for (let i = 0; i < linhas.length; i++) {
      const l = linhas[i]
      let existe = null
      try {
        const bruto = l.get('requisicao')
        if (bruto !== null && bruto !== undefined && String(bruto) !== '') {
          existe = JSON.parse(String(bruto))
        }
      } catch (_) {
        existe = null
      }
      if (existe && typeof existe === 'object' && existe.url) continue

      let provedor
      try {
        provedor = app.findRecordById('provedores', l.getString('provedor'))
      } catch (_) {
        continue
      }
      const nome = String(provedor.getString('nome') || '').toLowerCase()
      const acaoId = String(l.getString('acao'))

      const ehNarracao = acoes['narracao'] !== undefined && acaoId === acoes['narracao']
      const ehImagem = acoes['imagem'] !== undefined && acaoId === acoes['imagem']

      if (ehNarracao && nome.indexOf('elevenlabs') >= 0) {
        l.set('requisicao', GABARITO_ELEVEN)
        if (!String(l.getString('modelo_padrao') || '').trim())
          l.set('modelo_padrao', 'eleven_multilingual_v2')
        app.save(l)
        gabaritos++
      } else if (ehImagem && nome.indexOf('higgsfield') >= 0) {
        l.set('requisicao', GABARITO_HIGGS)
        if (!String(l.getString('modelo_padrao') || '').trim())
          l.set('modelo_padrao', 'ideogram/v4.0')
        app.save(l)
        gabaritos++
      }
    }

    console.log('receita: ' + String(gabaritos) + ' gabarito(s) semeados')
  },
  (app) => {
    // DOWN: remove a estrutura. A receita semeada é cópia do valor que continua
    // no código como reserva, então remover não perde informação viva.
    const tipos = app.findCollectionByNameOrId('tipos_criativo')
    tipos.fields.removeByName('receita')
    tipos.fields.removeByName('receita_versao')
    app.save(tipos)

    const pa = app.findCollectionByNameOrId('provedor_acao')
    pa.fields.removeByName('requisicao')
    app.save(pa)
  },
)
