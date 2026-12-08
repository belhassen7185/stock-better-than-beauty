import crypto from 'crypto';
import express from 'express';
import {
  StoreError,
  adjustStockInDb,
  createProductInDb,
  deleteProductInDb,
  getStorageMode,
  readInventoryFromDb,
  resetCatalogInDb,
  restockBatchInDb,
  updateProductInDb,
} from './sqliteStore.ts';

const ADMIN_PASSWORD = (process.env.BTB_ADMIN_PASSWORD || '').trim() || 'Better2027';
const APP_ACCESS_LOGIN = (process.env.BTB_ACCESS_LOGIN || '').trim() || 'BETTER';
const SESSION_SECRET =
  (process.env.SESSION_SECRET || '').trim() ||
  crypto
    .createHash('sha256')
    .update(`${ADMIN_PASSWORD}|${APP_ACCESS_LOGIN}|btb-session`)
    .digest('hex');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

interface SessionClaims {
  userName: string;
  exp: number;
}

interface AuthenticatedRequest extends express.Request {
  userName?: string;
}

function constantTimeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signSessionToken(userName: string): string {
  const payload: SessionClaims = {
    userName,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

function verifySessionToken(token: string): SessionClaims | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  if (!constantTimeMatch(signature, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf-8')
    ) as Partial<SessionClaims>;
    if (
      typeof parsed.userName !== 'string' ||
      !parsed.userName.trim() ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Date.now()
    ) {
      return null;
    }
    return { userName: parsed.userName.trim(), exp: parsed.exp };
  } catch {
    return null;
  }
}

function requireAuth(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction
): void {
  const header = req.header('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) {
    res.status(401).json({ error: 'Authentification requise.' });
    return;
  }
  const claims = verifySessionToken(match[1].trim());
  if (!claims) {
    res.status(401).json({ error: 'Session expirée. Veuillez vous reconnecter.' });
    return;
  }
  req.userName = claims.userName;
  next();
}

function isAdminAuthorized(req: express.Request): boolean {
  const provided = req.header('x-admin-password') || '';
  return constantTimeMatch(provided, ADMIN_PASSWORD);
}

function sendRouteError(res: express.Response, err: unknown, fallback: string): void {
  if (err instanceof StoreError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  const message = err instanceof Error ? err.message : fallback;
  res.status(500).json({ error: message });
}

export function createApiApp(): express.Express {
  const app = express();
  app.set('etag', false);
  app.use(express.json({ limit: '5mb' }));
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, storage: getStorageMode(), node: process.version });
  });

  app.post('/api/auth/login', (req, res) => {
    const body = req.body as { login?: unknown; userName?: unknown };
    const rawName = typeof body.userName === 'string' ? body.userName.trim() : '';
    const rawLogin = typeof body.login === 'string' ? body.login.trim() : '';

    if (!rawName) {
      res.status(400).json({ error: 'Veuillez saisir votre nom.' });
      return;
    }
    if (rawName.length > 60) {
      res.status(400).json({ error: 'Le nom ne doit pas dépasser 60 caractères.' });
      return;
    }
    if (!rawLogin) {
      res.status(400).json({ error: 'Veuillez saisir le login d’accès.' });
      return;
    }
    if (!constantTimeMatch(rawLogin.toUpperCase(), APP_ACCESS_LOGIN.toUpperCase())) {
      res.status(401).json({ error: 'Login d’accès incorrect.' });
      return;
    }

    const token = signSessionToken(rawName);
    res.json({ token, userName: rawName });
  });

  app.get('/api/inventory', requireAuth, (_req, res) => {
    try {
      const data = readInventoryFromDb();
      res.json(data);
    } catch (err) {
      sendRouteError(res, err, 'Impossible de lire la base de données.');
    }
  });

  app.post('/api/admin/verify', requireAuth, (req, res) => {
    const body = req.body as { password?: unknown };
    const provided = typeof body.password === 'string' ? body.password : '';
    if (!constantTimeMatch(provided, ADMIN_PASSWORD)) {
      res.status(401).json({ error: 'Mot de passe administrateur incorrect.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/products', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const result = createProductInDb(body, req.userName || 'Utilisateur');
      res.status(201).json(result);
    } catch (err) {
      sendRouteError(res, err, 'Erreur lors de la création du produit.');
    }
  });

  app.patch('/api/products/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!isAdminAuthorized(req)) {
      res.status(403).json({
        error: 'Mot de passe administrateur requis pour modifier un produit.',
      });
      return;
    }

    try {
      const id = String(req.params.id || '');
      const body = req.body as Record<string, unknown>;
      const result = updateProductInDb(id, body, req.userName || 'Admin');
      res.json(result);
    } catch (err) {
      sendRouteError(res, err, 'Erreur lors de la modification du produit.');
    }
  });

  app.post('/api/products/:id/adjust', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const id = String(req.params.id || '');
      const body = req.body as Record<string, unknown>;
      const result = adjustStockInDb(id, body, req.userName || 'Utilisateur');
      res.json(result);
    } catch (err) {
      sendRouteError(res, err, 'Erreur lors de la mise à jour du stock.');
    }
  });

  app.post('/api/restock-batch', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as { productIds?: unknown; reason?: unknown };
      const ids = Array.isArray(body.productIds)
        ? body.productIds.filter((v): v is string => typeof v === 'string')
        : [];
      const reason =
        typeof body.reason === 'string' && body.reason.trim()
          ? body.reason.trim()
          : 'Réapprovisionnement au stock cible';
      const result = restockBatchInDb(ids, reason, req.userName || 'Utilisateur');
      res.json(result);
    } catch (err) {
      sendRouteError(res, err, 'Erreur lors du réapprovisionnement groupé.');
    }
  });

  app.delete('/api/products/:id', requireAuth, (req, res) => {
    if (!isAdminAuthorized(req)) {
      res.status(403).json({
        error: 'Mot de passe administrateur requis pour supprimer un produit.',
      });
      return;
    }

    try {
      const id = String(req.params.id || '');
      const result = deleteProductInDb(id);
      res.json(result);
    } catch (err) {
      sendRouteError(res, err, 'Erreur lors de la suppression du produit.');
    }
  });

  app.post('/api/reset-catalog', requireAuth, (req, res) => {
    if (!isAdminAuthorized(req)) {
      res.status(403).json({
        error: 'Mot de passe administrateur requis pour réinitialiser le catalogue.',
      });
      return;
    }

    try {
      const fresh = resetCatalogInDb();
      res.json(fresh);
    } catch (err) {
      sendRouteError(res, err, 'Impossible de réinitialiser le catalogue.');
    }
  });

  return app;
}
