// REGRAS DE TEXTO EDITÁVEIS PELA TELA (pedido do Carlos, 01/12).
//
// "Nas configurações, crie uma opção onde, sem ter que mexer no código, eu
// possa inserir frases, palavras, situações permitidas e proibidas. Assim vou
// treinando a IA."
//
// Hoje treinar a IA exige eu editar a skill do tipo. Isso não escala: ele tem
// que me chamar para cada ajuste de palavra.
//
// Esta coleção é o caderno de regras dele. Cada linha é UMA regra:
//   tipo            proibida | permitida
//   alvo            palavra | frase | situacao
//   termo           a palavra ou frase (para palavra e frase)
//   instrucao       como agir (para situacao)
//   o_que_fazer     remover | trocar | avisar
//   substituir_por  texto que entra no lugar (quando o_que_fazer = trocar)
//   tipos           vazio = todos os tipos; ou lista separada por virgula
//   contexto        para o prompt da IA: "por que" / "quando"
//   ativo           só as ativas valem
//
// O motor lê esta coleção a cada geração: manda as regras no prompt e aplica
// as de palavra/frase no texto final. Sem publicar código de novo.
migrate(
  (app) => {
    const clienteId = app.findCollectionByNameOrId('clientes').id

    const col = new Collection({
      name: 'regras_texto',
      type: 'base',
      // Mesmas regras de acesso das outras configurações: usuário logado.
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
          collectionId: clienteId,
          maxSelect: 1,
          cascadeDelete: true,
        },
        {
          name: 'tipo',
          type: 'select',
          required: true,
          maxSelect: 1,
          values: ['proibida', 'permitida'],
        },
        {
          name: 'alvo',
          type: 'select',
          required: true,
          maxSelect: 1,
          values: ['palavra', 'frase', 'situacao'],
        },
        // A palavra ou a frase. Para "situacao" pode ficar vazio e o texto
        // vai em `instrucao`.
        { name: 'termo', type: 'text', max: 300 },
        { name: 'instrucao', type: 'text', max: 1200 },
        {
          name: 'o_que_fazer',
          type: 'select',
          maxSelect: 1,
          values: ['remover', 'trocar', 'avisar'],
        },
        { name: 'substituir_por', type: 'text', max: 300 },
        {
          name: 'tipos',
          type: 'text',
          max: 500,
          // Vazio = todos. Nomes separados por vírgula.
        },
        { name: 'contexto', type: 'text', max: 1000 },
        { name: 'ativo', type: 'bool' },
        { name: 'ordem', type: 'number' },
      ],
    })
    app.save(col)

    // ---------------------------------------------------------------------
    // SEMENTE: as regras que já estão no código, agora como dado editável.
    //
    // Não são duplicação: o código continua com a rede de segurança, mas a
    // partir daqui o Carlos vê e altera o que a IA recebe. Sem esta semente a
    // tela abriria vazia e ele não saberia o formato.
    // ---------------------------------------------------------------------
    const semente = [
      {
        tipo: 'proibida',
        alvo: 'situacao',
        termo: 'PESSOAS',
        instrucao:
          'Não fale de pessoas, emprego, demissão, desligamento, corte de pessoal, corte de equipe, enxugamento de quadro, redução de time, reduzir a folha ou "cortar gastos com gente". Não fale nem para negar: dizer "reduzir custos sem reduzir o headcount" também é falar do assunto.',
        o_que_fazer: 'remover',
        contexto:
          'Só entra quando a matéria já trata disso. Se a fonte fala de custo, eficiência, processo ou turno, fale só disso.',
        ordem: 1,
      },
      {
        tipo: 'proibida',
        alvo: 'situacao',
        termo: 'OFERTA',
        instrucao:
          'Não ofereça nada: nem guia, e-book, planilha, checklist, diagnóstico gratuito, mentoria ou "material exclusivo". Nem "comente PALAVRA e receba", nem "chama no WhatsApp", nem "link na bio", nem convite para conversar.',
        o_que_fazer: 'remover',
        contexto:
          'O CTA só entra quando o pedido daquela peça disser qual é. Sem esse pedido, o texto termina no conteúdo.',
        ordem: 2,
      },
      {
        tipo: 'proibida',
        alvo: 'situacao',
        termo: 'AÇÃO DO AUTOR',
        instrucao:
          'Não invente ação, escolha ou erro do autor: "uma vez eu fiz", "eu já cortei", "um erro que cometi", "quando eu tentei", "na minha empresa fizemos", "certa vez percebi". A primeira pessoa serve para opinião declarada, nunca para experiência vivida.',
        o_que_fazer: 'remover',
        contexto:
          'Se a frase precisa de um caso pessoal para funcionar, tire a primeira pessoa e escreva o mecanismo.',
        ordem: 3,
      },
      {
        tipo: 'proibida',
        alvo: 'situacao',
        termo: 'CITAÇÃO DE ANO',
        instrucao:
          'Não cite ano que não esteja na matéria. Ano fora da fonte é invenção, mesmo quando parece verdade.',
        o_que_fazer: 'remover',
        contexto: '',
        ordem: 4,
      },
      {
        tipo: 'permitida',
        alvo: 'situacao',
        termo: 'GEMBA',
        instrucao:
          'Use "Gemba" no lugar de "chão de fábrica", "planta" ou "linha de produção". O texto é generalista: fábrica, logística, comércio e agro.',
        o_que_fazer: 'avisar',
        contexto: 'O Carlos não quer passar a impressão de que só trabalhamos com fábrica.',
        ordem: 5,
      },
    ]

    let criadas = 0
    for (let i = 0; i < semente.length; i++) {
      const r = semente[i]
      const rec = new Record(app.findCollectionByNameOrId('regras_texto'))
      rec.set('cliente', clienteId)
      rec.set('tipo', r.tipo)
      rec.set('alvo', r.alvo)
      rec.set('termo', r.termo)
      rec.set('instrucao', r.instrucao)
      rec.set('o_que_fazer', r.o_que_fazer)
      rec.set('contexto', r.contexto)
      rec.set('ativo', true)
      rec.set('ordem', r.ordem)
      try {
        app.save(rec)
        criadas++
      } catch (_) {}
    }

    console.log('regras_texto: colecao criada, ' + criadas + ' regra(s) semeada(s)')
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('regras_texto'))
    } catch (_) {}
  },
)
