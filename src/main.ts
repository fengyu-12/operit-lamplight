/// <reference path="../types/index.d.ts" />
import { onToolLifecycle, onToolPrompt, onSystemPrompt, onChatMessage, flushEvents, readStatus, appendRecallTool } from './guard'
export { appendRecallTool }
import { getTrimConfig, recordTrimStats } from './guard'
import trim = require('./trim')
import * as recall from './recall'
import { INTERVAL_MS, onPromptFinalize, onTick, recordArmedChat } from './notify'
import settingsScreen from './ui/settings/index.ui.js'

/** 工具生命周期钩子：必须是导出的具名函数引用（宿主硬约束，不能写内联箭头）。 */
export function turnGuardLifecycle(ev: any) {
  const result = onToolLifecycle(ev)
  recordArmedChat(ev).catch(() => { /* 归属落盘失败不影响守卫判定 */ })
  Promise.resolve(flushEvents()).catch(() => { /* 落盘失败不影响判定 */ })
  return result
}

/** 提示组装钩子：同样必须是导出的具名函数引用。 */
export function turnGuardPrompt(ev: any) {
  const result = (onToolPrompt as any)(ev)
  Promise.resolve(flushEvents()).catch(() => { /* best effort */ })
  return result
}

/**
 * 系统提示组装钩子（0.9.0）：把常驻收敛规则写进 systemPrompt。
 * 选它而不选 advice 的原因：hook 注册即生效，不依赖 use_package 激活；且 systemPrompt 属高权限层。
 */
export function turnGuardSystemPrompt(ev: any) {
  return onSystemPrompt(ev)
}

/** 历史裁剪钩子（1.0.x）：只在 after_prepare_history 动手，返回新数组即替换发模型的副本。 */
export function turnGuardHistory(ev: any) {
  try {
    const p = (ev && ev.eventPayload) || {}
    if (p.stage !== 'after_prepare_history') return null
    const turns = p.preparedHistory
    if (!Array.isArray(turns)) return null
    const cfg = getTrimConfig()
    const out = trim.trimHistory(turns, cfg)
    if (!out) return null

    const stats = { cut: 0, saved: 0, savedByTool: Object.create(null) as Record<string, number> }
    const written: recall.RecallEntry[] = []
    const chatId = typeof p.chatId === 'string' ? p.chatId : ''
    for (let i = 0; i < turns.length; i++) {
      if (out[i] === turns[i]) continue
      const saved = trim.codePointLength(turns[i].content as string) - trim.codePointLength((out[i] as any).content as string)
      const toolName = turns[i].toolName ?? ''
      stats.cut += 1
      stats.saved += saved
      stats.savedByTool[toolName] = (stats.savedByTool[toolName] ?? 0) + saved
      // 只缓存「真正被裁」的条目；仅剥壳、正文仍完整的不进缓存，否则会抢占无参 recall 的最近一条。
      if (!recall.TRIMMED_RE.test(String((out[i] as any).content || ''))) continue
      written.push({
        content: trim.isTerminalTool(toolName)
          ? trim.unwrapTerminal(turns[i].content as string, toolName)
          : String(turns[i].content ?? ''),
        toolName,
        command: recall.extractParam(turns as any, i),
        at: Date.now(),
        chatId,
      })
    }
    // 一批可能超过 8 条，取最新的 8 条（历史顺序旧→新，保留末尾）
    if (written.length) recall.persistBatch(written.slice(-8)).catch(() => { /* best effort */ })
    recordTrimStats(stats)
    return out
  } catch (e) {
    return null
  }
}

/** 消息落盘通知：具名导出以供宿主定位。 */
export function turnGuardMessage(ev: ToolPkg.ChatMessageHookEvent) {
  return onChatMessage(ev)
}

export function turnGuardBgTick() {
  return onTick()
}

export function turnGuardBgInject(ev: ToolPkg.PromptFinalizeHookEvent) {
  return onPromptFinalize(ev)
}

/** Host 调用此函数完成注册；返回 true 表示注册成功。 */
export function registerToolPkg(): boolean {
  ToolPkg.registerChatMessageHook({ id: 'turn_guard_message', function: turnGuardMessage })
  ToolPkg.registerToolLifecycleHook({ id: 'turn_guard_lifecycle', function: turnGuardLifecycle })
  ToolPkg.registerPromptHistoryHook({ id: 'turn_guard_history', function: turnGuardHistory as any })
  ToolPkg.registerSystemPromptComposeHook({ id: 'turn_guard_system_prompt', function: turnGuardSystemPrompt })
  ToolPkg.registerHostEventHook({ id: 'turn_guard_bg_tick', source: 'interval', trigger: { kind: 'interval', intervalMs: INTERVAL_MS }, function: turnGuardBgTick })
  ToolPkg.registerPromptFinalizeHook({ id: 'turn_guard_bg_inject', function: turnGuardBgInject })
  ToolPkg.registerUiRoute({
    id: 'turn_guard_settings',
    runtime: 'compose_dsl',
    screen: settingsScreen,
    params: {},
    title: { zh: '灯火阑珊设置', en: 'Turn Guard Settings' },
  })
  ToolPkg.registerNavigationEntry({
    id: 'turn_guard_settings_entry',
    route: 'toolpkg:com.nyan.turn_guard:ui:turn_guard_settings',
    surface: 'main_sidebar_plugins',
    title: { zh: '灯火阑珊', en: 'Turn Guard' },
    icon: 'security',
    order: 30,
  })
  return true
}

/** 供 package exec 验收用：返回当前计数器与最近事件。 */
export function status() {
  return readStatus()
}