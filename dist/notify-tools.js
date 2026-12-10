"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.bg_arm = bg_arm;
const notify_1 = require("./notify");
/** 设置一次性到点检查；只写 deadlineAt，不启动/不终止任务。 */
async function bg_arm(args) {
    const name = String((args && args.name) || '');
    const minutes = Number((args && args.minutes) || 0);
    if (!(0, notify_1.taskName)(name) || !Number.isFinite(minutes) || minutes <= 0) {
        throw new Error('name and positive minutes are required');
    }
    const dir = notify_1.BG_DIR + '/' + name;
    await Tools.Files.mkdir(dir, true);
    const status = (0, notify_1.parseStatus)(await (0, notify_1.readText)(dir + '/status.json'));
    status.deadlineAt = Date.now() + minutes * 60000;
    status.notified = false;
    await (0, notify_1.writeStatus)(dir + '/status.json', status);
    return { ok: true, name, deadlineAt: status.deadlineAt };
}
