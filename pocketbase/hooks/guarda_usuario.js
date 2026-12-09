// GUARDA DO PAPEL — #2 do pacote de 09/12, a trava que faz a regra valer.
//
// A migration 0082 passou a exigir `administrador = true` para escrever no
// catálogo do produto. Isso, sozinho, teria um furo óbvio: a regra de update do
// próprio usuário é "id = @request.auth.id", então qualquer um poderia editar o
// PRÓPRIO registro e ligar a flag. O catálogo voltaria a ser de todos, com um
// passo a mais.
//
// Este hook fecha o único caminho de escalada que existe hoje:
//   - atualizar o próprio registro pondo `administrador` → 403.
//
// O QUE NÃO PRECISA DE GUARDA (medido 09/12, não presumido)
//   - Criar usuário: `users.createRule = null` (só superusuário). Não há o que
//     proteger na criação.
//   - Editar `clientes` (onde mora a lista `usuarios` do cliente): create,
//     update e delete são `null`. Também só superusuário.
//
// REGRA DE OURO: superusuário passa SEMPRE, na primeira linha. Um guarda que
// trava o painel de administração é pior que o problema que resolve.
onRecordUpdateRequest((e) => {
  if (e.hasSuperuserAuth()) return e.next()

  const auth = e.auth
  if (!auth) return e.next()

  // Só administrador pode mexer no papel — inclusive para tirar de outro.
  if (auth.getBool('administrador')) return e.next()

  const corpo = e.requestInfo().body || {}
  if (Object.prototype.hasOwnProperty.call(corpo, 'administrador')) {
    return e.forbiddenError('O papel de administrador só pode ser alterado pelo dono do sistema.')
  }

  return e.next()
}, 'users')
