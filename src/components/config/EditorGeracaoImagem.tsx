import { useEffect, useMemo, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import {
  carregarConfigImagem,
  lerConfigImagemDoRegistro,
  validarTemplateImagem,
  PLACEHOLDERS_IMAGEM,
  TEMPLATE_PADRAO,
  type ConfigImagem,
} from '@/lib/configImagem'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useToast } from '@/hooks/use-toast'
import { AlertTriangle, Info, Save, ShieldCheck } from 'lucide-react'

const CAMPOS_TEMPLATE = [
  {
    nome: 'template_com_cena' as const,
    rotulo: 'Template da lâmina COM cena',
    ajuda:
      'Base da lâmina que descreve uma cena. Placeholders: {cena}, {aspect_ratio}, {cor_fundo}, {cor_destaque}.',
  },
  {
    nome: 'template_tipografico' as const,
    rotulo: 'Template da lâmina TIPOGRÁFICA',
    ajuda:
      'Base da lâmina de fundo sólido com texto. Não leva {cena}. Placeholders: {aspect_ratio}, {cor_fundo}.',
  },
  {
    nome: 'template_texto' as const,
    rotulo: 'Bloco de TEXTO',
    ajuda:
      'Instrução de renderização do texto da lâmina. Obrigatório o placeholder {texto} — é o texto exato da lâmina, entre aspas.',
  },
  {
    nome: 'template_fecho' as const,
    rotulo: 'Fecho (proibições)',
    ajuda:
      'Proibições finais do prompt: sem logo, sem números, sem marca d’água etc. Entra em TODA lâmina.',
  },
]

// Parâmetros da chamada (modelo/aspect_ratio/rendering_speed), com a nota de
// que o tipo de criativo pode sobrepor cada um (campos img_* em tipos_criativo).
const PARAMETROS = [
  {
    nome: 'modelo_padrao' as const,
    rotulo: 'Modelo padrão',
    ajuda: 'Endpoint do Higgsfield. Hoje: ideogram/v4.0.',
  },
  {
    nome: 'aspect_ratio' as const,
    rotulo: 'Proporção (aspect_ratio)',
    ajuda: 'Proporção da imagem. Hoje: 4:5 (vertical Instagram).',
  },
  {
    nome: 'rendering_speed_com_cena' as const,
    rotulo: 'Velocidade — lâminas com cena',
    ajuda: 'DEFAULT (rápido) nas lâminas que descrevem cena.',
  },
  {
    nome: 'rendering_speed_tipografico' as const,
    rotulo: 'Velocidade — lâminas tipográficas',
    ajuda: 'QUALITY (mais lento, texto mais nítido) nas lâminas de fundo sólido.',
  },
]

const CAMPOS_COR = [
  { nome: 'cor_fundo' as const, rotulo: 'Cor de fundo' },
  { nome: 'cor_destaque' as const, rotulo: 'Cor de destaque' },
  { nome: 'cor_texto' as const, rotulo: 'Cor do texto' },
]

const CAMPOS_TIPOGRAFIA = [
  { nome: 'tipografia_peso' as const, rotulo: 'Peso (bold, semibold…)' },
  { nome: 'tipografia_estilo' as const, rotulo: 'Estilo (condensed sans-serif…)' },
  { nome: 'tipografia_descricao' as const, rotulo: 'Tamanho (large, small…)' },
  { nome: 'posicao_texto' as const, rotulo: 'Posição do texto no quadro' },
]

