"use strict";
// 灯火阑珊 · 设置页（Compose DSL）
// 布局：开关卡（硬停/提醒）→ 阈值卡（七个数值步进器：次数×3 + 秒/分钟×3）→
//       操作行（保存/恢复默认/重置计数）→ 最近事件卡（折叠，调试用）。
// 设计取舍见文件末尾注释。

function __operit_render_compose_dsl(ctx) {
    return Screen(ctx);
}

// 灯笼基准为 80 × 110 dp，已去掉铺底色块。
const LANTERN_BASE = [
    {"type": "DrawPath", "unit": "dp", "color": "#68251A", "style": "stroke", "strokeWidth": 2.8, "path": [
        {"type": "MoveTo", "x": 29, "y": 15},
        {"type": "CubicTo", "x1": 32, "y1": 4, "x2": 48, "y2": 4, "x3": 51, "y3": 15}
    ] },
    {"type": "DrawPath", "unit": "dp", "color": "#D89237", "style": "stroke", "strokeWidth": 1, "path": [
        {"type": "MoveTo", "x": 29, "y": 15},
        {"type": "CubicTo", "x1": 32, "y1": 4, "x2": 48, "y2": 4, "x3": 51, "y3": 15}
    ] },
    {"type": "Line", "unit": "dp", "x1": 34.5, "y1": 86, "x2": 34.5, "y2": 98.8, "color": "#A45C26", "strokeWidth": 1.65},
    {"type": "Line", "unit": "dp", "x1": 34.3, "y1": 86, "x2": 34.3, "y2": 98.8, "color": "#F3BD53", "strokeWidth": 0.65},
    {"type": "DrawPath", "unit": "dp", "color": "#9E4F24", "style": "fill", "path": [
        {"type": "MoveTo", "x": 34.5, "y": 96.8},
        {"type": "CubicTo", "x1": 35.75, "y1": 97.3, "x2": 36.65, "y2": 99.35, "x3": 36.65, "y3": 100.39999999999999},
        {"type": "CubicTo", "x1": 36.65, "y1": 103.2, "x2": 32.35, "y2": 103.2, "x3": 32.35, "y3": 100.39999999999999},
        {"type": "CubicTo", "x1": 32.35, "y1": 99.35, "x2": 33.25, "y2": 97.3, "x3": 34.5, "y3": 96.8}
    ] },
    {"type": "DrawPath", "unit": "dp", "color": "#F3BD53", "style": "fill", "path": [
        {"type": "MoveTo", "x": 34.4, "y": 97.85},
        {"type": "CubicTo", "x1": 35.2, "y1": 98.2, "x2": 35.85, "y2": 99.55, "x3": 35.85, "y3": 100.3},
        {"type": "CubicTo", "x1": 35.85, "y1": 102.14999999999999, "x2": 33.1, "y2": 102.14999999999999, "x3": 33.1, "y3": 100.3},
        {"type": "CubicTo", "x1": 33.1, "y1": 99.55, "x2": 33.7, "y2": 98.2, "x3": 34.4, "y3": 97.85}
    ] },
    {"type": "Line", "unit": "dp", "x1": 40, "y1": 86, "x2": 40, "y2": 101.5, "color": "#A45C26", "strokeWidth": 1.65},
    {"type": "Line", "unit": "dp", "x1": 39.8, "y1": 86, "x2": 39.8, "y2": 101.5, "color": "#F3BD53", "strokeWidth": 0.65},
    {"type": "DrawPath", "unit": "dp", "color": "#9E4F24", "style": "fill", "path": [
        {"type": "MoveTo", "x": 40, "y": 99.5},
        {"type": "CubicTo", "x1": 41.25, "y1": 100.0, "x2": 42.15, "y2": 102.05, "x3": 42.15, "y3": 103.1},
        {"type": "CubicTo", "x1": 42.15, "y1": 105.9, "x2": 37.85, "y2": 105.9, "x3": 37.85, "y3": 103.1},
        {"type": "CubicTo", "x1": 37.85, "y1": 102.05, "x2": 38.75, "y2": 100.0, "x3": 40, "y3": 99.5}
    ] },
    {"type": "DrawPath", "unit": "dp", "color": "#F3BD53", "style": "fill", "path": [
        {"type": "MoveTo", "x": 39.9, "y": 100.55},
        {"type": "CubicTo", "x1": 40.7, "y1": 100.9, "x2": 41.35, "y2": 102.25, "x3": 41.35, "y3": 103.0},
        {"type": "CubicTo", "x1": 41.35, "y1": 104.85, "x2": 38.6, "y2": 104.85, "x3": 38.6, "y3": 103.0},
        {"type": "CubicTo", "x1": 38.6, "y1": 102.25, "x2": 39.2, "y2": 100.9, "x3": 39.9, "y3": 100.55}
    ] },
    {"type": "Line", "unit": "dp", "x1": 45.5, "y1": 86, "x2": 45.5, "y2": 98.8, "color": "#A45C26", "strokeWidth": 1.65},
    {"type": "Line", "unit": "dp", "x1": 45.3, "y1": 86, "x2": 45.3, "y2": 98.8, "color": "#F3BD53", "strokeWidth": 0.65},
    {"type": "DrawPath", "unit": "dp", "color": "#9E4F24", "style": "fill", "path": [
        {"type": "MoveTo", "x": 45.5, "y": 96.8},
        {"type": "CubicTo", "x1": 46.75, "y1": 97.3, "x2": 47.65, "y2": 99.35, "x3": 47.65, "y3": 100.39999999999999},
        {"type": "CubicTo", "x1": 47.65, "y1": 103.2, "x2": 43.35, "y2": 103.2, "x3": 43.35, "y3": 100.39999999999999},
        {"type": "CubicTo", "x1": 43.35, "y1": 99.35, "x2": 44.25, "y2": 97.3, "x3": 45.5, "y3": 96.8}
    ] },
    {"type": "DrawPath", "unit": "dp", "color": "#F3BD53", "style": "fill", "path": [
        {"type": "MoveTo", "x": 45.4, "y": 97.85},
        {"type": "CubicTo", "x1": 46.2, "y1": 98.2, "x2": 46.85, "y2": 99.55, "x3": 46.85, "y3": 100.3},
        {"type": "CubicTo", "x1": 46.85, "y1": 102.14999999999999, "x2": 44.1, "y2": 102.14999999999999, "x3": 44.1, "y3": 100.3},
        {"type": "CubicTo", "x1": 44.1, "y1": 99.55, "x2": 44.7, "y2": 98.2, "x3": 45.4, "y3": 97.85}
    ] },
    {"type": "RoundRect", "unit": "dp", "x": 14.5, "y": 17.5, "width": 51, "height": 67, "radius": 25.5, "color": "#68251A"},
    {"type": "RoundRect", "unit": "dp", "x": 16, "y": 19, "width": 48, "height": 64, "radius": 24, "brush": {"type": "VerticalGradient", "colors": ["#FA5234", "#D93228", "#A31B1F"]}},
    {"type": "DrawPath", "unit": "dp", "color": "#B52F26", "style": "stroke", "strokeWidth": 1.25, "path": [
        {"type": "MoveTo", "x": 29.6, "y": 20.5},
        {"type": "CubicTo", "x1": 15.5, "y1": 32, "x2": 15.5, "y2": 70, "x3": 29.6, "y3": 81.5}
    ] },
    {"type": "DrawPath", "unit": "dp", "color": "#F98050", "style": "stroke", "strokeWidth": 0.85, "path": [
        {"type": "MoveTo", "x": 28.9, "y": 20.5},
        {"type": "CubicTo", "x1": 14.8, "y1": 32, "x2": 14.8, "y2": 70, "x3": 28.9, "y3": 81.5}
    ] },
    {"type": "DrawPath", "unit": "dp", "color": "#F17145", "style": "stroke", "strokeWidth": 0.82, "path": [
        {"type": "MoveTo", "x": 35.6, "y": 20.5},
        {"type": "CubicTo", "x1": 23, "y1": 30, "x2": 23, "y2": 72, "x3": 35.6, "y3": 81.5}
    ] },
    {"type": "DrawPath", "unit": "dp", "color": "#B52F26", "style": "stroke", "strokeWidth": 1.25, "path": [
        {"type": "MoveTo", "x": 50.4, "y": 20.5},
        {"type": "CubicTo", "x1": 64.5, "y1": 32, "x2": 64.5, "y2": 70, "x3": 50.4, "y3": 81.5}
    ] },
    {"type": "DrawPath", "unit": "dp", "color": "#F98050", "style": "stroke", "strokeWidth": 0.85, "path": [
        {"type": "MoveTo", "x": 51.1, "y": 20.5},
        {"type": "CubicTo", "x1": 65.2, "y1": 32, "x2": 65.2, "y2": 70, "x3": 51.1, "y3": 81.5}
    ] },
    {"type": "DrawPath", "unit": "dp", "color": "#F17145", "style": "stroke", "strokeWidth": 0.82, "path": [
        {"type": "MoveTo", "x": 44.4, "y": 20.5},
        {"type": "CubicTo", "x1": 57, "y1": 30, "x2": 57, "y2": 72, "x3": 44.4, "y3": 81.5}
    ] },
    {"type": "Circle", "unit": "dp", "cx": 40, "cy": 50.9, "radius": 10.6, "color": "#99251E", "filled": false, "strokeWidth": 2.45},
    {"type": "Circle", "unit": "dp", "cx": 40, "cy": 50.5, "radius": 10.6, "color": "#FFD477", "filled": false, "strokeWidth": 1.6},
    {"type": "DrawPath", "unit": "dp", "color": "#FFE6A8", "style": "stroke", "strokeWidth": 0.55, "path": [
        {"type": "MoveTo", "x": 33.1, "y": 42.48},
        {"type": "CubicTo", "x1": 37.07, "y1": 39.05, "x2": 42.93, "y2": 39.05, "x3": 46.9, "y3": 42.48}
    ] },
    {"type": "RoundRect", "unit": "dp", "x": 21, "y": 13, "width": 38, "height": 8.8, "radius": 3.1, "color": "#68251A"},
    {"type": "RoundRect", "unit": "dp", "x": 22.15, "y": 14.15, "width": 35.7, "height": 6.5, "radius": 2, "brush": {"type": "VerticalGradient", "colors": ["#FFE49A", "#EDB749", "#C18025"]}},
    {"type": "RoundRect", "unit": "dp", "x": 25.6, "y": 14.95, "width": 28.8, "height": 0.68, "radius": 0.34, "color": "#FFEAB0"},
    {"type": "RoundRect", "unit": "dp", "x": 22, "y": 79.5, "width": 36, "height": 8.8, "radius": 3.1, "color": "#68251A"},
    {"type": "RoundRect", "unit": "dp", "x": 23.15, "y": 80.65, "width": 33.7, "height": 6.5, "radius": 2, "brush": {"type": "VerticalGradient", "colors": ["#FFE49A", "#EDB749", "#C18025"]}},
    {"type": "RoundRect", "unit": "dp", "x": 26.6, "y": 81.45, "width": 26.8, "height": 0.68, "radius": 0.34, "color": "#FFEAB0"}
];

