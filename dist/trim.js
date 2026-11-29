"use strict";
/// <reference path="../types/index.d.ts" />
Object.defineProperty(exports, "__esModule", { value: true });
exports.TRIM_MARKER = void 0;
exports.codePointLength = codePointLength;
exports.trimContent = trimContent;
exports.trimHistory = trimHistory;
/**
 * 历史裁剪：把历史里超长的 TOOL_RESULT 压成「头 + 标记 + 尾」。
 * 口径：一律按 Unicode 码点（Array.from），不是字节也不是 UTF-16 长度。
 * 只改「发模型的副本」，库里原文不动；确定性强，同输入同输出，不抖前缀。
 */
exports.TRIM_MARKER = "\n\n[... tool result middle pruned ...]\n\n";
function codePointLength(text) {
    return Array.from(text).length;
}
/** 超阈则返回裁剪结果，否则 null。头+标记+尾仍超阈、或不比原文短时也返回 null（不自杀）。 */
function trimContent(text, cfg) {
    const total = codePointLength(text);
    if (total <= cfg.trimMaxChars)
        return null;
    const points = Array.from(text);
    const head = points.slice(0, cfg.trimHeadChars).join('');
    const tail = points.slice(total - cfg.trimTailChars).join('');
    const out = head + exports.TRIM_MARKER + tail;
    if (codePointLength(out) > cfg.trimMaxChars || codePointLength(out) >= total)
        return null;
    return out;
}
/** 遍历历史，只动 TOOL_RESULT；有改动返回新数组，无改动返回 null。抛异常一律扫回 null。 */
function trimHistory(turns, cfg) {
    try {
        if (!Array.isArray(turns) || !cfg || typeof cfg !== 'object' || cfg.trimEnabled === false)
            return null;
        const max = cfg.trimMaxChars;
        const head = cfg.trimHeadChars;
        const tail = cfg.trimTailChars;
        if (!Number.isInteger(max) || max <= 0 ||
            !Number.isInteger(head) || head < 0 ||
            !Number.isInteger(tail) || tail < 0 ||
            head + codePointLength(exports.TRIM_MARKER) + tail > max)
            return null;
        const skipTools = Array.isArray(cfg.trimSkipTools) ? cfg.trimSkipTools : [];
        let changed = false;
        const out = turns.map((turn) => {
            if (!turn || turn.kind !== 'TOOL_RESULT' || typeof turn.content !== 'string' ||
                skipTools.indexOf(turn.toolName) !== -1)
                return turn;
            const content = trimContent(turn.content, cfg);
            if (content === null)
                return turn;
            changed = true;
            return { ...turn, content };
        });
        return changed ? out : null;
    }
    catch (e) {
        return null;
    }
}
