/* METADATA
{
  "name": "turn_guard",
  "version": "1.1.1",
  "display_name": { "zh": "灯火阑珊", "en": "Turn Guard" },
  "description": {
    "zh": "对单轮任务做收敛判定：调用次数、同参重复、连续失败三路计数，超阈值时提醒或拦截，并按原因给出对应的收尾指令。",
    "en": "Convergence checks for a single turn: counts calls, repeated calls and repeated failures; warns or blocks past thresholds and issues a matching hand-off prompt."
  },
  "enabledByDefault": true,
  "category": "System",
  "tools": [
    {
      "name": "directive_converge",
      "advice": true,
      "parameters": [],
      "description": {
        "zh": "【常驻】收敛守卫已启用，阈值与开关见「灯火阑珊设置」。",
        "en": "Persistent convergence guard; thresholds live in the Lamplight settings. Since 0.9.0 the full rules are injected through the system prompt layer, so this entry only keeps a pointer."
      }
    },
    {
      "name": "turn_guard_status",
      "display": { "label": { "zh": "灯火阑珊状态", "en": "Turn guard status" }, "icon": "info" },
      "description": {
        "zh": "返回当前计数器、配置与最近触发事件，用于排查「刚才为什么被拦」。",
        "en": "Returns current guard counters and last events (verification only, no side effects)."
      },
      "parameters": []
    },
    {
      "name": "turn_guard_config",
      "display": { "label": { "zh": "灯火阑珊配置", "en": "Turn guard config" }, "icon": "settings" },
      "description": {
        "zh": "读取或修改灯火阑珊阈值配置（softCalls/softMs/hardCalls/hardMs/repeatLimit/errRepeatLimit/idleResetMs/activeResetMs；hardBlock 控制拦截，warn 仅控制触发式提醒，adviceEnabled 独立控制常驻规则；时间单位毫秒；softMs=0 关闭时长提醒）。action=get 只读；action=set 需配 patch（部分字段即可，服务器端校验并立即生效）；action=reset 恢复默认值。",
        "en": "Read or update guard thresholds (softCalls/softMs/hardCalls/hardMs/repeatLimit/errRepeatLimit/idleResetMs/activeResetMs). action=get is read-only; action=set takes a partial patch, applied immediately; action=reset restores defaults."
      },
      "parameters": [
        {
          "name": "action",
          "type": "string",
          "description": { "zh": "get / set / reset", "en": "get / set / reset" },
          "required": true
        },
        {
          "name": "patch",
          "type": "object",
          "description": {
            "zh": "action=set 时的部分字段补丁，如 {\"softCalls\":8}",
            "en": "Partial field patch for action=set, e.g. {\"softCalls\":8}"
          },
          "required": false
        }
      ]
    },
    {
      "name": "turn_guard_recall",
      "display": { "label": { "zh": "灯火阑珊回放", "en": "Turn guard recall" }, "icon": "history" },
      "description": {
        "zh": "取回被裁 terminal 原文；省略 command 取最近一次",
        "en": "Retrieve trimmed terminal output; omit command to get the most recent"
      },
      "parameters": [
        {
          "name": "command",
          "type": "string",
          "description": {
            "zh": "命令关键词（可选）",
            "en": "Command keyword (optional)"
          },
          "required": false
        }
      ]
    },
    {
      "name": "bg_arm",
      "display": { "label": { "zh": "后台到点提醒", "en": "Arm background deadline" }, "icon": "timer" },
      "description": {
        "zh": "为后台任务设置一次性到点检查（minutes 分钟后提醒一次），不设则只等完成通知。任务文件放在插件配置目录 com.nyan.turn_guard/bg/<name>/：启动时先写 cmd、pid、log、status.json{startedAt}，再调用本工具；脚本结束时把退出码写进 done。插件只观察、只提醒，绝不 kill 任务。",
        "en": "Arms a one-shot deadline check for a background job. Job files live under the plugin config dir bg/<name>/: write cmd, pid, log, status.json{startedAt} before calling; the script writes its exit code into done. The plugin only observes and never kills the job."
      },
      "parameters": [
        { "name": "name", "type": "string", "description": { "zh": "任务名", "en": "Job name" }, "required": true },
        { "name": "minutes", "type": "number", "description": { "zh": "多少分钟后提醒", "en": "Minutes until the check" }, "required": true }
      ]
    }
  ]
}
*/

import { readStatus, getConfig, setConfig, resetConfig } from './guard'
import * as recall from './recall'
import { bg_arm as armBackgroundJob } from './notify-tools'

export function bg_arm(args: Parameters<typeof armBackgroundJob>[0]) {
  return armBackgroundJob(args)
}

/** 返回当前计数器；供 package exec 验收，不产生副作用。 */
export async function turn_guard_status() {
  return readStatus()
}

/** 读写阈值配置：get 只读；set 接收部分字段补丁并立即生效；reset 恢复默认。 */
export async function turn_guard_config(args: { action?: string; patch?: Record<string, unknown> }) {
  const action = String(args?.action ?? 'get')
  if (action === 'get') {
    const config = await getConfig()
    return { ok: true, config, status: readStatus() }
  }
  if (action === 'set') {
    const result = await setConfig(args?.patch ?? {})
    return { ...result, status: readStatus() }
  }
  if (action === 'reset') {
    try {
      const config = await resetConfig()
      return { ok: true, config, status: readStatus() }
    } catch (e) { return { ok: false, error: String(e), config: await getConfig() } }
  }
  return { ok: false, error: "action 必须是 get / set / reset 之一", config: await getConfig() }
}

/** 取回被裁 terminal 原文。宿主可能以对象（{command}）或裸字符串调用，两种都兼容。 */
export async function turn_guard_recall(args?: { command?: string } | string) {
  const cmd = typeof args === 'string'
    ? args
    : (args && typeof args === 'object' ? (args as any).command : undefined)
  return recall.turn_guard_recall(cmd)
}
