/// <reference path="../types/index.d.ts" />

export const BG_DIR = ToolPkg.getConfigDir() + '/bg'
const FALLBACK_CHAT_ID = '18b6914c-c87a-4aad-8cbd-b237d47b3ab6'
export const INTERVAL_MS = 15000
const MAX_TAIL_LINES = 20
const CMD_MATCH_LENGTH = 30
/** 45 秒内有请求，说明会话正忙：交给 prompt_finalize 注入，tick 不抢发 */
const ACTIVE_WINDOW_MS = 45000

type JobStatus = {
  state?: string
  exit?: string | number | null
  startedAt?: number
  deadlineAt?: number | null
  notified?: boolean
  notifiedAt?: number
}

type JobSnapshot = {
  procExists?: boolean
  name: string
  done: string
  status: JobStatus
  pid: string
  cmd: string
  cmdline: string
  log: string
}

type Decision = { kind: 'done' | 'lost' | 'deadline'; name: string; exit: string | number | null; status: JobStatus; log: string }

export function evaluateTick(job: JobSnapshot, now: number): Decision | null {
  if (job.done.trim() && job.status.notified !== true) {
    return { kind: 'done', name: job.name, exit: job.done.trim(), status: job.status, log: job.log }
  }
  if (job.done.trim()) return null
  if (job.status.notified === true) return null
  const expected = job.cmd.slice(0, CMD_MATCH_LENGTH)
  if (job.pid.trim() && expected) {
    if (job.procExists === false) {
      return { kind: 'lost', name: job.name, exit: null, status: job.status, log: job.log }
    }
    // /proc 读不到时 cmdline 为空：用 exists 区分「进程不存在」与「沙盒禁读」，后者不判 lost
    if (job.cmdline && !job.cmdline.includes(expected)) {
      return { kind: 'lost', name: job.name, exit: null, status: job.status, log: job.log }
    }
  }
  if (job.status.deadlineAt && now >= job.status.deadlineAt) {
    return { kind: 'deadline', name: job.name, exit: null, status: job.status, log: job.log }
  }
  return null
}

export function buildAttachment(decisions: Decision[], now: number): string {
  const lines: string[] = []
  for (const item of decisions) {
    const elapsed = item.status.startedAt ? Math.max(0, Math.floor((now - item.status.startedAt) / 1000)) : 0
    const label = item.kind === 'done' ? '完成' : item.kind === 'deadline' ? '到点' : '进程消失'
    const exit = item.exit === null ? '未知' : String(item.exit)
    const tail = item.log.split(/\r?\n/).slice(-MAX_TAIL_LINES).join('\n').trim()
    lines.push('[' + label + '] name=' + item.name + ' exit=' + exit + ' 耗时=' + elapsed + 's\n--- 输出尾部 20 行 ---\n' + (tail || '(无输出)'))
  }
  const raw = lines.join('\n\n')
  return '<attachment id="bg_done" filename="后台任务通知" type="text/plain" size="' + raw.length + '">\n' + raw + '\n</attachment>'
}

/** 同一批决策的幂等键：防止同一通知在多轮请求里重复注入 */
function decisionKey(decisions: Decision[]): string {
  return decisions.map(d => d.name + ':' + d.kind + ':' + (d.exit === null ? '-' : d.exit)).join('|')
}

export async function readText(path: string): Promise<string> {
  try {
    const result: any = await Tools.Files.read(path)
    return (result && result.content) || ''
  } catch (_) {
    return ''
  }
}

export async function writeStatus(path: string, status: JobStatus): Promise<void> {
  await Tools.Files.write(path, JSON.stringify(status), false)
}

export function parseStatus(value: string): JobStatus {
  try {
    const status = JSON.parse(value)
    return status && typeof status === 'object' && !Array.isArray(status) ? status : {}
  } catch (_) {
    return {}
  }
}

export function taskName(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]+$/.test(value)
}

async function scanJobs(): Promise<JobSnapshot[]> {
  await Tools.Files.mkdir(BG_DIR, true)
  const listed: any = await Tools.Files.list(BG_DIR)
  const entries: any[] = (listed && listed.entries) || []
  const jobs: JobSnapshot[] = []
  for (const entry of entries) {
    const name = typeof entry === 'string' ? entry : (entry.name || entry.path || '')
    if (!name || !taskName(name)) continue
    const root = BG_DIR + '/' + name
    const status = parseStatus(await readText(root + '/status.json'))
    if (status.notified === true) continue
    const cmd = await readText(root + '/cmd')
    const pid = await readText(root + '/pid')
    const cmdline = pid.trim() ? await readText('/proc/' + pid.trim() + '/cmdline') : ''
    let procExists: boolean | undefined
    if (pid.trim()) {
      try {
        const exists: any = await Tools.Files.exists('/proc/' + pid.trim())
        procExists = !!(exists && exists.exists)
      } catch (_) {
        procExists = undefined
      }
    }
    jobs.push({ name, done: await readText(root + '/done'), status, pid, cmd, cmdline, procExists, log: '' })
  }
  return jobs
}

/** 扫盘并评估，只对命中的任务读日志 */
async function collectDecisions(): Promise<{ decisions: Decision[]; now: number }> {
  const jobs = await scanJobs()
  const now = Date.now()
  const decisions: Decision[] = []
  for (const job of jobs) {
    const decision = evaluateTick(job, now)
    if (!decision) continue
    decision.log = await readText(BG_DIR + '/' + job.name + '/log')
    decisions.push(decision)
  }
  return { decisions, now }
}

