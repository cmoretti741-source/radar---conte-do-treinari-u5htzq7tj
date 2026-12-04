// Aprovacao da variante e o gatilho unico do preenchimento de
// "Instrucoes para o criativo".
//
// Regras (especificacao do Carlos):
//  1. Ao virar "aprovado", a variante busca o tipo de criativo vinculado.
//  2. Recupera o campo "skill" do tipo.
//  3. Usa esse valor como base do texto de instrucoes.
//  4. Grava o texto na propria variante, no mesmo evento.
//  5. Se o tipo nao tem skill cadastrada, a aprovacao e BLOQUEADA: erro
//     explicito, o item continua na fila e nunca fica aprovado sem
//     instrucoes.
//
// EXCECAO (v0.0.314): ARTIGO nao gera instrucoes de criativo. O artigo ja sai
// completo pela skill do tipo no motor de disparo — o produto final e o proprio
// campo "texto" (copiado/baixado como .txt para o LinkedIn). Nao existe bloco
// de paragrafos a jusante consumindo instrucoes, seria IA desperdicada.
// Detecta artigo pelo formato ou pela saida "texto" do tipo vinculado.
//
// Alterar a skill do tipo depois NAO reprocessa noticia aprovada: so dispara
// quando o status anterior era rascunho (ou descartado re-aprovado), nunca
// quando ja era aprovado/publico.
//
// Variantes sem tipo_criativo vinculado (as antigas nasceram antes de o motor
// gravar o vinculo): a skill e resolvida pelo FORMATO da variante — o nome do
// tipo de criativo ativo casa com o formato (carrossel/artigo/estatico/reel),
// sem acento, sem pontuacao, case-insensitive. Sem skill nem pelo formato, a
// aprovacao continua bloqueada com erro explicito.
onRecordUpdate((e) => {
  const rec = e.record
  const novoStatus = rec.getString('status')

  // So e aprovacao quando o status MUDA para aprovado. Re-salvar um item ja
  // aprovado (marcar publicado, editar texto) nao reprocessa: o texto
  // persistido na variante e a referencia valida para a geracao.
  const statusAnterior = rec.original().getString('status')
  if (novoStatus !== 'aprovado' || statusAnterior === 'aprovado') {
    e.next()
    return
  }

  // EXCECAO ARTIGO: aprovado direto, sem gerar instrucoes de criativo. O
  // artigo e detectado pelo formato da variante ou pela saida "texto" do tipo
  // vinculado (mesma resolucao de tipo usada abaixo).
  function ehArtigo() {
    if (chave(rec.getString('formato')) === 'artigo') return true
    const tipoId = rec.getString('tipo_criativo')
    if (tipoId === '') return false
    try {
      const tipo = $app.findRecordById('tipos_criativo', tipoId)
      if (chave(tipo.getString('saida')) === 'texto') return true
      return chave(tipo.getString('nome')) === 'artigo'
    } catch (_) {
      return false
    }
  }

  const enviado = String(rec.getString('instrucoes_criativo') || '').trim()

  function semAcento(s) {
    const mapa = {
      á: 'a',
      à: 'a',
      ã: 'a',
      â: 'a',
      ä: 'a',
      é: 'e',
      è: 'e',
      ê: 'e',
      ë: 'e',
      í: 'i',
      ì: 'i',
      î: 'i',
      ï: 'i',
      ó: 'o',
      ò: 'o',
      õ: 'o',
      ô: 'o',
      ö: 'o',
      ú: 'u',
      ù: 'u',
      û: 'u',
      ü: 'u',
      ç: 'c',
      ñ: 'n',
    }
    let saida = ''
    const baixo = String(s).toLowerCase()
    for (let i = 0; i < baixo.length; i++) {
      const c = baixo.charAt(i)
      saida += mapa[c] !== undefined ? mapa[c] : c
    }
    return saida
  }

  function chave(s) {
    return semAcento(String(s || '')).replace(/[^a-z0-9]/g, '')
  }

  // Skill pelo vinculo direto; sem vinculo (ou sem skill nele), busca o tipo
  // de criativo ativo cujo nome casa com o FORMATO da variante.
  function acharSkill() {
    const tipoId = rec.getString('tipo_criativo')
    let nomeTipo = ''
    if (tipoId !== '') {
      try {
        const tipo = $app.findRecordById('tipos_criativo', tipoId)
        nomeTipo = tipo.getString('nome')
        const skill = String(tipo.getString('skill') || '').trim()
        if (skill !== '') return { skill: skill, nomeTipo: nomeTipo }
      } catch (_) {
        nomeTipo = ''
      }
    }
    const formato = chave(rec.getString('formato'))
    if (formato === '') return { skill: '', nomeTipo: nomeTipo }
    const alvo = formato === 'reel' ? ['reel', 'reels'] : [formato]
    const tipos = $app.findRecordsByFilter('tipos_criativo', 'ativo = true', '', 0, 0)
    for (let i = 0; i < tipos.length; i++) {
      const nome = chave(tipos[i].getString('nome'))
      const casa = alvo.some(function (c) {
        return nome === c || nome.indexOf(c) === 0 || c.indexOf(nome) === 0
      })
      const skill = String(tipos[i].getString('skill') || '').trim()
      if (casa && skill !== '') return { skill: skill, nomeTipo: tipos[i].getString('nome') }
    }
    return { skill: '', nomeTipo: nomeTipo }
  }

  const achado = acharSkill()

  // Artigo: nenhum trabalho de briefing acontece — instrucoes nao sao gravadas
  // nem sobrescritas. A aprovacao segue normal, o card vai para Aprovados.
  if (ehArtigo()) {
    e.next()
    return
  }

  if (achado.skill === '') {
    // Bloqueia a aprovacao: nada e gravado e o item permanece na fila.
    throw new BadRequestError(
      'Sem skill no tipo de criativo' +
        (achado.nomeTipo ? ' ("' + achado.nomeTipo + '")' : '') +
        '. Cadastre a skill do tipo de criativo na Configuracao antes de aprovar.',
    )
  }

  // Texto enviado pela tela de aprovacao (revisado pelo usuario) prevalece;
  // sem texto enviado, grava a skill resolvida como antes.
  rec.set('instrucoes_criativo', enviado !== '' ? enviado : achado.skill)
  e.next()
}, 'variantes')
