// Editor da RECEITA do tipo de criativo (pedido do Carlos, 07/12).
//
// Até aqui, a instrução de cada peça, o teto de palavras e as proibições
// estavam no código: mudar uma frase exigia publicar versão nova para todos os
// clientes. Aqui o dono edita pela tela, e vale só para o tipo dele.
//
// Duas decisões de desenho que importam:
//
//  1. É campo POR PAPEL, com validação — nunca um "prompt mágico" num textão.
//     Prompt solto ninguém sabe o que mudou, o resultado fica imprevisível e o
//     suporte fica impossível.
//  2. Salvar AUMENTA A VERSÃO. Regra que já gerou peça não é sobrescrita em
//     silêncio: cada peça gerada guarda a versão da receita com que foi montada,
//     então dá para saber por que a peça saiu como saiu.
import { useEffect, useMemo, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Separator } from '@/components/ui/separator'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useToast } from '@/hooks/use-toast'
import { AlertTriangle, History, Save, RotateCcw } from 'lucide-react'

type Registro = Record<string, any>

// Espelho da reserva do código (briefing_gerar.js), para o dono ver de onde
// parte e poder restaurar. Não é fonte de verdade: a fonte é o banco.
const PADRAO_INSTRUCAO: Record<string, string> = {
  capa: 'A imagem nao leva texto. Capa reprovada se servisse a qualquer outro consultor do mesmo tema.',
  contexto: 'Uma ideia por peca. Se precisar de "e" ou "mas", sao duas pecas.',
  leitura: 'Aqui entra a opiniao — e o que diferencia esta peca.',
  consequencia: 'Sem numero inventado. Se nao ha numero real, escreva sem numero.',
  virada:
    'Acao concreta, nao conselho generico. (No carrossel v5 esta peca nao existe mais — o cta absorve a acao + a chamada.)',
  contraponto: 'Traga a objecao mais provavel e responda de frente.',
  gancho: 'Tres primeiros segundos. Se nao para o dedo, o resto nao existe.',
  problema: 'Objeto concreto do chao de fabrica, nao conceito.',
  fechamento: 'A frase que ele repete na reuniao de segunda.',
  cta: 'Fecha com ACAO CONCRETA + CHAMADA em TEXTO. Proibido numero de telefone, link ou @ na imagem.',
  filme: 'Tres segundos, camera em movimento sobre o objeto. Sem fala, sem texto.',
  frase: 'Ate 8 palavras. Precisa fazer sentido sozinha no feed.',
  narracao: 'Quinze segundos, no maximo 40 palavras, voz de quem opera.',
  titulo: 'Afirmacao especifica, nunca pergunta generica.',
  mecanismo: 'Como o custo aparece na pratica, passo a passo, sem jargao.',
  assinatura:
    'PECA ELIMINADA no carrossel v5 — nunca usar. Sem foto do Carlos (real ou gerada por IA) e sem nome "Carlos Moretti"/"Treinari" renderizado em imagem.',
}

const PADRAO_DISTRIBUICAO = {
  max_palavras_peca: 25,
  max_palavras_tela: 8,
  max_palavras_frase: 120,
  duracao_padrao_s: 8,
  duracao_abertura_s: 3,
  duracao_fecho_s: 6,
}

const PADRAO_PROIBICOES = [
  'Nao reescreva o texto aprovado: escolha e condense o que ja existe.',
  'Nunca invente fato, numero, data ou nome.',
  'Nunca escreva numero de telefone, link, @ ou QR code dentro da imagem.',
  'Nunca gere rosto de pessoa por IA.',
]

function lerObjeto(valor: any): any {
  if (valor === null || valor === undefined || valor === '') return null
  if (typeof valor === 'object') return valor
  try {
    const o = JSON.parse(String(valor))
    return o && typeof o === 'object' ? o : null
  } catch {
    return null
  }
}

function semAcento(s: string) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

