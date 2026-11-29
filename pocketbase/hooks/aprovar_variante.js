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
// Alterar a skill do tipo depois NAO reprocessa noticia aprovada: so dispara
// quando o status anterior era rascunho (ou descartado re-aprovado), nunca
// quando ja era aprovado/publicado.
//
// Variantes sem tipo_criativo vinculado: a especificacao manda interromper
// quando "o tipo de criativo da noticia nao possui skill cadastrada" — sem
// tipo tambem nao ha skill, entao o mesmo erro se aplica.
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

  const tipoId = rec.getString('tipo_criativo')
  let skill = ''
  let nomeTipo = ''
  if (tipoId !== '') {
    try {
      const tipo = $app.findRecordById('tipos_criativo', tipoId)
      nomeTipo = tipo.getString('nome')
      skill = String(tipo.getString('skill') || '').trim()
    } catch (_) {
      skill = ''
    }
  }

  if (skill === '') {
    // Bloqueia a aprovacao: nada e gravado e o item permanece na fila.
    throw new BadRequestError(
      'Sem skill no tipo de criativo' +
        (nomeTipo ? ' ("' + nomeTipo + '")' : '') +
        '. Cadastre a skill do tipo de criativo na Configuracao antes de aprovar.',
    )
  }

  // Texto enviado pela tela de aprovacao (revisado pelo usuario) prevalece;
  // sem texto enviado, grava a skill do tipo como antes.
  const enviado = String(rec.getString('instrucoes_criativo') || '').trim()
  rec.set('instrucoes_criativo', enviado !== '' ? enviado : skill)
  e.next()
}, 'variantes')
