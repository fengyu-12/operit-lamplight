"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.bg_arm = bg_arm;
exports.bg_start = bg_start;
/// <reference path="../types/index.d.ts" />
const notify_1 = require("./notify");
/** UTF-8 安全的纯 JS base64（Operit 运行时可能没有 Buffer）。 */
function base64Utf8(input) {
    const bytes = [];
    for (const ch of input) {
        const cp = ch.codePointAt(0);
        if (cp < 0x80)
            bytes.push(cp);
        else if (cp < 0x800)
            bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
        else if (cp < 0x10000)
            bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
        else
            bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    }
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    let out = '';
    for (let i = 0; i < bytes.length; i += 3) {
        const b0 = bytes[i], b1 = bytes[i + 1], b2 = bytes[i + 2];
        out += chars[b0 >> 2];
        out += chars[((b0 & 3) << 4) | ((b1 === undefined ? 0 : b1) >> 4)];
        out += b1 === undefined ? '=' : chars[((b1 & 15) << 2) | ((b2 === undefined ? 0 : b2) >> 6)];
        out += b2 === undefined ? '=' : chars[b2 & 63];
    }
    return out;
}
/** 设置一次性到点检查；只写 deadlineAt，不启动/不终止任务。 */
async function bg_arm(args) {
    const name = String((args && args.name) || '');
    const minutes = args?.minutes === undefined ? undefined : Number(args.minutes);
    if (!(0, notify_1.taskName)(name) || (minutes !== undefined && (!Number.isFinite(minutes) || minutes < 0))) {
        throw new Error('name and non-negative minutes are required');
    }
    const resolved = await (0, notify_1.resolveTaskDir)(args.taskDir);
    const taskRoot = resolved.root;
    if (!taskRoot)
        return { ok: false, reason: 'need taskDir: shell cannot use plugin config dir' };
    const dir = (0, notify_1.joinTaskDir)(taskRoot, name);
    let status;
    try {
        const made = await Tools.Files.mkdir(dir, true);
        if (!made?.successful)
            return { ok: false, reason: 'cannot write task dir: ' + dir };
        status = (0, notify_1.parseStatus)(await (0, notify_1.readText)(dir + '/status.json'));
        if (minutes !== undefined && minutes > 0)
            status.deadlineAt = Date.now() + minutes * 60000;
        else
            delete status.deadlineAt;
        if (typeof status.startedAt !== 'number')
            status.startedAt = Date.now();
        if (!status.state || !['done', 'deadline', 'lost'].includes(status.state))
            status.notified = false;
        const written = await Tools.Files.write(dir + '/status.json', JSON.stringify(status), false);
        if (!written?.operation?.successful)
            return { ok: false, reason: 'cannot write task dir: ' + dir };
    }
    catch (_) {
        return { ok: false, reason: 'cannot write task dir: ' + dir };
    }
    const warning = resolved.configError ? 'cannot persist bgRoot: ' + resolved.configError : undefined;
    return { ...(minutes !== undefined && minutes > 0 ? { ok: true, name, deadlineAt: status.deadlineAt } : { ok: true, name }), ...(warning ? { warning } : {}) };
}
/** Start a background command and register its completion monitor. */
async function bg_start(args) {
    const name = String(args?.name || '');
    const cmd = String(args?.cmd || '');
    const minutes = args?.minutes === undefined ? undefined : Number(args.minutes);
    if (!(0, notify_1.taskName)(name) || !cmd.trim() || (minutes !== undefined && (!Number.isFinite(minutes) || minutes < 0))) {
        throw new Error('name, cmd and non-negative minutes are required');
    }
    const resolved = await (0, notify_1.resolveTaskDir)(args.taskDir);
    const taskRoot = resolved.root;
    if (!taskRoot)
        return { ok: false, reason: 'need taskDir: shell cannot use plugin config dir' };
    const dir = (0, notify_1.joinTaskDir)(taskRoot, name);
    const existingPid = (await (0, notify_1.readText)(dir + '/pid')).trim();
    if (existingPid) {
        const procPath = '/proc/' + existingPid;
        const exists = await Tools.Files.exists(procPath);
        if (exists?.exists) {
            const cmdline = await (0, notify_1.readText)(procPath + '/cmdline');
            if (cmdline.includes(cmd.slice(0, 30))) {
                return { ok: false, reason: 'already running', pid: existingPid };
            }
        }
    }
    const cleanup = async () => { try {
        await Tools.Files.deleteFile(dir, true);
    }
    catch (_) { } };
    const startedAt = Date.now();
    const status = { startedAt };
    if (minutes !== undefined && minutes > 0)
        status.deadlineAt = startedAt + minutes * 60000;
    try {
        const made = await Tools.Files.mkdir(dir, true);
        if (!made?.successful)
            return { ok: false, reason: 'cannot write task dir: ' + dir };
        const cmdWritten = await Tools.Files.write(dir + '/cmd', cmd, false);
        if (!cmdWritten?.operation?.successful) {
            await cleanup();
            return { ok: false, reason: 'cannot write task dir: ' + dir };
        }
        const statusWritten = await Tools.Files.write(dir + '/status.json', JSON.stringify(status), false);
        if (!statusWritten?.operation?.successful) {
            await cleanup();
            return { ok: false, reason: 'cannot write task dir: ' + dir };
        }
    }
    catch (_) {
        await cleanup();
        return { ok: false, reason: 'cannot write task dir: ' + dir };
    }
    const b64 = base64Utf8(cmd);
    const cwd = typeof args?.cwd === 'string' && args.cwd.trim() ? args.cwd : '';
    const cdPart = cwd ? `cd '${cwd.replace(/'/g, "'\\''")}' && ` : '';
    const quotedDir = dir.replace(/'/g, "'\\''");
    const shellCommand = `${cdPart}output=$(nohup sh -c "$(echo ${b64} | base64 -d); result=\\$?; echo \\$result > '${quotedDir}/done'" > '${quotedDir}/log' 2>&1 </dev/null & echo $!) && echo "$output"`;
    const result = await Tools.System.terminal.hiddenExec(shellCommand, { executorKey: 'turn_guard_bg_start', timeoutMs: 10000 });
    const output = String(result?.output || result?.stdout || result?.content || '');
    const pidWord = output.trim().split(/\s+/).pop() || '';
    const pid = /^\d+$/.test(pidWord) ? pidWord : '';
    if (!pid) {
        if ((await (0, notify_1.readText)(dir + '/done')).trim() || (await (0, notify_1.readText)(dir + '/log')).length) {
            return { ok: false, reason: 'pid unavailable', dir, note: '命令可能已启动，请检查该目录' };
        }
        await cleanup();
        return { ok: false, reason: 'pid unavailable' };
    }
    try {
        const pidWritten = await Tools.Files.write(dir + '/pid', pid, false);
        if (!pidWritten?.operation?.successful)
            return { ok: false, reason: 'cannot write task dir: ' + dir };
    }
    catch (_) {
        return { ok: false, reason: 'cannot write task dir: ' + dir };
    }
    const armed = await bg_arm({ name, minutes, taskDir: taskRoot });
    if (!armed.ok)
        return armed;
    const warning = resolved.configError ? 'cannot persist bgRoot: ' + resolved.configError : undefined;
    return minutes !== undefined && minutes > 0
        ? { ok: true, name, pid, deadlineAt: status.deadlineAt, ...(warning ? { warning } : {}) }
        : { ok: true, name, pid, ...(warning ? { warning } : {}) };
}
