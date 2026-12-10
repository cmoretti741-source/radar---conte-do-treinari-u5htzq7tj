// ROTAS DE SONDA DO HIGGSFIELD — ENCERRADAS EM PRODUCAO (10/12/2026).
//
// Bloqueio 2 da versao 1: as duas aceitavam a chave fixa TESTE_KEY. Nenhuma
// tela as usa. `rotas` era descoberta de modelo (uma vez, em 29/11); `sonda`
// testava credencial e carteira sem gastar.
//
// A FUNCAO DA SONDA NAO SE PERDE: o proprio adaptador de imagem (gerar/
// imagem_briefing) devolve erro claro quando a credencial esta ausente ou a
// carteira vazia — 401 e 402 traduzidos em portugues. Verificar credencial
// olhando a resposta de uma geracao real e mais honesto que uma sonda que pode
// dizer "ok" e a geracao falhar.
//
// Sobrescrever, nunca apagar (rota orfa no pod quebra a publicacao).
routerAdd('POST', '/backend/v1/higgsfield/sonda', (e) => e.json(410, { ok: false }))
