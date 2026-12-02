import test from 'node:test';
import assert from 'node:assert/strict';
import { scan, MAX_CONTENT } from '../scanner.js';

test('finds representative security patterns', () => {
  const result = scan({ content: `const api_key = "abcdef1234567890";\neval(userInput);\nconst q = "SELECT * FROM users WHERE id=" + id;\nelement.innerHTML = input;\nreadFile(req.query.path);\nrm -rf /tmp/foo\nexecSync(command);` });
  assert.equal(result.summary.total, 6);
  assert.deepEqual(new Set(result.findings.map((f) => f.rule_id)), new Set(['secret.hardcoded', 'code.eval', 'sql.interpolation', 'xss.html-injection', 'path.traversal', 'shell.destructive']));
  assert.equal(result.summary.critical, 1);
  assert.ok(result.findings.every((f) => Number.isInteger(f.location.line) && f.remediation));
  assert.ok(!result.findings[0].snippet.includes('abcdef1234567890'));
});

test('detects common process-launch APIs', () => {
  const result = scan({ content: 'execSync(command);\nspawnSync("sh", ["-c", input]);\nsubprocess.run(command);' });
  assert.equal(result.findings.length, 3);
  assert.equal(result.findings.filter((f) => f.rule_id === 'shell.execution').length, 2);
  assert.equal(result.findings.filter((f) => f.rule_id === 'shell.interpolation').length, 1);
  assert.ok(result.findings.every((f) => f.severity === 'high'));
});

test('scans added diff lines only and preserves source line numbers', () => {
  const result = scan({ mode: 'diff', content: '--- a/file.js\n+++ b/file.js\n const token = "oldsecretvalue";\n+eval(userInput);\n+const safe = true;' });
  assert.equal(result.findings.length, 1);
  assert.equal(result.findings[0].rule_id, 'code.eval');
  assert.equal(result.findings[0].location.line, 4);
  assert.equal(result.scanned.lines, 2);
});

test('clean code has no findings', () => {
  assert.equal(scan({ content: 'const total = 1 + 2;' }).summary.total, 0);
});

test('rejects invalid and oversized input', () => {
  assert.throws(() => scan({ content: '' }), /non-empty/);
  assert.throws(() => scan({ content: 'x', mode: 'unknown' }), /mode/);
  assert.throws(() => scan({ content: 'x'.repeat(MAX_CONTENT + 1) }), /exceeds/);
});