// 坐标和线宽按同一比例缩放，路径控制点使用相同的 dp 单位。
function scaleLantern(height) {
    var scale = height / 110;
    var dimensions = ["x", "y", "width", "height", "radius", "strokeWidth", "x1", "y1", "x2", "y2", "x3", "y3", "cx", "cy"];

    function scaleCoordinates(item) {
        var scaled = Object.assign({}, item);
        dimensions.forEach(function (key) {
            if (typeof item[key] === "number") scaled[key] = item[key] * scale;
        });
        return scaled;
    }

    return {
        commands: LANTERN_BASE.map(function (command) {
            var scaled = scaleCoordinates(command);
            if (command.path) scaled.path = command.path.map(scaleCoordinates);
            return scaled;
        })
    };
}

// 必须与 src/guard.ts 的 TRIM_MARKER_RESERVED 一致（当前 60）
var TRIM_MARKER_LEN = 60;

// 步进幅度：次数类阈值按 1 步进，毫秒类阈值按常用档位步进（避免用户手搓毫秒数）。
var STEP = {
    softCalls: 1,
    softMsMin: 1,
    activeResetMsMin: 1,       // 软提醒时长按“分钟”步进，存储仍是毫秒
    hardCalls: 5,
    repeatLimit: 1,
    idleResetMsSec: 10, // 对 idleResetMs 按“秒”步进，UI 展示为秒，存储仍是毫秒
    errRepeatLimit: 1,  // 相同失败：同一工具+参数连续出错多少次算重复
    hardMsMin: 5        // 硬停时长按“分钟”步进，存储仍是毫秒
};

