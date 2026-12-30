import type { TestProject } from 'vitest/node'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
declare module 'vitest' {
  interface ProvidedContext {
    tempRoot: string
  }
}
// Windows retains native SQLite file handles until the test worker exits.
export default async function setup(project: TestProject) {
  const dir = await mkdtemp(join(tmpdir(), 'liuzo-suite-'))
  project.provide('tempRoot', dir)
  return async () => rm(dir, { recursive: true, force: true, maxRetries: 6, retryDelay: 100 })
}
