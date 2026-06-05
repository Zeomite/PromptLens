import { OAuth2Client } from 'google-auth-library'
import { env } from '../config/env.js'

export interface GoogleIdentity {
  sub: string
  email: string
  name: string | null
  picture: string | null
}

function getGoogleClient(): OAuth2Client {
  if (
    !env.GOOGLE_OAUTH_CLIENT_ID ||
    !env.GOOGLE_OAUTH_CLIENT_SECRET ||
    !env.GOOGLE_OAUTH_REDIRECT_URI
  ) {
    throw new Error('Google OAuth is not configured')
  }

  return new OAuth2Client(
    env.GOOGLE_OAUTH_CLIENT_ID,
    env.GOOGLE_OAUTH_CLIENT_SECRET,
    env.GOOGLE_OAUTH_REDIRECT_URI,
  )
}

export function buildGoogleAuthUrl(state: string): string {
  const client = getGoogleClient()
  return client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'select_account',
    scope: ['openid', 'email', 'profile'],
    state,
  })
}

export async function exchangeGoogleCode(code: string): Promise<GoogleIdentity> {
  const client = getGoogleClient()
  const audience = env.GOOGLE_OAUTH_CLIENT_ID
  if (!audience) {
    throw new Error('Google OAuth is not configured')
  }

  const { tokens } = await client.getToken(code)
  if (!tokens.id_token) {
    throw new Error('Google did not return an ID token')
  }

  const ticket = await client.verifyIdToken({
    idToken: tokens.id_token,
    audience,
  })
  const payload = ticket.getPayload()
  if (!payload?.sub || !payload.email) {
    throw new Error('Google identity is missing required fields')
  }

  return {
    sub: payload.sub,
    email: payload.email,
    name: payload.name ?? null,
    picture: payload.picture ?? null,
  }
}
