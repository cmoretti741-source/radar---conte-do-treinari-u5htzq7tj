// SONDA BRUTA DA IA — ENCERRADA EM PRODUCAO (10/12/2026).
//
// Bloqueio 1 da versao 1: aceitava TESTE_KEY, lia a ultima noticia do banco e
// chamava o modelo, devolvendo o texto inteiro. Diagnostico, nao funcao.
//
// Sobrescrever, nunca apagar.
routerAdd('POST', '/backend/v1/teste/bruto', (e) => e.json(410, { ok: false }))
