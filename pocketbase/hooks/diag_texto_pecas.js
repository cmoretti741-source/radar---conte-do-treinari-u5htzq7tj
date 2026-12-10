// ROTAS DE DIAGNOSTICO — ENCERRADAS EM PRODUCAO (10/12/2026).
//
// Bloqueio 1 da versao 1. `diag/texto_pecas` ainda respondia em producao (as
// outras diag_* ja devolviam 404). Diagnostico nao precisa existir em producao:
// ele imprime dado interno e nao tem uso no dia a dia do dono.
//
// Sobrescrever, nunca apagar: `skip_file_delete` deixa a rota orfa no pod e a
// publicacao falha com "file not found on pod".
routerAdd('POST', '/backend/v1/diag/texto_pecas', (e) => e.json(410, { ok: false }))
