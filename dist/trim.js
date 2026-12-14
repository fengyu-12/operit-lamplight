"use strict";
/// <reference path="../types/index.d.ts" />
Object.defineProperty(exports, "__esModule", { value: true });
exports.INTERCEPT_EVENT = exports.DEFAULT_TRIM_ONLY_TOOLS = void 0;
exports.blockDecision = blockDecision;
exports.codePointLength = codePointLength;
exports.isTerminalTool = isTerminalTool;
exports.unwrapTerminal = unwrapTerminal;
exports.trimMarker = trimMarker;
exports.trimContent = trimContent;
exports.trimHistory = trimHistory;
exports.selfTest = selfTest;
const recall_1 = require("./recall");
/**
 * 历史裁剪：把历史里超长的 tool_result part 压成「头 + 可选尾 + 标记」。
 * 口径：一律按 Unicode 码点（Array.from），不是字节也不是 UTF-16 长度。
 * 只改「发模型的副本」，库里原文不动；确定性强，同输入同输出，不抖前缀。
 */
// 只裁这些工具的结果；其余工具结果原样保留（ 2026-11-30 用户指定 ）。
// 空数组也回退默认名单，避免误裁其他工具的文件正文。
exports.DEFAULT_TRIM_ONLY_TOOLS = ['super_admin:terminal'];
exports.INTERCEPT_EVENT = 'tool_call_intercept';
function blockDecision(reason) {
    return { action: 'block', reason };
}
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
    return `[历史·${short}·已压缩·可召回·${total} 字符]`;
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
/** 逐行取尾，不越过 head 已覆盖的码点范围。 */
function takeTail(text, maxLines, maxChars, headCovered) {
    if (maxLines <= 0 || maxChars <= 0)
        return '';
    const chars = Array.from(text);
    const start = Math.max(0, Math.min(chars.length, headCovered));
    const suffix = chars.slice(start).join('');
    const lines = suffix.split('\n').slice(-maxLines).join('\n');
    return Array.from(lines).slice(-maxChars).join('');
}
/** 短 part 内容只在剥壳有收益时替换，超阈内容保留残头、可选尾和末尾标记。 */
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
        let head = takeHead(norm, lines, headSize);
        const marker = trimMarker(total, toolName);
        const markerSize = codePointLength(marker);
        const headBudget = Math.max(0, max - markerSize - 1);
        if (codePointLength(head) > headBudget)
            head = Array.from(head).slice(0, headBudget).join('');
        const headCovered = codePointLength(head);
        const tailBudget = max - markerSize - headCovered - (head ? 2 : 1);
        const tail = takeTail(norm, lines, Math.min(tailSize, tailBudget), headCovered);
        const out = [head, tail, marker].filter(Boolean).join('\n');
        return codePointLength(out) < codePointLength(text) ? out : null;
    }
    catch {
        return null;
    }
}
/** 逐消息遍历 parts；只复制有改动的 part、消息和历史数组。 */
function trimHistory(turns, cfg) {
    try {
        if (!Array.isArray(turns) || !cfg || typeof cfg !== 'object' || cfg.trimEnabled === false)
            return null;
        const skipTools = Array.isArray(cfg.trimSkipTools) ? cfg.trimSkipTools : [];
        const onlyTools = Array.isArray(cfg.trimOnlyTools) && cfg.trimOnlyTools.length > 0
            ? cfg.trimOnlyTools : exports.DEFAULT_TRIM_ONLY_TOOLS;
        let changed = false;
        const out = turns.map((turn) => {
            if (!Array.isArray(turn?.parts))
                return turn;
            let turnChanged = false;
            const parts = turn.parts.map((part) => {
                if (part?.kind !== 'tool_result' || typeof part.content !== 'string')
                    return part;
                const { toolName } = part;
                if (typeof toolName !== 'string' || skipTools.includes(toolName))
                    return part;
                if (!onlyTools.some((p) => toolMatches(toolName, p)))
                    return part;
                const content = trimContent(part.content, cfg, toolName);
                if (content === null)
                    return part;
                turnChanged = true;
                return { ...part, content };
            });
            if (!turnChanged)
                return turn;
            changed = true;
            return { ...turn, parts };
        });
        return changed ? out : null;
    }
    catch (e) {
        return null;
    }
}
function selfTest() {
    const failed = [];
    const check = (name, assertion) => {
        try {
            if (assertion())
                return;
        }
        catch { /* report and continue */ }
        failed.push(name);
    };
    const toolName = 'super_admin:terminal';
    check('terminal-json', () => unwrapTerminal('{"output":["ab","cd"],"status":"completed"}', toolName) === 'abcd');
    check('terminal-whitelist', () => exports.DEFAULT_TRIM_ONLY_TOOLS.some(p => toolMatches(toolName, p) && toolMatches('terminal', p)));
    check('trim-marker', () => {
        const marker = trimMarker(100, toolName);
        return marker === '[历史·terminal·已压缩·可召回·100 字符]' &&
            recall_1.TRIMMED_RE.test(marker) && recall_1.TRIMMED_RE.test('[已裁 100 字符·terminal]');
    });
    check('intercept-block-reason', () => {
        const result = blockDecision('probe');
        return exports.INTERCEPT_EVENT === 'tool_call_intercept' && result.action === 'block' && result.reason === 'probe';
    });
    check('turn-parts', () => {
        const result = { kind: 'tool_result', toolName, content: 'x'.repeat(100) };
        const markdown = { kind: 'markdown', content: result.content };
        const cfg = { trimMaxChars: 40, trimHeadChars: 4, trimTailChars: 0 };
        const parts = trimHistory([{ kind: 'ASSISTANT', content: '', parts: [markdown, result] }], cfg)?.[0].parts;
        return parts?.[0] === markdown && parts[1].content === `xxxx\n${trimMarker(100, toolName)}`;
    });
    return { ok: failed.length === 0, failed };
}
