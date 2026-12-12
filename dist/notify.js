"use strict";
/// <reference path="../types/index.d.ts" />
Object.defineProperty(exports, "__esModule", { value: true });
exports.INTERVAL_MS = exports.LEGACY_BG_DIR = void 0;
exports.joinTaskDir = joinTaskDir;
exports.persistTaskRoot = persistTaskRoot;
exports.resolveTaskDir = resolveTaskDir;
exports.evaluateTick = evaluateTick;
exports.buildAttachment = buildAttachment;
exports.readText = readText;
exports.quoteSh = quoteSh;
exports.verifyTaskDir = verifyTaskDir;
exports.writeStatus = writeStatus;
exports.parseStatus = parseStatus;
exports.taskName = taskName;
exports.selectChatId = selectChatId;
exports.recordArmedChat = recordArmedChat;
exports.onTick = onTick;
exports.onPromptFinalize = onPromptFinalize;
function joinTaskDir(base, name) {
    const sep = base.includes('\\') && !base.includes('/') ? '\\' : '/';
    return base.replace(/[\/\\]+$/, '') + sep + name;
}
exports.LEGACY_BG_DIR = joinTaskDir(ToolPkg.getConfigDir(), 'bg');
let activeTaskRoot = null;
async function persistTaskRoot(taskDir) {
    activeTaskRoot = taskDir;
    try {
        const configPath = joinTaskDir(ToolPkg.getConfigDir(), 'config.json');
        const made = await Tools.Files.mkdir(ToolPkg.getConfigDir(), true);
        if (!made?.successful)
            throw new Error('config directory unavailable');
        const exists = await Tools.Files.exists(configPath);
        if (exists?.isDirectory)
            throw new Error('config write failed: config.json is a directory');
        const config = exists?.exists ? JSON.parse((await Tools.Files.read(configPath)).content) : {};
        config.bgRoot = taskDir;
        const result = await Tools.Files.write(configPath, JSON.stringify(config, null, 2), false);
        if (!result?.operation?.successful)
            throw new Error('config write failed');
        return {};
    }
    catch (error) {
        return { configError: String(error?.message || error) };
    }
}
async function resolveTaskDir(taskDir) {
    if (taskDir)
        return { root: taskDir };
    try {
        const configPath = joinTaskDir(ToolPkg.getConfigDir(), 'config.json');
        const exists = await Tools.Files.exists(configPath);
        if (exists?.exists && !exists.isDirectory) {
            const parsed = JSON.parse((await Tools.Files.read(configPath)).content);
            if (typeof parsed?.bgRoot === 'string' && parsed.bgRoot) {
                activeTaskRoot = parsed.bgRoot;
                return { root: parsed.bgRoot };
            }
        }
    }
    catch (_) { }
    return { root: null };
}
exports.INTERVAL_MS = 15000;
const MAX_TAIL_LINES = 20;
const CMD_MATCH_LENGTH = 30;
/** 45 秒内有请求，说明会话正忙：交给 prompt_finalize 注入，tick 不抢发 */
const ACTIVE_WINDOW_MS = 45000;
function evaluateTick(job, now) {
    if (job.done.trim() && job.status.notified !== true) {
        return { kind: 'done', name: job.name, exit: job.done.trim(), status: job.status, log: job.log };
    }
    if (job.done.trim())
        return null;
    if (job.status.notified === true)
        return null;
    const expected = job.cmd.slice(0, CMD_MATCH_LENGTH);
    if (job.pid.trim() && expected) {
        if (job.procExists === false) {
            return { kind: 'lost', name: job.name, exit: null, status: job.status, log: job.log };
        }
        // /proc 读不到时 cmdline 为空：用 exists 区分「进程不存在」与「沙盒禁读」，后者不判 lost
        if (job.cmdline && !job.cmdline.includes(expected)) {
            return { kind: 'lost', name: job.name, exit: null, status: job.status, log: job.log };
        }
    }
    if (job.status.deadlineAt && now >= job.status.deadlineAt) {
        return { kind: 'deadline', name: job.name, exit: null, status: job.status, log: job.log };
    }
    return null;
}
function buildAttachment(decisions, now) {
    const lines = [];
    for (const item of decisions) {
        const elapsed = item.status.startedAt ? Math.max(0, Math.floor((now - item.status.startedAt) / 1000)) : 0;
        const label = item.kind === 'done' ? '完成' : item.kind === 'deadline' ? '到点' : '进程消失';
        const exit = item.exit === null ? '未知' : String(item.exit);
        const tail = item.log.split(/\r?\n/).slice(-MAX_TAIL_LINES).join('\n').trim();
        lines.push('[' + label + '] name=' + item.name + ' exit=' + exit + ' 耗时=' + elapsed + 's\n--- 输出尾部 20 行 ---\n' + (tail || '(无输出)'));
    }
    const raw = lines.join('\n\n');
    return '<attachment id="bg_done" filename="后台任务通知" type="text/plain" size="' + raw.length + '">\n' + raw + '\n</attachment>';
}
/** 同一批决策的幂等键：防止同一通知在多轮请求里重复注入 */
function decisionKey(decisions) {
    return decisions.map(d => d.name + ':' + d.kind + ':' + (d.exit === null ? '-' : d.exit)).join('|');
}
async function readText(path) {
    try {
        const result = await Tools.Files.read(path);
        return (result && result.content) || '';
    }
    catch (_) {
        return '';
    }
}
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
function quoteSh(path) {
    return "'" + path.replace(/'/g, "'\\''") + "'";
}
async function verifyTaskDir(dir, force = false) {
    const fail = (why) => ({
        ok: false,
        reason: 'task dir not visible to shell',
        detail: why + '；无法确认插件与 shell 指向同一路径，宿主可能已将插件侧路径重写到应用数据目录。',
    });
    if (!/^(\/|[A-Za-z]:[\\/]|\\\\)/.test(dir) || /[\x00-\x1f]/.test(dir))
        return fail('需要有效的绝对路径');
    const marker = joinTaskDir(dir, '.tg-verified');
    const remove = async (path) => {
        try {
            return !!(await Tools.Files.deleteFile(path, false))?.successful;
        }
        catch (_) {
            return false;
        }
    };
    const rawMarker = await readText(marker);
    if (!force && rawMarker) {
        try {
            const cached = JSON.parse(rawMarker);
            const age = Date.now() - cached.verifiedAt;
            if (cached.dir === dir && typeof cached.verifiedAt === 'number' && age >= 0 && age < VERIFY_TTL_MS) {
                const exists = await Tools.Files.exists(dir);
                if (exists?.exists && exists.isDirectory)
                    return { ok: true };
            }
        }
        catch (_) { /* Invalid cache entries require a fresh probe. */ }
    }
    if (rawMarker)
        await remove(marker);
    const payload = 'tg-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
    const probe = joinTaskDir(dir, '.tg-probe-' + payload);
    const options = { executorKey: 'turn_guard_check_dir', timeoutMs: 5000 };
    let shellCleanup;
    let matched = false;
    try {
        const made = await Tools.Files.mkdir(dir, true);
        if (!made?.successful)
            return fail('插件无法创建或访问任务目录');
        const info = await Tools.System.terminal.info();
        let command;
        if (info.terminalType === 'powershell') {
            const target = "'" + probe.replace(/['\u2018\u2019\u201a\u201b]/g, '$&$&') + "'";
            command = `Set-Content -LiteralPath ${target} -Value '${payload}' -Encoding Ascii -ErrorAction Stop`;
            shellCleanup = `Remove-Item -LiteralPath ${target} -ErrorAction SilentlyContinue`;
        }
        else if (info.platform.toLowerCase() === 'windows' && info.terminalType === 'shell') {
            if (/["%!]/.test(probe))
                return fail('此路径含有 cmd 无法安全引用的字符');
            command = `echo ${payload} > "${probe}"`;
            shellCleanup = `del /q "${probe}"`;
        }
        else {
            command = `echo ${payload} > ${quoteSh(probe)}`;
            shellCleanup = `rm -f -- ${quoteSh(probe)}`;
        }
        const result = await Tools.System.terminal.hiddenExec(command, options);
        if (result?.timedOut)
            return fail('shell 写入探针超时');
        if (result?.exitCode !== 0)
            return fail('shell 无法写入探针（退出码 ' + result?.exitCode + '）');
        matched = (await readText(probe)).trim() === payload;
        if (!matched)
            return fail('shell 已写入探针，但插件未能从同一位置读回');
        try {
            await Tools.Files.write(marker, JSON.stringify({ dir, verifiedAt: Date.now() }), false);
        }
        catch (_) { /* A cache write failure does not invalidate the probe. */ }
        return { ok: true };
    }
    catch (_) {
        return fail('无法完成终端与插件的探针校验');
    }
    finally {
        if (shellCleanup && !(matched && await remove(probe))) {
            try {
                await Tools.System.terminal.hiddenExec(shellCleanup, options);
            }
            catch (_) { }
        }
    }
}
async function writeStatus(path, status) {
    await Tools.Files.write(path, JSON.stringify(status), false);
}
function parseStatus(value) {
    try {
        const status = JSON.parse(value);
        return status && typeof status === 'object' && !Array.isArray(status) ? status : {};
    }
    catch (_) {
        return {};
    }
}
function taskName(value) {
    return typeof value === 'string' && /^[A-Za-z0-9_-]+$/.test(value);
}
async function scanJobs() {
    const { root: taskRoot } = await resolveTaskDir();
    const jobs = [];
    const roots = taskRoot ? [taskRoot, exports.LEGACY_BG_DIR] : [exports.LEGACY_BG_DIR];
    for (const rootDir of roots) {
        let listed;
        try {
            listed = await Tools.Files.list(rootDir);
        }
        catch (_) {
            continue;
        }
        const entries = (listed && listed.entries) || [];
        for (const entry of entries) {
            const name = typeof entry === 'string' ? entry : (entry.name || entry.path || '');
            if (!name || !taskName(name))
                continue;
            const root = joinTaskDir(rootDir, name);
            const status = parseStatus(await readText(root + '/status.json'));
            if (status.notified === true)
                continue;
            const cmd = await readText(root + '/cmd');
            const pid = await readText(root + '/pid');
            const cmdline = pid.trim() ? await readText('/proc/' + pid.trim() + '/cmdline') : '';
            let procExists;
            if (pid.trim()) {
                try {
                    const exists = await Tools.Files.exists('/proc/' + pid.trim());
                    procExists = !!(exists && exists.exists);
                }
                catch (_) {
                    procExists = undefined;
                }
            }
            jobs.push({ name, done: await readText(root + '/done'), status, pid, cmd, cmdline, procExists, log: '', root: rootDir });
        }
    }
    return jobs;
}
async function collectOldNotifiedJobs(now) {
    const { root: taskRoot } = await resolveTaskDir();
    if (!taskRoot)
        return;
    const listed = await Tools.Files.list(taskRoot);
    const entries = (listed && listed.entries) || [];
    let removed = 0;
    for (const entry of entries) {
        if (removed >= 5)
            break;
        const name = typeof entry === 'string' ? entry : (entry.name || entry.path || '');
        if (!name || !taskName(name) || ['tick', 'last-prompt', 'current-chat', 'notified.json'].includes(name))
            continue;
        const dir = joinTaskDir(taskRoot, name);
        const rawStatus = await readText(dir + '/status.json');
        if (!rawStatus.trim())
            continue;
        let status;
        try {
            const parsed = JSON.parse(rawStatus);
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
                continue;
            status = parsed;
        }
        catch (_) {
            continue;
        }
        if (status.notified !== true || typeof status.startedAt !== 'number' || now - status.startedAt <= 24 * 60 * 60 * 1000)
            continue;
        await Tools.Files.deleteFile(dir, true);
        removed += 1;
    }
}
/** 扫盘并评估，只对命中的任务读日志 */
async function collectDecisions() {
    const { root: taskRoot } = await resolveTaskDir();
    const jobs = await scanJobs();
    const now = Date.now();
    await collectOldNotifiedJobs(now);
    const decisions = [];
    for (const job of jobs) {
        const decision = evaluateTick(job, now);
        if (!decision)
            continue;
        decision.root = job.root;
        decision.log = await readText(joinTaskDir(joinTaskDir(job.root, job.name), 'log'));
        decisions.push(decision);
    }
    return { decisions, now };
}
async function markNotified(decisions, now) {
    for (const decision of decisions) {
        const status = { ...decision.status, state: decision.kind, notified: true, notifiedAt: now };
        if (decision.kind === 'done') {
            status.exit = decision.exit;
            status.deadlineAt = null;
        }
        if (decision.kind === 'deadline')
            status.deadlineAt = null;
        if (!decision.root)
            continue;
        await writeStatus(joinTaskDir(joinTaskDir(decision.root, decision.name), 'status.json'), status);
    }
}
async function rollbackNotified(decisions) {
    for (const decision of decisions) {
        if (!decision.root)
            continue;
        await writeStatus(joinTaskDir(joinTaskDir(decision.root, decision.name), 'status.json'), { ...decision.status, notified: false });
    }
}
function selectChatId(jobChatIds, currentChatId) {
    return jobChatIds.map(chatId => chatId.trim()).find(Boolean) || currentChatId.trim();
}
async function readJobChat(decision) {
    if (!decision.root)
        return '';
    return (await readText(joinTaskDir(joinTaskDir(decision.root, decision.name), 'chat'))).trim();
}
/**
 * 记录任务归属会话：把本次调用的 chatId 写进任务目录的 chat 文件，
 * tick 与 prompt 两条通知路径都靠它决定发给哪个会话；没有它就只能猜。
 * 注意：payload.toolName 带包前缀（如 turn_guard:bg_arm），只取最后一段比对。
 */
async function recordArmedChat(event) {
    const payload = event?.eventPayload;
    const toolName = String(payload?.toolName || '').split(':').pop() || '';
    if (!['bg_arm', 'bg_start'].includes(toolName))
        return;
    const rawName = payload?.parameters?.name;
    const chatId = String(payload?.runtimeContext?.chatId || '').trim();
    if (!taskName(rawName) || !chatId)
        return;
    const taskRoot = activeTaskRoot;
    if (!taskRoot)
        return;
    const dir = joinTaskDir(taskRoot, rawName);
    // 任务目录得真的建出状态文件再写，避免落到上一次的任务根
    const probe = await Tools.Files.exists(dir + '/status.json');
    if (!probe?.exists)
        return;
    await Tools.Files.write(dir + '/chat', chatId, false);
}
/** 空闲兜底：会话超过 ACTIVE_WINDOW_MS 没有请求时，主动 sendMessage 唤醒 */
function onTick() {
    Promise.resolve().then(async () => {
        const { root: taskRoot } = await resolveTaskDir();
        if (!taskRoot)
            return;
        activeTaskRoot = taskRoot;
        await Tools.Files.mkdir(taskRoot, true);
        const now = Date.now();
        await Tools.Files.write(joinTaskDir(taskRoot, 'tick'), String(now), false);
        const collected = await collectDecisions();
        if (!collected.decisions.length)
            return;
        const lastPrompt = Number((await readText(joinTaskDir(taskRoot, 'last-prompt'))).trim() || 0);
        // 会话刚有请求：prompt_finalize 会把它注入下一轮，tick 不重复发
        if (lastPrompt && now - lastPrompt < ACTIVE_WINDOW_MS)
            return;
        const decisions = collected.decisions;
        // 归属未知（无 job chat、也无 current-chat）时不发：宁可下轮重试，也不猜会话
        const currentChat = (await readText(joinTaskDir(taskRoot, 'current-chat'))).trim();
        const groups = new Map();
        const deliverable = [];
        for (const decision of decisions) {
            const chatId = (await readJobChat(decision)).trim() || currentChat;
            if (!chatId)
                continue;
            deliverable.push(decision);
            const group = groups.get(chatId) || [];
            group.push(decision);
            groups.set(chatId, group);
        }
        if (!deliverable.length)
            return;
        await markNotified(deliverable, collected.now);
        try {
            for (const [chatId, group] of groups) {
                await Tools.Chat.sendMessage({
                    kind: 'submit', chatId, runtime: 'main',
                    input: { text: buildAttachment(group, collected.now), attachments: [], replyToMessageTimestamp: null },
                    turn: { kind: 'execute' }, notifyReply: true,
                });
            }
            await Tools.Files.write(joinTaskDir(taskRoot, 'notified.json'), JSON.stringify({ ok: true, mode: 'wake', sentAt: collected.now, chatIds: Array.from(groups.keys()) }), false);
        }
        catch (error) {
            await rollbackNotified(deliverable);
            await Tools.Files.write(joinTaskDir(taskRoot, 'notified.json'), JSON.stringify({ ok: false, mode: 'wake', sentAt: collected.now, error: String(error && error.message || error) }), false);
        }
    }).catch(() => { });
    return null;
}
/**
 * 主路径：每次模型请求前把待投递通知注入 preparedHistory。
 * 不带气泡、不新增轮次，当前这一轮的下一次请求就能看到。
 * 同一批决策用 marker 去重，避免每轮重复注入。
 */
async function onPromptFinalize(event) {
    let decisions = [];
    try {
        const payload = event?.eventPayload;
        if (payload?.stage !== 'before_send_to_model')
            return null;
        const { root: taskRoot } = await resolveTaskDir();
        if (!taskRoot)
            return null;
        activeTaskRoot = taskRoot;
        await Tools.Files.mkdir(taskRoot, true);
        const now = Date.now();
        const chatId = payload.chatId?.trim() || '';
        if (chatId)
            await Tools.Files.write(joinTaskDir(taskRoot, 'current-chat'), chatId, false);
        await Tools.Files.write(joinTaskDir(taskRoot, 'last-prompt'), String(now), false);
        const collected = await collectDecisions();
        if (!chatId || !collected.decisions.length)
            return null;
        const jobChatIds = await Promise.all(collected.decisions.map(readJobChat));
        decisions = collected.decisions.filter((_, index) => !jobChatIds[index] || jobChatIds[index] === chatId);
        if (!decisions.length)
            return null;
        const marker = '<!-- bg_notify ' + decisionKey(decisions) + ' -->';
        const history = Array.isArray(payload.preparedHistory) ? payload.preparedHistory.slice() : [];
        const already = history.some(t => t && typeof t.content === 'string' && t.content.indexOf(marker) >= 0);
        if (!already) {
            history.push({ kind: 'SYSTEM', content: marker + '\n' + buildAttachment(decisions, collected.now) });
        }
        await markNotified(decisions, collected.now);
        await Tools.Files.write(joinTaskDir(taskRoot, 'notified.json'), JSON.stringify({ ok: true, mode: 'prompt', sentAt: collected.now, chatId }), false);
        return already ? null : { preparedHistory: history };
    }
    catch (_) {
        if (decisions.length)
            await rollbackNotified(decisions);
        return null;
    }
}
