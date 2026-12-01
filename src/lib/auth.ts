/** AMS PACS authentication, roles, sessions and activity log.
 * Passwords are stored as PBKDF2 hashes — never plaintext.
 * Orthanc remains the DICOM store; AMS issues session tokens for API calls.
 */

export type Role =
  | 'administrador'
  | 'radiologista'
  | 'medico'
  | 'tecnico'
  | 'rececionista'

export type Permission =
  | 'system.admin'
  | 'users.manage'
  | 'patients.register'
  | 'orders.create'
  | 'studies.view'
  | 'studies.upload'
  | 'studies.organize'
  | 'studies.export'
  | 'reports.view'
  | 'reports.write'
  | 'ai.use'
  | 'audit.view'
  | 'settings.view'

export interface RoleInfo {
  id: Role
  label: string
  description: string
  permissions: Permission[]
}

export const ROLES: RoleInfo[] = [
  {
    id: 'administrador',
    label: 'Administrador',
    description: 'Controlo total do sistema',
    permissions: [
      'system.admin',
      'users.manage',
      'patients.register',
      'orders.create',
      'studies.view',
      'studies.upload',
      'studies.organize',
      'studies.export',
      'reports.view',
      'reports.write',
      'ai.use',
      'audit.view',
      'settings.view',
    ],
  },
  {
    id: 'radiologista',
    label: 'Radiologista',
    description: 'Visualizar exames e elaborar relatórios',
    permissions: [
      'studies.view',
      'studies.export',
      'reports.view',
      'reports.write',
      'ai.use',
      'patients.register',
    ],
  },
  {
    id: 'medico',
    label: 'Médico',
    description: 'Consultar exames e relatórios',
    permissions: ['studies.view', 'reports.view', 'ai.use'],
  },
  {
    id: 'tecnico',
    label: 'Técnico de Radiologia',
    description: 'Carregar e organizar exames',
    permissions: [
      'studies.view',
      'studies.upload',
      'studies.organize',
      'patients.register',
      'orders.create',
    ],
  },
  {
    id: 'rececionista',
    label: 'Rececionista',
    description: 'Registar pacientes e pedidos',
    permissions: ['patients.register', 'orders.create', 'studies.view'],
  },
]

export interface AuthUser {
  id: string
  name: string
  email: string
  role: Role
  active: boolean
  createdAt: string
  lastLoginAt?: string
  /** PBKDF2 hash payload: iterations:salt:hex */
  passwordHash: string
}

export interface Session {
  token: string
  userId: string
  email: string
  name: string
  role: Role
  trustedDevice: boolean
  createdAt: number
  expiresAt: number
  /** Opaque token for Orthanc / DICOM API calls — never the password */
  orthancToken: string
}

export interface ActivityEvent {
  id: string
  at: string
  userId: string
  userName: string
  userEmail: string
  action: string
  detail?: string
}

const USERS_KEY = 'ams.auth.users.v1'
const SESSION_KEY = 'ams.auth.session.v1'
const TRUSTED_KEY = 'ams.auth.trusted.v1'
const ACTIVITY_KEY = 'ams.auth.activity.v1'

const SESSION_MS = 8 * 60 * 60 * 1000
const TRUSTED_SESSION_MS = 30 * 24 * 60 * 60 * 1000
const IDLE_MS = 30 * 60 * 1000

function roleInfo(role: Role) {
  return ROLES.find((r) => r.id === role)!
}

export function roleLabel(role: Role) {
  return roleInfo(role).label
}

export function roleDescription(role: Role) {
  return roleInfo(role).description
}

export function hasPermission(role: Role, permission: Permission) {
  return roleInfo(role).permissions.includes(permission)
}

function toHex(buf: ArrayBuffer) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function fromHex(hex: string) {
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return out
}

/** Hash password with PBKDF2-SHA-256. Never store plaintext. */
export async function hashPassword(password: string, saltHex?: string) {
  const iterations = 120_000
  const salt = saltHex ? fromHex(saltHex) : crypto.getRandomValues(new Uint8Array(16))
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    keyMaterial,
    256,
  )
  return `${iterations}:${toHex(salt.buffer)}:${toHex(bits)}`
}

export async function verifyPassword(password: string, stored: string) {
  const [iter, salt, hash] = stored.split(':')
  if (!iter || !salt || !hash) return false
  const next = await hashPassword(password, salt)
  return next === stored
}

function loadUsers(): AuthUser[] {
  try {
    const raw = localStorage.getItem(USERS_KEY)
    if (raw) return JSON.parse(raw) as AuthUser[]
  } catch {
    /* ignore */
  }
  return []
}

