import { Queue } from 'bullmq'
import { env } from '../config/env.js'

export interface EvalJobData {
  evalRunId: string
}

let queue: Queue<EvalJobData> | undefined

function getEvalQueue(): Queue<EvalJobData> {
  if (!queue) {
    queue = new Queue<EvalJobData>('eval-queue', {
      connection: { url: env.REDIS_URL },
    })
  }

  return queue
}

export async function enqueueEvalRun(evalRunId: string): Promise<void> {
  if (env.NODE_ENV === 'test') {
    return
  }

  await getEvalQueue().add('run-eval', { evalRunId })
}

export async function closeEvalQueue(): Promise<void> {
  await queue?.close()
  queue = undefined
}
