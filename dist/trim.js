"use strict";
/// <reference path="../types/index.d.ts" />
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_TRIM_ONLY_TOOLS = void 0;
exports.codePointLength = codePointLength;
exports.isTerminalTool = isTerminalTool;
exports.unwrapTerminal = unwrapTerminal;
exports.trimMarker = trimMarker;
exports.trimContent = trimContent;
exports.trimHistory = trimHistory;
/**
 * 历史裁剪：把历史里超长的 TOOL_RESULT 压成「头 + 标记」。
 * 口径：一律按 Unicode 码点（Array.from），不是字节也不是 UTF-16 长度。
 * 只改「发模型的副本」，库里原文不动；确定性强，同输入同输出，不抖前缀。
 */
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
const XML_SHELL_RE = /^<tool_result\b[^>]*>\s*<content>([\s\S]*)<\/content>\s*<\/tool_result>\s*$/;
/** 是否为 terminal 类工具。 */
function isTerminalTool(toolName) {
    return /terminal/i.test(String(toolName || ''));
}
/** 剥离 terminal 的 XML 外壳和传输层 JSON，无法识别时保留原文。 */
function unwrapTerminal(content, toolName) {
    if (!isTerminalTool(toolName))
        return content;
    try {
        const match = content.match(XML_SHELL_RE);
        // 输出自身含 </content> 字面量时无法区分壳边界，宁可少剥（任务书验收项 5）
        if (match && match[1].indexOf('</content>') >= 0)
            return content;
        const data = JSON.parse(match ? match[1] : content);
        if (!data || typeof data !== 'object' || !Array.isArray(data.output))
            return content;
        return data.output.join('') || content;
    }
    catch {
        return content;
    }
}
/** 标记剥离并统一行尾后的总码点数和工具短名。 */
function trimMarker(total, toolName) {
    const name = String(toolName || '');
    const short = name.slice(name.lastIndexOf(':') + 1);
    return `[已裁 ${total} 字符·${short}]`;
}
/** 逐行取头，首行超限时按码点硬切。 */
function takeHead(text, maxLines, maxChars) {
    const lines = text.split('\n');
    let head = '';
    for (let i = 0; i < Math.min(maxLines, lines.length); i++) {
        const next = i === 0 ? lines[i] : head + '\n' + lines[i];
        if (codePointLength(next) > maxChars) {
            if (i === 0)
                return Array.from(text).slice(0, maxChars).join('');
            break;
        }
        head = next;
    }
    return head;
}
/** 短内容只在剥壳有收益时替换，超阈内容保留残头和标记。 */
function trimContent(text, cfg, toolName) {
    try {
        const { trimMaxChars: max, trimHeadChars: headSize, trimTailChars: tailSize } = cfg;
        if (!Number.isInteger(max) || max <= 0 ||
            !Number.isInteger(headSize) || headSize < 0 ||
            !Number.isInteger(tailSize) || tailSize < 0 ||
            typeof text !== 'string')
            return null;
        const lineLimit = cfg.trimHeadLines ?? 4;
        const lines = Number.isInteger(lineLimit) && lineLimit > 0 ? lineLimit : 4;
        const body = unwrapTerminal(text, toolName);
        const norm = body.replace(/\r\n/g, '\n');
        const total = codePointLength(norm);
        if (total <= max) {
            if (body === text)
                return null;
            return total < codePointLength(text) ? norm : null;
        }
        const head = takeHead(norm, lines, headSize);
        const out = head + '\n' + trimMarker(total, toolName);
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
            const content = trimContent(turn.content, cfg, turn.toolName);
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
