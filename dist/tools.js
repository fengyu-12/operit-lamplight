"use strict";
/* METADATA
{
  "name": "turn_guard",
  "version": "1.2.9",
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
      "name": "turn_guard_self_test",
      "display": { "label": { "zh": "诊断", "en": "Diagnostics" }, "icon": "info" },
      "description": {
        "zh": "检查裁剪与拦截的兼容性约定，返回通过状态与失败项。",
        "en": "Checks trimming and interception contracts and returns any failed checks."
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
        "zh": "看到「历史·terminal·已压缩·可召回」标记且确需原文时，用此工具恢复历史裁剪压掉的 terminal 输出。仅滚动保留最近 8 条，按 command 关键词查找，省略则取最近一条。",
        "en": "Restore terminal output compressed in chat history only when you see the history compression marker and need the original. Only the last 8 entries are retained on a rolling basis. Search by command keyword or omit it for the latest entry."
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
      "name": "turn_guard_check_dir",
      "display": { "label": { "zh": "测试任务目录", "en": "Check task directory" }, "icon": "folder" },
      "description": {
        "zh": "实测终端和插件是否访问同一任务目录；不修改 bgRoot。",
        "en": "Checks whether the terminal and plugin see the same task directory without changing bgRoot."
      },
      "parameters": [
        { "name": "dir", "type": "string", "description": { "zh": "要测试的绝对路径（省略则使用 bgRoot）", "en": "Absolute path to test (defaults to bgRoot)" }, "required": false }
      ]
    },
    {
      "name": "bg_arm",
      "display": { "label": { "zh": "后台到点提醒", "en": "Arm background deadline" }, "icon": "timer" },
      "description": {
        "zh": "为后台任务设置一次性到点检查。N 分钟后提醒一次（可选）；省略 minutes 则只在完成 / 进程消失时通知。taskDir 可指定任务根，也可在配置中设置 bgRoot。",
        "en": "Arms a one-shot deadline check for a background job. Use taskDir or configured bgRoot as the task root."
      },
      "parameters": [
        { "name": "name", "type": "string", "description": { "zh": "任务名", "en": "Job name" }, "required": true },
        { "name": "minutes", "type": "number", "description": { "zh": "N 分钟后提醒一次（可选）；省略则只在完成或进程消失时通知", "en": "Remind once after N minutes (optional); omit to notify only when complete or the process disappears" }, "required": false },
        { "name": "taskDir", "type": "string", "description": { "zh": "任务根目录（可选；也可用配置项 bgRoot）", "en": "Task root directory (optional; can also be configured as bgRoot)" }, "required": false }
      ]
    },
    {
      "name": "bg_start",
      "display": { "label": { "zh": "启动后台任务", "en": "Start background job" }, "icon": "play" },
      "description": {
        "zh": "创建后台任务目录、启动命令並挂接完成通知，可选设置到点提醒。插件只观察不干预。",
        "en": "Creates a background job, starts its command, and registers completion monitoring with an optional deadline. The plugin observes without intervention."
      },
      "parameters": [
        { "name": "name", "type": "string", "description": { "zh": "任务名", "en": "Job name" }, "required": true },
        { "name": "cmd", "type": "string", "description": { "zh": "要运行的命令", "en": "Command to run" }, "required": true },
        { "name": "minutes", "type": "number", "description": { "zh": "N 分钟后提醒一次（可选）", "en": "Remind once after N minutes (optional)" }, "required": false },
        { "name": "cwd", "type": "string", "description": { "zh": "命令的工作目录（可选；不传则用宿主默认）", "en": "Working directory for the command (optional; defaults to host default)" }, "required": false },
        { "name": "taskDir", "type": "string", "description": { "zh": "任务根目录（可选；也可用配置项 bgRoot）", "en": "Task root directory (optional; can also be configured as bgRoot)" }, "required": false }
      ]
    }
  ]
}
*/
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.bg_arm = bg_arm;
exports.bg_start = bg_start;
exports.turn_guard_check_dir = turn_guard_check_dir;
exports.turn_guard_status = turn_guard_status;
exports.turn_guard_self_test = turn_guard_self_test;
exports.turn_guard_config = turn_guard_config;
exports.turn_guard_recall = turn_guard_recall;
const guard_1 = require("./guard");
const recall = __importStar(require("./recall"));
const trim_1 = require("./trim");
const notify_tools_1 = require("./notify-tools");
const notify_tools_2 = require("./notify-tools");
function bg_arm(args) {
    return (0, notify_tools_1.bg_arm)(args);
}
function bg_start(args) {
    return (0, notify_tools_2.bg_start)(args);
}
function turn_guard_check_dir(args) {
    return (0, notify_tools_1.checkTaskRoot)(args);
}
/** 返回当前计数器；供 package exec 验收，不产生副作用。 */
async function turn_guard_status() {
    return (0, guard_1.readStatus)();
}
function turn_guard_self_test() {
    return (0, trim_1.selfTest)();
}
/** 读写阈值配置：get 只读；set 接收部分字段补丁并立即生效；reset 恢复默认。 */
async function turn_guard_config(args) {
    const action = String(args?.action ?? 'get');
    if (action === 'get') {
        const config = await (0, guard_1.getConfig)();
        return { ok: true, config, status: (0, guard_1.readStatus)() };
    }
    if (action === 'set') {
        const result = await (0, guard_1.setConfig)(args?.patch ?? {});
        return { ...result, status: (0, guard_1.readStatus)() };
    }
    if (action === 'reset') {
        try {
            const config = await (0, guard_1.resetConfig)();
            return { ok: true, config, status: (0, guard_1.readStatus)() };
        }
        catch (e) {
            return { ok: false, error: String(e), config: await (0, guard_1.getConfig)() };
        }
    }
    return { ok: false, error: "action 必须是 get / set / reset 之一", config: await (0, guard_1.getConfig)() };
}
/** 取回被裁 terminal 原文。宿主可能以对象（{command}）或裸字符串调用，两种都兼容。 */
async function turn_guard_recall(args) {
    const cmd = typeof args === 'string'
        ? args
        : (args && typeof args === 'object' ? args.command : undefined);
    return recall.turn_guard_recall(cmd);
}
