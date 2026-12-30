import type { Database } from './index.js'
import { users, mediaRequests, votes, invites, watchLogs } from './schema.js'
import { DAY, dateKey } from '../core.js'
import { films, names, libraries } from '../services/fixtures.js'

export async function seedMockData(db: Database) {
  if (await db.query.users.findFirst()) return
  const now = Date.now(),
    ago = (days: number) => now - days * DAY
  await db.transaction(async (tx) => {
    const people = await tx
      .insert(users)
      .values(
        names.map((username, i) => ({
          username,
          displayName: username,
          embyUserId: 'mock-' + i,
          isAdmin: username === 'admin',
          allowedLibrariesJson: libraries,
          createdAt: ago(60),
          invitedByCode: i === 8 ? 'P9WE-3HTN' : null,
          lastWatchedAt: i === 10 ? null : ago([0, 1, 1, 0, 2, 3, 4, 5, 9, 26][i]),
        })),
      )
      .returning()
    const createdByUserId = people[10].id
    await tx.insert(invites).values([
      { code: '7K4Q-M2XD', createdByUserId, expiresAt: ago(-7) },
      {
        code: 'P9WE-3HTN',
        status: 'used',
        createdByUserId,
        createdAt: ago(18),
        usedByName: '十一',
        usedByUserId: people[8].id,
        usedAt: ago(16),
        expiresAt: ago(11),
      },
      { code: 'V5RB-8CJA', status: 'expired', createdByUserId, createdAt: ago(10), expiresAt: ago(3) },
    ])
    for (const [id, days, status, who] of [
      [6, 0, 'pending', [2]],
      [7, 1, 'pending', [1, 4]],
      [8, 2, 'pending', [5]],
      [5, 4, 'finding', [2, 0, 3]],
      [1, 8, 'fulfilled', [4]],
      [9, 10, 'unavailable', [2]],
    ] as const) {
      const createdAt = ago(days),
        seasons = id === 8 ? [1] : []
      const [r] = await tx
        .insert(mediaRequests)
        .values({
          ...films[id - 1],
          status,
          createdAt,
          updatedAt: createdAt,
          requestedSeasonsJson: seasons,
          embyItemId: id === 1 ? 'film-1' : null,
          unavailableReason: id === 9 ? '没有资源' : null,
        })
        .returning()
      await tx
        .insert(votes)
        .values(
          who.map((i) => ({ userId: people[i].id, requestId: r.id, seasonsJson: seasons, createdAt })),
        )
    }
    const logs: (typeof watchLogs.$inferInsert)[] = []
    function watch(day: number, person: number, hours: number, film: number) {
      const { title, posterUrl, tmdbId, mediaType } = films[film - 1],
        watchedAt = ago(day)
      logs.push({
        title,
        posterUrl,
        tmdbId,
        mediaType,
        watchedAt,
        embyItemId: 'film-' + film,
        userId: people[person].id,
        dateKey: dateKey(watchedAt),
        durationSeconds: hours * 3600,
        completed: true,
      })
    }
    const early = [
      8.5, 3.5, 4, 3, 4.5, 6, 9, 8, 3, 2.5, 4, 3.5, 6.5, 8.5, 10.5, 4, 3.5, 2, 4.5, 5.5, 9.5, 8, 3.5,
    ]
    early.forEach((h, i) => {
      const lin = [0, 1, 2, 4, 5, 6, 7].includes(i) ? 3 : 0
      if (lin) watch(29 - i, 2, lin, (i % 4) + 1)
      if (h > lin)
        watch(29 - i, i === 3 ? 9 : i === 20 ? 8 : [0, 1, 3, 4, 5][i % 5], h - lin, (i % 4) + 1)
    })
    const week = [
      [
        [7, 1, 1],
        [6, 2, 2],
        [5, 1.5, 4],
      ],
      [
        [5, 2, 1],
        [4, 3, 2],
      ],
      [
        [4, 2, 3],
        [3, 4.5, 1],
      ],
      [
        [2, 4, 2],
        [1, 3.5, 4],
      ],
      [
        [0, 4, 1],
        [1, 5.5, 2],
      ],
      [
        [0, 5.5, 3],
        [2, 3.5, 1],
      ],
      [
        [0, 2, 2],
        [0, 1, 1],
        [3, 1.5, 4],
      ],
    ]
    week.forEach((entries, i) =>
      entries.forEach(([person, hours, film]) => watch(6 - i, person, hours, film)),
    )
    await tx.insert(watchLogs).values(logs)
  })
}
