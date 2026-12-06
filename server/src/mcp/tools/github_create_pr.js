export const githubCreatePr = {
  name: 'github_create_pr',
  access: 'write',
  requiresApproval: true,
  description: 'Crea un pull request en el repositorio configurado. Nunca escribe directo en main.',
  inputSchema: {
    type: 'object',
    properties: {
      title: { type: 'string' },
      body: { type: 'string' },
      branch: { type: 'string' },
    },
    required: ['title', 'branch'],
    additionalProperties: false,
  },
  async handler() {
    // TODO: implementar en server/src/github/ con token acotado.
    throw new Error('github_create_pr no implementado');
  },
};
