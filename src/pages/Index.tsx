import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import pb from '@/lib/pocketbase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'

type Props = { modo: 'primeiro' | 'entrar' }

const Index = ({ modo }: Props) => {
  const navigate = useNavigate()
  const [email, setEmail] = useState('c.moretti@treinari.com.br')
  const [senha, setSenha] = useState('')
  const [senha2, setSenha2] = useState('')
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [precisaDefinir, setPrecisaDefinir] = useState(modo === 'primeiro')
  const [mostrarSenha, setMostrarSenha] = useState(false)
  const [mostrarSenha2, setMostrarSenha2] = useState(false)

  useEffect(() => {
    if (pb.authStore.isValid) {
      navigate('/painel', { replace: true })
    }
  }, [navigate])

  async function entrar() {
    setErro('')
    setCarregando(true)
    try {
      await pb.collection('users').authWithPassword(email.trim().toLowerCase(), senha)
      navigate('/painel', { replace: true })
    } catch {
      setErro('E-mail ou senha não conferem.')
    } finally {
      setCarregando(false)
    }
  }

  async function definirAcesso() {
    setErro('')
    if (senha.length < 8) {
      setErro('A senha precisa ter pelo menos 8 caracteres.')
      return
    }
    if (senha !== senha2) {
      setErro('As duas senhas não são iguais.')
      return
    }
    setCarregando(true)
    try {
      const resp: any = await pb.send('/backend/v1/acesso/primeiro-acesso', {
        method: 'POST',
        body: { email: email.trim().toLowerCase() },
      })
      if (!resp?.token) {
        setErro('Não consegui preparar o acesso. Tente de novo.')
        return
      }
      await pb.collection('users').confirmPasswordReset(resp.token, senha, senha)
      await pb.collection('users').authWithPassword(email.trim().toLowerCase(), senha)
      const eu: any = pb.authStore.record
      if (eu?.id) {
        await pb.collection('users').update(eu.id, { perfil_completo: true })
      }
      navigate('/painel', { replace: true })
    } catch (e: any) {
      const msg = String(e?.message || '')
      if (msg.indexOf('perfil_completo') >= 0) {
        navigate('/painel', { replace: true })
        return
      }
      if (msg.indexOf('ja tem senha') >= 0 || msg.indexOf('acesso ja foi definido') >= 0) {
        setPrecisaDefinir(false)
        setSenha('')
        setSenha2('')
        setErro('')
        setAviso('Sua conta já tem senha. Use o e-mail e a senha para entrar.')
        return
      }
      setErro('Não consegui definir o acesso agora. Tente de novo em instantes.')
    } finally {
      setCarregando(false)
    }
  }

  return (
    <div className="min-h-dvh flex items-center justify-center bg-slate-50 px-4 py-10 font-sans">
      <div className="w-full max-w-md space-y-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-primary">Radar</h1>
          <p className="text-sm text-slate-600">Conteúdo da Treinari a partir da notícia do dia.</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              {precisaDefinir ? 'Definir seu acesso' : 'Entrar'}
            </CardTitle>
            <CardDescription>
              {precisaDefinir
                ? 'A senha é sua. Ela não passa por mim, nem fica registrada em nenhum lugar além daqui.'
                : 'Use o e-mail e a senha que você definiu.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {erro && (
              <Alert variant="destructive">
                <AlertTitle>Não foi</AlertTitle>
                <AlertDescription>{erro}</AlertDescription>
              </Alert>
            )}
            {aviso && (
              <Alert>
                <AlertDescription>{aviso}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-2">
              <Label htmlFor="email">E-mail</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={precisaDefinir && carregando}
                autoComplete="username"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="senha">Senha</Label>
              <div className="relative">
                <Input
                  id="senha"
                  type={mostrarSenha ? 'text' : 'password'}
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  autoComplete={precisaDefinir ? 'new-password' : 'current-password'}
                  placeholder={precisaDefinir ? 'mínimo 8 caracteres' : ''}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setMostrarSenha((v) => !v)}
                  aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
                  aria-pressed={mostrarSenha}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                >
                  {mostrarSenha ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {precisaDefinir && (
              <div className="space-y-2">
                <Label htmlFor="senha2">Repetir a senha</Label>
                <div className="relative">
                  <Input
                    id="senha2"
                    type={mostrarSenha2 ? 'text' : 'password'}
                    value={senha2}
                    onChange={(e) => setSenha2(e.target.value)}
                    autoComplete="new-password"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarSenha2((v) => !v)}
                    aria-label={mostrarSenha2 ? 'Ocultar senha' : 'Mostrar senha'}
                    aria-pressed={mostrarSenha2}
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                  >
                    {mostrarSenha2 ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            )}

            <Button
              className="w-full"
              onClick={precisaDefinir ? definirAcesso : entrar}
              disabled={carregando}
            >
              {carregando ? 'Aguarde…' : precisaDefinir ? 'Criar meu acesso' : 'Entrar'}
            </Button>

            <button
              type="button"
              className="text-xs text-slate-500 underline w-full text-center"
              onClick={() => {
                setErro('')
                setPrecisaDefinir(!precisaDefinir)
              }}
            >
              {precisaDefinir ? 'Já tenho senha, quero entrar' : 'Ainda não defini minha senha'}
            </button>
          </CardContent>
        </Card>

        <p className="text-xs text-slate-500 text-center">
          Leitura pública das publicações:{' '}
          <a className="underline" href="/publico">
            página aberta
          </a>
        </p>
      </div>
    </div>
  )
}

export default Index
