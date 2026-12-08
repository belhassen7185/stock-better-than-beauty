import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createApiApp } from './src/server/apiApp.ts';

async function startServer(): Promise<void> {
  const app = createApiApp();
  const distDir = path.resolve(process.cwd(), 'dist');
  const hasBuiltDist = fs.existsSync(path.join(distDir, 'index.html'));
  const isDevMode =
    process.env.NODE_ENV === 'development' ||
    process.env.npm_lifecycle_event === 'dev';
  const isProd = !isDevMode && (process.env.NODE_ENV === 'production' || hasBuiltDist);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    if (!hasBuiltDist) {
      const { build } = await import('vite');
      await build();
    }
    app.use('/api', (_req, res) => {
      res.status(404).json({ error: 'Route API introuvable.' });
    });
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const rawPort = (process.env.PORT || '').trim();
  const numericPort = /^\d+$/.test(rawPort) ? Number(rawPort) : null;

  if (!rawPort || (numericPort !== null && numericPort > 0)) {
    const port = numericPort && numericPort > 0 ? numericPort : 3000;
    app.listen(port, '0.0.0.0', () => {
      console.log(`Better Than Beauty Stock Server running on http://localhost:${port}`);
    });
  } else {
    app.listen(rawPort, () => {
      console.log(`Better Than Beauty Stock Server listening on ${rawPort}`);
    });
  }
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
