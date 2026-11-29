// ENCERRADA em 28/11/2026. Nao le, nao grava, nao expoe nada.
routerAdd('POST', '/backend/v1/acesso/redefinir-temporario', (e) => e.json(410, { ok: false }))
