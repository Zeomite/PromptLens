import { env } from '../config/env.js'

export const OAUTH_STATE_COOKIE = 'promptlens_oauth_state'

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  if (!header) return {}

  return Object.fromEntries(
    header
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const index = part.indexOf('=')
        if (index === -1) return [part, '']
        return [part.slice(0, index), decodeURIComponent(part.slice(index + 1))]
      }),
  )
}

export function getSessionCookie(header: string | undefined): string | undefined {
  return parseCookieHeader(header)[env.SESSION_COOKIE_NAME]
}

export function serializeCookie(
  name: string,
  value: string,
  options: { maxAge?: number; expires?: Date; httpOnly?: boolean } = {},
): string {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'SameSite=Lax']

  if (options.httpOnly ?? true) parts.push('HttpOnly')
  if (env.NODE_ENV === 'production') parts.push('Secure')
  if (options.maxAge !== undefined) parts.push(`Max-Age=${options.maxAge}`)
  if (options.expires) parts.push(`Expires=${options.expires.toUTCString()}`)

  return parts.join('; ')
}

export function clearCookie(name: string): string {
  return serializeCookie(name, '', { maxAge: 0, expires: new Date(0) })
}
