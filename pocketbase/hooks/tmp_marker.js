// Arquivo vazio por design.
//
// Existe só porque o deploy exige: apagar um hook pelo editor deixa órfão no
// pod ("file not found on pod") e a publicação falha. Já me custou uma
// tentativa em 01/12. Nunca apagar; reescrever com um handler 410 se precisar
// fechar rota.
routerAdd('POST', '/backend/v1/tmp/reservado', (e) => e.json(410, { ok: false }))
