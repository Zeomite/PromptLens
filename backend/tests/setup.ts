process.env['NODE_ENV'] = 'test'
process.env['DATABASE_URL'] ??= 'postgresql://localhost:5432/promptlens'
process.env['REDIS_URL'] ??= 'redis://localhost:6379'
process.env['OPENAI_API_KEY'] = ''
process.env['ANTHROPIC_API_KEY'] = ''
process.env['GEMINI_API_KEY'] = ''

const { runMigrations } = await import('../src/db/migrate.js')
const { db } = await import('../src/db/index.js')

beforeEach(async (context) => {
  const filepath = context.task.file?.filepath ?? ''
  if (!filepath.includes('/integration/')) {
    return
  }

  await runMigrations()
  await db.query(`
    TRUNCATE eval_results, eval_runs, test_cases, test_sets,
             prompt_versions, prompts, sessions, users RESTART IDENTITY CASCADE
  `)
})

afterAll(async () => {
  await db.end()
})