export function EditorReceita({ tipo, onSalvo }: { tipo: Registro; onSalvo: () => void }) {
  const { toast } = useToast()
  const [instrucoes, setInstrucoes] = useState<Record<string, string>>({})
  const [distribuicao, setDistribuicao] = useState<Record<string, number>>(PADRAO_DISTRIBUICAO)
  const [proibicoes, setProibicoes] = useState<string>('')
  const [versao, setVersao] = useState<number>(0)
  const [origem, setOrigem] = useState<string>('')
  const [salvando, setSalvando] = useState(false)
  const [alterado, setAlterado] = useState(false)

  const papeis = useMemo(
    () =>
      String(tipo?.papeis || '')
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean),
    [tipo],
  )

  useEffect(() => {
    const r = lerObjeto(tipo?.receita) || {}
    const mapa: Record<string, string> = {}
    const origemMapa = r.instrucao_por_papel || {}
    papeis.forEach((papel) => {
      // A receita pode guardar string ou {eu, nos}. No editor mostra a voz "eu"
      // quando for objeto — é a que o dono usa no perfil pessoal.
      let achado: any = ''
      Object.keys(origemMapa).forEach((k) => {
        if (semAcento(k) === semAcento(papel)) achado = origemMapa[k]
      })
      if (achado && typeof achado === 'object') achado = achado.eu || achado.nos || ''
      mapa[papel] = String(achado || '')
    })
    setInstrucoes(mapa)
    setDistribuicao({
      max_palavras_peca:
        Number(r.distribuicao?.max_palavras_peca) || PADRAO_DISTRIBUICAO.max_palavras_peca,
      max_palavras_tela:
        Number(r.distribuicao?.max_palavras_tela) || PADRAO_DISTRIBUICAO.max_palavras_tela,
      max_palavras_frase:
        Number(r.distribuicao?.max_palavras_frase) || PADRAO_DISTRIBUICAO.max_palavras_frase,
      duracao_padrao_s:
        Number(r.distribuicao?.duracao_padrao_s) || PADRAO_DISTRIBUICAO.duracao_padrao_s,
      duracao_abertura_s:
        Number(r.distribuicao?.duracao_abertura_s) || PADRAO_DISTRIBUICAO.duracao_abertura_s,
      duracao_fecho_s:
        Number(r.distribuicao?.duracao_fecho_s) || PADRAO_DISTRIBUICAO.duracao_fecho_s,
    })
    setProibicoes(
      Array.isArray(r.proibicoes) && r.proibicoes.length > 0
        ? r.proibicoes.join('\n')
        : PADRAO_PROIBICOES.join('\n'),
    )
    setVersao(Number(tipo?.receita_versao) || 0)
    setOrigem(String(r.origem || 'sem receita cadastrada — vale a reserva do código'))
    setAlterado(false)
  }, [tipo, papeis])

  function restaurarPadrao() {
    const mapa: Record<string, string> = {}
    papeis.forEach((p) => {
      const k = semAcento(p)
      let achado = ''
      Object.keys(PADRAO_INSTRUCAO).forEach((c) => {
        if (semAcento(c) === k) achado = PADRAO_INSTRUCAO[c]
      })
      mapa[p] = achado
    })
    setInstrucoes(mapa)
    setDistribuicao(PADRAO_DISTRIBUICAO)
    setProibicoes(PADRAO_PROIBICOES.join('\n'))
    setAlterado(true)
  }

  async function salvar() {
    setSalvando(true)
    try {
      const r = lerObjeto(tipo?.receita) || {}
      // Preserva o que este editor não mostra (papeis_conteudo, instruções de
      // papéis que o tipo não usa hoje) — salvar aqui não pode apagar dado.
      const mapaAnterior = r.instrucao_por_papel || {}
      const mapaFinal: Record<string, any> = {}
      Object.keys(mapaAnterior).forEach((k) => {
        mapaFinal[k] = mapaAnterior[k]
      })
      papeis.forEach((papel) => {
        const alvo = semAcento(papel)
        let chaveExistente = papel
        Object.keys(mapaFinal).forEach((k) => {
          if (semAcento(k) === alvo) chaveExistente = k
        })
        const anterior = mapaFinal[chaveExistente]
        const texto = String(instrucoes[papel] || '').trim()
        if (anterior && typeof anterior === 'object') {
          // Era {eu, nos}: só troca a voz do editor, preserva a outra.
          mapaFinal[chaveExistente] = { ...anterior, eu: texto }
        } else {
          mapaFinal[chaveExistente] = texto
        }
      })

      const listaProibicoes = proibicoes
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)

      const novaVersao = (Number(tipo?.receita_versao) || 0) + 1

      const receita = {
        ...r,
        instrucao_por_papel: mapaFinal,
        distribuicao: {
          ...(r.distribuicao || {}),
          max_palavras_peca:
            Number(distribuicao.max_palavras_peca) || PADRAO_DISTRIBUICAO.max_palavras_peca,
          max_palavras_tela:
            Number(distribuicao.max_palavras_tela) || PADRAO_DISTRIBUICAO.max_palavras_tela,
          max_palavras_frase:
            Number(distribuicao.max_palavras_frase) || PADRAO_DISTRIBUICAO.max_palavras_frase,
          duracao_padrao_s:
            Number(distribuicao.duracao_padrao_s) || PADRAO_DISTRIBUICAO.duracao_padrao_s,
          duracao_abertura_s:
            Number(distribuicao.duracao_abertura_s) || PADRAO_DISTRIBUICAO.duracao_abertura_s,
          duracao_fecho_s:
            Number(distribuicao.duracao_fecho_s) || PADRAO_DISTRIBUICAO.duracao_fecho_s,
        },
        proibicoes: listaProibicoes,
        atualizada_em: new Date().toISOString(),
      }

      await pb.collection('tipos_criativo').update(tipo.id, {
        receita,
        receita_versao: novaVersao,
      })
      setVersao(novaVersao)
      setAlterado(false)
      toast({
        title: 'Receita salva',
        description:
          'Vale para as próximas gerações deste tipo. As peças já aprovadas continuam com a versão com que foram montadas.',
      })
      onSalvo()
    } catch (err: any) {
      toast({
        title: 'Não salvou',
        description: err?.response?.message || err?.message || 'Tente de novo.',
      })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base">Receita da peça</CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              O que cada peça deste tipo precisa cumprir. É esta receita que a IA recebe ao montar.
            </p>
          </div>
          <Badge variant={versao > 0 ? 'default' : 'outline'} className="shrink-0">
            <History className="h-3 w-3 mr-1" />
            versão {versao}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <Alert>
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription className="text-xs">
            Salvar aumenta a versão. Peça já gerada guarda a versão com que nasceu — mudar aqui
            <strong> não reescreve</strong> o que já foi aprovado.
            {origem ? <span className="block mt-1 text-muted-foreground">{origem}</span> : null}
          </AlertDescription>
        </Alert>

        <div>
          <h4 className="text-sm font-medium mb-2">Instrução de cada peça</h4>
          <p className="text-xs text-muted-foreground mb-3">
            Uma frase por peça, dizendo o que ela precisa cumprir. Vazio usa o padrão do sistema.
          </p>
          <div className="space-y-3">
            {papeis.map((papel) => (
              <div key={papel} className="grid gap-1">
                <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                  {papel}
                </Label>
                <Textarea
                  rows={2}
                  value={instrucoes[papel] || ''}
                  placeholder={
                    PADRAO_INSTRUCAO[semAcento(papel)] ||
                    'O que esta peça precisa cumprir, em uma frase.'
                  }
                  onChange={(e) => {
                    setInstrucoes((a) => ({ ...a, [papel]: e.target.value }))
                    setAlterado(true)
                  }}
                />
              </div>
            ))}
          </div>
        </div>

        <Separator />

        <div>
          <h4 className="text-sm font-medium mb-2">Limites</h4>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {[
              { k: 'max_palavras_peca', r: 'Palavras por peça' },
              { k: 'max_palavras_tela', r: 'Palavras na tela (vídeo)' },
              { k: 'max_palavras_frase', r: 'Caracteres na frase' },
              { k: 'duracao_abertura_s', r: 'Duração abertura (s)' },
              { k: 'duracao_padrao_s', r: 'Duração bloco (s)' },
              { k: 'duracao_fecho_s', r: 'Duração fecho (s)' },
            ].map((c) => (
              <div key={c.k} className="grid gap-1">
                <Label className="text-xs text-muted-foreground">{c.r}</Label>
                <Input
                  type="number"
                  value={String(distribuicao[c.k] ?? '')}
                  onChange={(e) => {
                    setDistribuicao((a) => ({ ...a, [c.k]: Number(e.target.value) }))
                    setAlterado(true)
                  }}
                />
              </div>
            ))}
          </div>
        </div>

        <Separator />

        <div>
          <h4 className="text-sm font-medium mb-2">Proibições</h4>
          <p className="text-xs text-muted-foreground mb-2">
            Uma por linha. Vai no pedido para a IA e fica registrada no briefing da peça.
          </p>
          <Textarea
            rows={5}
            value={proibicoes}
            onChange={(e) => {
              setProibicoes(e.target.value)
              setAlterado(true)
            }}
          />
        </div>

        <div className="flex gap-2 justify-end">
          <Button variant="outline" size="sm" onClick={restaurarPadrao} disabled={salvando}>
            <RotateCcw className="h-4 w-4 mr-1" />
            Restaurar padrão
          </Button>
          <Button size="sm" onClick={salvar} disabled={salvando || !alterado}>
            <Save className="h-4 w-4 mr-1" />
            {salvando ? 'Salvando…' : `Salvar como versão ${versao + 1}`}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
