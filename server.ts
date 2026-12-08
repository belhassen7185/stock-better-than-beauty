import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createApiApp } from './src/server/apiApp.ts';

function bindServer(app: express.Express): void {
  const rawPort = (process.env.PORT || '').trim();
  const numericPort = /^\d+$/.test(rawPort) ? Number(rawPort) : null;
  const listenTarget: number | string =
    numericPort && numericPort > 0 ? numericPort : rawPort || 3000;

  app.listen(listenTarget as number, () => {
    console.log(`Better Than Beauty Stock Server listening on ${listenTarget}`);
  });
}

function startServer(): void {
  const app = createApiApp();
  const distDir = path.resolve(process.cwd(), 'dist');
  const hasBuiltDist = fs.existsSync(path.join(distDir, 'index.html'));
  const isDevMode =
    process.env.NODE_ENV === 'development' ||
    process.env.npm_lifecycle_event === 'dev';
  const isProd = !isDevMode && (process.env.NODE_ENV === 'production' || hasBuiltDist);

  if (!isProd) {
    import('vite')
      .then(({ createServer: createViteServer }) =>
        createViteServer({
          server: { middlewareMode: true },
          appType: 'spa',
        })
      )
      .then((vite) => {
        app.use(vite.middlewares);
        bindServer(app);
      })
      .catch((err) => {
        console.error('Failed to start dev server:', err);
        process.exit(1);
      });
    return;
  }

  let buildPromise: Promise<void> | null = null;
  if (!hasBuiltDist) {
    buildPromise = import('vite')
      .then(({ build }) => build())
      .then(() => undefined);
  }

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Route API introuvable.' });
  });

  if (buildPromise) {
    app.use((_req, _res, next) => {
      if (buildPromise) {
        buildPromise.then(() => next()).catch(next);
      } else {
        next();
      }
    });
  }

  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });

  // Call app.listen synchronously during module load for LiteSpeed lsnode compatibility.
  bindServer(app);
}

startServer();
