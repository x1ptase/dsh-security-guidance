import { scan, MAX_CONTENT } from './scanner.js';
import { prioritizeFiles, DEFAULT_TOP_N } from './prioritize.js';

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
  ctx.effect(() => ctx.tools.register({
    name: 'security_prioritize_files',
    description: 'Rank the files of a project directory by security relevance (path names, sensitive API usage, request entrypoints, optional external analyzers) so only the top N need a deep scan. Read-only; heuristic, not a guarantee of safety.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['root'],
      properties: {
        root: { type: 'string', minLength: 1, maxLength: 4096, description: 'Project directory to rank. Files outside it are never read.' },
        top_n: { type: 'integer', minimum: 1, maximum: 500, default: DEFAULT_TOP_N, description: 'Number of files to return.' },
        languages: { type: 'array', maxItems: 32, items: { type: 'string', maxLength: 40 }, description: 'Languages to consider (default: auto-detect from file extensions).' },
        extensions: { type: 'array', maxItems: 64, items: { type: 'string', maxLength: 16 }, description: 'Override the file extensions to consider, e.g. [".py", ".js"].' }
      }
    },
    output: { schema: { type: 'object' }, render: (_, value) => [{ type: 'text', text: JSON.stringify(value) }] },
    async execute(input) { return prioritizeFiles(input); }
  }));
}
