const assert = require('node:assert/strict')
global.ToolPkg = { getConfigDir: () => '/config' }

const { evaluateTick, buildAttachment, selectChatId } = require('../dist/notify.js')
const now = 12000
const snapshot = {
  name: 'job', done: '', status: { startedAt: 2000, deadlineAt: now },
  pid: '123', cmd: 'worker', cmdline: 'worker argument', log: 'output',
}
const done = evaluateTick({ ...snapshot, done: ' 0\n', procExists: false }, now)
const lost = evaluateTick({ ...snapshot, procExists: false }, now)
const deadline = evaluateTick({ ...snapshot, procExists: true, cmdline: '' }, now)
assert.equal(done.kind, 'done')
assert.equal(done.exit, '0')
assert.equal(lost.kind, 'lost')
assert.equal(deadline.kind, 'deadline')
assert.equal(evaluateTick({ ...snapshot, status: { notified: true }, done: '0' }, now), null)
assert.equal(evaluateTick({ ...snapshot, status: { deadlineAt: now + 1 } }, now), null)
console.log('evaluateTick: done > lost > deadline; notified and pending return null')

const attachment = buildAttachment([done, { ...lost, name: 'other' }], now)
const body = attachment.match(/^<attachment id="bg_done" filename="后台任务通知" type="text\/plain" size="(\d+)">\n([\s\S]*)\n<\/attachment>$/)
assert.ok(body)
assert.equal(Number(body[1]), body[2].length)
assert.match(body[2], /\[完成\] name=job exit=0 耗时=10s/)
assert.match(body[2], /\[进程消失\] name=other exit=未知 耗时=10s/)
console.log('buildAttachment: one attachment contains both jobs with matching size')

assert.equal(selectChatId([' ', ' owner-a\n', 'owner-b'], 'current'), 'owner-a')
assert.equal(selectChatId(['', ' '], ' current\n'), 'current')
assert.equal(selectChatId([], ''), '18b6914c-c87a-4aad-8cbd-b237d47b3ab6')
console.log('selectChatId: first nonempty job chat > current-chat > fallback')
