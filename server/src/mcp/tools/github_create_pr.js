import { ToolError } from '../../security/errors.js';

export const githubCreatePr = {
  name: 'github_create_pr',
  access: 'write',
  description: 'Crea un pull request en el repositorio configurado. Nunca escribe directo en main.',
  inputSchema: {
    type: 'object',
    properties: {
      title: { type: 'string', maxLength: 200 },
      body: { type: 'string', maxLength: 10000 },
      branch: { type: 'string', maxLength: 100 },
    },
    required: ['title', 'branch'],
    additionalProperties: false,
  },
  validate(args) {
    const { title, body = '', branch } = args;
    if (typeof title !== 'string' || title.length < 1 || title.length > 200) {
      throw new ToolError('título inválido', 400);
    }
    if (typeof body !== 'string' || body.length > 10000) throw new ToolError('cuerpo inválido', 400);
    if (
      typeof branch !== 'string' ||
      !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$/.test(branch) ||
      branch.includes('..') ||
      branch === 'main'
    ) {
      throw new ToolError('rama inválida (no se permite main)', 400);
    }
    return { title, body, branch };
  },
};
