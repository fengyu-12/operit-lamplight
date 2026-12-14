/// <reference path="../types/index.d.ts" />

import trim = require('./trim');
/** 配置对象：内部用宽松类型，对外 getConfig/setConfig 仍返回具体形状。 */
export interface GuardConfig {
  [key: string]: any
}

export interface GuardState {
  [key: string]: any
}

export interface Decision {
  action: 'block'
  reason: string
}

export interface GuardStatus {
  [key: string]: any
}

export const DEFAULTS = {
    softCalls: 8,
    softMs: 5 * 60000,
    errRepeatLimit: 3, // compatibility only; unsupported host event
    failWarnLimit: 3,
    failWarnScope: 'hard',
    hardCalls: 50,
    hardMs: 15 * 60000,
    repeatLimit: 3,
    idleResetMs: 80000,
    activeResetMs: 10 * 60000,
    hardBlock: true,
    adviceEnabled: true,
    warn: true,
    trimEnabled: true,
    trimMaxChars: 500,
    trimHeadChars: 0,
    trimTailChars: 0,
    trimSkipTools: [],
    trimOnlyTools: trim.DEFAULT_TRIM_ONLY_TOOLS.slice(),
    trimHeadLines: 4,
    uiFold: {}, // 设置页卡片折叠态
};
const cfg: GuardConfig = { ...DEFAULTS };
const states = new Map<string, GuardState>();
const STATES_MAX = 8;
let lastChatId: any;
const recent: any[] = [];
const RECENT_MAX = 5;
// ===== v0.6.0：元工具白名单 =====
// 配置/状态工具只读写本地配置与计数器，不产生外部副作用；
// 它们若也被自身预算拦住，硬停后就无法自救（改配置也调不动）。
const EXEMPT_TOOLS = ['turn_guard_config', 'turn_guard_status', 'turn_guard_recall', 'turn_guard_self_test'];
function isExemptTool(name: any): boolean {
    const n = String(name || '');
    const tail = n.indexOf(':') >= 0 ? n.slice(n.lastIndexOf(':') + 1) : n;
    return EXEMPT_TOOLS.indexOf(tail) >= 0;
}
// ===== 配置化（v0.5.0）：阈值从 getConfigDir()/config.json 读，改完即时生效 =====
const CONFIG_FILE = 'config.json';
let configLoaded = false;
let configLoadPromise: Promise<void> | null = null;
function clampConfig(raw: any, base: any = {}): GuardConfig {
    if (!raw || typeof raw !== 'object')
        return base;
    const out = { ...base };
    const nums = ['softCalls', 'softMs', 'hardCalls', 'hardMs', 'idleResetMs', 'activeResetMs', 'repeatLimit', 'errRepeatLimit', 'failWarnLimit', 'trimHeadLines'];
    for (const k of nums) {
        const v = raw[k];
        const min = k === 'softMs' || k === 'trimHeadChars' || k === 'trimTailChars' ? 0 : 1;
        if (typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= 1e9)
            out[k] = v;
    }
    if (['hard', 'hard+fingerprint'].includes(raw.failWarnScope)) out.failWarnScope = raw.failWarnScope;
    if (typeof raw.bgRoot === 'string') out.bgRoot = raw.bgRoot.trim().slice(0, 2000);
    const bools = ['hardBlock', 'warn', 'adviceEnabled', 'trimEnabled'];
    for (const k of bools) {
        const v = raw[k];
        if (typeof v === 'boolean')
            out[k] = v;
    }
    if (raw.uiFold && typeof raw.uiFold === 'object' && !Array.isArray(raw.uiFold)) {
        const foldOut: any = {};
        for (const k of ['behavior', 'trim', 'bg', 'quota', 'repeat']) {
            const v = raw.uiFold[k];
            if (typeof v === 'boolean') foldOut[k] = v;
        }
        out.uiFold = foldOut;
    }
    if (Object.prototype.hasOwnProperty.call(raw, 'trimSkipTools')) {
        const names = Array.isArray(raw.trimSkipTools) ? raw.trimSkipTools : [];
        out.trimSkipTools = Array.from(new Set(names.filter((name: any) => typeof name === 'string' && name.length <= 200))).slice(0, 50);
    }
    if (Object.prototype.hasOwnProperty.call(raw, 'trimOnlyTools')) {
        const names = Array.isArray(raw.trimOnlyTools) ? raw.trimOnlyTools : [];
        const cleaned = Array.from(new Set(
            names.filter((n: any) => typeof n === 'string' && n.length <= 200)
        )).slice(0, 50);
        // 空数组 = 未配置，回退默认白名单（只裁 terminal）。
        // 不可解释成「不限制」：那会把 read_file / operit_editor 的正文一起压成标记，
        // 模型直接看不到文件内容。想排除某工具用 trimSkipTools，想整体关用 trimEnabled。
        out.trimOnlyTools = cleaned.length > 0 ? cleaned : DEFAULTS.trimOnlyTools.slice();
    }
    const TRIM_MARKER_RESERVED = 60;
    const h = Number.isSafeInteger(raw.trimHeadChars) && raw.trimHeadChars >= 0
        ? raw.trimHeadChars : (out.trimHeadChars ?? DEFAULTS.trimHeadChars);
    const t = Number.isSafeInteger(raw.trimTailChars) && raw.trimTailChars >= 0
        ? raw.trimTailChars : (out.trimTailChars ?? DEFAULTS.trimTailChars);
    const m = Number.isSafeInteger(raw.trimMaxChars) && raw.trimMaxChars >= 1
        ? raw.trimMaxChars : (out.trimMaxChars ?? DEFAULTS.trimMaxChars);

    if (m >= h + t + TRIM_MARKER_RESERVED) {
        out.trimHeadChars = h; out.trimTailChars = t; out.trimMaxChars = m;
    }
    // 非法 → 不动 out，自然保留 base
    return out;
}
function configPath(): string {
    const dir = ToolPkg.getConfigDir().replace(/\/$/, '');
    return dir + '/' + CONFIG_FILE;
}
/** 读配置文件并合并进内存态 cfg；缺字段用 DEFAULTS 兜底；文件不存在或坏则保持默认。 */
async function loadConfigOnce(): Promise<void> {
    if (configLoaded)
        return;
    try {
        const path = configPath();
        const exists = await Tools.Files.exists(path);
        if (exists.exists && !exists.isDirectory) {
            const file = await Tools.Files.read(path);
            const parsed = JSON.parse(file.content);
            Object.assign(cfg, DEFAULTS, clampConfig(parsed));
        }
    }
    catch {
        // 读取/解析失败：保留当前 cfg（已是 DEFAULTS），不抛出
    }
    finally {
        configLoaded = true;
    }
}
/** 懒加载保护：首次访问配置前确保已尝试读盘一次。 */
function ensureConfigLoaded(): Promise<void> {
    if (!configLoadPromise)
        configLoadPromise = loadConfigOnce();
    return configLoadPromise;
}
/** 工具侧 get：返回当前生效配置（已读盘合并）。 */
export async function getConfig(): Promise<GuardConfig> {
    await ensureConfigLoaded();
    return { ...cfg };
}
export function getTrimConfig() {
    const { trimEnabled, trimMaxChars, trimHeadChars, trimTailChars, trimSkipTools, trimOnlyTools, trimHeadLines } = cfg;
    // 拷贝数组：调用方若修改返回值，不能污染全局配置（结构审查 2026-12-11）
    return {
        trimEnabled, trimMaxChars, trimHeadChars, trimTailChars, trimHeadLines,
        trimSkipTools: Array.isArray(trimSkipTools) ? trimSkipTools.slice() : [],
        trimOnlyTools: Array.isArray(trimOnlyTools) ? trimOnlyTools.slice() : [],
    };
}
/** 损坏文件只能由覆盖全部默认字段且通过规范化校验的补丁替换。 */
function isCompleteConfigPatch(patch: any): boolean {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return false;
    const normalized = clampConfig(patch);
    return Object.keys(DEFAULTS).every(k => {
        if (!Object.prototype.hasOwnProperty.call(patch, k)) return false;
        const value = patch[k];
        if (k === 'uiFold') return normalized[k] && Object.entries(value).every(([key, state]) => normalized[k][key] === state);
        if (k === 'trimSkipTools' || k === 'trimOnlyTools') {
            return Array.isArray(value) && value.length === normalized[k].length && value.every((v, i) => v === normalized[k][i]);
        }
        return normalized[k] === value && value !== undefined;
    }) && (!Object.prototype.hasOwnProperty.call(patch, 'bgRoot') || typeof normalized.bgRoot === 'string');
}
/** 工具侧 set：合并补丁、写盘、立即应用到内存态 cfg（无需重装/重启）。 */
export async function setConfig(patch: any, reset = false) {
    await ensureConfigLoaded();
    try {
        const path = configPath();
        let diskRaw: GuardConfig | undefined;
        if (!reset) {
            try {
                const exists = await Tools.Files.exists(path);
                if (exists.exists !== false) {
                    if (exists.exists !== true || exists.isDirectory) throw new Error('config unavailable');
                    const parsed = JSON.parse((await Tools.Files.read(path)).content);
                    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('config is not an object');
                    diskRaw = parsed;
                }
            } catch {
                if (!isCompleteConfigPatch(patch)) throw new Error('无法读取配置；请恢复默认或提供有效的完整配置。');
            }
        }
        const base = diskRaw ? clampConfig(diskRaw) : {};
        const patched = clampConfig(patch, base);
        const next: GuardConfig = { ...DEFAULTS, ...patched };
        // 磁盘组被整组校验判非法、且本次 patch 没显式改这三键时，原样保留磁盘值，不被 DEFAULTS 覆盖
        const trimKeys = ['trimMaxChars', 'trimHeadChars', 'trimTailChars'];
        const diskTrimKeys = trimKeys.filter(k => Object.prototype.hasOwnProperty.call(diskRaw ?? {}, k));
        const patchTrimKeys = trimKeys.filter(k => Object.prototype.hasOwnProperty.call(patch ?? {}, k));
        // clampConfig 会给非法单值回落默认值，判定磁盘组时还要检查原值是否通过校验。
        const diskTrimInvalid = diskTrimKeys.length > 0 && (
            trimKeys.some(k => base[k] === undefined) ||
            diskTrimKeys.some(k => base[k] !== diskRaw?.[k])
        );
        if (diskTrimInvalid && patchTrimKeys.length === 0) {
            for (const k of trimKeys)
                next[k] = diskRaw?.[k];
        }
        const dir = ToolPkg.getConfigDir().replace(/\/$/, '');
        await Tools.Files.mkdir(dir, true);
        const result = await Tools.Files.write(configPath(), JSON.stringify(next, null, 2), false);
        if (!result.operation.successful)
            throw new Error('config write failed');
        const verified = { ...DEFAULTS, ...clampConfig(JSON.parse((await Tools.Files.read(path)).content)) };
        const verifiedKeys = Object.keys(next).filter(k => !trimKeys.includes(k) || patchTrimKeys.includes(k));
        if (verifiedKeys.some(k => (k === 'trimSkipTools' || k === 'trimOnlyTools' || k === 'uiFold')
            ? JSON.stringify(verified[k]) !== JSON.stringify(next[k])
            : (verified as any)[k] !== (next as any)[k]))
            throw new Error('config read-back mismatch');
        if (!Object.prototype.hasOwnProperty.call(verified, 'bgRoot')) delete cfg.bgRoot;
        Object.assign(cfg, verified);
    }
    catch (e) {
        return { ok: false, config: { ...cfg }, error: e instanceof Error ? e.message : String(e) };
    }
    return { ok: true, config: { ...cfg } };
}
/** 恢复出厂默认，写盘并即时生效。 */
export async function resetConfig() {
    const result = await setConfig(DEFAULTS, true);
    if (!result.ok)
        throw new Error(result.error || 'config reset failed');
    return result.config;
}
function say(line: any): void {
    recent.push(line);
    if (recent.length > RECENT_MAX)
        recent.shift();
    try {
        console.log(line);
    }
    catch { /* best effort */ }
}
/** 稳定序列化：递归排序对象键，循环引用记 [Circular]（移植自本机 dsh-turn-guard logic.js）。 */
function stableValue(v: any, seen: any): any {
    if (v === null || typeof v === 'string' || typeof v === 'boolean')
        return v;
    if (typeof v === 'number')
        return Number.isFinite(v) ? v : String(v);
    if (typeof v !== 'object')
        return String(v);
    if (seen.has(v))
        return '[Circular]';
    seen.add(v);
    if (Array.isArray(v))
        return v.map((x) => stableValue(x, seen));
    return Object.fromEntries(Object.entries(v)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, x]) => [k, stableValue(x, seen)]));
}
/** FNV-1a 32 位短 hash（8 hex）。 */
function shortHash(s: any): string {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i += 1) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
}
/** 工具签名：name + 稳定序列化后的 hash（比字符串替换更抗嵌套/哈希形态）。 */
export function normalize(name: any, p: any = {}): any {
    const serialized = JSON.stringify(stableValue(p, new WeakSet()));
    return name + ':' + shortHash(serialized);
}
function stateOf(chatId: any, now: number): GuardState {
    let s = states.get(chatId);
    lastChatId = chatId;
    if (!s) {
        s = { chatId, lastSender: '(unknown)', lastSenderAt: 0, activeSince: now, inFlight: [], requestedCall: null, windowStart: now, calls: 0, icCalls: 0, budgetCalls: 0, softBlockedTool: '', hardBlockedTool: '', icRepeat: 0, icLastKey: '', warned: false, lastKey: '', repeat: 0, lastErr: '', errRepeat: 0, hardFailures: 0, failureFingerprint: '', failureKey: '', lastEventAt: now, lastBlockReason: '', exemptCalls: 0, warnKind: '' };
    }
    // Map insertion order tracks access without changing event/window timestamps.
    states.delete(chatId);
    states.set(chatId, s);
    if (states.size > STATES_MAX)
        states.delete(states.keys().next().value as string);
    return s;
}
/** 用户消息和 AI 回复均结束旧计数；未知来源仅更新诊断字段。 */
export function onChatMessage(ev: any): any {
    if (ev?.event !== 'message_persisted')
        return;
    const p = ev.eventPayload ?? {};
    const now = typeof ev.timestampMs === 'number' && Number.isFinite(ev.timestampMs) ? ev.timestampMs : Date.now();
    const chatId = typeof p.chatId === 'string' ? p.chatId : '(no-chat)';
    const normalizeSender = (value: any) => typeof value === 'string' ? value.trim().toLowerCase() : '';
    const sender = normalizeSender(p.sender);
    const roleName = normalizeSender(p.roleName);
    const boundary = ['user', 'human', '我', 'me', 'ai', 'assistant', 'bot', 'model', '助手'];
    // 保留既有 assistant 边界：若宿主持久化中途 assistant，pending 也会清零。
    // 尚无真实时序证据；此版不更改轮次语义，需设备日志另验。
    if (boundary.includes(sender) || boundary.includes(roleName))
        states.delete(chatId);
    const s = stateOf(chatId, now);
    s.lastSender = sender || roleName || '(unknown)';
    s.lastSenderAt = typeof p.timestamp === 'number' && Number.isFinite(p.timestamp) ? p.timestamp : now;
}
/** 计数窗口与活动墙钟解耦；在途调用不视为空闲，严格超过阈值才重置。 */
function rollWindow(s: GuardState, now: number): void {
    const gap = now - s.lastEventAt;
    if (s.inFlight.length)
        return;
    if (gap > Math.max(cfg.idleResetMs, cfg.activeResetMs)) {
        s.activeSince = now;
        s.warned = false;
        s.warnKind = '';
        s.lastBlockReason = '';
    }
    if (gap > cfg.idleResetMs) {
        s.windowStart = now;
        s.calls = 0;
        s.repeat = 0;
        s.errRepeat = 0;
        s.hardFailures = 0;
        s.failureFingerprint = '';
        s.failureKey = '';
        s.lastKey = '';
        s.lastErr = '';
        s.icCalls = 0;
        s.requestedCall = null;
        s.budgetCalls = 0;
        // Retain block exemptions across idle windows for delayed terminal events.
        s.icRepeat = 0;
        s.icLastKey = '';
    }
}
export function onToolLifecycle(ev: any): any {
    ensureConfigLoaded().catch(() => { });
    const now = ev.timestampMs ?? Date.now();
    const p = ev.eventPayload ?? {};
    const chatId = p.runtimeContext?.chatId ?? '(no-chat)';
    const s = stateOf(chatId, now);
    rollWindow(s, now);
    s.lastEventAt = now;
    if (ev.event === 'tool_call_requested') {
        // 白名单工具不计入本轮调用数与重复判定：点几次设置页不该推高 softCalls
        if (!isExemptTool(p.toolName)) {
            const pendingKey = normalize(p.toolName ?? '', p.parameters);
            if (!s.inFlight.includes(pendingKey))
                s.inFlight.push(pendingKey);
            s.requestedCall = { toolName: p.toolName, key: pendingKey };
            s.failureKey = '';
            // A new attempt ends block result exemptions, even if no terminal event arrived.
            s.softBlockedTool = '';
            s.hardBlockedTool = '';
            s.calls += 1;
            const key = normalize(p.toolName ?? '', p.parameters);
            s.repeat = key === s.lastKey ? s.repeat + 1 : 1;
            s.lastKey = key;
        }
    }
    // result/error/finished 对同一签名幂等结束在途，兼容宿主终态事件组合。
    if (['tool_execution_result', 'tool_execution_error', 'tool_execution_finished'].includes(ev.event)) {
        const key = normalize(p.toolName ?? '', p.parameters);
        s.inFlight = s.inFlight.filter((k: any) => k !== key);
        if (s.requestedCall?.key === key)
            s.requestedCall = null;
    }
    // A block can return a host tool error without executing the tool.
    // Match by tool name: intercept parameters is a schema, not the requested arguments.
    const toolName = String(p.toolName ?? '');
    if (['tool_execution_result', 'tool_execution_error'].includes(ev.event) && !isExemptTool(p.toolName)
        && (!s.softBlockedTool || s.softBlockedTool !== toolName)
        && (!s.hardBlockedTool || s.hardBlockedTool !== toolName)) {
        const errText = typeof p.errorMessage === 'string' ? p.errorMessage : '';
        const hard = p.timedOut === true || /not allowed|Invalid tool invocation|Cannot access|Path is not a file/i.test(errText)
            || errText.trim().length > 0 || ev.event === 'tool_execution_error';
        const key = normalize(p.toolName ?? '', p.parameters);
        const fingerprint = shortHash((p.timedOut === true ? 'timeout:' : '') + errText);
        // A result + error pair for the same in-flight call counts only once.
        if (hard) {
            if (s.failureKey !== key) {
                s.hardFailures = cfg.failWarnScope === 'hard+fingerprint' && s.failureFingerprint !== fingerprint ? 1 : s.hardFailures + 1;
                s.failureFingerprint = fingerprint;
                s.failureKey = key;
            }
        } else {
            s.hardFailures = 0;
            s.failureFingerprint = '';
            s.failureKey = '';
        }
    }
    let decision;
    if (ev.event === trim.INTERCEPT_EVENT) {
        if (isExemptTool(p.toolName)) {
            // 自救通道：不累加 icCalls/icRepeat，也不做任何拦截判定
            s.exemptCalls += 1;
        }
        else {
            // Associate the observed request with this intercept. Its parameters is a
            // schema, so repeated schemas alone cannot establish repeated arguments.
            const requested = s.requestedCall?.toolName === p.toolName ? s.requestedCall : null;
            s.requestedCall = null;
            const key = requested?.key ?? normalize(p.toolName ?? '', p.parameters);
            s.icCalls += 1;
            s.icRepeat = key === s.icLastKey ? s.icRepeat + 1 : 1;
            s.icLastKey = key;
            const hitRepeat = s.icRepeat >= cfg.repeatLimit;
            const hitBudget = s.budgetCalls + 1 >= cfg.hardCalls;
            const hitTime = now - s.activeSince >= cfg.hardMs;
            if (cfg.hardBlock && (hitRepeat || hitBudget || hitTime)) {
                s.hardBlockedTool = toolName;
                s.lastBlockReason = hitRepeat ? '重复调用' : hitBudget ? '超出单轮工具调用预算' : '超出单轮时间预算';
                s.icRepeat = 0;
                decision = trim.blockDecision(s.lastBlockReason + '，本次调用已拦截。立即在 content 里回用户：已验证结果、未完成项、阻塞、可行下一步。不再调工具，不伪称完成。');
            }
            else {
                const reason = checkWarning(s, now);
                if (reason) {
                    // 软提醒沿用旧行为：拦截本次调用并把提示放进 reason（模型可见）
                    s.icRepeat = 0;
                    s.icLastKey = '';
                    s.softBlockedTool = toolName;
                    s.inFlight = s.inFlight.filter((k: any) => k !== key);
                    decision = trim.blockDecision(reason);
                } else {
                    s.budgetCalls += 1;
                }
            }
        }
    }
    // 不记录普通事件或原始 payload（可能携带凭证）。
    if (decision)
        recordEvent({ event: 'block', timestampMs: now, chatId,
            toolName: p.toolName ?? '', calls: s.calls, icCalls: s.icCalls,
            action: 'block', reason: decision.reason });
    return decision;
}
// 软提醒尾句（1.2.5 原文）：软提醒不是错误，也不计失败。
const SOFT_TAIL = '这不是错误、不计失败，后续调用正常放行。';

