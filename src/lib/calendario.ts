// Ordenacao das janelas do calendario de publicacao: dia da semana
// (segunda a domingo) e, dentro do dia, horario mais cedo primeiro.

const ORDEM_DIAS = ['segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado', 'domingo']

function normalizar(texto: unknown): string {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
}

function indiceDia(dia: unknown): number {
  const i = ORDEM_DIAS.indexOf(normalizar(dia))
  return i === -1 ? ORDEM_DIAS.length : i
}

// "18:00" -> 1080 minutos. Valor que nao segue HH:MM vai para o fim do dia.
function minutosDoHorario(horario: unknown): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(horario ?? '').trim())
  if (!m) return Number.MAX_SAFE_INTEGER
  return Number(m[1]) * 60 + Number(m[2])
}

export function ordenarCalendario<T extends Record<string, any>>(lista: T[]): T[] {
  return [...lista].sort((a, b) => {
    const dia = indiceDia(a.dia_semana) - indiceDia(b.dia_semana)
    if (dia !== 0) return dia
    return minutosDoHorario(a.horario) - minutosDoHorario(b.horario)
  })
}
