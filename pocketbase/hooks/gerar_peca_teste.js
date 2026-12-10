// PROVA DO ADAPTADOR DE IMAGEM — ENCERRADA EM PRODUCAO (10/12/2026).
//
// Bloqueio 1 da versao 1. `gerar/peca_teste` gerava lamina com texto pelo
// modelo, cobrando credito do Higgsfield, e aceitava a chave fixa TESTE_KEY.
// Nao ha tela usando (a Gerar usa gerar/imagem_briefing). Ferramenta minha,
// nao funcao do produto.
//
// O que ela provou, em 04/12, esta registrado na memoria: o modelo de imagem
// nao sabe escrever texto em portugues. A partir daqui, a prova de texto em
// peca e o canvas, nao esta rota.
//
// Sobrescrever, nunca apagar (rota orfa no pod quebra a publicacao).
routerAdd('POST', '/backend/v1/gerar/peca_teste', (e) => e.json(410, { ok: false }))