async function markNotified(decisions: Decision[], now: number): Promise<void> {
  for (const decision of decisions) {
    const status: JobStatus = { ...decision.status, state: decision.kind, notified: true, notifiedAt: now }
    if (decision.kind === 'done') {
      status.exit = decision.exit
      status.deadlineAt = null
    }
    if (decision.kind === 'deadline') status.deadlineAt = null
    await writeStatus(BG_DIR + '/' + decision.name + '/status.json', status)
  }
}

async function rollbackNotified(decisions: Decision[]): Promise<void> {
  for (const decision of decisions) {
    await writeStatus(BG_DIR + '/' + decision.name + '/status.json', { ...decision.status, notified: false })
  }
}

export function selectChatId(jobChatIds: readonly string[], currentChatId: string): string {
  return jobChatIds.map(chatId => chatId.trim()).find(Boolean) || currentChatId.trim() || FALLBACK_CHAT_ID
}

async function readJobChat(name: string): Promise<string> {
  return (await readText(BG_DIR + '/' + name + '/chat')).trim()
}

export async function recordArmedChat(event: ToolPkg.ToolLifecycleHookEvent): Promise<void> {
  const payload = event?.eventPayload
  if (String(payload?.toolName || '').indexOf('bg_arm') < 0) return
  const chatId = payload?.runtimeContext?.chatId?.trim()
  const name = payload?.parameters?.name
  if (!chatId || !taskName(name)) return
  const dir = BG_DIR + '/' + name
  await Tools.Files.mkdir(dir, true)
  await Tools.Files.write(dir + '/chat', chatId, false)
}

/** 空闲兜底：会话超过 ACTIVE_WINDOW_MS 没有请求时，主动 sendMessage 唤醒 */
export function onTick(): null {
  Promise.resolve().then(async () => {
    await Tools.Files.mkdir(BG_DIR, true)
    const now = Date.now()
    await Tools.Files.write(BG_DIR + '/tick', String(now), false)
    const collected = await collectDecisions()
    if (!collected.decisions.length) return
    const lastPrompt = Number((await readText(BG_DIR + '/last-prompt')).trim() || 0)
    // 会话刚有请求：prompt_finalize 会把它注入下一轮，tick 不重复发
    if (lastPrompt && now - lastPrompt < ACTIVE_WINDOW_MS) return
    const decisions = collected.decisions
    await markNotified(decisions, collected.now)
    try {
      const jobChatIds = await Promise.all(decisions.map(decision => readJobChat(decision.name)))
      const chatId = selectChatId(jobChatIds, await readText(BG_DIR + '/current-chat'))
      await Tools.Chat.sendMessage({
        kind: 'submit', chatId, runtime: 'main',
        input: { text: buildAttachment(decisions, collected.now), attachments: [], replyToMessageTimestamp: null },
        turn: { kind: 'execute' }, notifyReply: true,
      })
      await Tools.Files.write(BG_DIR + '/notified.json', JSON.stringify({ ok: true, mode: 'wake', sentAt: collected.now, chatId }), false)
    } catch (error: any) {
      await rollbackNotified(decisions)
      await Tools.Files.write(BG_DIR + '/notified.json', JSON.stringify({ ok: false, mode: 'wake', sentAt: collected.now, error: String(error && error.message || error) }), false)
    }
  }).catch(() => {})
  return null
}

/**
 * 主路径：每次模型请求前把待投递通知注入 preparedHistory。
 * 不带气泡、不新增轮次，当前这一轮的下一次请求就能看到。
 * 同一批决策用 marker 去重，避免每轮重复注入。
 */
export async function onPromptFinalize(event: ToolPkg.PromptFinalizeHookEvent): Promise<ToolPkg.PromptFinalizeHookReturnVariant6Output> {
  try {
    const payload = event?.eventPayload
    if (payload?.stage !== 'before_send_to_model') return null
    await Tools.Files.mkdir(BG_DIR, true)
    const now = Date.now()
    const chatId = payload.chatId?.trim() || ''
    if (chatId) await Tools.Files.write(BG_DIR + '/current-chat', chatId, false)
    await Tools.Files.write(BG_DIR + '/last-prompt', String(now), false)
    const collected = await collectDecisions()
    if (!chatId || !collected.decisions.length) return null
    const jobChatIds = await Promise.all(collected.decisions.map(decision => readJobChat(decision.name)))
    const decisions = collected.decisions.filter((_, index) => !jobChatIds[index] || jobChatIds[index] === chatId)
    if (!decisions.length) return null
    const marker = '<!-- bg_notify ' + decisionKey(decisions) + ' -->'
    const history: ToolPkg.PromptTurn[] = Array.isArray(payload.preparedHistory) ? payload.preparedHistory.slice() : []
    const already = history.some(t => t && typeof t.content === 'string' && t.content.indexOf(marker) >= 0)
    if (!already) {
      history.push({ kind: 'SYSTEM', content: marker + '\n' + buildAttachment(decisions, collected.now) })
    }
    await markNotified(decisions, collected.now)
    await Tools.Files.write(BG_DIR + '/notified.json', JSON.stringify({ ok: true, mode: 'prompt', sentAt: collected.now, chatId }), false)
    return already ? null : { preparedHistory: history }
  } catch (_) {
    return null
  }
}
