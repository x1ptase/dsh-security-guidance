import test from 'node:test';
import assert from 'node:assert/strict';
import { apply } from '../index.js';

test('registers one bounded input-only Host tool', async () => {
  const registrations = [];
  const ctx = {
    effect(register) { register(); },
    tools: { register(tool) { registrations.push(tool); } }
  };
  apply(ctx);
  assert.equal(registrations.length, 1);
  const tool = registrations[0];
  assert.equal(tool.name, 'security_guidance_scan');
  assert.deepEqual(tool.parameters.required, ['content']);
  assert.equal(tool.parameters.additionalProperties, false);
  assert.equal(tool.parameters.properties.content.maxLength, 200000);
  assert.equal(tool.parameters.properties.mode.enum.join(','), 'code,diff');
  assert.equal((await tool.execute({ content: 'eval(userInput);' })).summary.high, 1);
});
