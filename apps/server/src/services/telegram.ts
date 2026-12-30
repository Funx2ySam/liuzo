import type { FastifyBaseLogger } from 'fastify'
import type { NotificationEvent } from '@liuzo/shared'
import type { Config } from '../config.js'
import type { Database } from '../db/index.js'
import { notificationLogs, type RequestRow } from '../db/schema.js'
export function watchUrl(cfg: Config, id: string | null) {
  return cfg.embyPublicUrl + (id ? '/web/index.html#!/item?id=' + encodeURIComponent(id) : '')
}
export class TelegramNotifier {
  constructor(
    private db: Database,
    private cfg: Config,
    private log: FastifyBaseLogger,
  ) {}
  async send(eventType: NotificationEvent, r?: RequestRow, names: string[] = []) {
    const title = {
      request_created: '新求片',
      request_unavailable: '找不到资源',
      request_fulfilled: '已入库',
    }[eventType]
    const message = r
      ? [
          'Liuzo · ' + title,
          '《' + r.title + '》 ' + (r.year ?? ''),
          '求片人：' + names.join('、'),
          r.unavailableReason,
          eventType === 'request_fulfilled' ? watchUrl(this.cfg, r.embyItemId) : null,
        ]
          .filter(Boolean)
          .join('\n')
      : 'Liuzo · Telegram 通知测试'
    const { telegramToken, chatId, telegramUrl } = this.cfg
    let status: 'skipped' | 'failed' | 'sent' = 'skipped',
      error: string | null = null
    if (telegramToken && chatId) {
      try {
        const response = await fetch(telegramUrl + '/bot' + telegramToken + '/sendMessage', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: chatId, text: message }),
          signal: AbortSignal.timeout(6000),
        })
        if (!response.ok || !((await response.json()) as { ok: boolean }).ok) throw Error()
        status = 'sent'
      } catch {
        status = 'failed'
        error = 'Telegram 发送失败'
      }
    } else this.log.info({ eventType, requestId: r?.id, status }, 'Telegram not configured')
    await this.db
      .insert(notificationLogs)
      .values({ requestId: r?.id, eventType, status, message, error })
    return { status, error }
  }
}
