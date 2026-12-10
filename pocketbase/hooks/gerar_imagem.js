// ADAPTADOR DE IMAGEM AVULSO — ENCERRADO EM PRODUCAO (10/12/2026).
//
// Bloqueio 1 da versao 1. Esta rota (v0.0.329) foi o primeiro adaptador do
// Higgsfield: gerava UMA imagem a partir de um prompt solto, e a unica
// autenticacao era a chave fixa TESTE_KEY. Ela nao e usada por nenhuma tela —
// a Gerar usa `gerar/imagem_briefing`, que le o briefing e exige sessao.
//
// Risco que ela carregava: quem tivesse a TESTE_KEY queimava credito do
// Higgsfield sem deixar rastro de quem pediu.
//
// Sobrescrever, nunca apagar (rota orfa no pod quebra a publicacao).
routerAdd('POST', '/backend/v1/gerar/imagem', (e) => e.json(410, { ok: false }))
