// BANCADA DE CONFIGURACAO — ENCERRADA EM PRODUCAO (10/12/2026).
//
// Bloqueio 2 da versao 1. As 24 rotas desta bancada aceitavam a chave fixa
// TESTE_KEY e varias GRAVAVAM dado (regras de texto, termos, canais, vinculos,
// calendario, noticias) — era o que a tela nao permitia fazer, feito por chave.
//
// O QUE FOI PRESERVADO, e onde:
//   - /teste/plano_midia e /teste/briefing eram leitura/diagnostico que eu uso
//     para conferir plano de midia e briefing. Foram para zz_bancada_leitura.js,
//     que tambem exigem a chave, mas nao gravam nem apagam nada.
//   - o saneador de texto: a tela usa a regra gravada em regras_texto; a rota
//     /teste/sanear era a minha bancada para conferir o saneador. Sai junto.
//
// Sobrescrever, nunca apagar (rota orfa no pod quebra a publicacao).
routerAdd('POST', '/backend/v1/teste/tipos', (e) => e.json(410, { ok: false }))
routerAdd('POST', '/backend/v1/teste/fila', (e) => e.json(410, { ok: false }))
routerAdd('POST', '/backend/v1/teste/texto', (e) => e.json(410, { ok: false }))
routerAdd('POST', '/backend/v1/teste/apagar', (e) => e.json(410, { ok: false }))
routerAdd('POST', '/backend/v1/teste/gravar', (e) => e.json(410, { ok: false }))
routerAdd('POST', '/backend/v1/teste/sanear', (e) => e.json(410, { ok: false }))
routerAdd('POST', '/backend/v1/teste/termos', (e) => e.json(410, { ok: false }))
routerAdd('POST', '/backend/v1/teste/termo_ativo', (e) => e.json(410, { ok: false }))
routerAdd('POST', '/backend/v1/teste/canais', (e) => e.json(410, { ok: false }))
routerAdd('POST', '/backend/v1/teste/vinculos', (e) => e.json(410, { ok: false }))
routerAdd('POST', '/backend/v1/teste/vinculo_ativo', (e) => e.json(410, { ok: false }))
routerAdd('POST', '/backend/v1/teste/simular_grade', (e) => e.json(410, { ok: false }))
routerAdd('POST', '/backend/v1/teste/noticias', (e) => e.json(410, { ok: false }))
routerAdd('POST', '/backend/v1/teste/apagar_noticia', (e) => e.json(410, { ok: false }))
routerAdd('POST', '/backend/v1/teste/calendario', (e) => e.json(410, { ok: false }))
routerAdd('POST', '/backend/v1/teste/calendario_ativo', (e) => e.json(410, { ok: false }))
routerAdd('POST', '/backend/v1/teste/regras_semear', (e) => e.json(410, { ok: false }))
routerAdd('POST', '/backend/v1/teste/regra_apagar', (e) => e.json(410, { ok: false }))
routerAdd('POST', '/backend/v1/teste/regra_criar', (e) => e.json(410, { ok: false }))
routerAdd('POST', '/backend/v1/teste/regras_texto', (e) => e.json(410, { ok: false }))
routerAdd('POST', '/backend/v1/teste/inventario', (e) => e.json(410, { ok: false }))
routerAdd('POST', '/backend/v1/teste/limpar_material', (e) => e.json(410, { ok: false }))
