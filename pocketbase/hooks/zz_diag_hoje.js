// DIAGNOSTICO DO DIA — ENCERRADO EM PRODUCAO (10/12/2026).
//
// Bloqueio 1 da versao 1: lia variantes e noticias do banco e devolvia o
// resultado inteiro, protegido por DIAG_ONCE. Diagnostico de uma rodada
// especifica (30/11); ja cumpriu o papel.
//
// Sobrescrever, nunca apagar.
routerAdd('POST', '/backend/v1/diag/hoje', (e) => e.json(410, { ok: false }))