export function EditorGeracaoImagem() {
  const { toast } = useToast()
  const [id, setId] = useState<string>('')
  const [valores, setValores] = useState<ConfigImagem>({ ...TEMPLATE_PADRAO })
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [semRegistro, setSemRegistro] = useState(false)

  useEffect(() => {
    ;(async () => {
      setCarregando(true)
      try {
        const lista = await pb.collection('config_geracao_imagem').getFullList({ requestKey: null })
        if (lista.length > 0) {
          setId(lista[0].id)
          setValores(lerConfigImagemDoRegistro(lista[0]))
          setSemRegistro(false)
        } else {
          setId('')
          setValores({ ...TEMPLATE_PADRAO })
          setSemRegistro(true)
        }
      } catch {
        setId('')
        setValores({ ...TEMPLATE_PADRAO })
        setSemRegistro(true)
      } finally {
        setCarregando(false)
      }
    })()
  }, [])

  // VALIDAÇÃO DE PLACEHOLDERS (pedido 5): roda em cada template enquanto digita
  // e bloqueia o salvar. {texto} é obrigatório no bloco de texto; qualquer
  // placeholder fora da lista conhecida avisa.
  const validacao = useMemo(() => {
    const porCampo: Record<string, { faltando: string[]; desconhecidos: string[] }> = {}
    CAMPOS_TEMPLATE.forEach((t) => {
      porCampo[t.nome] = validarTemplateImagem(valores[t.nome])
    })
    // O {texto} é obrigatório APENAS no bloco de texto; nos demais é permitido
    // mas não exigido.
    const temErro = CAMPOS_TEMPLATE.some((t) => {
      const v = porCampo[t.nome]
      if (v.desconhecidos.length > 0) return true
      if (t.nome === 'template_texto' && v.faltando.length > 0) return true
      return false
    })
    return { porCampo, temErro }
  }, [valores])

  function set(campo: keyof ConfigImagem, v: any) {
    setValores((atual) => ({ ...atual, [campo]: v }))
  }

  async function salvar() {
    if (validacao.temErro) {
      toast({
        title: 'Tem placeholder inválido no template',
        description: 'Corrija os avisos em vermelho antes de salvar.',
        variant: 'destructive',
      })
      return
    }
    setSalvando(true)
    try {
      const corpo = { ...valores, nome: 'Geração de imagem — Treinari' }
      if (id) {
        await pb.collection('config_geracao_imagem').update(id, corpo)
      } else {
        const criado = await pb.collection('config_geracao_imagem').create(corpo)
        setId(criado.id)
        setSemRegistro(false)
      }
      toast({
        title: 'Configuração salva',
        description: 'A próxima geração já usa os novos valores.',
      })
    } catch (err: any) {
      toast({
        title: 'Não consegui salvar',
        description: err?.response?.message || err?.message || 'Tente de novo.',
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  function restaurarPadrao() {
    setValores({ ...TEMPLATE_PADRAO })
  }

  if (carregando) {
    return <p className="text-sm text-slate-500">Carregando…</p>
  }

  return (
    <div className="space-y-4">
      {semRegistro && (
        <Alert className="border-brand/40 bg-brand/10">
          <Info className="h-4 w-4 text-brand" />
          <AlertDescription className="text-xs text-primary">
            Ainda não existe registro salvo — o sistema está usando o template padrão do código. Ao
            salvar aqui, o registro é criado e passa a valer para todas as gerações.
          </AlertDescription>
        </Alert>
      )}

      <p className="text-sm text-slate-600 max-w-3xl">
        Isto alimenta a geração de imagem do Higgsfield nos três caminhos (geração do servidor,
        pacote de download e teste). O <span className="font-medium">texto entre aspas</span> é o
        texto exato da lâmina, entregue ao placeholder <code className="text-xs">{'{texto}'}</code>.
      </p>

      {/* Avisos de validação — em cima, para o Carlos ver antes de rolar */}
      {CAMPOS_TEMPLATE.map((t) => {
        const v = validacao.porCampo[t.nome]
        if (!v) return null
        const erroTexto = t.nome === 'template_texto' && v.faltando.length > 0
        if (v.desconhecidos.length === 0 && !erroTexto) return null
        return (
          <Alert key={t.nome} variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription className="text-xs">
              <span className="font-semibold">{t.rotulo}:</span>{' '}
              {v.desconhecidos.length > 0 && (
                <>
                  placeholder desconhecido{' '}
                  {v.desconhecidos.map((d) => (
                    <code key={d} className="font-semibold">
                      {`{${d}}`}
                    </code>
                  ))}
                  . Conhecidos: {PLACEHOLDERS_IMAGEM.map((p) => `{${p}}`).join(', ')}.
                </>
              )}
              {v.desconhecidos.length > 0 && erroTexto && ' · '}
              {erroTexto && (
                <>
                  faltando o placeholder obrigatório <code>{'{texto}'}</code>.
                </>
              )}
            </AlertDescription>
          </Alert>
        )
      })}

      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={restaurarPadrao}>
          Restaurar padrão do código
        </Button>
      </div>

      <div className="space-y-3">
        {CAMPOS_TEMPLATE.map((t) => (
          <div key={t.nome} className="space-y-1">
            <div className="flex items-baseline justify-between gap-2">
              <Label htmlFor={t.nome} className="text-sm font-medium">
                {t.rotulo}
              </Label>
              <span className="text-[10px] text-slate-400">
                {valores[t.nome].length} caracteres
              </span>
            </div>
            <Textarea
              id={t.nome}
              value={valores[t.nome]}
              onChange={(e) => set(t.nome, e.target.value)}
              rows={4}
              className="font-mono text-xs"
            />
            <p className="text-[11px] text-slate-500">{t.ajuda}</p>
          </div>
        ))}
      </div>

      <Separator />

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Marca visual</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {CAMPOS_COR.map((c) => (
              <div key={c.nome} className="space-y-1">
                <Label htmlFor={c.nome} className="text-xs">
                  {c.rotulo}
                </Label>
                <Input
                  id={c.nome}
                  value={valores[c.nome]}
                  onChange={(e) => set(c.nome, e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {CAMPOS_TIPOGRAFIA.map((c) => (
              <div key={c.nome} className="space-y-1">
                <Label htmlFor={c.nome} className="text-xs">
                  {c.rotulo}
                </Label>
                <Input
                  id={c.nome}
                  value={valores[c.nome]}
                  onChange={(e) => set(c.nome, e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            ))}
            <div className="space-y-1">
              <Label htmlFor="tipografia_caixa_alta" className="text-xs">
                Texto em caixa alta
              </Label>
              <div className="flex h-8 items-center gap-2">
                <Switch
                  id="tipografia_caixa_alta"
                  checked={valores.tipografia_caixa_alta}
                  onCheckedChange={(v) => set('tipografia_caixa_alta', v)}
                />
                <span className="text-[11px] text-slate-500">
                  {valores.tipografia_caixa_alta ? 'all caps' : 'caixa normal'}
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Parâmetros da chamada</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {PARAMETROS.map((p) => (
              <div key={p.nome} className="space-y-1">
                <Label htmlFor={p.nome} className="text-xs">
                  {p.rotulo}
                </Label>
                <Input
                  id={p.nome}
                  value={valores[p.nome]}
                  onChange={(e) => set(p.nome, e.target.value)}
                  className="h-8 text-xs"
                />
                <p className="text-[11px] text-slate-500">{p.ajuda}</p>
              </div>
            ))}
          </div>
          <div className="flex items-start gap-2 rounded-md border border-slate-300 bg-slate-50 px-3 py-2">
            <ShieldCheck className="h-4 w-4 mt-0.5 shrink-0 text-brand" />
            <p className="text-xs text-primary">
              <span className="font-semibold">Exceção por tipo de criativo:</span> no cadastro do
              tipo (aba “Tipos de criativo”), os campos opcionais{' '}
              <code className="text-[10px]">img_modelo</code>,{' '}
              <code className="text-[10px]">img_aspect_ratio</code> e{' '}
              <code className="text-[10px]">img_rendering_speed</code> sobrepõem estes valores
              globais quando preenchidos.
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center justify-between gap-2 pt-2 border-t">
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-[10px] font-normal">
            {PLACEHOLDERS_IMAGEM.length} placeholders
          </Badge>
        </div>
        <Button onClick={salvar} disabled={salvando || validacao.temErro}>
          <Save className="h-4 w-4 mr-1" />
          {salvando ? 'Salvando…' : 'Salvar configuração'}
        </Button>
      </div>
    </div>
  )
}
