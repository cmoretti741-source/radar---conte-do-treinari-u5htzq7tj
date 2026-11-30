/* Main App Component - Handles routing (using react-router-dom), query client and other providers - use this file to add all routes */
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import Index from './pages/Index'
import Aprovacao from './pages/Aprovacao'
import Aprovados from './pages/Aprovados'
import Noticias from './pages/Noticias'
import Disparar from './pages/Disparar'
import Escolha from './pages/Escolha'
import Correcao from './pages/Correcao'
import Config from './pages/Config'
import Publico from './pages/Publico'
import Gerar from './pages/Gerar'
import Motores from './pages/Motores'
import NotFound from './pages/NotFound'
import Layout from './components/Layout'

const App = () => (
  <BrowserRouter>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <Routes>
        <Route path="/" element={<Index modo="primeiro" />} />
        <Route path="/entrar" element={<Index modo="entrar" />} />
        <Route path="/publico" element={<Publico />} />
        <Route element={<Layout />}>
          <Route path="/painel" element={<Aprovacao />} />
          <Route path="/painel/aprovados" element={<Aprovados />} />
          <Route path="/painel/noticias" element={<Noticias />} />
          <Route path="/painel/disparar" element={<Disparar />} />
          <Route path="/painel/escolha" element={<Escolha />} />
          <Route path="/painel/gerar" element={<Gerar />} />
          <Route path="/painel/motores" element={<Motores />} />
          <Route path="/painel/correcao" element={<Correcao />} />
          <Route path="/painel/config" element={<Config />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </TooltipProvider>
  </BrowserRouter>
)

export default App