function saveUsers(users: AuthUser[]) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users))
}

export function listUsers() {
  return loadUsers().map(({ passwordHash: _, ...u }) => u)
}

export async function ensureSeedUsers() {
  const existing = loadUsers()
  if (existing.length) return existing

  const seeds: Array<Omit<AuthUser, 'passwordHash'> & { password: string }> = [
    {
      id: 'u-admin',
      name: 'Admin Anytech',
      email: 'admin@anytech.ao',
      role: 'administrador',
      active: true,
      createdAt: new Date().toISOString(),
      password: 'Admin@2026',
    },
    {
      id: 'u-radio',
      name: 'Dra. Ana Radiologista',
      email: 'radio@anytech.ao',
      role: 'radiologista',
      active: true,
      createdAt: new Date().toISOString(),
      password: 'Radio@2026',
    },
    {
      id: 'u-medico',
      name: 'Dr. Carlos Médico',
      email: 'medico@anytech.ao',
      role: 'medico',
      active: true,
      createdAt: new Date().toISOString(),
      password: 'Medico@2026',
    },
    {
      id: 'u-tec',
      name: 'Téc. João Imagem',
      email: 'tec@anytech.ao',
      role: 'tecnico',
      active: true,
      createdAt: new Date().toISOString(),
      password: 'Tec@2026',
    },
    {
      id: 'u-recep',
      name: 'Maria Receção',
      email: 'recep@anytech.ao',
      role: 'rececionista',
      active: true,
      createdAt: new Date().toISOString(),
      password: 'Recep@2026',
    },
  ]

  const users: AuthUser[] = []
  for (const s of seeds) {
    const { password, ...rest } = s
    users.push({ ...rest, passwordHash: await hashPassword(password) })
  }
  saveUsers(users)
  return users
}

export function getSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const session = JSON.parse(raw) as Session
    if (Date.now() > session.expiresAt) {
      clearSession()
      return null
    }
    return session
  } catch {
    return null
  }
}

function persistSession(session: Session) {
  const payload = JSON.stringify(session)
  sessionStorage.removeItem(SESSION_KEY)
  localStorage.removeItem(SESSION_KEY)
  if (session.trustedDevice) localStorage.setItem(SESSION_KEY, payload)
  else sessionStorage.setItem(SESSION_KEY, payload)
  if (session.trustedDevice) {
    localStorage.setItem(TRUSTED_KEY, JSON.stringify({ deviceId: session.token.slice(0, 12), at: Date.now() }))
  }
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY)
  sessionStorage.removeItem(SESSION_KEY)
}

function mintToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return toHex(bytes.buffer)
}

export async function login(
  emailOrUser: string,
  password: string,
  trustedDevice: boolean,
): Promise<{ ok: true; session: Session } | { ok: false; error: string }> {
  await ensureSeedUsers()
  const key = emailOrUser.trim().toLowerCase()
  const users = loadUsers()
  const user = users.find((u) => u.email.toLowerCase() === key || u.name.toLowerCase() === key)
  if (!user) return { ok: false, error: 'Utilizador ou palavra-passe incorretos.' }
  if (!user.active) return { ok: false, error: 'Conta bloqueada. Contacte o administrador.' }
  const valid = await verifyPassword(password, user.passwordHash)
  if (!valid) {
    logActivity({
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      action: 'login.failed',
      detail: 'Palavra-passe inválida',
    })
    return { ok: false, error: 'Utilizador ou palavra-passe incorretos.' }
  }

  const now = Date.now()
  const session: Session = {
    token: mintToken(),
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    trustedDevice,
    createdAt: now,
    expiresAt: now + (trustedDevice ? TRUSTED_SESSION_MS : SESSION_MS),
    orthancToken: `orthanc.${mintToken()}`,
  }
  persistSession(session)
  user.lastLoginAt = new Date().toISOString()
  saveUsers(users)
  logActivity({
    userId: user.id,
    userName: user.name,
    userEmail: user.email,
    action: 'login.ok',
    detail: trustedDevice ? 'Dispositivo confiável' : 'Sessão normal',
  })
  return { ok: true, session }
}

export function logout(reason = 'manual') {
  const session = getSession()
  if (session) {
    logActivity({
      userId: session.userId,
      userName: session.name,
      userEmail: session.email,
      action: 'logout',
      detail: reason,
    })
  }
  clearSession()
}

export function touchSession() {
  const session = getSession()
  if (!session) return null
  const max = session.trustedDevice ? TRUSTED_SESSION_MS : SESSION_MS
  session.expiresAt = Math.min(session.createdAt + max, Date.now() + IDLE_MS)
  persistSession(session)
  return session
}

