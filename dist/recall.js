"use strict";
/**
 * recall.ts —— terminal 历史裁剪后的「原文取回」存储层
 * 纯 TypeScript / CommonJS；不使用 Node 内置模块，文件读写全部走 Tools.Files.*
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.TRIMMED_RE = void 0;
exports.persistBatch = persistBatch;
exports.turn_guard_recall = turn_guard_recall;
exports.extractParam = extractParam;
/** 索引文件名 */
const INDEX_NAME = 'index.json';
/** 最多保留的条目数 */
const KEEP = 8;
/** 单批最多写入条数 */
const MAX_BATCH = 8;
/** 单批总字符上限，超出后按序丢弃后面的条目 */
const MAX_CHARS = 200000;
/** 兼容旧会话中的「已裁」标记。 */
exports.TRIMMED_RE = /\[(?:历史·[^\]\r\n]+·已压缩·可召回·\d+ 字符|已裁 \d+ 字符·[^\]\r\n]+)\]\s*$/;
/** 存储目录（带结尾斜杠） */
function cacheDir() {
    return String(ToolPkg.getLocalDataDir()).replace(/\/$/, '') + '/trim-cache/';
}
/** 读取索引。文件不存在返回空索引；读取/解析异常必须上抛，不能当成空索引，
 *  否则 seq 会从 1 重来并覆盖已有缓存。 */
