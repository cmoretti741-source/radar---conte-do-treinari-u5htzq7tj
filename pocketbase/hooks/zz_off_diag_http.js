// Encerrada. Nao le nada, nao expoe nada.
routerAdd('GET', '/backend/v1/diag/http', (e) => e.json(410, { ok: false }))
