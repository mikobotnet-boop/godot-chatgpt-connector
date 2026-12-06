import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT ?? 8787),
  relayToken: process.env.RELAY_TOKEN ?? '',
  oauth: {
    issuer: process.env.OAUTH_ISSUER ?? '',
    clientId: process.env.OAUTH_CLIENT_ID ?? '',
    clientSecret: process.env.OAUTH_CLIENT_SECRET ?? '',
  },
  github: {
    token: process.env.GITHUB_TOKEN ?? '',
    repo: process.env.GITHUB_REPO ?? '',
  },
  permissionsPath: process.env.PERMISSIONS_PATH ?? '../config/permissions.json',
};

export function assertConfig() {
  if (!config.relayToken || config.relayToken.startsWith('cambia-esto')) {
    throw new Error('RELAY_TOKEN no configurado. Revisa server/.env.');
  }
}
