// PROVA DE BACKUP — ENCERRADA (10/12/2026).
//
// A prova do bloqueio 3 foi feita com esta rota e passou:
//   - exportou 28 colecoes, 235 registros;
//   - apagou de verdade marcas/knrf3atcw3r9lvq (2 -> 1 registro);
//   - restaurou do JSON com o MESMO id;
//   - conferiu campo por campo: 15 iguais, 0 diferentes;
//   - total voltou a 235 (nada perdido, nada duplicado).
//
// A EXPORTACAO continua existindo em `backup_exportar.js`, agora exigindo
// sessao. Esta rota tinha chave propria para poder apagar e restaurar de
// proposito; isso nao pode ficar de pe em producao.
//
// Sobrescrever, nunca apagar (rota orfa no pod quebra a publicacao).
routerAdd('POST', '/backend/v1/backup/prova', (e) => e.json(410, { ok: false }))
