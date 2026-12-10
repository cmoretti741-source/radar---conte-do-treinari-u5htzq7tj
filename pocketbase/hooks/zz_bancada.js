// BANCADA DE TESTE — ENCERRADA EM PRODUCAO (10/12/2026).
//
// Bloqueio 1 da versao 1: eram 24 rotas de teste em producao, todas aceitando
// uma chave fixa (TESTE_KEY) que nunca foi rotacionada. Sete delas apagavam ou
// gravavam dado real: `apagar`, `apagar_noticia`, `gravar`, `limpar_material`,
// `noticias`, `regra_apagar`, `regra_criar`. Quem tivesse a chave apagava a base.
//
// O QUE CONTINUA VIVO, e por que:
//   - as rotas que a TELA usa (Disparar): /teste/um_por_tipo, /teste/por_link,
//     /teste/pendentes, /teste/limpar — estao em teste_um_por_tipo.js e
//     teste_por_link.js, exigem SESSAO (nao aceitam a chave) e continuam
//     funcionando;
//   - /teste/plano_midia e /teste/briefing: leitura/diagnostico usados por mim
//     para conferir o plano de midia e o briefing. Nao gravam.
//
// O QUE MUDA AQUI: as 22 rotas abaixo respondem 410 (encerrada). O arquivo NAO
// e apagado porque `skip_file_delete` deixa a rota orfa no pod e a publicacao
// falha — a forma correta de fechar e sobrescrever.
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
