# Approved scope

## Confirmed

- Bundle: `@local/dsh-security-guidance`; Host tool identity: `security_guidance_scan`.
- Only caller-provided code or unified diff text is scanned; no file access, network, installation, publication, code execution, or writes.
- MVP pattern rules cover hardcoded secret-like values, dynamic code execution, shell invocation/interpolation, SQL interpolation, HTML injection, path traversal, and destructive shell commands. Shell invocation coverage is intentionally heuristic and not a complete command-injection detector.
- Input is limited to 200,000 characters. Diff mode examines added lines only. Findings include rule id, severity, title, message, input line/column, redacted snippet, and remediation.
- This is not full SAST/AST, dependency/CVE scanning, secret verification, or autofix.

## Acceptance evidence

- `node --test`: 4 tests passed, 0 failed.
- Tests cover representative matches, diff additions, clean input, validation, and redaction.
- Runtime registration has not been verified because no live Host tool inspection or installation was performed. Do not treat the tool adapter as runtime-proven until that check is done.