function clampInt(v, min, fallback) {
    var n = Math.floor(Number(v));
    if (!Number.isFinite(n)) return fallback;
    return n < min ? min : n;
}


/** 递归解包：兼容对象 / JSON 字符串 / 带前缀文本（"Tool: x
Success: true
{...}"）/ 多层包装。 */
function deepUnwrap(v, depth) {
    depth = depth || 0;
    if (depth > 8) return v;
    if (typeof v === "string") {
        var t = v.trim();
        if (!t) return v;
        var first = t.charAt(0);
        // 1) 本身就是 JSON
        if (first === "{" || first === "[" || first === '"') {
            try { return deepUnwrap(JSON.parse(t), depth + 1); } catch (e) { /* 继续 */ }
        }
        // 2) 从带前缀的文本里抠出最后一个 JSON 对象（exec 输出会在 JSON 前带 Tool/Success 两行）
        var i = t.indexOf("{");
        var j = t.lastIndexOf("}");
        if (i >= 0 && j > i) {
            try { return deepUnwrap(JSON.parse(t.slice(i, j + 1)), depth + 1); } catch (e) { /* 继续 */ }
        }
        return v;
    }
    if (v && typeof v === "object") {
        if (v.ok === false || v.success === false || v.successful === false) return v;
        // 3) 宿主结果包装：{__type:'StringResultData', value:'...'}
        if (v.__type !== undefined && v.value !== undefined) return deepUnwrap(v.value, depth + 1);
        var key = null;
        if (v.content !== undefined) key = "content";
        else if (v.body !== undefined) key = "body";
        else if (v.text !== undefined) key = "text";
        else if (v.result !== undefined) key = "result";
        else if (v.payload !== undefined) key = "payload";
        if (key) return deepUnwrap(v[key], depth + 1);
        if (v.data !== undefined) return deepUnwrap(v.data, depth + 1);
    }
    return v;
}

function checkedResult(raw) {
    var res = deepUnwrap(raw);
    if (!res || res.ok !== true || !res.config || typeof res.config.hardBlock !== "boolean" || typeof res.config.warn !== "boolean")
        throw new Error(res && res.error ? res.error : "配置响应无效或操作失败");
    return res;
}
function positiveInt(value, allowZero) {
    var text = String(value);
    var n = Number(text);
    if (!/^\d+$/.test(text) || !Number.isSafeInteger(n) || n < (allowZero ? 0 : 1) || n > Number.MAX_SAFE_INTEGER / 1000)
        throw new Error("阈值必须为范围内的正整数");
    return n;
}
function nonNegativeInt(value) {
    return positiveInt(value, true);
}

