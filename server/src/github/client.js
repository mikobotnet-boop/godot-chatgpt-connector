/** TODO: cliente de GitHub con token de grano fino. Solo crea ramas y PRs. */
export function createGithubClient({ token, repo }) {
  return { token: Boolean(token), repo };
}
