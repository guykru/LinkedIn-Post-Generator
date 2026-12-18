import Anthropic from '@anthropic-ai/sdk';
import { createApp } from './server.js';

const apiKey = (process.env.ANTHROPIC_API_KEY || '').trim();
const server = createApp({
  client: apiKey ? new Anthropic({ apiKey }) : null,
  hosts: (process.env.HOSTS || '').split(',').map((h) => h.trim()).filter(Boolean),
  maxProStunde: Number(process.env.MAX_PRO_STUNDE) || 60,
});
server.listen(8080, () => console.log(`Server läuft, KI ${apiKey ? 'bereit' : 'ohne Schlüssel'}`));
process.on('SIGTERM', () => { server.close(); server.closeAllConnections(); });
