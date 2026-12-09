// ROTA DE PROVA ENCERRADA (09/12/2026).
//
// A prova das 3 alteracoes de seguranca foi feita e os dados de teste apagados
// (usuarios, cliente de prova, noticias e provedores). Sobrescrevo o arquivo
// com 410 em vez de apagar: `skip_file_delete` deixa a rota registrada no pod.
routerAdd('POST', '/backend/v1/prova/3', (e) => {
  return e.json(410, { ok: false, mensagem: 'Rota de prova encerrada.' })
})
