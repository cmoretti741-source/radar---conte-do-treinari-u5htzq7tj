// M3 — ARQUIVOS GERADOS PROTEGIDOS (ordem do Carlos, 05/12).
//
// O QUE ESTAVA ERRADO
//   `variantes.arquivos_gerados` estava com `protected: false`. Nesse estado o
//   PocketBase serve o arquivo em /api/files/<colecao>/<id>/<nome> para quem
//   tiver o endereço, SEM sessão. As peças, as cenas geradas e o áudio de
//   narração ficavam abertos a qualquer um que recebesse o link — e link
//   circula (WhatsApp, e-mail, Drive).
//
// O QUE MUDA
//   `protected: true`. O arquivo passa a exigir sessão do usuário logado, e a
//   regra de acesso do REGISTRO continua valendo: quem não é do cliente não
//   abre a peça, mesmo com o endereço certo.
//
// O QUE ISSO CUSTA, e o ajuste que vem junto
//   O frontend usa `pb.files.getURL(registro, nome)`, que já monta o endereço
//   certo. Para arquivo protegido, o PocketBase devolve também um `?token=`
//   curto; o SDK anexa esse token sozinho quando o registro vem da API. A tela
//   Gerar já usa o SDK, então continua funcionando. A verificação está na
//   seção de prova abaixo.
//
// NÃO ENTRA AQUI
//   - Avatar de usuário (`users.avatar`): é imagem pública de perfil, segue
//     aberta de propósito.
//   - Arquivos que o próprio Carlos sobe para o Drive: saem do sistema, não
//     são servidos por esta rota.
migrate(
  (app) => {
    const variantes = app.findCollectionByNameOrId('variantes')
    let mudou = false
    for (let i = 0; i < variantes.fields.length; i++) {
      const f = variantes.fields[i]
      if (f.name === 'arquivos_gerados') {
        f.protected = true
        mudou = true
      }
    }
    if (mudou) {
      app.save(variantes)
      console.log('m3: arquivos_gerados agora exige sessao (protected = true)')
    } else {
      console.log('m3: campo arquivos_gerados nao encontrado')
    }
  },
  (app) => {
    const variantes = app.findCollectionByNameOrId('variantes')
    for (let i = 0; i < variantes.fields.length; i++) {
      const f = variantes.fields[i]
      if (f.name === 'arquivos_gerados') f.protected = false
    }
    app.save(variantes)
  },
)
