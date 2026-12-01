import { useMemo, useState, type FormEvent } from 'react'
import {
  ROLES,
  createUser,
  deleteUser,
  listActivity,
  listUsers,
  roleLabel,
  updateUser,
  type Role,
  type Session,
} from '../lib/auth'

export function AdminPanel({ session, onChange }: { session: Session; onChange?: () => void }) {
  const [tick, setTick] = useState(0)
  const users = useMemo(() => listUsers(), [tick])
  const activity = useMemo(() => listActivity(80), [tick])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('rececionista')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState('')

  const refresh = () => {
    setTick((n) => n + 1)
    onChange?.()
  }

  const onCreate = async (e: FormEvent) => {
    e.preventDefault()
    setMsg('')
    try {
      await createUser({ name, email, role, password, actor: session })
      setName('')
      setEmail('')
      setPassword('')
      setRole('rececionista')
      setMsg('Conta criada.')
      refresh()
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Falha ao criar conta')
    }
  }

  return (
    <div className="ams-page">
      <h2>Configurações e administração</h2>
      <p className="lede">
        Gestão de utilizadores, permissões por perfil e histórico de atividades. Orthanc continua a
        armazenar DICOM; o AMS PACS autentica e regista o acesso.
      </p>

      <h3>Perfis</h3>
      <div className="ams-cards" style={{ marginBottom: '1.25rem' }}>
        {ROLES.map((r) => (
          <div key={r.id} className="ams-card" style={{ cursor: 'default' }}>
            <b>{r.label}</b>
            <span>{r.description}</span>
          </div>
        ))}
      </div>

      <h3>Gestão de utilizadores</h3>
      <form className="ams-form" onSubmit={onCreate}>
        <div className="ams-form-grid">
          <label>
            Nome
            <input value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label>
            E-mail
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          <label>
            Perfil
            <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {ROLES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Palavra-passe inicial
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              required
            />
          </label>
        </div>
        <button type="submit">Criar conta</button>
        {msg ? <p className="lede" style={{ margin: 0 }}>{msg}</p> : null}
      </form>

      <table className="ams-table">
        <thead>
          <tr>
            <th>Utilizador</th>
            <th>Perfil</th>
            <th>Estado</th>
            <th>Ações</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td>
                <b>{u.name}</b>
                <div className="lede" style={{ margin: 0 }}>
                  {u.email}
                </div>
              </td>
              <td>{roleLabel(u.role)}</td>
              <td>
                <span className={`ams-badge ${u.active ? '' : 'off'}`}>
                  {u.active ? 'Ativo' : 'Bloqueado'}
                </span>
              </td>
              <td>
                <div className="ams-actions">
                  <button
                    type="button"
                    onClick={async () => {
                      await updateUser(u.id, { active: !u.active }, session)
                      refresh()
                    }}
                  >
                    {u.active ? 'Bloquear' : 'Desbloquear'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const next = window.prompt('Nova palavra-passe (≥8)', '')
                      if (!next) return
                      try {
                        await updateUser(u.id, { password: next }, session)
                        refresh()
                      } catch (err) {
                        window.alert(err instanceof Error ? err.message : 'Erro')
                      }
                    }}
                  >
                    Nova senha
                  </button>
                  <button
                    type="button"
                    className="danger"
                    disabled={u.id === session.userId}
                    onClick={() => {
                      if (!window.confirm(`Eliminar ${u.email}?`)) return
                      try {
                        deleteUser(u.id, session)
                        refresh()
                      } catch (err) {
                        window.alert(err instanceof Error ? err.message : 'Erro')
                      }
                    }}
                  >
                    Eliminar
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3 style={{ marginTop: '1.75rem' }}>Histórico de atividades</h3>
      <p className="lede">Quem abriu, alterou, exportou ou administrou o sistema.</p>
      <table className="ams-table">
        <thead>
          <tr>
            <th>Quando</th>
            <th>Utilizador</th>
            <th>Ação</th>
            <th>Detalhe</th>
          </tr>
        </thead>
        <tbody>
          {activity.map((a) => (
            <tr key={a.id}>
              <td>{new Date(a.at).toLocaleString()}</td>
              <td>
                {a.userName}
                <div className="lede" style={{ margin: 0 }}>
                  {a.userEmail}
                </div>
              </td>
              <td>
                <code>{a.action}</code>
              </td>
              <td>{a.detail || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="ams-note">
        Segurança: palavras-passe com PBKDF2, sessões com expiração e encerramento automático por
        inatividade, permissões por perfil, e token AMS → Orthanc (sem reutilizar a palavra-passe).
      </div>
    </div>
  )
}
