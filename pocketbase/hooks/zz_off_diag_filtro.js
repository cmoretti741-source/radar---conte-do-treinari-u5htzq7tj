// Encerrada. Nao le nada, nao expoe nada.
routerAdd('GET', '/backend/v1/diag/filtro', (e) => e.json(410, { ok: false }))
