import type { Media, Playing, Task } from '@liuzo/shared'
export const libraries = ['电影', '剧集', '动画', '纪录片']
export const names = [
  '阿泽',
  '小满',
  '小林',
  'Nina',
  '老周',
  '可乐',
  '大鹏',
  '木木',
  '十一',
  'Leo',
  'admin',
]
export const films: Media[] = (
  [
    ['慢船', 2024, 118, '一艘停航多年的客轮重新下水，船上只有三位乘客。他们都以为自己知道目的地。'],
    ['第七月台', 2025, 1, '小城车站有六个月台，却总有人买到去第七月台的票。'],
    ['山的另一侧', 2023, 104, '两个护林员隔着一座山通了十年电话，从没见过面。'],
    ['花房夏天', 2025, 96, '祖母的花房要拆了，全家人回来过最后一个夏天。'],
    ['白塔来信', 2026, 127, '灯塔看守人每个月都会收到一封信，寄信日期永远是明天。'],
    ['玻璃海岸', 2025, 109, '一位玻璃匠人搬到海边，想烧出和海水一样颜色的杯子。'],
    ['零点列车', 2026, 113, '末班车晚点四十分钟，车厢里的人开始交换各自赶路的理由。'],
    ['风车镇', 2024, 1, '镇上最后一座风车停转那天，三个孩子决定自己把它修好。'],
    ['旧城雨季', 2019, 101, '老城拆迁前的最后一个雨季，修伞匠挨家挨户归还没人来取的伞。'],
    ['夜航灯', 2026, 2, '一家只在凌晨营业的机场修理铺，修飞机，也修乘客落下的东西。'],
  ] as const
).map(([title, year, length, overview], i) => {
  const tv = length < 10,
    posterUrl = '/api/mock-posters/' + (i + 1) + '.svg'
  return {
    tmdbId: i + 1,
    mediaType: tv ? 'tv' : 'movie',
    title,
    originalTitle: title,
    year,
    overview,
    posterUrl,
    backdropUrl: i === 0 ? '/assets/hero-wide.svg' : posterUrl,
    totalSeasons: tv ? length : null,
    runtimeText: tv ? '共 ' + length + ' 季' : length + ' 分钟',
  }
})
export const playing: Playing[] = [
  {
    id: 's1',
    posterUrl: films[0].posterUrl,
    backdropUrl: films[0].backdropUrl,
    embyUserId: 'mock-0',
    username: '阿泽',
    deviceName: '客厅电视',
    title: '慢船',
    embyItemId: 'film-1',
    tmdbId: 1,
    mediaType: 'movie',
    progress: 62,
    remainingMinutes: 45,
    isTranscoding: false,
    paused: false,
  },
  {
    id: 's2',
    posterUrl: films[1].posterUrl,
    backdropUrl: films[1].backdropUrl,
    embyUserId: 'mock-3',
    username: 'Nina',
    deviceName: 'iPhone',
    title: '第七月台 第 4 集',
    embyItemId: 'film-2',
    tmdbId: 2,
    mediaType: 'tv',
    progress: 31,
    remainingMinutes: 31,
    isTranscoding: true,
    paused: false,
  },
]
export function demoTasks(): Task[] {
  return [
    '扫描媒体库',
    '提取章节图片',
    '下载缺失字幕',
    '优化数据库',
    '清理缓存',
    '清理日志',
    '检查插件更新',
  ].map((name, i) => {
    const d = new Date()
    d.setHours([3, 3, 4, -21, -20, -19, 5][i], i === 1 ? 10 : 0, 0, 0)
    return {
      id: 'task-' + i,
      category: i < 3 ? '媒体库' : '维护',
      name,
      state: 'Idle',
      progress: null,
      lastRunAt: d.getTime(),
      durationSeconds: [360, 2520, 18, 120, 31, 4, 9][i],
      result: i === 2 ? 'Failed' : 'Completed',
      error: i === 2 ? '字幕账号已过期' : null,
    }
  })
}
