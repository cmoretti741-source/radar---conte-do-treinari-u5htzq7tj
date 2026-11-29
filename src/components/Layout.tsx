/* Layout Component - A component that wraps the main content of the app
   - Use this file to add a header, footer, or other elements that should be present on every page
   - This component is used in the App.tsx file to wrap the main content of the app */

import { Outlet } from 'react-router-dom'
import RadarHeader from './RadarHeader'

export default function Layout() {
  return (
    <main className="flex flex-col min-h-dvh bg-secondary/50 font-sans text-foreground">
      <RadarHeader />
      <div className="container mx-auto px-4 py-6 max-w-6xl">
        <Outlet />
      </div>
    </main>
  )
}
