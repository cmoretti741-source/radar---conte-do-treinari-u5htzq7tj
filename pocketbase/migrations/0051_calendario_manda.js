// O CALENDÁRIO MANDA NO DISPARO.
//
// Decisão do Carlos em 30/11, com o print na mão: ele ligou SÓ a segunda
// (Carrossel · Prova) e o motor continuou gerando artigo, carrossel e estático
// nos quatro canais, todo dia agendado. O calendário era decorativo.
//
// Correção em duas regras:
//   R-A: se não existe linha ATIVA no calendário para o dia de hoje, o disparo
//        NÃO gera nada. O calendário vira o liga/desliga do dia.
//   R-B: quando existe, o formato e o pilar de cada variante saem do calendário,
//        não da tabela fixa por rede social.
//
// A tabela `porRede` continua existindo como PADRÃO, para quando a linha não
// traz formato/pilar — mas deixa de vencer a configuração.
//
// Fuso: o agendador roda às 12:00 UTC, que é 09:00 em São Paulo. O dia da
// semana tem que ser calculado em Brasília; calcular em UTC daria o dia certo
// hoje por coincidência, e errado à noite.
migrate(
  (app) => {
    // ------------------------------------------------------------------
    // 1) Marca que o calendário passou a valer — visível na tela de Config.
    // ------------------------------------------------------------------
    try {
      const cliente = app.findFirstRecordByFilter('clientes', "tipo = 'proprio'")
      const obs = String(cliente.getString('observacao') || '')
      if (obs.indexOf('calendario manda') < 0) {
        cliente.set(
          'observacao',
          (obs ? obs + ' ' : '') +
            '[30/11] calendario manda no disparo: dia sem linha ativa nao gera nada; formato e pilar vem da linha.',
        )
        app.save(cliente)
      }
    } catch (_) {
      // Cliente ausente não impede a regra, que vive no hook.
    }

    // ------------------------------------------------------------------
    // 2) Conferência: quanto o calendário tem ligado por dia.
    //    Não altera nada — só deixa o estado visível se alguém olhar o banco.
    // ------------------------------------------------------------------
    try {
      const linhas = app.findRecordsByFilter('calendario_publicacao', '', 'dia_semana', 0, 0)
      for (let i = 0; i < linhas.length; i++) {
        const l = linhas[i]
        if (!l.getBool('ativo')) continue
        const dia = l.getString('dia_semana')
        const fmt = l.getString('formato')
        const pil = l.getString('pilar')
        $app.logger().info('calendario ativo', 'dia', dia, 'formato', fmt, 'pilar', pil)
      }
    } catch (_) {}
  },
  (app) => {
    // Configuração: reverter não apaga o que o usuário ligou.
  },
)
