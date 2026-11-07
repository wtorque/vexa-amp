'use strict';
require('dotenv').config();
const Fastify = require('fastify');
const cors = require('@fastify/cors');
const multipart = require('@fastify/multipart');

const searchRoutes = require('./routes/search');
const streamRoutes = require('./routes/stream');
const presetsRoutes = require('./routes/presets');
const healthRoutes = require('./routes/health');
const { updatePresence, clearPresence, shutdownPresence } = require('./lib/discordPresence');

const app = Fastify({ logger: { level: process.env.LOG_LEVEL || 'info' } });

app.register(cors, {
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
});
app.register(multipart, { limits: { fileSize: 500 * 1024 * 1024 } });

app.register(searchRoutes, { prefix: '/api' });
app.register(streamRoutes, { prefix: '/api' });
app.register(presetsRoutes, { prefix: '/api' });
app.register(healthRoutes, { prefix: '' });

app.post('/api/discord/presence', async (req, reply) => {
  const payload = req.body || {};
  if (!payload.title && !payload.artist) {
    reply.send({ ok: true, enabled: false });
    return;
  }

  const result = await updatePresence(payload);
  reply.send({ ok: true, ...result });
});

app.delete('/api/discord/presence', async (_req, reply) => {
  const result = await clearPresence();
  reply.send({ ok: true, ...result });
});

const PORT = Number(process.env.PORT) || 3001;
app.listen({ port: PORT, host: '0.0.0.0' }, (err) => {
  if (err) { app.log.error(err); process.exit(1); }
  console.log('[Vexa API] listening on http://0.0.0.0:' + PORT);
});

// Kill any in-flight ffmpeg processes and close the server cleanly on
// shutdown, so a container restart/redeploy doesn't leave orphaned encodes
// running or the port held open.
async function shutdown(signal) {
  app.log.info(`[Vexa API] received ${signal}, shutting down`);
  streamRoutes.killActiveStreams();
  await shutdownPresence();
  app.close(() => process.exit(0));
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

module.exports = app;
