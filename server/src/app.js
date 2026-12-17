const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const { documentsRouter } = require('./documents');
const { HttpError } = require('./validation');

function createApp({ auth, origins = ['http://localhost:5173'], trustProxy = false, logger = console } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', trustProxy);
  app.use(helmet());
  app.use(cors({
    origin(origin, callback) {
      if (!origin || origins.includes(origin)) return callback(null, true);
      callback(new HttpError(403, 'Origin not allowed'));
    },
  }));
  app.get('/health', (_req, res) => res.json({ status: 'ok' }));
  
  // Rate limit for all API routes
  app.use('/api', rateLimit({ windowMs: 60_000, limit: 240, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many requests' } }));
  
  // Auth middleware: verify Supabase JWT token and attach user to req
  app.use('/api', async (req, res, next) => {
    try {
      const authHeader = req.get('authorization') || '';
      const match = /^Bearer ([^\s]+)$/i.exec(authHeader);
      if (!match) throw new HttpError(401, 'Sign in to continue');
      const token = match[1];

      // Verify the token and create a user-scoped database client
      const services = require('./supabase').supabaseServices({
        url: process.env.SUPABASE_URL,
        publicKey: process.env.SUPABASE_ANON_KEY,
      });
      const session = await services.auth(token);
      if (!session) throw new HttpError(401, 'Sign in to continue');
      req.user = { id: session.user.id };
      req.db = session.db;
      next();
    } catch (err) {
      if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
      next(err);
    }
  }, express.json({ limit: '7mb' }), documentsRouter());
  
  app.use((_req, res) => res.status(404).json({ error: 'Route not found' }));
  app.use((error, req, res, _next) => {
    if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
    if (error.type === 'entity.too.large' || error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Content exceeds the allowed size' });
    }
    if (error.type === 'entity.parse.failed' || error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'Malformed request' });
    }
    if (error.status === 415 || error.status === 413) {
      return res.status(error.status).json({ error: 'Unsupported request encoding or size' });
    }
    logger.error(JSON.stringify({
      event: 'request_failed',
      method: req.method,
      status: 500,
      error: { name: error.name, code: error.code, status: error.status },
    }));
    res.status(500).json({ error: 'Unable to complete the request' });
  });
  return app;
}

module.exports = { createApp };