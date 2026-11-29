// Resolucao do tipo de criativo de uma variante pelo FORMATO dela.
// Usada na aprovacao quando o vinculo tipo_criativo vem vazio (variantes
// antigas gravadas antes do motor preencher o vinculo): o formato
// (carrossel|artigo|estatico|reel) casa com o nome do tipo de criativo
// ativo, comparando sem acentos, sem pontuacao e case-insensitive
// ("carrossel" = "Carrossel", "reel" ~ "Reels", "estatico" ~ "Estático").
// Devolve '' quando nao acha — o chamador mantem o bloqueio com o aviso.

type TipoSkill = { id: string; nome: string; skill: string }

// Sem acento, sem pontuacao, minusculo — para a comparacao tolerante.
function chave(s: string): string {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
}

// Alias do formato para nomes de tipo que nao sao iguais ("reel" -> "Reels").
const ALIASES: Record<string, string[]> = {
  reel: ['reels'],
  carrossel: ['carrossel'],
  artigo: ['artigo'],
  estatico: ['estatico'],
}

export function resolverTipoPorFormato(formato: string, tipos: TipoSkill[]): TipoSkill | null {
  const alvo = chave(formato)
  if (alvo === '') return null
  const candidatos = [alvo, ...(ALIASES[alvo] || []).map(chave)]
  let encontrado: TipoSkill | null = null
  for (const t of tipos) {
    const nome = chave(t.nome)
    const casa = candidatos.some((c) => nome === c || nome.startsWith(c) || c.startsWith(nome))
    if (casa && t.skill && String(t.skill).trim() !== '') {
      encontrado = t
      break
    }
  }
  return encontrado
}

export async function buscarSkillParaAprovacao(
  tipoCriativoId: string,
  formato: string,
): Promise<{ skill: string; tipoId: string }> {
  // 1. Vinculo direto da variante, quando existe.
  if (tipoCriativoId) {
    try {
      const tipo = await pb
        .collection('tipos_criativo')
        .getOne<{ skill: string }>(tipoCriativoId, { requestKey: null })
      const skill = String(tipo.skill || '').trim()
      if (skill !== '') return { skill, tipoId: tipoCriativoId }
    } catch {
      // vinculo quebrado: cai para a resolcao pelo formato
    }
  }
  // 2. Resolucao pelo formato da variante.
  try {
    const lista = await pb.collection('tipos_criativo').getFullList<TipoSkill>({
      filter: 'ativo = true',
      requestKey: null,
    })
    const tipo = resolverTipoPorFormato(formato, lista)
    if (tipo) return { skill: String(tipo.skill).trim(), tipoId: tipo.id }
  } catch {
    // sem acesso: fica sem skill, mantem o bloqueio
  }
  return { skill: '', tipoId: '' }
}

// Import tardio para nao criar ciclo com o client.
import pb from '@/lib/pocketbase/client'
