import fs from 'node:fs';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.ts';
import { optionalAuthMiddleware } from './middleware/auth.ts';
import { resolveSafeUploadPath } from './middleware/upload.ts';
import adminRoutes from './routes/admin.routes.ts';
import analyticsRoutes from './routes/analytics.routes.ts';
import authRoutes from './routes/auth.routes.ts';
import checkinRoutes from './routes/checkin.routes.ts';
import contributionsRoutes from './routes/contributions.routes.ts';
import designerRoutes from './routes/designer.routes.ts';
import eventSitesRoutes from './routes/eventSites.routes.ts';
import { eventTeamsRouter, teamInvitesRouter } from './routes/eventTeams.routes.ts';
import eventsRoutes from './routes/events.routes.ts';
import { galleryGiftsPublicRouter, galleryGiftsRouter } from './routes/galleryGifts.routes.ts';
import guestsRoutes from './routes/guests.routes.ts';
import invitationsRoutes from './routes/invitations.routes.ts';
import { marketplacePublicRouter, marketplaceRouter } from './routes/marketplace.routes.ts';
import notificationRoutes from './routes/notifications.routes.ts';
import planningRoutes from './routes/planning.routes.ts';
import publicRoutes from './routes/public.routes.ts';
import reportsRoutes from './routes/reports.routes.ts';
import remindersRoutes from './routes/reminders.routes.ts';
import { ticketsPublicRouter, ticketsRouter } from './routes/tickets.routes.ts';
import templatesRoutes from './routes/templates.routes.ts';
import websitesRoutes from './routes/websites.routes.ts';
import workspaceRoutes from './routes/workspace.routes.ts';

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: false,
    }),
  );

  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        if (
          origin.includes('localhost') ||
          origin.includes('127.0.0.1') ||
          origin === env.appUrl ||
          origin.endsWith('.run.app')
        ) {
          return cb(null, true);
        }
        return cb(null, false);
      },
      credentials: true,
    }),
  );

  app.use(cookieParser());
  // Keep the exact bytes for HMAC-verified provider webhooks. Re-serialising a
  // parsed JSON body can change whitespace/key order and break verification.
  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  // Verify Origin on cookie-authenticated mutations when no Bearer header is used
  app.use('/api', (req, res, next) => {
    const mutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
    if (mutating && !req.headers.authorization && req.cookies?.ubutumire_session) {
      const origin = req.headers.origin;
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      if (origin && host) {
        try {
          const originHost = new URL(String(origin)).host;
          if (originHost !== String(host)) {
            res.status(403).json({ error: 'Cross-origin cookie mutation blocked.' });
            return;
          }
        } catch {
          res.status(403).json({ error: 'Invalid origin.' });
          return;
        }
      }
    }
    next();
  });

  app.use(optionalAuthMiddleware);

  // Accounts created with a temporary password must set their own password
  // before they can read or change any workspace data.
  app.use('/api', (req, res, next) => {
    if (!req.authUser?.mustChangePassword) {
      next();
      return;
    }
    const allowed =
      req.path === '/auth/change-password' ||
      req.path === '/auth/me' ||
      req.path === '/auth/logout' ||
      req.path.startsWith('/public/');
    if (allowed) {
      next();
      return;
    }
    res.status(403).json({
      error: 'You must change your temporary password before continuing.',
      code: 'PASSWORD_CHANGE_REQUIRED',
    });
  });

  // Health Check
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'UBUTUMIRE PLUS',
      dbDriver: env.dbDriver,
      timestamp: new Date().toISOString(),
    });
  });

  // Safe uploaded image serving
  app.get('/uploads/:filename', (req, res) => {
    const safePath = resolveSafeUploadPath(req.params.filename);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).json({ error: 'File not found' });
      return;
    }
    res.sendFile(safePath);
  });

  // Mount API routes
  app.use('/api/auth', authRoutes);
  app.use('/api/public', publicRoutes);
  app.use('/api/public', eventSitesRoutes);
  app.use('/api/public', teamInvitesRouter);
  app.use('/api/public', marketplacePublicRouter);
  app.use('/api/public', galleryGiftsPublicRouter);
  app.use('/api/public', ticketsPublicRouter);
  // Payment provider callbacks must be reached before any auth-gated /api
  // router: marketplaceRouter applies requireAuth to every unmatched path.
  app.use('/api/contributions', contributionsRoutes);
  app.use('/api', marketplaceRouter);
  app.use('/api', galleryGiftsRouter);
  app.use('/api', ticketsRouter);
  app.use('/api/events', eventsRoutes);
  app.use('/api/events', websitesRoutes);
  app.use('/api/events', eventTeamsRouter);
  app.use('/api/templates', templatesRoutes);
  app.use('/api/designer', designerRoutes);
  app.use('/api/guests', guestsRoutes);
  app.use('/api/invitations', invitationsRoutes);
  app.use('/api/checkin', checkinRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/reports', reportsRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/reminders', remindersRoutes);
  app.use('/api', planningRoutes);
  app.use('/api', workspaceRoutes);
  app.use('/api/admin', adminRoutes);

  // Error handler
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('API Error:', err?.message || err);
    const status = err?.status || 500;
    res.status(status).json({ error: err?.message || 'Internal server error' });
  });

  return app;
}
