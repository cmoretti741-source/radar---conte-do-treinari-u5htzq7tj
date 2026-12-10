// SONDA DA IA — ENCERRADA EM PRODUCAO (10/12/2026).
//
// Bloqueio 1 da versao 1: aceitava a chave fixa TESTE_KEY e chamava o modelo.
// Ferramenta de diagnostico minha, sem uso no dia a dia. A duvida que ela
// respondeu (formato da resposta de $ai.chat) esta registrada na memoria.
//
// Sobrescrever, nunca apagar: rota orfa no pod quebra a publicacao.
routerAdd('POST', '/backend/v1/teste/ai_probe', (e) => e.json(410, { ok: false }))
