// CAMINHO DO BACKUP — normaliza o link da pasta do Drive (10/12/2026).
//
// O Carlos pediu um lugar na Configuracao para colocar o caminho do backup. Ele
// vai colar o que estiver na mao: quase sempre o LINK da pasta
// (`https://drive.google.com/drive/folders/<ID>?usp=...`), nao o ID.
//
// Este hook, ao gravar a configuracao, extrai o ID de qualquer formato aceito e
// grava em `drive_folder_id`. Assim:
//   - a pessoa ve e edita o LINK, que e o que ela entende;
//   - o sistema usa o ID, que e o que a API precisa;
//   - e nao existe a chance de os dois divergirem, porque um e derivado do outro.
//
// Aceita:
//   https://drive.google.com/drive/folders/<ID>
//   https://drive.google.com/drive/u/0/folders/<ID>?usp=drive_link
//   https://drive.google.com/open?id=<ID>
//   <ID> puro
//
// ARMADILHA DO JSVM (aprendida em 30/11): funcao declarada no topo do arquivo
// NAO existe dentro do callback. Compila, publica e falha em execucao. Por isso
// o corpo da normalizacao esta repetido dentro de cada handler.
onRecordCreateRequest((e) => {
  const bruto = String(e.record.get('pasta_google_drive') || '').trim()
  let id = ''
  if (bruto !== '') {
    if (bruto.indexOf('http') !== 0 && /^[A-Za-z0-9_-]{20,60}$/.test(bruto)) {
      id = bruto
    } else {
      let m = bruto.match(/\/folders\/([A-Za-z0-9_-]{10,})/)
      if (!m) m = bruto.match(/[?&]id=([A-Za-z0-9_-]{10,})/)
      if (m) id = m[1]
    }
  }
  e.record.set('drive_folder_id', id)
  return e.next()
}, 'config_backup')

onRecordUpdateRequest((e) => {
  const bruto = String(e.record.get('pasta_google_drive') || '').trim()
  let id = ''
  if (bruto !== '') {
    if (bruto.indexOf('http') !== 0 && /^[A-Za-z0-9_-]{20,60}$/.test(bruto)) {
      id = bruto
    } else {
      let m = bruto.match(/\/folders\/([A-Za-z0-9_-]{10,})/)
      if (!m) m = bruto.match(/[?&]id=([A-Za-z0-9_-]{10,})/)
      if (m) id = m[1]
    }
  }
  e.record.set('drive_folder_id', id)
  return e.next()
}, 'config_backup')
