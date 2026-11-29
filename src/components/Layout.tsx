/* Layout Component - A component that wraps the main content of the app
   - Use this file to add a header, footer, or other elements that should be present on every page
   - This component is used in the App.tsx file to wrap the main content of the app */

import { useEffect, useState } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import pb from '@/lib/pocketbase/client'
import RadarHeader from './RadarHeader'

export default function Layout() {
  const [pronto, setPronto] = useState(false)
  const [logado, setLogado] = useState(false)

  // Trava de sessao do painel inteiro.
  //
  // Antes, qualquer rota de /painel abria sem login: as consultas voltavam 400
  // e cada tela inventava uma explicacao propria — "nenhum canal ativo",
  // "nenhum registro ainda", "nada publicado". O dono lia isso como sistema
  // vazio. Em 29/11 aconteceu duas vezes. A falta de sessao tem UM lugar para
  // ser tratada: aqui, mandando para o login.
  useEffect(() => {
    setLogado(pb.authStore.isValid)
    setPronto(true)
  }, [])

  if (!pronto) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-secondary/50">
        <p className="text-sm text-muted-foreground">Carregando…</p>
      </main>
    )
  }

  if (!logado) {
    return <Navigate to="/entrar" replace />
  }

  return (
    <main className="flex flex-col min-h-dvh bg-secondary/50 font-sans text-foreground">
      <RadarHeader />
      <div className="container mx-auto px-4 py-6 max-w-6xl">
        <Outlet />
      </div>
    </main>
  )
}