export function requestPasswordReset(email: string) {
  const users = loadUsers()
  const user = users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase())
  logActivity({
    userId: user?.id || 'unknown',
    userName: user?.name || email,
    userEmail: email.trim().toLowerCase(),
    action: 'password.reset_request',
    detail: user ? 'Pedido registado para o administrador' : 'Email não encontrado (pedido registado)',
  })
  // Never reveal whether the account exists
  return {
    ok: true as const,
    message:
      'Se a conta existir, o administrador receberá o pedido de recuperação. As palavras-passe nunca são enviadas em texto simples.',
  }
}

export async function createUser(input: {
  name: string
  email: string
  role: Role
  password: string
  actor: Session
}) {
  if (!hasPermission(input.actor.role, 'users.manage')) throw new Error('Sem permissão')
  const users = loadUsers()
  if (users.some((u) => u.email.toLowerCase() === input.email.trim().toLowerCase())) {
    throw new Error('Já existe uma conta com este e-mail')
  }
  if (input.password.length < 8) throw new Error('A palavra-passe deve ter pelo menos 8 caracteres')
  const user: AuthUser = {
    id: `u-${mintToken().slice(0, 10)}`,
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    role: input.role,
    active: true,
    createdAt: new Date().toISOString(),
    passwordHash: await hashPassword(input.password),
  }
  users.push(user)
  saveUsers(users)
  logActivity({
    userId: input.actor.userId,
    userName: input.actor.name,
    userEmail: input.actor.email,
    action: 'users.create',
    detail: `${user.email} · ${roleLabel(user.role)}`,
  })
  return user
}

export async function updateUser(
  id: string,
  patch: Partial<Pick<AuthUser, 'name' | 'email' | 'role' | 'active'>> & { password?: string },
  actor: Session,
) {
  if (!hasPermission(actor.role, 'users.manage')) throw new Error('Sem permissão')
  const users = loadUsers()
  const idx = users.findIndex((u) => u.id === id)
  if (idx < 0) throw new Error('Utilizador não encontrado')
  const user = users[idx]
  if (patch.name != null) user.name = patch.name.trim()
  if (patch.email != null) user.email = patch.email.trim().toLowerCase()
  if (patch.role != null) user.role = patch.role
  if (patch.active != null) user.active = patch.active
  if (patch.password) {
    if (patch.password.length < 8) throw new Error('A palavra-passe deve ter pelo menos 8 caracteres')
    user.passwordHash = await hashPassword(patch.password)
  }
  users[idx] = user
  saveUsers(users)
  logActivity({
    userId: actor.userId,
    userName: actor.name,
    userEmail: actor.email,
    action: patch.active === false ? 'users.block' : patch.password ? 'users.password' : 'users.edit',
    detail: user.email,
  })
  return user
}

export function deleteUser(id: string, actor: Session) {
  if (!hasPermission(actor.role, 'users.manage')) throw new Error('Sem permissão')
  if (id === actor.userId) throw new Error('Não pode eliminar a sua própria conta')
  const users = loadUsers()
  const user = users.find((u) => u.id === id)
  if (!user) throw new Error('Utilizador não encontrado')
  saveUsers(users.filter((u) => u.id !== id))
  logActivity({
    userId: actor.userId,
    userName: actor.name,
    userEmail: actor.email,
    action: 'users.delete',
    detail: user.email,
  })
}

export function logActivity(event: Omit<ActivityEvent, 'id' | 'at'>) {
  const entry: ActivityEvent = {
    id: `a-${mintToken().slice(0, 12)}`,
    at: new Date().toISOString(),
    ...event,
  }
  try {
    const prev = JSON.parse(localStorage.getItem(ACTIVITY_KEY) || '[]') as ActivityEvent[]
    const next = [entry, ...prev].slice(0, 500)
    localStorage.setItem(ACTIVITY_KEY, JSON.stringify(next))
  } catch {
    /* ignore */
  }
  return entry
}

export function listActivity(limit = 100) {
  try {
    const prev = JSON.parse(localStorage.getItem(ACTIVITY_KEY) || '[]') as ActivityEvent[]
    return prev.slice(0, limit)
  } catch {
    return []
  }
}

export function logStudyAction(
  session: Session,
  action: 'studies.open' | 'studies.export' | 'studies.upload' | 'studies.edit',
  detail: string,
) {
  logActivity({
    userId: session.userId,
    userName: session.name,
    userEmail: session.email,
    action,
    detail,
  })
}

export const IDLE_TIMEOUT_MS = IDLE_MS
