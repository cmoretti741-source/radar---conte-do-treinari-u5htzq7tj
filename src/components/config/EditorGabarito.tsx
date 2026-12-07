// Editor do GABARITO de chamada do provedor (pedido do Carlos, 07/12).
//
// Endereço, método, como autentica, o que vai no corpo, por onde vem o
// resultado e os tetos de espera estavam escritos em cada adaptador. Trocar de
// fornecedor exigia código. Agora é dado: um adaptador só executa o gabarito.
//
// O que este editor NÃO faz, de propósito:
//  - não guarda chave nem token: credencial vive em segredo, e aqui só aparece
//    o MARCADOR {{chave}} que o adaptador troca na hora da chamada;
//  - não deixa o dono apagar o último gabarito que funciona: se o campo ficar
//    vazio, o adaptador volta ao padrão do código em vez de quebrar.
import { useEffect, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useToast } from '@/hooks/use-toast'
import { Save, ShieldAlert, Wand2 } from 'lucide-react'

type Registro = Record<string, any>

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

const MODELO_ELEVEN = {
  modo: 'direto',
  url: 'https://api.elevenlabs.io/v1/text-to-speech/{{voice_id}}',
  metodo: 'POST',
  cabecalhos: {
    'xi-api-key': '{{chave}}',
    'Content-Type': 'application/json',
    Accept: 'audio/mpeg',
  },
  corpo: {
    text: '{{texto}}',
    model_id: '{{modelo}}',
    voice_settings: {
      stability: '{{voz.stability}}',
      similarity_boost: '{{voz.similarity_boost}}',
      style: '{{voz.style}}',
      use_speaker_boost: '{{voz.use_speaker_boost}}',
      speed: '{{voz.speed}}',
    },
  },
  modelo: 'eleven_multilingual_v2',
  limite_caracteres: 2000,
  timeout_s: 60,
}

const MODELO_HIGGS = {
  modo: 'assincrono',
  url: 'https://api.higgsfield.ai/{{modelo}}',
  metodo: 'POST',
  autenticacao: 'Key {{key_id}}:{{key_secret}}',
  corpo: {
    prompt: '{{prompt}}',
    aspect_ratio: '{{aspect_ratio}}',
    rendering_speed: '{{rendering_speed}}',
  },
  url_status: 'https://api.higgsfield.ai/requests/{{request_id}}/status',
  caminho_arquivo: ['images[0].url', 'result.url', 'result.image_url', 'url'],
  aspect_ratio: '4:5',
  rendering_speed_com_cena: 'DEFAULT',
  rendering_speed_tipografico: 'QUALITY',
  max_cenas: 10,
  tentativas: 30,
  intervalo_ms: 3000,
  prazo_ms: 150000,
  timeout_submissao_s: 40,
  timeout_status_s: 25,
}

export function EditorGabarito({
  linha,
  nomeProvedor,
  nomeAcao,
  onSalvo,
}: {
  linha: Registro
  nomeProvedor: string
  nomeAcao: string
  onSalvo: () => void
}) {
  const { toast } = useToast()
  const [texto, setTexto] = useState('')
  const [erroJson, setErroJson] = useState('')
  const [salvando, setSalvando] = useState(false)

  const ehHiggs = String(nomeProvedor || '')
    .toLowerCase()
    .includes('higgsfield')
  const ehEleven = String(nomeProvedor || '')
    .toLowerCase()
    .includes('elevenlabs')

  useEffect(() => {
    const atual = lerObjeto(linha?.requisicao)
    setTexto(atual ? JSON.stringify(atual, null, 2) : '')
    setErroJson('')
  }, [linha])

  function validar(t: string): any | null {
    if (t.trim() === '') {
      setErroJson('')
      return null
    }
    try {
      const o = JSON.parse(t)
      if (!o || typeof o !== 'object' || Array.isArray(o)) {
        setErroJson('Precisa ser um objeto JSON.')
        return null
      }
      if (!o.url) {
        setErroJson('Falta o campo "url": sem endereço não há chamada.')
        return null
      }
      setErroJson('')
      return o
    } catch (e: any) {
      setErroJson('JSON inválido: ' + (e?.message || 'verifique vírgulas e aspas.'))
      return null
    }
  }

  function preencherModelo() {
    const modelo = ehHiggs ? MODELO_HIGGS : ehEleven ? MODELO_ELEVEN : null
    if (!modelo) {
      toast({
        title: 'Sem modelo pronto',
        description: 'Só existe modelo pronto para ElevenLabs e Higgsfield. Escreva o JSON.',
      })
      return
    }
    setTexto(JSON.stringify(modelo, null, 2))
    setErroJson('')
  }

  async function salvar() {
    const obj = validar(texto)
    if (texto.trim() !== '' && !obj) return
    setSalvando(true)
    try {
      await pb.collection('provedor_acao').update(linha.id, { requisicao: obj })
      toast({
        title: 'Gabarito salvo',
        description:
          'Vale na próxima chamada. Vazio volta ao padrão do sistema, sem quebrar a geração.',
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
            <CardTitle className="text-base">
              {nomeProvedor} · {nomeAcao}
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Como esta chamada é feita. O adaptador só executa o que está aqui.
            </p>
          </div>
          <Badge
            variant={lerObjeto(linha?.requisicao) ? 'default' : 'outline'}
            className="shrink-0"
          >
            {lerObjeto(linha?.requisicao) ? 'cadastrado' : 'padrão do código'}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <Alert>
          <ShieldAlert className="h-4 w-4" />
          <AlertDescription className="text-xs">
            <strong>Nunca escreva chave, token ou senha aqui.</strong> Use o marcador{' '}
            <code className="px-1 bg-muted rounded">{'{{chave}}'}</code> — o adaptador troca pelo
            segredo na hora da chamada. Este campo é visível a quem tem acesso ao cliente.
          </AlertDescription>
        </Alert>

        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={preencherModelo}>
            <Wand2 className="h-4 w-4 mr-1" />
            Preencher modelo
          </Button>
        </div>

        <div className="grid gap-1">
          <Label className="text-xs text-muted-foreground">Gabarito (JSON)</Label>
          <Textarea
            rows={14}
            className="font-mono text-xs"
            value={texto}
            placeholder={'{\n  "url": "https://...",\n  "metodo": "POST",\n  "corpo": { ... }\n}'}
            onChange={(e) => {
              setTexto(e.target.value)
              validar(e.target.value)
            }}
          />
          {erroJson && <p className="text-xs text-red-600">{erroJson}</p>}
          {!erroJson && texto.trim() === '' && (
            <p className="text-xs text-muted-foreground">
              Vazio: o sistema usa o padrão que já está no código.
            </p>
          )}
        </div>

        <div className="grid gap-1">
          <Label className="text-xs text-muted-foreground">Modelo padrão</Label>
          <Input
            value={String(linha?.modelo_padrao ?? '')}
            readOnly
            className="bg-muted/40"
            title="Muda-se na tela de Motores, junto com o provedor."
          />
        </div>

        <div className="flex justify-end">
          <Button size="sm" onClick={salvar} disabled={salvando || !!erroJson}>
            <Save className="h-4 w-4 mr-1" />
            {salvando ? 'Salvando…' : 'Salvar gabarito'}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
