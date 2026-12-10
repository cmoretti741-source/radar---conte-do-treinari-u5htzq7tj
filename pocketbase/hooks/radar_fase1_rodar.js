// FASE 1 (captura e extracao de fatos) — ROTA MANUAL ENCERRADA EM PRODUCAO (10/12/2026).
//
// Bloqueio 1 da versao 1. Aceitava a chave fixa TESTE_KEY e rodava a extracao:
// lia feeds, chamava IA e GRAVAVA em extracoes_noticias / extracoes_fatos.
// Nenhuma tela usa esta rota — a captura do dia a dia e /backend/v1/captura/
// noticias, que exige sessao. Esta era a bancada de construcao da Fase 1.
//
// A Fase 1 continua existindo como pipeline; o que sai e o gatilho manual por
// chave. Se um dia precisar rodar Fase 1 pelo painel, a rota nova exige sessao.
//
// Sobrescrever, nunca apagar (rota orfa no pod quebra a publicacao).
routerAdd('POST', '/backend/v1/fase1/rodar', (e) => e.json(410, { ok: false }))