function checkWarning(s: GuardState, now: number): string | undefined {
    if (!cfg.warn || s.warned) return;
    let text;
    if (s.calls >= cfg.softCalls) {
        s.warnKind = 'calls';
        text = `连续工具调用达到 ${cfg.softCalls} 次：先在 content 里回用户一句当前进度（已拿到什么、还缺什么），再继续。` + SOFT_TAIL;
    }
    else if (s.hardFailures >= cfg.failWarnLimit) {
        s.warnKind = 'errors';
        text = '同工具同参数连续失败：在 content 里回用户一句失败原因并停下；原因不明就说尚未查明。';
    }
    else if (cfg.softMs > 0 && now - s.activeSince >= cfg.softMs) {
        s.warnKind = 'time';
        text = '本轮耗时较久：先在 content 里回用户一句当前进展，再继续。' + SOFT_TAIL;
    }
    if (!text) return;
    s.warned = true;
    return '【软提醒 · 灯火阑珊】' + text;
}
// 兼容导出：宿主无轮内 prompt 注入点，不注册、不消费提醒。
export function onToolPrompt() {}
// ===== 0.9.0：常驻收敛规则走 system prompt 层 =====
// 目的：绕过两个缺陷——① advice 必须 use_package 激活才进工具面；② toolPrompt 属低权限层。
// 特征：无状态（不读不写计数器）、幂等（比较并更新自有块），不会消费软提醒门闩。
const PERSISTENT_MARK = '【收敛规则 · 灯火阑珊】';
const PERSISTENT_END = '【收敛规则结束 · 灯火阑珊】';
/** 固定定性文本：阈值、计时开关与失败口径变化不改写 system 前缀。 */
function persistentAdvice() {
    return [
        PERSISTENT_MARK,
        '交付前先说明：已确认什么、还缺什么。',
        '连续工具调用较多或本轮耗时较久时，先在 content 里回用户一句当前进度，再继续原任务。',
        '连续硬失败时，先向用户说明失败原因与已试过的做法，再决定是否换一次实质不同的做法。',
        '同一工具同一参数反复调用视为原地打转，启用硬拦截时会按阻塞处理。',
        '启用硬拦截且达到调用或时长上限时，工具调用会被拒绝；请直接收尾并说明已验证结果、未完成项、阻塞与可行下一步。',
        '触发式软提醒在 content 里回用户一句后继续原任务：它不是错误、不计失败，后续调用正常放行。',
        '- terminal 输出只在「用户消息到来、重建历史上下文」时裁剪；刚返回的 terminal 结果本轮内完整可读。',
        '- 「历史·terminal·已压缩·可召回」标记 = 旧结果已被压缩，原文可用 turn_guard_recall 找回（仅最近 8 条）。',
        '- 不要为防止本轮输出丢失而重跑、落盘或 read_file；read_file 不受此裁剪影响，仅确需跨轮长期保留时用。',
        '后台任务可使用 bg_start 一次完成启动与提醒，也可自行准备任务文件后调用 bg_arm。任务完成、进程消失或到点时会通知，无需轮询等待。插件只提醒不干预，要不要在前台等自行判断。',
        '【灯火阑珊·自带工具（非系统内置）】当前工具表里看不到时，先 use_package(\'turn_guard\') 激活：turn_guard_status 查计数器/配置/最近触发事件；turn_guard_config 读改阈值与开关；turn_guard_recall 取回被裁剪的历史原文（省略 command 取最近一次）；bg_arm 给后台任务挂到点提醒；bg_start 一次启动后台任务并挂提醒（可传 taskDir 指定任务根）。',
        '具体阈值与开关见「灯火阑珊设置」。',
        '用户发来新消息即视为新一轮，重新计数。',
        PERSISTENT_END,
    ].join('\n');
}
export async function onSystemPrompt(ev: any): Promise<any> {
    await ensureConfigLoaded();
    if (!cfg.adviceEnabled)
        return;
    const base = ev.eventPayload?.systemPrompt ?? '';
    const block = persistentAdvice();
    const start = base.indexOf(PERSISTENT_MARK);
    let next;
    if (start >= 0) {
        const end = base.indexOf(PERSISTENT_END, start + PERSISTENT_MARK.length);
        const stop = end < 0 ? base.length : end + PERSISTENT_END.length;
        next = base.slice(0, start) + block + base.slice(stop);
    }
    else {
        next = base + '\n\n' + block;
    }
    if (next === base)
        return undefined;
    return { systemPrompt: next };
}
// 触发时间线：内存最多 5 条；串行覆盖固定文件，不再按天清理。
let writeQueue = Promise.resolve();
const persistence = { written: 0, failed: 0, lastError: '', lastPath: '' };
function recordEvent(record: any): void {
    say(JSON.stringify(record));
    const snapshot = recent.join('\n') + '\n';
    writeQueue = writeQueue.then(async () => {
        try {
            const dir = ToolPkg.getLocalDataDir().replace(/\/$/, '');
            const path = dir + '/turn_guard-timeline.jsonl';
            const made = await Tools.Files.mkdir(dir, true);
            if (!made.successful)
                throw new Error('log directory unavailable');
            const result = await Tools.Files.write(path, snapshot, false);
            if (!result.operation.successful)
                throw new Error('timeline write failed');
            persistence.written += 1;
            persistence.lastPath = path;
            persistence.lastError = '';
        }
        catch {
            persistence.failed += 1;
            persistence.lastError = 'JSONL 写入失败，recentEvents 保留最近 5 条';
        }
    });
}
export function recordTrimStats(stats: any): any {
    recordEvent({ event: 'trim', ...stats });
}
/** Host wrapper awaits queued writes; core stays synchronous for event sequence tests. */
export async function flushEvents() { await writeQueue; }
export function readStatus() {
    return {
        phase: '1-warn+hard-block',
        persistence: { ...persistence },
        config: { ...cfg },
        // 最近事件优先；相同时间按最近访问优先，最多保留 8 个聊天。
        chats: Array.from(states.values()).reverse().sort((a, b) => b.lastEventAt - a.lastEventAt).map(s => ({ ...s })),
        lastChatId,
        recentEvents: recent.slice(),
    };
}