async function Screen(ctx) {
    // ===== 状态读取（首次挂载 + 刷新按钮 + 保存后）=====
    var statusPair = ctx.useState("status", null);
    var loadingPair = ctx.useState("loading", true);
    var errorPair = ctx.useState("error", "");
    var savingPair = ctx.useState("saving", false);
    var showEventsPair = ctx.useState("showEvents", false);
    var showBehaviorPair = ctx.useState("showBehavior", true);
    var showTrimPair = ctx.useState("showTrim", false);
    var showBgPair = ctx.useState("showBg", true);
    var dirChecking = ctx.useState("dirChecking", false);
    var dirCheck = ctx.useState("dirCheck", null);
    var diagnosing = ctx.useState("diagnosing", false);
    var diagnostic = ctx.useState("diagnostic", null);
    var showQuotaPair = ctx.useState("showQuota", false);
    var showRepeatPair = ctx.useState("showRepeat", false);
    var bootedPair = ctx.useState("booted", false);

    var status = { value: statusPair[0], set: statusPair[1] };
    var loading = { value: loadingPair[0], set: loadingPair[1] };
    var error = { value: errorPair[0], set: errorPair[1] };
    var saving = { value: savingPair[0], set: savingPair[1] };
    var showEvents = { value: showEventsPair[0], set: showEventsPair[1] };
    var showBehavior = { value: showBehaviorPair[0], set: showBehaviorPair[1] };
    var showTrim = { value: showTrimPair[0], set: showTrimPair[1] };
    var showBg = { value: showBgPair[0], set: showBgPair[1] };
    var showQuota = { value: showQuotaPair[0], set: showQuotaPair[1] };
    var showRepeat = { value: showRepeatPair[0], set: showRepeatPair[1] };

    // 草稿态：用户在界面上调整但还没点“保存”的值。首次拿到 status 后用它填充草稿。
    var draftPair = ctx.useState("draft", null);
    var draft = { value: draftPair[0], set: draftPair[1] };

    function fillDraftFrom(cfg) {
        return {
            activeResetMsMin: Math.round((cfg.activeResetMs || 600000) / 60000),
            softCalls: cfg.softCalls,
            softMsMin: Math.round((cfg.softMs == null ? 300000 : cfg.softMs) / 60000),
            hardCalls: cfg.hardCalls,
            repeatLimit: cfg.repeatLimit,
            idleResetMsSec: Math.round((cfg.idleResetMs || 120000) / 1000),
            failWarnLimit: cfg.failWarnLimit || 3,
            hardMsMin: Math.round((cfg.hardMs || 1200000) / 60000),
            hardBlock: !!cfg.hardBlock,
            adviceEnabled: cfg.adviceEnabled !== false,
            warn: !!cfg.warn,
            trimEnabled: cfg.trimEnabled !== false,
            trimMaxChars: cfg.trimMaxChars != null ? cfg.trimMaxChars : 500,
            trimHeadChars: cfg.trimHeadChars != null ? cfg.trimHeadChars : 0,
            trimTailChars: cfg.trimTailChars != null ? cfg.trimTailChars : 0,
            bgRoot: typeof cfg.bgRoot === "string" ? cfg.bgRoot : ""
        };
    }

    // 折叠态存配置里（uiFold），不存 useState：useState 只在渲染期保留，不落盘。
    var FOLD_KEYS = { behavior: showBehavior, trim: showTrim, bg: showBg, quota: showQuota, repeat: showRepeat };
    var folding = { value: false, set: function (v) { folding.value = v; } };

    function syncFoldFrom(cfg) {
        var f = (cfg && cfg.uiFold) ? cfg.uiFold : {};
        for (var k in FOLD_KEYS) {
            if (typeof f[k] === 'boolean') FOLD_KEYS[k].set(f[k]);
        }
    }

    // 点标题即时落盘：只写 uiFold 一个字段，不碰其它配置，也不触发「未保存修改」。
    async function toggleFold(key) {
        var box = FOLD_KEYS[key];
        if (!box) return;
        var next = !box.value;
        box.set(next);
        // 起点用磁盘现状，只翻目标键：不读其它键的 value（set 后不会立即更新）
        var cur = (status.value && status.value.config && status.value.config.uiFold)
            ? status.value.config.uiFold : {};
        var patch = {};
        for (var k in FOLD_KEYS) patch[k] = (k === key) ? next : (typeof cur[k] === 'boolean' ? cur[k] : !!FOLD_KEYS[k].value);
        try {
            var raw = await ctx.callTool("turn_guard:turn_guard_config", { action: "set", patch: { uiFold: patch } });
            var res = checkedResult(raw);
            if (status.value) status.value.config = res.config;
        } catch (e) {
            box.set(!next);
        }
    }

    async function refresh() {
        loading.set(true);
        try {
            var raw = await ctx.callTool("turn_guard:turn_guard_config", { action: "get" });
            var res = checkedResult(raw);
            var cfg = (res && res.config) ? res.config : res;
            status.set(res && res.status ? res.status : { config: cfg });
            if (!draft.value) draft.set(fillDraftFrom(cfg));
            syncFoldFrom(cfg);
            error.set("");
        } catch (e) {
            error.set("读取配置失败：" + (e && e.message ? e.message : String(e)));
        } finally {
            loading.set(false);
        }
    }

    if (!bootedPair[0]) {
        bootedPair[1](true);
        // 首屏非阻塞拉取，避免打开设置页卡顿。
        setTimeout(function () { refresh(); }, 0);
    }

    var cfgNow = (status.value && status.value.config) ? status.value.config
        : (status.value || {});

    async function save() {
        if (!draft.value) return;
        saving.set(true);
        try {
            var d = draft.value;
            var patch = {
                activeResetMs: positiveInt(d.activeResetMsMin) * 60000,
                softCalls: positiveInt(d.softCalls),
                softMs: positiveInt(d.softMsMin, true) * 60000,
                hardCalls: positiveInt(d.hardCalls),
                repeatLimit: positiveInt(d.repeatLimit),
                idleResetMs: positiveInt(d.idleResetMsSec) * 1000,
                failWarnLimit: positiveInt(d.failWarnLimit),
                hardMs: positiveInt(d.hardMsMin) * 60000,
                hardBlock: !!d.hardBlock,
                adviceEnabled: !!d.adviceEnabled,
                warn: !!d.warn,
                trimEnabled: !!d.trimEnabled,
                trimMaxChars: positiveInt(d.trimMaxChars),
                trimHeadChars: nonNegativeInt(d.trimHeadChars),
                trimTailChars: nonNegativeInt(d.trimTailChars),
                bgRoot: String(d.bgRoot || '').trim()
            };
            if (patch.bgRoot && !(/^\//.test(patch.bgRoot) || /^[A-Za-z]:[\\/]/.test(patch.bgRoot))) {
                error.set("后台任务目录必须是绝对路径");
                saving.set(false);
                return;
            }
            // 硬拦截：裁剪开启时验证组合合法性
            if (patch.trimEnabled) {
                var tMax = patch.trimMaxChars;
                var tHead = patch.trimHeadChars;
                var tTail = patch.trimTailChars;
                if (!Number.isFinite(tMax) || !Number.isFinite(tHead) || !Number.isFinite(tTail)) {
                    error.set("裁剪参数必须为有效数字");
                    saving.set(false);
                    return;
                }
                if (!(tMax >= TRIM_MARKER_LEN)) {
                    error.set("阈值最小 " + TRIM_MARKER_LEN + " 字符（标记本身就这么长）；按当前首尾需 ≥ " + (tHead + TRIM_MARKER_LEN + tTail) + "，现为 " + tMax + "；无法保存");
                    saving.set(false);
                    return;
                }
                if (tHead + TRIM_MARKER_LEN + tTail > tMax) {
                    error.set("保留首尾 " + tHead + " + " + tTail + " = " + (tHead + tTail) + " 字符（加标记 " + TRIM_MARKER_LEN + "）= " + (tHead + tTail + TRIM_MARKER_LEN) + " 字符，超过最大 " + tMax + " 字符；无法保存，请调整");
                    saving.set(false);
                    return;
                }
            }
            var res = checkedResult(await ctx.callTool("turn_guard:turn_guard_config", { action: "set", patch: patch }));
            if (res && res.ok === false) {
                error.set("保存失败：" + (res.error || "未知错误"));
            } else {
                error.set("");
                if (ctx.showToast) { try { await ctx.showToast("✅ 已保存并立即生效"); } catch (e2) { } }
                await refresh();
            }
        } catch (e) {
            error.set("保存失败：" + (e && e.message ? e.message : String(e)));
        } finally {
            saving.set(false);
        }
    }

    async function resetDefaults() {
        saving.set(true);
        try {
            var res = checkedResult(await ctx.callTool("turn_guard:turn_guard_config", { action: "reset" }));
            var cfg = (res && res.config) ? res.config : res;
            draft.set(fillDraftFrom(cfg));
            if (ctx.showToast) { try { await ctx.showToast("已恢复默认阈值"); } catch (e2) { } }
            await refresh();
        } catch (e) {
            error.set("恢复默认失败：" + (e && e.message ? e.message : String(e)));
        } finally {
            saving.set(false);
        }
    }

    // ===== 小组件：数值行（可输入数字 + 保留 ± 做小额调整）=====
    function stepRow(label, key, step, min, unitSuffix, desc) {
        var d = draft.value || {};
        var val = d[key];
        var setVal = function (v) {
            var next = Object.assign({}, draft.value);
            next[key] = clampInt(v, min, min);
            draft.set(next);
        };
        var dec = function () { setVal((val || 0) - step); };
        var inc = function () { setVal(Number(val || 0) + step); };
        // 保留编辑态（含空值和非法输入），提交时统一校验。
        var onType = function (txt) {
            var next = Object.assign({}, draft.value);
            next[key] = String(txt == null ? "" : txt);
            draft.set(next);
        };
        var btn = function (txt, fn) {
            return ctx.UI.Surface({ shape: { cornerRadius: 8 }, containerColor: "#EEEEEE", onClick: fn }, [
                ctx.UI.Row({ padding: { horizontal: 14, vertical: 6 } }, [
                    ctx.UI.Text({ text: txt, fontWeight: "bold" })
                ])
            ]);
        };
        return ctx.UI.Column({ fillMaxWidth: true, padding: { vertical: 6 } }, [
            ctx.UI.Text({ text: label, style: "bodySmall" }),
            desc ? ctx.UI.Text({ text: desc, style: "labelSmall", color: "#888888" }) : ctx.UI.Spacer({ height: 0 }),
            ctx.UI.Row({ fillMaxWidth: true, verticalAlignment: "center", padding: { top: 4 } }, [
                btn("−", dec),
                ctx.UI.Box({ width: 110, padding: { horizontal: 6 } }, [
                    ctx.UI.TextField({
                        value: val == null ? "" : String(val),
                        onValueChange: onType,
                        singleLine: true,
                        maxLines: 1,
                        height: 52,
                        width: 110,
                        textAlign: "Center",
                        style: { fontSize: 16, fontWeight: "bold" }
                    })
                ]),
                btn("+", inc),
                unitSuffix ? ctx.UI.Box({ padding: { left: 8 } }, [
                    ctx.UI.Text({ text: unitSuffix, style: "labelSmall" })
                ]) : ctx.UI.Spacer({ height: 0 })
            ])
        ]);
    }

    function toggleRow(label, key, desc) {
        var d = draft.value || {};
        var on = !!d[key];
        var flip = function () {
            var next = Object.assign({}, draft.value);
            next[key] = !on;
            draft.set(next);
        };
        return ctx.UI.Row({ fillMaxWidth: true, verticalAlignment: "center", padding: { vertical: 6 } }, [
            ctx.UI.Column({ weight: 1 }, [
                ctx.UI.Text({ text: label, fontWeight: "bold", style: "bodySmall" }),
                desc ? ctx.UI.Text({ text: desc, style: "labelSmall", color: "#888888" }) : ctx.UI.Spacer({ height: 0 })
            ]),
            ctx.UI.Switch ? ctx.UI.Switch({ checked: on, onCheckedChange: flip }) :
                ctx.UI.Surface({ shape: { cornerRadius: 8 }, containerColor: on ? "#4CAF50" : "#CCCCCC", onClick: flip }, [
                    ctx.UI.Row({ padding: { horizontal: 10, vertical: 4 } }, [ctx.UI.Text({ text: on ? "开" : "关", color: "#FFFFFF" })])
                ])
        ]);
    }

    /**
     * 折叠头：整行可点，左侧标题 + 摘要，右侧箭头。
     * summary 为空串时只显示标题；summary 是收起状态下唯一可见的配置值，必须包含关键数值。
     */
    function foldHeader(title, summary, openState, foldKey) {
        var arrow = openState.value ? "▾" : "▸";
        return ctx.UI.Surface({
            fillMaxWidth: true,
            containerColor: "transparent",
            shape: { cornerRadius: 8 },
            onClick: function () {
                if (foldKey) toggleFold(foldKey);
                else openState.set(!openState.value);
            }
        }, [
            ctx.UI.Row({ fillMaxWidth: true, verticalAlignment: "center", padding: { vertical: 6 } }, [
                ctx.UI.Text({ text: arrow + " " + title, fontWeight: "bold", style: "bodySmall", weight: 1 }),
                summary ? ctx.UI.Text({ text: summary, style: "labelSmall", color: "#888888" }) : ctx.UI.Spacer({ width: 0 })
            ])
        ]);
    }

    function behaviorSummary() {
        var d = draft.value || {};
        var on = ["hardBlock", "adviceEnabled", "warn"].filter(function (k) { return !!d[k]; }).length;
        return on + "/3 已开";
    }

    function trimSummary() {
        var d = draft.value || {};
        if (!d.trimEnabled) return "已关闭";
        return (d.trimMaxChars || 0) + " 字符 · 残头 " + (d.trimHeadChars || 0);
    }

    function quotaSummary() {
        var d = draft.value || {};
        return "软 " + (d.softCalls || 0) + " 次 · 硬 " + (d.hardCalls || 0) + " 次";
    }

    function repeatSummary() {
        var d = draft.value || {};
        return "相同调用 " + (d.repeatLimit || 0) + " 次 · 相同失败 " + (d.failWarnLimit || 0) + " 次";
    }

    // ===== 卡片：构建 =====
    var cards = [];

    var lanternHeight = 28;
    cards.push(ctx.UI.Row({ fillMaxWidth: true, verticalAlignment: "center", spacing: 8 }, [
        ctx.UI.Canvas({
            width: lanternHeight * 80 / 110,
            height: lanternHeight,
            commands: scaleLantern(lanternHeight).commands
        }),
        ctx.UI.Text({ text: "灯火阑珊", style: "titleMedium", fontWeight: "bold", weight: 1 }),
        ctx.UI.Surface({ shape: { cornerRadius: 8 }, containerColor: "#EEEEEE", onClick: refresh }, [
            ctx.UI.Row({ padding: { horizontal: 10, vertical: 4 } }, [ctx.UI.Text({ text: loading.value ? "刷新中…" : "刷新", style: "labelSmall" })])
        ])
    ]));
    cards.push(ctx.UI.Text({ text: "修改后立即生效，无需重装或重启。", style: "labelSmall", color: "#888888" }));

    // 开关卡
    cards.push(ctx.UI.Card({ fillMaxWidth: true, shape: { cornerRadius: 12 } }, [
        ctx.UI.Column({ fillMaxWidth: true, padding: 12, spacing: 2 }, [
            foldHeader("行为设置", behaviorSummary(), showBehavior, "behavior"),
            showBehavior.value ? ctx.UI.Column({ fillMaxWidth: true }, [
                toggleRow("达到上限时拦截", "hardBlock", "触及硬阈值后拒绝工具调用，不影响软提醒开关"),
                toggleRow("常驻收敛规则", "adviceEnabled", "将收敛规则加入系统提示，与触发式提醒独立"),
                toggleRow("接近阈值时提醒", "warn", "达到软阈值、时长到点或同一做法连续失败时，拦截触发提醒的当次调用，后续调用可继续")
            ]) : ctx.UI.Spacer({ height: 0 })
        ])
    ]));

    // 卡1.5：上下文裁剪
    var trimValidationError = "";
    if (draft.value) {
        var tMax = Number(draft.value.trimMaxChars);
        var tHead = Number(draft.value.trimHeadChars);
        var tTail = Number(draft.value.trimTailChars);
        if (Number.isFinite(tMax) && Number.isFinite(tHead) && Number.isFinite(tTail)) {
            if (!(tMax >= TRIM_MARKER_LEN)) {
                trimValidationError = "阈值最小 " + TRIM_MARKER_LEN + " 字符（标记本身就这么长）；按当前首尾需 ≥ " + (tHead + TRIM_MARKER_LEN + tTail) + "，现为 " + tMax + "；请调高阈值";
            } else if (tHead + TRIM_MARKER_LEN + tTail > tMax) {
                trimValidationError = "保留首尾 " + tHead + " + " + tTail + " = " + (tHead + tTail) + " 字符（加标记 " + TRIM_MARKER_LEN + "）= " + (tHead + tTail + TRIM_MARKER_LEN) + " 字符，超过最大 " + tMax + " 字符；请调整";
            }
        }
    }
    cards.push(ctx.UI.Card({ fillMaxWidth: true, shape: { cornerRadius: 12 } }, [
        ctx.UI.Column({ fillMaxWidth: true, padding: 12, spacing: 6 }, [
            foldHeader("上下文裁剪", trimSummary(), showTrim, "trim"),
            showTrim.value ? ctx.UI.Column({ fillMaxWidth: true }, [
                toggleRow("工具输出裁剪", "trimEnabled", "关掉后旧工具输出恢复完整原文，会触发一次缓存重建；当轮新结果不受影响"),
                draft.value && draft.value.trimEnabled ? ctx.UI.Column({ fillMaxWidth: true, padding: { top: 6 } }, [
                    ctx.UI.Surface({ fillMaxWidth: true, containerColor: "#F9F9F9", shape: { cornerRadius: 8 } }, [
                        ctx.UI.Column({ fillMaxWidth: true, padding: 10, spacing: 4 }, [
                            ctx.UI.Text({ text: "裁剪参数", style: "labelMedium", fontWeight: "bold" }),
                            ctx.UI.Text({ text: "任一项改动都会重新裁剪历史，触发一次缓存重建；历史越长代价越大", style: "labelSmall", color: "#888888" }),
                            (function () {
                                var draftHead = Number(draft.value.trimHeadChars) || 0;
                                var draftTail = Number(draft.value.trimTailChars) || 0;
                                var dynamicMin = TRIM_MARKER_LEN + draftHead + draftTail;
                                var currentMax = Number(draft.value.trimMaxChars) || 0;
                                var lifted = currentMax > 0 && currentMax < dynamicMin;
                                return ctx.UI.Column({ fillMaxWidth: true, spacing: 4 }, [
                                    stepRow("阈值", "trimMaxChars", 100, dynamicMin, " 字符", "工具输出超过此值才裁剪；最小 " + TRIM_MARKER_LEN + "（标记长度），实际下限 = 标记 + 保留首尾"),
                                    lifted ? ctx.UI.Surface({ fillMaxWidth: true, containerColor: "#FFF4E5", shape: { cornerRadius: 6 } }, [
                                        ctx.UI.Row({ padding: 6, verticalAlignment: "center" }, [
                                            ctx.UI.Text({ text: "⚠ 当前阈值 " + currentMax + " 低于下限 " + dynamicMin + "；保存会被拦截，请先调低首尾或调高阈值", style: "labelSmall", color: "#B26A00" })
                                        ])
                                    ]) : ctx.UI.Spacer({ height: 0 }),
                                    stepRow("残头字符数", "trimHeadChars", 100, 0, " 字符", "裁后保留开头 N 字符；0 = 只留标记"),
                                    stepRow("尾部预留", "trimTailChars", 100, 0, " 字符", "默认输出尾部，最多保留 N 字符；超预算时收缩尾部")
                                ]);
                            })()
                        ])
                    ]),
                    trimValidationError ? ctx.UI.Surface({ fillMaxWidth: true, containerColor: "#FFEBEE", shape: { cornerRadius: 8 } }, [
                        ctx.UI.Row({ padding: 8, verticalAlignment: "center" }, [
                            ctx.UI.Text({ text: "⚠ " + trimValidationError, style: "labelSmall", color: "#C62828" })
                        ])
                    ]) : ctx.UI.Spacer({ height: 0 }),
                    (function () {
                        var draftHead = Number(draft.value.trimHeadChars) || 0;
                        var draftTail = Number(draft.value.trimTailChars) || 0;
                        var showWarning = (draftHead === 0 || draftTail === 0);
                        return showWarning ? ctx.UI.Surface({ fillMaxWidth: true, containerColor: "#FFF4E5", shape: { cornerRadius: 8 } }, [
                            ctx.UI.Column({ padding: 10, spacing: 2 }, [
                                ctx.UI.Text({ text: "保留首尾为 0：模型上下文不再包含工具结果", style: "labelMedium", fontWeight: "bold", color: "#B26A00" }),
                                ctx.UI.Text({ text: "当轮结果仍完整可见；下一轮需精确结果时查历史。缓存命中更高，但每次查证多一轮", style: "labelSmall", color: "#B26A00" })
                            ])
                        ]) : ctx.UI.Spacer({ height: 0 });
                    })()
                ]) : ctx.UI.Spacer({ height: 0 })
            ]) : ctx.UI.Spacer({ height: 0 })
        ])
    ]));

    // 后台任务目录
    var bgDraft = String((draft.value && draft.value.bgRoot) || '').trim();
    var bgRootSummary = bgDraft || "未设置";
    async function testTaskDir() {
        if (dirChecking[0] || !bgDraft) return;
        dirChecking[1](true);
        dirCheck[1](null);
        try {
            var raw = await ctx.callTool("turn_guard:turn_guard_check_dir", { dir: bgDraft });
            var res = deepUnwrap(raw);
            if (!res || typeof res.ok !== "boolean" || typeof res.detail !== "string") {
                throw new Error("目录测试响应无效");
            }
            dirCheck[1]({ dir: bgDraft, ok: res.ok, detail: res.detail });
        } catch (e) {
            dirCheck[1]({ dir: bgDraft, ok: false, detail: e && e.message ? e.message : String(e) });
        } finally {
            dirChecking[1](false);
        }
    }
    cards.push(ctx.UI.Card({ fillMaxWidth: true, shape: { cornerRadius: 12 } }, [
        ctx.UI.Column({ fillMaxWidth: true, padding: 12, spacing: 6 }, [
            foldHeader("后台任务", bgRootSummary, showBg, "bg"),
            showBg.value ? ctx.UI.Column({ fillMaxWidth: true, spacing: 6 }, [
                ctx.UI.TextField({
                    value: draft.value ? String(draft.value.bgRoot || '') : "",
                    onValueChange: function (value) {
                        var next = Object.assign({}, draft.value || {});
                        next.bgRoot = value;
                        draft.set(next);
                        dirCheck[1](null);
                    },
                    singleLine: true,
                    maxLines: 1,
                    label: "任务文件目录",
                    placeholder: "留空则在 bg_start 中传 taskDir",
                    style: { fontSize: 14 }
                }),
                ctx.UI.Text({ text: "任务文件目录，必须是终端与插件都能访问的绝对路径；留空则每次需在 bg_start 里传 taskDir。示例：Android /data/user/0/app.operit/files/bgtask；Windows C:\\Users\\<你>\\AppData\\Local\\Operit\\bg", style: "labelSmall", color: "#888888" }),
                ctx.UI.OutlinedButton({ enabled: !!bgDraft && !dirChecking[0], onClick: testTaskDir }, [
                    ctx.UI.Text({ text: dirChecking[0] ? "测试中…" : "测试任务目录" })
                ]),
                dirCheck[0] && dirCheck[0].dir === bgDraft ? ctx.UI.Text({
                    text: (dirCheck[0].ok ? "通过：" : "失败：") + dirCheck[0].detail,
                    style: "labelSmall",
                    color: dirCheck[0].ok ? "#2E7D32" : "#C62828"
                }) : ctx.UI.Spacer({ height: 0 })
            ]) : ctx.UI.Spacer({ height: 0 })
        ])
    ]));

    var emptyHint = function () {
        return ctx.UI.Text({ text: loading.value ? "加载中…" : "暂无数据", style: "labelSmall", color: "#888888" });
    };

    // 卡2：调用额度（先定义「一轮」，再定义一轮内的三档额度）
    cards.push(ctx.UI.Card({ fillMaxWidth: true, shape: { cornerRadius: 12 } }, [
        ctx.UI.Column({ fillMaxWidth: true, padding: 12, spacing: 2 }, [
            foldHeader("调用额度", quotaSummary(), showQuota, "quota"),
            showQuota.value ? (draft.value ? ctx.UI.Column({ fillMaxWidth: true }, [
                stepRow("空闲重置", "idleResetMsSec", STEP.idleResetMsSec, 1, " 秒",
                    "无在途工具且静默超过该时长，仅清调用计数。"),
                stepRow("活动断档", "activeResetMsMin", STEP.activeResetMsMin, 1, " 分钟",
                    "无在途工具且静默超过此值与空闲重置的较大值，重开活动计时。"),
                stepRow("软阈值", "softCalls", STEP.softCalls, 1, " 次",
                    "本轮累计调用达到该次数，注入一次提醒。"),
                stepRow("提醒时长", "softMsMin", STEP.softMsMin, 0, " 分钟",
                    "从活动首个事件计时；0 关闭时长提醒。"),
                stepRow("硬阈值", "hardCalls", STEP.hardCalls, 1, " 次",
                    "本轮累计调用达到该次数，拒绝后续工具调用。"),
                stepRow("硬停时长", "hardMsMin", STEP.hardMsMin, 1, " 分钟",
                    "从活动首个事件计时，到时拒绝工具调用。")
            ]) : emptyHint()) : ctx.UI.Spacer({ height: 0 })
        ])
    ]));

    // 卡3：重复检测（两个信号：原地打转 / 没有进展）
    cards.push(ctx.UI.Card({ fillMaxWidth: true, shape: { cornerRadius: 12 } }, [
        ctx.UI.Column({ fillMaxWidth: true, padding: 12, spacing: 2 }, [
            foldHeader("重复检测", repeatSummary(), showRepeat, "repeat"),
            draft.value && showRepeat.value ? ctx.UI.Column({ fillMaxWidth: true }, [
                stepRow("相同调用", "repeatLimit", STEP.repeatLimit, 1, " 次",
                    "同一工具、同一参数连续出现多少次，判定为原地打转。"),
                stepRow("相同失败", "failWarnLimit", STEP.errRepeatLimit, 1, " 次",
                    "同一工具、同一参数连续报错多少次，判定当前做法没有进展。")
            ]) : ctx.UI.Spacer({ height: 0 })
        ])
    ]));

    // 操作行
    cards.push(ctx.UI.Row({ fillMaxWidth: true, spacing: 8 }, [
        ctx.UI.Surface({ containerColor: "#1976D2", shape: { cornerRadius: 10 }, weight: 1, onClick: saving.value ? undefined : save }, [
            ctx.UI.Row({ fillMaxWidth: true, horizontalArrangement: "center", padding: { vertical: 10 } }, [
                ctx.UI.Text({ text: saving.value ? "保存中…" : "保存", color: "#FFFFFF", fontWeight: "bold" })
            ])
        ]),
        ctx.UI.Surface({ containerColor: "#EEEEEE", shape: { cornerRadius: 10 }, weight: 1, onClick: saving.value ? undefined : resetDefaults }, [
            ctx.UI.Row({ fillMaxWidth: true, horizontalArrangement: "center", padding: { vertical: 10 } }, [
                ctx.UI.Text({ text: "恢复默认", fontWeight: "bold" })
            ])
        ])
    ]));

    async function runDiagnostics() {
        if (diagnosing[0]) return;
        diagnosing[1](true);
        diagnostic[1](null);
        try {
            var res = deepUnwrap(await ctx.callTool("turn_guard:turn_guard_self_test", {}));
            if (!res || typeof res.ok !== "boolean" || !Array.isArray(res.failed) ||
                !res.failed.every(function (item) { return typeof item === "string"; }) ||
                res.ok !== (res.failed.length === 0)) {
                throw new Error("诊断响应无效");
            }
            diagnostic[1](res);
        } catch (e) {
            diagnostic[1]({ ok: false, failed: [e && e.message ? e.message : String(e)] });
        } finally {
            diagnosing[1](false);
        }
    }
    cards.push(ctx.UI.OutlinedButton({ enabled: !diagnosing[0], onClick: runDiagnostics }, [
        ctx.UI.Text({ text: diagnosing[0] ? "诊断中…" : "诊断" })
    ]));
    if (diagnostic[0]) {
        var diagnosticColor = diagnostic[0].ok ? "#2E7D32" : "#C62828";
        cards.push(ctx.UI.Column({ fillMaxWidth: true, spacing: 3 }, [
            ctx.UI.Text({ text: diagnostic[0].ok ? "诊断通过" : "诊断失败", color: diagnosticColor })
        ].concat(diagnostic[0].failed.map(function (item) {
            return ctx.UI.Text({ text: item, style: "bodySmall", color: diagnosticColor });
        }))));
    }

    // 最近事件（折叠）
    var recentEvents = (status.value && status.value.recentEvents) || [];
    cards.push(ctx.UI.Surface({ fillMaxWidth: true, containerColor: "#F5F5F5", shape: { cornerRadius: 10 }, onClick: function () { showEvents.set(!showEvents.value); } }, [
        ctx.UI.Row({ fillMaxWidth: true, padding: { horizontal: 12, vertical: 8 }, verticalAlignment: "center" }, [
            ctx.UI.Text({ text: (showEvents.value ? "▾" : "▸") + " 最近事件（" + recentEvents.length + "）", style: "labelSmall", color: "#555555", weight: 1 })
        ])
    ]));
    if (showEvents.value) {
        var eventNodes = recentEvents.slice(-10).reverse().map(function (line) {
            return ctx.UI.Text({ text: String(line), style: "labelSmall", color: "#777777" });
        });
        cards.push(ctx.UI.Card({ fillMaxWidth: true, shape: { cornerRadius: 10 } }, [
            ctx.UI.Column({ fillMaxWidth: true, padding: 10, spacing: 3 }, eventNodes.length ? eventNodes : [
                ctx.UI.Text({ text: "暂无事件", style: "labelSmall", color: "#999999" })
            ])
        ]));
    }

    if (error.value) {
        cards.push(ctx.UI.Surface({ fillMaxWidth: true, containerColor: "#FFCDD2", shape: { cornerRadius: 10 } }, [
            ctx.UI.Row({ padding: 12, verticalAlignment: "center" }, [
                ctx.UI.Text({ text: String(error.value), style: "bodySmall", color: "#B71C1C", weight: 1 })
            ])
        ]));
    }

    return ctx.UI.LazyColumn({ fillMaxSize: true, padding: 12, spacing: 10 }, cards);
}

try { exports.default = Screen; } catch (e) { }

/*
UI 设计说明：
- 单列纵向滚动（LazyColumn），不分 Tab：六项配置 + 状态 + 操作按钮一屏内容量不大，
  分 Tab 反而增加点击成本，尤其在小屏上。
- 数值项支持 TextField 编辑并保留原始输入；保存时统一校验正整数范围。
  ± 按钮用于小额调整，不代替提交校验。
  idleResetMs 换算成“秒”展示（内部仍存毫秒），避免用户面对 120000 这种数字。
- 开关优先用 ctx.UI.Switch（若宿主提供），否则回退成可点击色块，和 xinchao 样本里
  “组件不可用时自动回退”的写法一致，保证在不同宿主版本下不白屏。
- “保存并生效”和“恢复默认”并排等宽，操作对称；保存后立即重新 refresh() 一次配置，
  让用户在同一屏看到 config 已经变化，验证“即时生效”而不需要跳出设置页。
- 最近事件默认折叠：这是调试信息，不是日常要看的内容，默认收起减少视觉噪音，
  点一下展开最近 10 条（逆序，最新在上）。
- 草稿态（draft）与已生效配置（status.config）分离：用户调整滑块/数字时不会抖动重新拉取，
  只有点“保存”才提交，避免步进点击过程中反复触发网络往返式的 ctx.callTool。
- 三张大卡默认折叠（行为设置除外）：折叠态靠标题行摘要显示关键值，避免「收起即失明」。
  摘要读 draft 而非 status，保证未保存的修改也能反映出来。
*/
