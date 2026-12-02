import { scan, MAX_CONTENT } from './scanner.js';

export const inject = ['tools'];

export function apply(ctx) {
  ctx.effect(() => ctx.tools.register({
    name: 'security_guidance_scan',
    description: 'Scan caller-provided code or unified diff text for common security patterns. This is pattern-based guidance, not a guarantee of safety.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['content'],
      properties: {
        content: { type: 'string', minLength: 1, maxLength: MAX_CONTENT, description: 'Code or unified diff text to scan; contents are analyzed as data only.' },
        filename: { type: 'string', maxLength: 256, description: 'Optional display-only filename; never opened.' },
        language: { type: 'string', maxLength: 40, description: 'Optional language label.' },
        mode: { type: 'string', enum: ['code', 'diff'], description: 'Use diff to scan added lines only. Defaults to code.' }
      }
    },
    output: { schema: { type: 'object' }, render: (_, value) => [{ type: 'text', text: JSON.stringify(value) }] },
    async execute(input) { return scan(input); }
  }));
}
