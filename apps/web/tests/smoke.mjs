// Run after pnpm build. Use a child process so Windows releases SQLite handles before cleanup.
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

if (process.argv[2] === 'serve') {
  const { buildApp } = await import('../../server/dist/app.js')
  const { config } = await import('../../server/dist/config.js')
  const app = await buildApp(config({ DATABASE_PATH: process.argv[3], LIUZO_MOCK_MODE: 'true' }))
  process.send(await app.listen({ host: '127.0.0.1', port: 0 }))
  process.once('disconnect', () => void app.close())
} else {
  const dir = await mkdtemp(join(tmpdir(), 'liuzo-web-'))
  const server = fork(new URL(import.meta.url), ['serve', join(dir, 'test.db')])
  let browser
  try {
    const [url] = await Promise.race([
      once(server, 'message'),
      once(server, 'exit').then(() => {
        throw Error('Server stopped')
      }),
    ])
    browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
    const context = await browser.newContext({
      baseURL: url,
      timezoneId: 'Asia/Shanghai',
      permissions: ['clipboard-read', 'clipboard-write'],
    })
    await context.route('https://**', (route) => route.abort())
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'warning') console.warn(m.text())
    })
    page.setDefaultTimeout(8000)
    const text = (v) => page.getByText(v, { exact: true }).first()
    const see = async (v) => text(v).waitFor()
    const click = async (v) => text(v).click()
    const input = (name) => page.locator('[name="' + name + '"]')
    const phone = { width: 390, height: 844 },
      desktop = { width: 1280, height: 844 }
    const shot = async (name) => {
      await page.waitForLoadState('load')
      await page.evaluate(async () => {
        await Promise.all([...document.images].map((i) => i.decode().catch(() => {})))
      })
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
        false,
        'overflow ' + name,
      )
      assert.equal(await page.locator('.picture-placeholder').count(), 0, 'broken image ' + name)
      if (process.env.LIUZO_SCREENSHOTS) {
        await mkdir(process.env.LIUZO_SCREENSHOTS, { recursive: true })
        await page.screenshot({
          path: join(process.env.LIUZO_SCREENSHOTS, name + '.png'),
          fullPage: true,
          animations: 'disabled',
        })
      }
      console.log('Checked', name)
    }
    async function visit(path, expected, name) {
      const response = await page.goto(path)
      assert.equal(response.status(), 200)
      await see(expected)
      if (name) await shot(name)
    }
    const credentials = async (username) => {
      await input('username').fill(username)
      await input('password').fill('liuzo-demo')
    }
    await page.setViewportSize(desktop)
    await visit('/', '回到你的座位', 'login')
    await credentials('小林')
    await click('显示')
    await click('隐藏')
    await click('登录')
    await see('看看这部')
    await visit('/media/movie/7', '我也想看')
    await click('我也想看')
    await click('撤回请求')
    await see('我也想看')
    await visit('/media/movie/5', '正在找，入库后通知你')
    assert.equal(await text('正在找，入库后通知你').isDisabled(), true)
    await visit('/media/movie/9', '再求一次')
    await click('再求一次')
    await see('撤回请求')
    for (const view of [desktop, phone]) {
      const suffix = view === phone ? '-mobile' : ''
      await page.setViewportSize(view)
      await visit('/', '看看这部', 'home' + suffix)
      assert.deepEqual(await page.locator('.shelves section').last().locator('h3').allTextContents(), [
        '第七月台',
        '山的另一侧',
        '花房夏天',
      ])
      await visit('/search', '大家想看', 'search' + suffix)
      await page.locator('input').fill('夜航')
      await click('夜航灯')
      await see('求这部片')
      await shot('detail' + suffix)
      await click('第 1 季')
      assert.equal(await text('先选一季').isDisabled(), true)
      await click('第 2 季')
      await click('求这部片')
      await click('撤回请求')
      await see('求这部片')
      await visit('/me', '最近看过', 'profile' + suffix)
      await page.locator('.film').first().click()
      await see('去 Emby 观看')
      await visit('/join/7K4Q-M2XD', '入座', 'join' + suffix)
      await visit('/join/P9WE-3HTN', '这个座位已经有人了', 'used' + suffix)
    }
    await visit('/login', '回到你的座位', 'login-mobile')
    await visit('/join/7K4Q-M2XD', '入座')
    await credentials('测试座位')
    await click('入座')
    await see('测试座位，坐好了')
    await click('先去逛逛')
    await see('看看这部')
    await page.setViewportSize(desktop)
    await visit('/admin', '进入后台', 'admin-login')
    await credentials('admin')
    // Exercise a higher peak and a total that rounds up to a whole hour.
    await page.route(
      '**/api/admin/overview',
      async (route) => {
        const response = await route.fetch()
        const data = await response.json()
        data.dailyHours30d[0].hours = 19.8
        data.metrics.hours7d = 67.97
        await route.fulfill({ response, json: data })
      },
      { times: 1 },
    )
    await click('进入后台')
    await page.locator('.recharts-area-curve').waitFor()
    // Recharts renders both axes' labels in one SVG layer. The X labels are dates.
    const yTicks = page.locator('.chart text').filter({ hasText: /^\d+(?:\.\d+)?(?: 时)?$/ })
    await yTicks.first().waitFor()
    assert.deepEqual(await yTicks.allTextContents(), ['0', '5', '10', '15', '20 时'])
    assert.equal(await page.locator('.metrics .number').nth(2).textContent(), '68.0小时')
    await page.reload()
    await page.locator('.recharts-area-curve').waitFor()
    await yTicks.first().waitFor()
    assert.deepEqual(await yTicks.allTextContents(), ['0', '4', '8', '12 时'])
    await shot('overview')
    await click('看表格')
    await see('看图表')
    await click('看图表')
    const disconnect = page.waitForResponse((r) => r.url().endsWith('/emby/mock-offline'))
    await page.locator('.connection').dblclick()
    const { embyStatus } = await (await disconnect).json()
    await see('重新连接')
    const localTime = new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(embyStatus.lastSyncedAt)
    assert.ok((await page.locator('.offline').textContent()).includes(localTime))
    await see('连上 Emby 后显示正在播放')
    await shot('offline')
    await visit('/admin/tasks', '扫描媒体库')
    assert.equal(await text('运行').isDisabled(), true)
    await click('重新连接')
    await see('Emby 已连接')
    await visit('/admin/requests', '玻璃海岸', 'requests')
    await click('开始找')
    await click('找不到')
    await click('画质太差')
    await see('找不到：画质太差')
    await visit('/admin/users', '留一个座', 'users')
    await click('留一个座')
    await click('复制链接')
    await see('已复制')
    await click('作废')
    await click('确认作废')
    await see('已作废')
    await click('管理')
    await see('能看的媒体库')
    await shot('drawer')
    await page.getByRole('combobox', { name: '同时播放' }).click()
    await page.getByRole('option', { name: '3 台设备' }).click()
    await see('3 台设备')
    const response = page.waitForResponse((r) => r.url().endsWith('reset-password'))
    await click('重置密码')
    const { token } = await (await response).json()
    await see('重置链接已复制')
    await click('完成')
    await visit('/admin/tasks', '扫描媒体库', 'tasks')
    await click('运行')
    await click('停止')
    await page.locator('.task-progress').waitFor({ state: 'detached' })
    await visit('/reset/' + token, '保存新密码', 'reset')
    await input('password').fill('test-only-reset')
    await click('保存新密码')
    await see('密码已重置')
    await visit('/reset/' + token, '重置链接已失效')
    await visit('/admin/login', '进入后台')
    await input('username').fill('wrong')
    await input('password').fill('incorrect')
    for (let i = 0; i < 5; i++) {
      const response = page.waitForResponse((r) => r.url().endsWith('/admin/login'))
      await click('进入后台')
      await response
    }
    await page.locator('[role=alert]').filter({ hasText: '15 分钟' }).waitFor()
    assert.equal(await input('username').isDisabled(), true)
    assert.equal(await input('password').isDisabled(), true)
    assert.equal(await text('进入后台').isDisabled(), true)
    await shot('locked')
    assert.deepEqual(errors, [])
    console.log('Production SPA and API smoke checks passed')
  } finally {
    await browser?.close()
    if (server.connected) {
      const exit = once(server, 'exit')
      server.disconnect()
      await exit
    }
    await rm(dir, { recursive: true, force: true, maxRetries: 5 })
  }
}
