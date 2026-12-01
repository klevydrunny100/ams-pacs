/**
 * Orthanc remains responsible for DICOM storage & C-STORE / Q/R.
 * AMS PACS authentication issues a short-lived token that Orthanc (or a
 * gateway) can validate — passwords never leave the AMS auth layer.
 */
import type { Session } from './auth'

export interface OrthancConnection {
  baseUrl: string
  /** Bearer / custom header value derived from the AMS session */
  authHeader: string
  userId: string
  role: string
}

/** Build Orthanc client credentials from an AMS PACS session. */
export function orthancFromSession(
  session: Session,
  baseUrl = (import.meta as ImportMeta & { env?: Record<string, string> }).env?.VITE_ORTHANC_URL ||
    'http://127.0.0.1:8042',
): OrthancConnection {
  return {
    baseUrl: baseUrl.replace(/\/$/, ''),
    authHeader: `Bearer ${session.orthancToken}`,
    userId: session.userId,
    role: session.role,
  }
}

/** Example fetch wrapper — attach AMS token; Orthanc plugin/gateway enforces ACL. */
export async function orthancFetch(
  session: Session,
  path: string,
  init: RequestInit = {},
) {
  const conn = orthancFromSession(session)
  const headers = new Headers(init.headers || {})
  headers.set('Authorization', conn.authHeader)
  headers.set('X-AMS-User', session.email)
  headers.set('X-AMS-Role', session.role)
  return fetch(`${conn.baseUrl}${path.startsWith('/') ? path : `/${path}`}`, {
    ...init,
    headers,
  })
}
