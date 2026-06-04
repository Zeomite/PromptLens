const schemaNamePattern = /^[A-Za-z_][A-Za-z0-9_]*$/

function assertValidSchemaName(schema: string): void {
  if (!schemaNamePattern.test(schema)) {
    throw new Error(`Invalid PostgreSQL schema name: ${schema}`)
  }
}

export function quoteIdentifier(identifier: string): string {
  assertValidSchemaName(identifier)
  return `"${identifier}"`
}

export function buildSearchPathOption(schema: string): string {
  assertValidSchemaName(schema)
  return `-c search_path=${schema},public`
}

export function getRuntimeSchema(nodeEnv: 'development' | 'test' | 'production'): 'app' | 'test' {
  return nodeEnv === 'test' ? 'test' : 'app'
}
