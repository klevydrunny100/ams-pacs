import { useMemo, useState, type FormEvent } from 'react'
import {
  ROLES,
  login,
  requestPasswordReset,
  type Session,
} from '../lib/auth'
import './LoginScreen.css'

const logoSrc = `${import.meta.env.BASE_URL}ams-pacs-logo-header.png?v=10`

type Mode = 'login' | 'recover'

export function LoginScreen({ onSuccess }: { onSuccess: (session: Session) => void }) {
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('admin@anytech.ao')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [trusted, setTrusted] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')

  const roleLines = useMemo(() => ROLES, [])

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setOk('')
    setBusy(true)
    try {
      if (mode === 'recover') {
        const res = requestPasswordReset(email)
        setOk(res.message)
        return
      }
      const res = await login(email, password, trusted)
      if (!res.ok) {
        setError(res.error)
        return
      }
      onSuccess(res.session)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao iniciar sessão')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-brand">
          <img src={logoSrc} alt="AMS PACS" />
          <h1>
            AMS <span>PACS</span>
          </h1>
          <p>Anytech Medical Service</p>
        </div>

        <form className="login-form" onSubmit={onSubmit}>
          <div className="login-field">
            <label htmlFor="ams-user">Utilizador ou e-mail</label>
            <input
              id="ams-user"
              name="username"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nome@anytech.ao"
              required
            />
          </div>

          {mode === 'login' && (
            <div className="login-field">
              <label htmlFor="ams-pass">Palavra-passe</label>
              <div className="login-pass-row">
                <input
                  id="ams-pass"
                  name="password"
                  type={showPass ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-pressed={showPass}
                  title={showPass ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}
                >
                  {showPass ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>
            </div>
          )}

          {mode === 'login' && (
            <div className="login-row">
              <label className="login-check">
                <input
                  type="checkbox"
                  checked={trusted}
                  onChange={(e) => setTrusted(e.target.checked)}
                />
                Manter sessão iniciada (dispositivo confiável)
              </label>
              <button type="button" className="login-link" onClick={() => setMode('recover')}>
                Recuperar palavra-passe
              </button>
            </div>
          )}

          {mode === 'recover' && (
            <div className="login-row">
              <button type="button" className="login-link" onClick={() => setMode('login')}>
                Voltar ao início de sessão
              </button>
            </div>
          )}

          {error ? <p className="login-error">{error}</p> : null}
          {ok ? <p className="login-ok">{ok}</p> : null}

          <button className="login-submit" type="submit" disabled={busy}>
            {busy
              ? 'Aguarde…'
              : mode === 'recover'
                ? 'Pedir recuperação'
                : 'Iniciar sessão'}
          </button>
        </form>

        <div className="login-demo">
          <strong>Perfis e permissões</strong>
          <div className="login-roles">
            {roleLines.map((r) => (
              <div key={r.id}>
                <b>{r.label}</b>
                <span>{r.description}</span>
              </div>
            ))}
          </div>
          <p style={{ margin: '0.85rem 0 0' }}>
            Demo: <strong>admin@anytech.ao</strong> / <strong>Admin@2026</strong> — palavras-passe
            guardadas com PBKDF2 (nunca em texto simples). Orthanc mantém o armazenamento DICOM.
          </p>
        </div>
      </div>
    </div>
  )
}
