"use strict";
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.turnGuardLifecycle = turnGuardLifecycle;
exports.turnGuardPrompt = turnGuardPrompt;
exports.turnGuardSystemPrompt = turnGuardSystemPrompt;
exports.turnGuardHistory = turnGuardHistory;
exports.turnGuardMessage = turnGuardMessage;
exports.turnGuardBgTick = turnGuardBgTick;
exports.turnGuardBgInject = turnGuardBgInject;
exports.registerToolPkg = registerToolPkg;
exports.status = status;
/// <reference path="../types/index.d.ts" />
const guard_1 = require("./guard");
const guard_2 = require("./guard");
const trim = require("./trim");
const recall = __importStar(require("./recall"));
const notify_1 = require("./notify");
const index_ui_js_1 = __importDefault(require("./ui/settings/index.ui.js"));
/** 工具生命周期钩子：必须是导出的具名函数引用（宿主硬约束，不能写内联箭头）。 */
function turnGuardLifecycle(ev) {
    const result = (0, guard_1.onToolLifecycle)(ev);
    (0, notify_1.recordArmedChat)(ev).catch(() => { });
    Promise.resolve((0, guard_1.flushEvents)()).catch(() => { });
    return result;
}
/** 提示组装钩子：同样必须是导出的具名函数引用。 */
function turnGuardPrompt(ev) {
    const result = guard_1.onToolPrompt(ev);
    Promise.resolve((0, guard_1.flushEvents)()).catch(() => { });
    return result;
}
/**
 * 系统提示组装钩子（0.9.0）：把常驻收敛规则写进 systemPrompt。
 * 选它而不选 advice 的原因：hook 注册即生效，不依赖 use_package 激活；且 systemPrompt 属高权限层。
 */
function turnGuardSystemPrompt(ev) {
    return (0, guard_1.onSystemPrompt)(ev);
}
/** 历史裁剪钩子（1.0.x）：只在 after_prepare_history 动手，返回新数组即替换发模型的副本。 */
function turnGuardHistory(ev) {
    try {
        const p = (ev && ev.eventPayload) || {};
        if (p.stage !== 'after_prepare_history')
            return null;
        const turns = p.preparedHistory;
        if (!Array.isArray(turns))
            return null;
        const cfg = (0, guard_2.getTrimConfig)();
        const out = trim.trimHistory(turns, cfg);
        if (!out)
            return null;
        const stats = { cut: 0, saved: 0, savedByTool: Object.create(null) };
        const written = [];
        const chatId = typeof p.chatId === 'string' ? p.chatId : '';
        for (let i = 0; i < turns.length; i++) {
            if (out[i] === turns[i])
                continue;
            const before = turns[i].parts;
            const after = out[i].parts;
            if (!before || !after)
                continue;
            for (let j = 0; j < before.length; j++) {
                if (before[j] === after[j])
                    continue;
                const { content, toolName } = before[j];
                const cropped = after[j].content;
                if (typeof content !== 'string' || typeof cropped !== 'string' || typeof toolName !== 'string')
                    continue;
                const saved = trim.codePointLength(content) - trim.codePointLength(cropped);
                stats.cut += 1;
                stats.saved += saved;
                stats.savedByTool[toolName] = (stats.savedByTool[toolName] ?? 0) + saved;
                // 仅剥壳、正文仍完整的条目不抢占无参 recall 的最近一条。
                if (!recall.TRIMMED_RE.test(cropped))
                    continue;
                const original = trim.unwrapTerminal(content, toolName);
                if (cropped === original.replace(/\r\n/g, '\n'))
                    continue;
                written.push({ content: original, toolName, command: recall.extractParam(before, j), at: Date.now(), chatId });
            }
        }
        // 一批可能超过 8 条，取最新的 8 条（历史顺序旧→新，保留末尾）
        if (written.length)
            recall.persistBatch(written.slice(-8)).catch(() => { });
        (0, guard_2.recordTrimStats)(stats);
        return out;
    }
    catch (e) {
        return null;
    }
}
/** 消息落盘通知：具名导出以供宿主定位。 */
function turnGuardMessage(ev) {
    return (0, guard_1.onChatMessage)(ev);
}
function turnGuardBgTick() {
    return (0, notify_1.onTick)();
}
function turnGuardBgInject(ev) {
    return (0, notify_1.onPromptFinalize)(ev);
}
/** Host 调用此函数完成注册；返回 true 表示注册成功。 */
function registerToolPkg() {
    ToolPkg.registerChatMessageHook({ id: 'turn_guard_message', function: turnGuardMessage });
    ToolPkg.registerToolLifecycleHook({ id: 'turn_guard_lifecycle', function: turnGuardLifecycle });
    ToolPkg.registerPromptHistoryHook({ id: 'turn_guard_history', function: turnGuardHistory });
    ToolPkg.registerSystemPromptComposeHook({ id: 'turn_guard_system_prompt', function: turnGuardSystemPrompt });
    ToolPkg.registerHostEventHook({ id: 'turn_guard_bg_tick', source: 'interval', trigger: { kind: 'interval', intervalMs: notify_1.INTERVAL_MS }, function: turnGuardBgTick });
    ToolPkg.registerPromptFinalizeHook({ id: 'turn_guard_bg_inject', function: turnGuardBgInject });
    ToolPkg.registerUiRoute({
        id: 'turn_guard_settings',
        runtime: 'compose_dsl',
        screen: index_ui_js_1.default,
        params: {},
        title: { zh: '灯火阑珊设置', en: 'Turn Guard Settings' },
    });
    ToolPkg.registerNavigationEntry({
        id: 'turn_guard_settings_entry',
        route: 'toolpkg:com.nyan.turn_guard:ui:turn_guard_settings',
        surface: 'main_sidebar_plugins',
        title: { zh: '灯火阑珊', en: 'Turn Guard' },
        icon: 'security',
        order: 30,
    });
    return true;
}
/** 供 package exec 验收用：返回当前计数器与最近事件。 */
function status() {
    return (0, guard_1.readStatus)();
}
