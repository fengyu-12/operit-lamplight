"use strict";
/// <reference path="../types/index.d.ts" />
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_TRIM_ONLY_TOOLS = exports.TRIM_MARKER = void 0;
exports.codePointLength = codePointLength;
exports.trimContent = trimContent;
exports.trimHistory = trimHistory;
/**
 * 历史裁剪：把历史里超长的 TOOL_RESULT 压成「头 + 标记 + 尾」。
 * 口径：一律按 Unicode 码点（Array.from），不是字节也不是 UTF-16 长度。
 * 只改「发模型的副本」，库里原文不动；确定性强，同输入同输出，不抖前缀。
 */
exports.TRIM_MARKER = "\n\n[... tool result middle pruned ...]\n\n";
// 只裁这些工具的结果；其余工具结果原样保留（ 2026-11-30 用户指定 ）。
// 空数组 = 不限制，回到“所有超长 tool_result 都裁”。
exports.DEFAULT_TRIM_ONLY_TOOLS = ['super_admin:terminal'];
function toolMatches(name, pattern) {
    if (typeof name !== 'string' || !name)
        return false;
    if (name === pattern)
        return true;
    return name.endsWith(':' + pattern) || pattern.endsWith(':' + name);
}
function codePointLength(text) {
    return Array.from(text).length;
}
function shortMarker(available) {
    let prefix = '[已裁 ';
    let suffix = ' 字符｜原值可查库]';
    const maxDigits = String(Math.max(0, available - prefix.length - suffix.length)).length;
    if (prefix.length + maxDigits + suffix.length > 20) {
        prefix = '[已裁';
        suffix = '字符｜查库]';
    }
    const numberRoom = available - prefix.length - suffix.length;
    const maxWidth = String(Math.max(0, numberRoom)).length;
    const digits = String(Math.max(0, numberRoom - maxWidth + 1)).length;
    const saved = Math.max(0, numberRoom - digits);
    // 跨十进制位数时补空格，使标记里的节省量与实际输出长度一致。
    return prefix + String(saved).padStart(digits) + suffix;
}
/** 超阈则裁剪。危险档的长标记超阈时，改用短标记重新计算。 */
function trimContent(text, cfg) {
    try {
        const { trimMaxChars: max, trimHeadChars: headSize, trimTailChars: tailSize } = cfg;
        const retained = headSize + tailSize;
        if (!Number.isInteger(max) || max <= 0 ||
            !Number.isInteger(headSize) || headSize < 0 ||
            !Number.isInteger(tailSize) || tailSize < 0 ||
            retained >= max || typeof text !== 'string')
            return null;
        const points = Array.from(text);
        const total = points.length;
        if (total <= max)
            return null;
        const head = points.slice(0, headSize).join('');
        const tail = points.slice(total - tailSize).join('');
        if (retained >= 200) {
            const out = head + exports.TRIM_MARKER + tail;
            return codePointLength(out) <= max ? out : null;
        }
        const long = head + `[已裁剪：原文 ${total} 字符，内容不可见。需原值：用 terminal 跑 python3 只读查 operit2.sqlite 的 message_parts。不必每轮追问用户]` + tail;
        const longLength = codePointLength(long);
        if (longLength <= max)
            return long;
        const out = head + shortMarker(total - retained) + tail;
        return codePointLength(out) <= max ? out : null;
    }
    catch {
        return null;
    }
}
/** 遍历历史，只动 TOOL_RESULT；有改动返回新数组，无改动返回 null。抛异常一律扫回 null。 */
function trimHistory(turns, cfg) {
    try {
        if (!Array.isArray(turns) || !cfg || typeof cfg !== 'object' || cfg.trimEnabled === false)
            return null;
        const skipTools = Array.isArray(cfg.trimSkipTools) ? cfg.trimSkipTools : [];
        const onlyTools = Array.isArray(cfg.trimOnlyTools) ? cfg.trimOnlyTools : exports.DEFAULT_TRIM_ONLY_TOOLS;
        let changed = false;
        const out = turns.map((turn) => {
            if (!turn || turn.kind !== 'TOOL_RESULT' || typeof turn.content !== 'string' ||
                skipTools.indexOf(turn.toolName) !== -1)
                return turn;
            if (onlyTools.length > 0 && !onlyTools.some((p) => toolMatches(turn.toolName, p)))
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
