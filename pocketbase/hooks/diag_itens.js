// ENCERRADA em 28/11/2026. Nao le, nao grava, nao expoe nada.
routerAdd('GET', '/backend/v1/diag/itens', (e) => e.json(410, { ok: false }))
