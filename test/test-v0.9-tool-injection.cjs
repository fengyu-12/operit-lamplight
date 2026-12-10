const assert = require('node:assert/strict')
const { appendRecallTool } = require('../dist/main.js')

const result = appendRecallTool({ availableTools: [] }, true)
assert.ok(result)
assert.ok(Array.isArray(result.availableTools))
const injected = result.availableTools.find(tool => tool.name === 'turn_guard_recall')
assert.ok(injected)
assert.equal(typeof injected.description, 'string')
assert.equal(typeof injected.categoryName, 'string')
assert.deepEqual(injected.parameters, {
  type: 'object',
  properties: {},
  additionalProperties: false,
})
assert.equal(typeof injected.details, 'string')
assert.equal(typeof injected.notes, 'string')

const existing = { name: 'other_tool', description: 'existing' }
const withExisting = appendRecallTool({ availableTools: [existing] }, true)
assert.deepEqual(withExisting.availableTools[0], existing)
assert.equal(withExisting.availableTools.filter(tool => tool.name === 'turn_guard_recall').length, 1)

assert.equal(appendRecallTool({ availableTools: [] }, false), null)
console.log('v0.9 tool injection tests passed')
