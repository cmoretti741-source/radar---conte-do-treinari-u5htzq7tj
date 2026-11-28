// Encerrada. Nao le nada, nao expoe nada.
routerAdd('GET', '/backend/v1/diag/casar', (e) => e.json(410, { ok: false }))
