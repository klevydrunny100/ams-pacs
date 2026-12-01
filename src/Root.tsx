import { useEffect, useMemo, useState } from 'react'
import App from './App'
import { AdminPanel } from './components/AdminPanel'
import { LoginScreen } from './components/LoginScreen'
import {
  IDLE_TIMEOUT_MS,
  ensureSeedUsers,
  getSession,
  hasPermission,
  logout,
  roleLabel,
  touchSession,
  type Permission,
  type Session,
} from './lib/auth'
import './components/Shell.css'

export type AppSection =
  | 'dashboard'
  | 'patients'
  | 'studies'
  | 'reports'
  | 'ai'
  | 'admin'

const NAV: Array<{ id: AppSection; label: string; permission?: Permission }> = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'patients', label: 'Pacientes', permission: 'patients.register' },
  { id: 'studies', label: 'Estudos e imagens DICOM', permission: 'studies.view' },
  { id: 'reports', label: 'Relatórios', permission: 'reports.view' },
  { id: 'ai', label: 'AMS PACS IA', permission: 'ai.use' },
  { id: 'admin', label: 'Configurações', permission: 'settings.view' },
]

const logoSrc = `${import.meta.env.BASE_URL}ams-pacs-logo-header.png?v=10`

export default function Root() {
  const [ready, setReady] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [section, setSection] = useState<AppSection>('dashboard')

  useEffect(() => {
    void (async () => {
      await ensureSeedUsers()
      setSession(getSession())
      setReady(true)
    })()
  }, [])

  // Idle auto-logout
  useEffect(() => {
    if (!session) return
    let timer = window.setTimeout(() => {
      logout('idle')
      setSession(null)
      setSection('dashboard')
    }, IDLE_TIMEOUT_MS)

    const bump = () => {
      touchSession()
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        logout('idle')
        setSession(null)
        setSection('dashboard')
      }, IDLE_TIMEOUT_MS)
    }

    const events = ['pointerdown', 'keydown', 'mousemove', 'touchstart', 'scroll'] as const
    for (const ev of events) window.addEventListener(ev, bump, { passive: true })
    return () => {
      window.clearTimeout(timer)
      for (const ev of events) window.removeEventListener(ev, bump)
    }
  }, [session])

  const nav = useMemo(() => {
    if (!session) return []
    return NAV.filter((n) => !n.permission || hasPermission(session.role, n.permission))
  }, [session])

  if (!ready) {
    return <div className="login-screen" style={{ placeItems: 'center' }}>A preparar AMS PACS…</div>
  }

  if (!session) {
    return (
      <LoginScreen
        onSuccess={(s) => {
          setSession(s)
          setSection(
            hasPermission(s.role, 'studies.view')
              ? 'dashboard'
              : hasPermission(s.role, 'patients.register')
                ? 'patients'
                : 'dashboard',
          )
        }}
      />
    )
  }

  const openSection = (id: AppSection) => {
    const item = NAV.find((n) => n.id === id)
    if (item?.permission && !hasPermission(session.role, item.permission)) return
    setSection(id)
  }

  return (
    <div className="ams-shell">
      <header className="ams-shell-top">
        <div className="ams-shell-brand">
          <img src={logoSrc} alt="AMS PACS" />
          <div>
            <strong>AMS PACS</strong>
            <span>Anytech Medical Service</span>
          </div>
        </div>
        <nav className="ams-shell-nav" aria-label="Secções">
          {nav.map((n) => (
            <button
              key={n.id}
              type="button"
              className={section === n.id ? 'on' : ''}
              onClick={() => openSection(n.id)}
            >
              {n.label}
            </button>
          ))}
        </nav>
        <div className="ams-shell-user">
          <div className="who">
            <b>{session.name}</b>
            <i>
              {roleLabel(session.role)} · {session.email}
            </i>
          </div>
          <button
            type="button"
            onClick={() => {
              logout('manual')
              setSession(null)
            }}
          >
            Terminar sessão
          </button>
        </div>
      </header>

      <main className={`ams-shell-body ${section === 'studies' || section === 'ai' ? 'viewer-mode' : ''}`}>
        {section === 'dashboard' && (
          <div className="ams-page">
            <h2>Dashboard</h2>
            <p className="lede">
              Organização AMS PACS: autenticação, pacientes, estudos DICOM (Orthanc), relatórios, IA e
              administração — cada funcionário com as suas permissões.
            </p>
            <div className="ams-cards">
              {nav
                .filter((n) => n.id !== 'dashboard')
                .map((n) => (
                  <button key={n.id} type="button" className="ams-card" onClick={() => openSection(n.id)}>
                    <b>{n.label}</b>
                    <span>
                      {n.id === 'studies'
                        ? 'Workstation DICOM integrada com Orthanc'
                        : n.id === 'admin'
                          ? 'Utilizadores, auditoria e segurança'
                          : n.id === 'ai'
                            ? 'Assistente clínico AMS PACS IA'
                            : n.id === 'reports'
                              ? 'Elaborar e consultar relatórios'
                              : 'Registo de pacientes e pedidos'}
                    </span>
                  </button>
                ))}
            </div>
            <div className="ams-note">
              Orthanc: armazenamento e gestão DICOM. AMS PACS: autenticação, permissões e histórico.
              Sessão confiável e encerramento automático por inatividade estão ativos.
            </div>
          </div>
        )}

        {section === 'patients' && (
          <div className="ams-page">
            <h2>Pacientes</h2>
            <p className="lede">
              Rececionistas e técnicos registam pacientes e pedidos. Os exames ficam associados ao
              paciente no fluxo DICOM / Orthanc.
            </p>
            <div className="ams-note">
              Módulo de registo pronto para integração HL7/pedido — use o Explorador DICOM em Estudos
              para os pacientes já presentes no PACS.
            </div>
            <button type="button" className="ams-btn" onClick={() => openSection('studies')}>
              Ir para Estudos DICOM
            </button>
          </div>
        )}

        {section === 'reports' && (
          <div className="ams-page">
            <h2>Relatórios</h2>
            <p className="lede">
              Radiologistas elaboram relatórios; médicos consultam. Abra um estudo e use Relatório na
              workstation.
            </p>
            <button type="button" className="ams-btn" onClick={() => openSection('studies')}>
              Abrir workstation
            </button>
          </div>
        )}

        {section === 'admin' && hasPermission(session.role, 'users.manage') && (
          <AdminPanel session={session} />
        )}
        {section === 'admin' && !hasPermission(session.role, 'users.manage') && (
          <div className="ams-page">
            <h2>Configurações</h2>
            <p className="lede">A sua conta não tem permissão de administração de utilizadores.</p>
          </div>
        )}

        {(section === 'studies' || section === 'ai') && (
          <App
            session={session}
            forceAiOpen={section === 'ai'}
            onOpenAiSection={() => setSection('ai')}
          />
        )}
      </main>
    </div>
  )
}
