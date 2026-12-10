// DESCOBERTA DE ROTAS DO HIGGSFIELD — ENCERRADA EM PRODUCAO (10/12/2026).
//
// Bloqueio 2 da versao 1: aceitava a chave fixa TESTE_KEY e listava os 105
// modelos da conta. Foi util uma vez (29/11), para descobrir o slug do modelo
// de imagem. O resultado esta registrado na memoria; a rota nao tem funcao.
//
// Sobrescrever, nunca apagar (rota orfa no pod quebra a publicacao).
routerAdd('POST', '/backend/v1/higgsfield/rotas', (e) => e.json(410, { ok: false }))
