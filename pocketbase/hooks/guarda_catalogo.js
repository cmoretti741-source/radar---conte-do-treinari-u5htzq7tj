// GUARDA DO CATÁLOGO — impede a chave de VOLTAR para o banco (#3 de 09/12).
//
// O adaptador já não lê credencial do banco (patch em gerar_imagem_briefing.js)
// e a migration 0083 limpou o que existia. Este hook fecha a porta de entrada,
// inclusive por edição direta da API, que nenhuma tela controla.
//
// ESCOPO: TODA coleção, não só o catálogo. Um campo com nome de credencial e
// valor literal em QUALQUER tabela é o mesmo problema — e limitar a lista de
// coleções só cria o próximo buraco quando uma tabela nova aparecer.
//
// O QUE ELE RECUSA
//   Atualizar registro com campo de nome de credencial e VALOR literal —
//   inclusive o administrador, de propósito: aqui não é sobre permissão, é
//   sobre o que pode existir num banco que o cliente lê.
//
// O QUE ELE ACEITA
//   Marcador de gabarito: "Key {{key_id}}:{{key_secret}}" é instrução de
//   montagem, não segredo — o valor entra na chamada, vindo do cofre. Basta o
//   texto conter "{{" para passar.
//
// NOMES EXATOS, nunca substring: `acoes_midia.chave` guarda "imagem_cena" e
// `provedores.chave_ref` guarda o NOME do segredo. Bloquear por pedaço de nome
// quebraria os dois.
//
// Só UPDATE, por dois motivos: a criação no catálogo já é exclusiva do
// administrador (migration 0082), e um segundo hook no mesmo arquivo não é
// confiável no Skip.
onRecordUpdateRequest((e) => {
  if (e.hasSuperuserAuth()) return e.next()

  let corpo = {}
  try {
    corpo = e.requestInfo().body || {}
  } catch (_) {
    return e.next()
  }

  function varre(valor, profundidade) {
    if (profundidade > 8 || valor === null || valor === undefined) return false
    if (Array.isArray(valor)) {
      for (let i = 0; i < valor.length; i++) {
        if (varre(valor[i], profundidade + 1)) return true
      }
      return false
    }
    if (typeof valor === 'object') {
      const NOMES = [
        'key_id',
        'key_secret',
        'api_key',
        'apikey',
        'apiKey',
        'secret',
        'senha',
        'authorization',
        'bearer',
        'chave_api',
        'chave_secreta',
      ]
      const chaves = Object.keys(valor)
      for (let i = 0; i < chaves.length; i++) {
        const k = String(chaves[i])
        const v = valor[k]
        if (NOMES.indexOf(k) >= 0) {
          if (typeof v === 'string') {
            const t = v.trim()
            // Vazio é limpeza; marcador é gabarito. Só o literal é segredo.
            if (t !== '' && t.indexOf('{{') < 0) return true
          } else if (typeof v === 'number') {
            return true
          }
        }
        if (varre(v, profundidade + 1)) return true
      }
      return false
    }
    return false
  }

  // Falha de guarda não pode derrubar gravação legítima.
  let suspeito = false
  try {
    suspeito = varre(corpo, 0)
  } catch (_) {
    suspeito = false
  }

  if (suspeito) {
    return e.forbiddenError(
      'Segredo não vai no banco. Cadastre a chave no cofre do Skip e informe aqui só o NOME dela.',
    )
  }

  return e.next()
})
