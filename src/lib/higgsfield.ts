// Instruções para o Higgsfield: a ferramenta externa de geração de cena.
//
// O "Baixar pacote" precisa levar, além das peças e do briefing bruto, um JSON
// pronto para enviar ao Higgsfield — com as cenas/lâminas e os prompts de
// imagem. Este módulo monta esse JSON a partir do briefing gravado na variante.
//
// PROMPT ESTRUTURAL EM INGLÊS (correção do texto "maluco"): o modelo de
// imagem misturava a instrução com o texto a renderizar e inventava letras
// ("Essa sungraoarg io dimtuin..."). A partir daqui a instrução estrutural é
// toda em inglês e a ÚNICA coisa em português no prompt é o texto EXATO da
// lâmina, entre aspas — é o que deve ser escrito dentro da imagem.
//
// MODELO: nada mais vai para o soul/v2/standard (fotográfico, não sabe
// escrever). Toda lâmina vai para o Ideogram 4.0 (ideogram/v4.0), o modelo de
// texto-em-cena disponível na API da conta — verificado na doc oficial
// (docs.higgsfield.ai, endpoint POST /ideogram/v4.0, aceita 4:5). GPT Image 2.5
// e Nano Banana Pro não existem como endpoints diretos nessa API (GPT Image 2.5
// só aparece dentro do fluxo de brief do Ads Studio), então a alternativa
// prevista no pedido — "ou Ideogram 4.0" — é a que vale.
//
// FONTE DE VERDADE (08/12): templates de prompt, cores, tipografia e os
// parâmetros da chamada (modelo/aspect_ratio/rendering_speed) agora vivem na
// coleção config_geracao_imagem, editáveis em /painel/config → aba
// "Geração de imagem" (src/lib/configImagem.ts). Aqui só há a montagem do JSON
// do pacote: lê a config, aplica a exceção do tipo de criativo e cai no
// TEMPLATE_PADRAO (o template hardcoded de antes) se o registro não existir.
//
// Espelho obrigatório: gerar_imagem_briefing.js (backend) — altere os DOIS.

import pb from './pocketbase/client'
import {
  carregarConfigImagem,
  montarPromptImagemConfig,
  modeloRenderizacaoTexto,
  pegaExcecaoTipo,
  fundirComExcecao,
  type ConfigImagem,
  type ExcecaoTipo,
} from './configImagem'

export type ItemHiggsfield = {
  lamina: number
  papel: string
  texto: string
  prompt_imagem: string
  gera_imagem: boolean
  modelo_renderizacao_texto: string
  modelo_endpoint: string
  fala?: string
  duracao_segundos?: number
}

export type InstrucoesHiggsfield = {
  ferramenta: 'higgsfield'
  tipo: string
  canal: string
  formato: string
  saida: string
  proporcao: string
  total_laminas: number
  imagens_a_gerar: number
  gancho: string
  noticia: { veiculo?: string; titulo?: string }
  cenas: ItemHiggsfield[]
  gerado_em: string
}

// Uma lâmina tem cena descrita quando o campo imagem descreve uma cena (a
// convenção do projeto: "tipografico: ..." é fundo sólido, sem cena). Lâmina
// tipográfica também vira imagem no Higgsfield — só que como peça tipográfica.
export function pedeCena(l: { imagem?: string }): boolean {
  const img = String(l?.imagem || '')
  if (img === '') return false
  return img.indexOf('tipografico') !== 0
}

// Toda lâmina do carrossel vira imagem (cena ou tipográfica), exceto as de
// narração (áudio). Espelho de geraImagem em gerar_imagem_briefing.js.
// DEFAULT DO CARLOS (09/12): o briefing nasce com gera_imagem=true em TODAS as
// lâminas — inclusive as tipográficas. A flag gravada na lâmina manda; nos
// briefings antigos, sem a flag, vale o critério de conteúdo (texto ou imagem).
export function geraImagem(l: {
  papel?: string
  nome?: string
  texto?: string
  imagem?: string
  gera_imagem?: boolean
}): boolean {
  if (typeof l?.gera_imagem === 'boolean') return l.gera_imagem
  const papel = String(l?.papel || l?.nome || '').toLowerCase()
  if (papel.indexOf('narracao') === 0) return false
  return String(l?.texto || '') !== '' || String(l?.imagem || '') !== ''
}

// Modelo de renderização de texto (legível, vai no instrucoes-higgsfield.json).
// O endpoint de verdade é o modelo_padrao da config, que vai em modelo_endpoint.
export const MODELO_TEXTO_CENA = 'Ideogram 4.0'
export const MODELO_TEXTO_TIPOGRAFICO = 'Ideogram 4.0'
export const ENDPOINT_IMAGEM = 'ideogram/v4.0'

async function lerExcecaoTipo(tipoId: string): Promise<ExcecaoTipo> {
  if (!tipoId) return {}
  try {
    const tipo: any = await pb.collection('tipos_criativo').getOne(tipoId)
    return pegaExcecaoTipo(tipo)
  } catch (_) {
    return {}
  }
}

// Monta o JSON das instruções do Higgsfield a partir do briefing gravado.
// Prompt da lâmina: montado pela CONFIG (template_com_cena / template_tipografico
// + template_texto + template_fecho), com a exceção do tipo de criativo
// sobreposta ao global. Sem registro na config, o fallback é o template
// hardcode de sempre (TEMPLATE_PADRAO, dentro de configImagem.ts).
export async function montarInstrucoesHiggsfield(
  briefing: any,
  meta: {
    tipo: string
    canal: string
    gancho: string
    veiculo?: string
    tituloNoticia?: string
    tipoId?: string
  },
): Promise<InstrucoesHiggsfield | null> {
  const laminas: any[] = (briefing && briefing.laminas) || []
  if (laminas.length === 0) return null
  const config: ConfigImagem = await carregarConfigImagem()
  const excecao = await lerExcecaoTipo(String(meta.tipoId || ''))
  const efetivo = fundirComExcecao(config, excecao)

  const cenas: ItemHiggsfield[] = laminas.map((l: any, i: number) => {
    const gera = geraImagem(l)
    const comCena = pedeCena(l)
    const texto = String(l?.texto || '')
    return {
      lamina: i + 1,
      papel: String(l?.papel || ''),
      texto,
      prompt_imagem: gera
        ? montarPromptImagemConfig(comCena ? String(l.imagem || '') : '', texto, comCena, efetivo)
        : '',
      gera_imagem: gera,
      modelo_renderizacao_texto: modeloRenderizacaoTexto(comCena),
      modelo_endpoint: efetivo.modelo_padrao,
      ...(l?.fala ? { fala: String(l.fala) } : {}),
      ...(l?.duracao ? { duracao_segundos: Number(l.duracao) } : {}),
    }
  })

  return {
    ferramenta: 'higgsfield',
    tipo: meta.tipo,
    canal: meta.canal,
    formato: String(briefing?.formato || ''),
    saida: String(briefing?.saida || ''),
    proporcao: String(briefing?.proporcao || ''),
    total_laminas: cenas.length,
    imagens_a_gerar: cenas.filter((c) => c.gera_imagem).length,
    gancho: meta.gancho,
    noticia: { veiculo: meta.veiculo || '', titulo: meta.tituloNoticia || '' },
    cenas,
    gerado_em: new Date().toISOString(),
  }
}
