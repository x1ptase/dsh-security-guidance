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

const ids = (content) => scan({ content }).findings.map((f) => f.rule_id);

test('medium rules: weak hash, insecure randomness, TLS off, wildcard CORS', () => {
  assert.deepEqual(ids('hashlib.md5(data)'), ['crypto.weak-hash']);
  assert.deepEqual(ids('crypto.createHash("sha1")'), ['crypto.weak-hash']);
  assert.deepEqual(ids('const token = Math.random().toString(36);'), ['random.insecure']);
  assert.deepEqual(ids('session_id = random.randint(0, 99999)'), ['random.insecure']);
  assert.deepEqual(ids('requests.get(url, verify=False)'), ['tls.verification-disabled']);
  assert.deepEqual(ids('{ rejectUnauthorized: false }'), ['tls.verification-disabled']);
  assert.deepEqual(ids('res.setHeader("Access-Control-Allow-Origin", "*")'), ['cors.wildcard']);
  assert.deepEqual(ids('cors({ origin: "*" })'), ['cors.wildcard']);
  assert.ok(scan({ content: 'hashlib.md5(x)' }).findings.every((f) => f.severity === 'medium'));
});

test('low rules: cookie flags and security TODOs', () => {
  assert.deepEqual(ids('cookie = { httpOnly: false }'), ['cookie.insecure-flags']);
  assert.deepEqual(ids('SESSION_COOKIE_SECURE = False'), ['cookie.insecure-flags']);
  assert.deepEqual(ids('// TODO: validate user input here'), ['todo.security']);
  assert.ok(scan({ content: '// FIXME: auth check' }).findings.every((f) => f.severity === 'low'));
});

test('info rules: debug mode and sensitive logging', () => {
  assert.deepEqual(ids('app.run(debug=True)'), ['debug.enabled']);
  assert.deepEqual(ids('DEBUG = True'), ['debug.enabled']);
  assert.deepEqual(ids('console.log("login", password);'), ['log.sensitive']);
  assert.deepEqual(ids('logger.info(f"token={token}")'), ['log.sensitive']);
  assert.ok(scan({ content: 'DEBUG = True' }).findings.every((f) => f.severity === 'info'));
});

test('new rules stay quiet on safe code and count per severity', () => {
  for (const safe of ['crypto.createHash("sha256")', 'const id = Math.random();', 'requests.get(url, verify=True)', 'cookie = { httpOnly: true, secure: true }', '// TODO: rename variable', 'DEBUG = False', 'console.log("started");', 'cors({ origin: "https://example.com" })']) {
    assert.deepEqual(ids(safe), [], safe);
  }
  const r = scan({ content: 'hashlib.md5(x)\nverify=False\nDEBUG = True\n// TODO: auth\neval(x)' });
  assert.equal(r.summary.medium, 2);
  assert.equal(r.summary.low, 1);
  assert.equal(r.summary.info, 1);
  assert.equal(r.summary.high, 1);
  assert.equal(r.summary.total, 5);
});
