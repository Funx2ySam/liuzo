import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { drizzle } from 'drizzle-orm/libsql'
import { migrate } from 'drizzle-orm/libsql/migrator'
import * as schema from './schema.js'

export async function openDatabase(path: string) {
  const file = resolve(path)
  mkdirSync(dirname(file), { recursive: true })
  const db = drizzle({ connection: { url: 'file:' + file.replaceAll('\\', '/') }, schema })
  try {
    await db.run('PRAGMA foreign_keys = ON')
    await db.run('PRAGMA journal_mode = WAL')
    await migrate(db, { migrationsFolder: fileURLToPath(new URL('../../drizzle/', import.meta.url)) })
    return db
  } catch (e) {
    db.$client.close()
    throw e
  }
}
export type Database = Awaited<ReturnType<typeof openDatabase>>
