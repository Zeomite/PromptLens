import type { FastifyInstance } from 'fastify'
import { llmRegistry } from '../llm/registry.js'

export function providerRoutes(app: FastifyInstance): void {
  app.get('/providers', () => {
    return llmRegistry.list()
  })
}
