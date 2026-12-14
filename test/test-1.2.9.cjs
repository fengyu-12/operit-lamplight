const assert = require('node:assert/strict');
const path = require('node:path');
global.ToolPkg = { getConfigDir: () => '/mock/config', getLocalDataDir: () => '/mock/data' };
const files = new Map();
global.Tools = { Files: {
  exists: async file => ({ exists: files.has(file) }), mkdir: async () => ({ successful: true }),
  read: async file => ({ content: files.get(file) }),
  write: async (file, content) => {
    files.set(file, content);
    return { operation: { successful: true } };
  }
} };
const dist = process.env.TG_GUARD_DIST ? path.resolve(process.env.TG_GUARD_DIST) : require.resolve('../dist/guard.js');
const g = require(dist);
function scenario(chatId) {
  const state = () => g.readStatus().chats.find(s => s.chatId === chatId);
  const send = (event, timestampMs, extra = {}) => g.onToolLifecycle({ event, timestampMs,
    eventPayload: { toolName: 'demo', parameters: { x: '1' }, runtimeContext: { chatId }, ...extra } });
  send('tool_call_requested', 1);
  const decision = send('tool_call_intercept', 2);
  assert.equal(decision?.action, 'block');
  assert.equal(state().warnKind, 'calls');
  return { send, state };
}

(async () => {
  console.log('guard:', path.relative(process.cwd(), dist));
  const config = await g.setConfig({ ...g.DEFAULTS, softCalls: 1, hardCalls: 9999, repeatLimit: 9999 });
  assert.equal(config.ok, true, config.error);
  assert.equal(config.config.softCalls, 1);
  const { send, state } = scenario('retry');
  const blockedBudget = state().budgetCalls;
  send('tool_execution_result', 3, { errorMessage: 'blocked' });
  const blockedFailures = state().hardFailures;
  // An unrelated failure must survive until the successful retry clears it.
  send('tool_execution_error', 4, { toolName: 'other', errorMessage: 'failed' });
  send('tool_call_requested', 5);
  assert.equal(send('tool_call_intercept', 6), undefined);
  assert.ok(state().hardFailures > 0);
  send('tool_execution_result', 7);
  const { budgetCalls, hardFailures, icRepeat } = state();
  console.log(`block: budgetCalls=${blockedBudget} hardFailures=${blockedFailures}`);
  console.log(`retry: budgetCalls=${budgetCalls} hardFailures=${hardFailures} icRepeat=${icRepeat}`);
  assert.deepEqual({ budgetCalls, hardFailures, icRepeat }, { budgetCalls: 1, hardFailures: 0, icRepeat: 1 });
  assert.equal(blockedBudget, 0);
  assert.equal(blockedFailures, 0);

  const delayed = scenario('delayed');
  delayed.send('tool_execution_error', 3 + g.DEFAULTS.idleResetMs);
  assert.equal(delayed.state().calls, 0);
  assert.equal(delayed.state().hardFailures, 0);
  console.log('PASS soft block, retry result and delayed error across idle reset');
})().catch(error => { console.error(error); process.exitCode = 1; });
