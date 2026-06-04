import { describe, expect, test } from 'vitest'
import { buildSearchPathOption, getRuntimeSchema, quoteIdentifier } from '../../src/db/schema.js'

describe('database schema utilities', () => {
  test('builds a PostgreSQL search_path option for the selected schema', () => {
    expect(buildSearchPathOption('app')).toBe('-c search_path=app,public')
  })

  test('quotes valid schema identifiers for SQL statements', () => {
    expect(quoteIdentifier('test_schema')).toBe('"test_schema"')
  })

  test('rejects invalid schema identifiers', () => {
    expect(() => buildSearchPathOption('bad-schema')).toThrow('Invalid PostgreSQL schema name')
    expect(() => quoteIdentifier('public;drop schema app')).toThrow(
      'Invalid PostgreSQL schema name',
    )
  })

  test('selects hardcoded runtime schemas from NODE_ENV', () => {
    expect(getRuntimeSchema('development')).toBe('app')
    expect(getRuntimeSchema('production')).toBe('app')
    expect(getRuntimeSchema('test')).toBe('test')
  })
})
