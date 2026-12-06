import express from 'express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export function createCloudApp(api, access, dist = fileURLToPath(new URL('../../client/dist/', import.meta.url)), auth) {
  if (!existsSync(join(dist, 'index.html')) || !existsSync(join(dist, 'sw.js'))) throw new Error('Production client build missing');
  const app = express();
  app.disable('x-powered-by');
  app.use(access.middleware);
  app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  if (auth) auth.install(app, express.json);
  app.use(api);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
  app.use(express.static(dist, { setHeaders(res) { res.setHeader('Cache-Control', 'private, no-cache'); } }));
  app.get(/.*/, (req, res) => {
    if (req.path === '/ws' || req.path.startsWith('/assets/') || /\.[^/]+$/.test(req.path)) return res.sendStatus(404);
    res.set('Cache-Control', 'no-cache');
    return res.sendFile(join(dist, 'index.html'));
  });
  return app;
}
