import type { Metadata, Viewport } from 'next'
import './globals.css'
import ThemeToggle from '@/components/ui/ThemeToggle'

export const metadata: Metadata = {
  title: { default: 'Aquaria', template: '%s — Aquaria' },
  description: 'Sistema de bitácoras operativas',
  icons: {
    icon: '/favicon.ico',
    shortcut: '/favicon.ico',
    apple: '/icon.png',
  },
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Aquaria',
  },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#E8EDF2' },
    { media: '(prefers-color-scheme: dark)', color: '#1B365D' },
  ],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className="h-full" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "try{const t=localStorage.getItem('aquaria-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch{}" }} />
        {/* Apple PWA */}
        <meta name="mobile-web-app-capable" content="yes" />
        <link rel="apple-touch-icon" href="/icon-192.png" />
      </head>
      <body className="h-full bg-aq-canvas font-sans antialiased">
        {children}
        <ThemeToggle />
      </body>
    </html>
  )
}

