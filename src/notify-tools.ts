import { BG_DIR, parseStatus, readText, taskName, writeStatus } from './notify'

/** 设置一次性到点检查；只写 deadlineAt，不启动/不终止任务。 */
export async function bg_arm(args: { name?: string; minutes?: number }) {
  const name = String((args && args.name) || '')
  const minutes = Number((args && args.minutes) || 0)
  if (!taskName(name) || !Number.isFinite(minutes) || minutes <= 0) {
    throw new Error('name and positive minutes are required')
  }
  const dir = BG_DIR + '/' + name
  await Tools.Files.mkdir(dir, true)
  const status = parseStatus(await readText(dir + '/status.json'))
  status.deadlineAt = Date.now() + minutes * 60000
  status.notified = false
  await writeStatus(dir + '/status.json', status)
  return { ok: true, name, deadlineAt: status.deadlineAt }
}