async function readIndex() {
    const ex = await Tools.Files.exists(cacheDir() + INDEX_NAME);
    if (ex?.exists === false)
        return { seq: 0, files: [] };
    if (ex?.exists !== true)
        throw new Error('index existence check failed');
    const f = await Tools.Files.read(cacheDir() + INDEX_NAME);
    const obj = JSON.parse(String(f.content ?? ''));
    return {
        seq: Number(obj.seq) || 0,
        files: Array.isArray(obj.files) ? obj.files : [],
    };
}
/** 写索引（覆盖写）；失败抛出，由调用方兜底 */
async function writeIndex(idx) {
    const r = await Tools.Files.write(cacheDir() + INDEX_NAME, JSON.stringify(idx), false);
    if (!r.operation.successful)
        throw new Error('write failed');
}
/** 写单条原文；失败抛出，由调用方兜底 */
async function writeContent(id, text) {
    const r = await Tools.Files.write(cacheDir() + id + '.txt', text, false);
    if (!r.operation.successful)
        throw new Error('write failed');
}
/** 索引提交后尝试删除旧正文；失败时允许留下孤儿文件。 */
async function removeContent(id) {
    try {
        await Tools.Files.deleteFile(cacheDir() + id + '.txt');
    }
    catch (_e) {
        // 删除失败也不重试。
    }
}
/** FNV-1a 32 位正文指纹。 */
function contentHash(content) {
    let h = 0x811c9dc5;
    for (let i = 0; i < content.length; i++) {
        h ^= content.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
}
/** 旧索引没有指纹，正文缺失的条目也不能用于去重。 */
async function hasCachedContent(files, h) {
    for (const f of files.slice(-KEEP)) {
        if (f.h !== h)
            continue;
        const ex = await Tools.Files.exists(cacheDir() + f.id + '.txt');
        if (ex?.exists && !ex.isDirectory)
            return true;
    }
    return false;
}
/**
 * 读写共用串行链，避免并发写坏索引或读到已淘汰的正文。
 * 链上永远吞掉异常，保证后续任务继续执行。
 */
let q = Promise.resolve();
/**
 * 批量落盘。函数本身返回 Promise，但调用方 fire-and-forget（不 await）。
 * 每批最多 8 条（取列表末尾＝最新的 8 条）；总字符 > 200,000 时按序丢弃后面的；
 * 单条失败只跳过该条；已经是裁剪产物的条目跳过。
 */
async function persistBatch(entries) {
    const job = q.then(async () => {
        try {
            await Tools.Files.mkdir(cacheDir(), true);
            const idx = await readIndex();
            idx.files.sort((a, b) => a.id - b.id);
            const list = Array.isArray(entries)
                ? entries.filter((e) => !!e && /terminal/i.test(String(e.toolName || ''))).slice(-MAX_BATCH)
                : [];
            let used = 0;
            let n = 0;
            for (const e of list) {
                if (n >= MAX_BATCH)
                    break;
                if (!e)
                    continue;
                const content = String(e.content || '');
                if (!content)
                    continue;
                if (exports.TRIMMED_RE.test(content))
                    continue; // 已是裁剪产物，跳过
                const h = contentHash(content);
                if (await hasCachedContent(idx.files, h))
                    continue;
                const chars = Array.from(content).length;
                if (used + chars > MAX_CHARS)
                    break;
                const id = idx.seq + 1;
                try {
                    await writeContent(id, content);
                }
                catch (_e) {
                    continue; // 单条失败只跳过该条，不占用 seq
                }
                idx.seq = id;
                idx.files.push({
                    id,
                    toolName: String(e.toolName || ''),
                    command: String(e.command || ''),
                    chars,
                    at: Number(e.at) || Date.now(),
                    chatId: String(e.chatId || ''),
                    h,
                });
                used += chars;
                n++;
            }
            // 先提交新索引，再删旧正文：索引写失败时旧索引仍然有效
            const drop = idx.files.splice(0, Math.max(0, idx.files.length - KEEP));
            await writeIndex(idx);
            for (const old of drop)
                await removeContent(old.id);
        }
        catch (_e) {
            // 整批异常也兜底吞掉，绝不抛到钩子外
        }
    });
    q = job.then(() => undefined, () => undefined);
    return job;
}
/**
 * 取回原文：无参取 seq 最大的记录；有参在最近 8 条里倒序找 command 包含该子串的第一条。
 * 从读索引到读正文都在队列内，后续写入和淘汰等本次读取结束。
 */
async function turn_guard_recall(command) {
    const job = q.then(() => readRecall(command));
    q = job.then(() => undefined, () => undefined);
    return job;
}
async function readRecall(command) {
    try {
        const idx = await readIndex();
        const files = idx.files.slice(-KEEP).sort((a, b) => a.id - b.id);
        if (files.length === 0)
            return { ok: false, error: 'no cached result' };
        let hit = null;
        const kw = command === undefined || command === null ? '' : String(command);
        if (!kw) {
            let best = files[0];
            for (const f of files) {
                if (f.id > best.id)
                    best = f;
            }
            hit = best;
        }
        else {
            for (let i = files.length - 1; i >= 0; i--) {
                if (String(files[i].command || '').indexOf(kw) >= 0) {
                    hit = files[i];
                    break;
                }
            }
        }
        if (!hit)
            return { ok: false, error: 'no cached result' };
        const f = await Tools.Files.read(cacheDir() + hit.id + '.txt');
        return {
            ok: true,
            toolName: hit.toolName,
            command: hit.command,
            chars: hit.chars,
            content: String(f.content || ''),
        };
    }
    catch (_e) {
        return { ok: false, error: 'no cached result' };
    }
}
function findCommand(value, seen = new Set()) {
    if (!value || typeof value !== 'object' || seen.has(value))
        return undefined;
    seen.add(value);
    const obj = value;
    if (Object.prototype.hasOwnProperty.call(obj, 'command')) {
        const command = obj.command;
        if (typeof command === 'string')
            return command;
        if (command && typeof command === 'object') {
            const typed = command;
            if (typed.kind === 'string' && typeof typed.text === 'string')
                return typed.text;
        }
    }
    for (const child of Object.values(obj)) {
        const command = findCommand(child, seen);
        if (command !== undefined)
            return command;
    }
    return undefined;
}
function parseArguments(value) {
    if (typeof value !== 'string')
        return value;
    try {
        return JSON.parse(value);
    }
    catch {
        return undefined;
    }
}
/** 只看同一消息中结果之前最近的 tool_call，不借用更早调用的命令。 */
function extractParam(parts, resultIdx) {
    try {
        for (let k = resultIdx - 1; k >= 0; k--) {
            const part = parts[k];
            if (part?.kind !== 'tool_call')
                continue;
            return findCommand(parseArguments(part.arguments)) ?? findCommand(parseArguments(part.argumentsJson)) ?? '';
        }
        return '';
    }
    catch (_e) {
        return '';
    }
}
