import type { FastifyReply, FastifyRequest } from 'fastify'
import { getSessionCookie } from './cookies.js'
import { getSessionUser } from './session.js'
import type { UserRow } from '../types/db.types.js'

export async function getCurrentUser(req: FastifyRequest): Promise<UserRow | null> {
  const token = getSessionCookie(req.headers.cookie)
  return getSessionUser(token)
}

export async function requireUser(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<UserRow | null> {
  const user = await getCurrentUser(req)
  if (!user) {
    void reply.status(401).send({ error: 'Authentication required' })
    return null
  }
  return user
}
