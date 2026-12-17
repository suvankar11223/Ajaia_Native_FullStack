const { Router } = require('express');
const multer = require('multer');
const { rateLimit } = require('express-rate-limit');
const { HttpError, uuid, body, title, email } = require('./validation');
const { cleanHtml, content: contentFn, importFile: importFileFn, maxUploadBytes } = require('./content');

// Field selections for API responses
const fields = 'id,owner_id,title,content,created_at,updated_at,version';
const summary = 'id,owner_id,title,created_at,updated_at,version';

// Generic result handler: checks for unique-violation (409) and passes through other DB errors
function result({ data, error }) {
  if (error) {
    if (error.code === '23505') throw new HttpError(409, 'Document is already shared with this user');
    if (error.code === 'P0002') throw new HttpError(400, error.message || 'Database error');
    throw error;
  }
  return data;
}

// Document not found → 404
function found(document) {
  if (!document) throw new HttpError(404, 'Document not found');
  return document;
}

// Safe document output: always sanitize content before sending to client
function safeDocument(document) {
  if (!document) throw new HttpError(500, 'Document data incomplete');
  return { ...document, content: cleanHtml(document.content) };
}

// Multer config: only .txt and .md, max 128KB
const upload = multer({
  limits: { fileSize: maxUploadBytes, files: 1, fields: 0, parts: 2 },
  fileFilter(_req, file, callback) {
    if (!/\.(txt|md)$/i.test(file.originalname)) {
      return callback(new HttpError(400, 'Only .txt and .md files are supported'));
    }
    callback(null, true);
  },
});

// Rate limiter for per-user document operations
function userLimit(limit) {
  return rateLimit({
    windowMs: 60_000, limit, keyGenerator: (req) => req.user.id,
    standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Too many requests. Try again in a minute' },
  });
}

// ============================================================================
// createDocument: Insert a new document with owner_id set from auth session
// ============================================================================
async function createDocument(req, values) {
  return result(await req.db.from('documents').insert({ ...values, owner_id: req.user.id })
    .select(fields).single());
}

// ============================================================================
// documentsRouter: Express router for all document API endpoints
// ============================================================================
function documentsRouter() {
  const router = Router();

  // Param middleware: coerce string to UUID, validate format
  router.param('id', (req, _res, next, id) => {
    req.documentId = uuid(id);
    next();
  });

  // ==========================================================
  // GET /api/documents - List documents: owned and shared
  // ==========================================================
  router.get('/documents', async (req, res) => {
    const documents = result(await req.db.from('documents').select(summary).order('updated_at', { ascending: false }));
    const owned = [];
    const shared = [];
    for (const doc of documents) {
      if (doc.owner_id === req.user.id) owned.push(doc);
      else shared.push(doc);
    }
    res.json({ owned, shared });
  });

  // ==========================================================
  // POST /api/documents - Create a new document
  // ==========================================================
  router.post('/documents', async (req, res) => {
    const values = body(req.body ?? {}, ['title', 'content']);
    const docTitle = title(values.title === undefined ? 'Untitled Document' : values.title);
    const docContent = contentFn(values.content === undefined ? '' : values.content);
    const doc = await createDocument(req, { title: docTitle, content: docContent });
    res.status(201).json(doc);
  });

  // ==========================================================
  // POST /api/documents/import - Import .txt or .md file
  // Rate-limited to 12 requests/min per user
  // ==========================================================
  router.post('/import', userLimit(12), (req, res, next) => {
    if (!req.is('multipart/form-data')) throw new HttpError(415, 'Expected a multipart file upload');
    upload.single('file')(req, res, (error) => {
      if (error && !(error instanceof HttpError) && !error.code) {
        return next(new HttpError(400, 'Malformed file upload'));
      }
      next(error);
    });
  }, async (req, res) => {
    try {
      const importData = importFileFn(req.file);
      const doc = await createDocument(req, importData);
      res.status(201).json(doc);
    } catch (err) {
      if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
      return res.status(500).json({ error: 'Unexpected import error' });
    }
  });

  // ==========================================================
  // GET /api/documents/:id - Retrieve a single document
  // Returns sanitized HTML content
  // ==========================================================
  router.get('/documents/:id', async (req, res) => {
    const doc = found(result(await req.db.from('documents').select(fields)
      .eq('id', req.documentId).maybeSingle()));
    res.json(safeDocument(doc));
  });

  // ==========================================================
  // PATCH /api/documents/:id - Update document with optimistic concurrency
  // Requires: valid version, and either title or content change
   // Only owner can rename; collaborators can only update content
  // ==========================================================
  router.patch('/documents/:id', async (req, res) => {
    const values = body(req.body, ['title', 'content', 'version']);
    if (!Number.isSafeInteger(values.version) || values.version < 1 ||
        (values.title === undefined && values.content === undefined)) {
      throw new HttpError(400, 'Send a valid version and a title or content change');
    }

    const patch = {
      p_id: req.documentId, p_version: values.version,
      p_title: values.title === undefined ? null : title(values.title),
      p_content: values.content === undefined ? null : contentFn(values.content),
    };

    const response = await req.db.rpc('save_document', patch).single();
    if (response.error?.code === 'PT409') throw new HttpError(409, 'Document changed since it was opened');
    if (response.error?.code === 'PT403') throw new HttpError(403, 'Only the owner can rename the document');
    if (response.error?.code === 'PT404') throw new HttpError(404, 'Document not found');
    res.json(safeDocument(result(response)));
  });

  // ==========================================================
  // DELETE /api/documents/:id - Delete a document (owner-only)
  // Verifies document was actually deleted; returns 404 if not found
  // ==========================================================
  router.delete('/documents/:id', async (req, res) => {
    const deletion = found(result(await req.db.from('documents').delete().eq('id', req.documentId)
      .eq('owner_id', req.user.id).select('id').maybeSingle()));
    // If no row was deleted, the document either doesn't exist or isn't owned by user
    if (deletion.id) {
      res.json({ success: true });
    } else {
      // Also try to delete shares associated
      await req.db.from('document_shares').delete().eq('document_id', req.documentId);
      res.status(404).json({ error: 'Document not found or not owned' });
    }
  });

  // ==========================================================
  // GET /api/documents/:id/share - List shares for a document
  // Owner-only access (enforced by database policy)
  // ==========================================================
  router.get('/documents/:id/share', async (req, res) => {
    const shares = result(await req.db.rpc('list_document_shares', { p_id: req.documentId }));
    res.json(shares);
  });

  // ==========================================================
  // POST /api/documents/:id/share - Share document with another user via email
  // Rate-limited, validates recipient, prevents self-share and duplicates
  // ==========================================================
  router.post('/documents/:id/share', userLimit(15), async (req, res) => {
    const address = email(body(req.body, ['email']).email);
    const status = result(await req.db.rpc('share_document', { p_id: req.documentId, p_email: address }));
    const issues = {
      missing_document: [404, 'Document not found'],
      missing_recipient: [404, 'No registered user with that email'],
      invalid_email: [400, 'Enter a valid email address'],
      self_share: [400, 'You already own this document'],
      duplicate: [409, 'Document is already shared with this user'],
      limited: [429, 'Too many sharing attempts. Try again in a minute'],
    };
    if (status === 'shared') return res.json({ success: true });
    if (issues[status]) throw new HttpError(...issues[status]);
    throw new Error('Unexpected share result');
  });

  // ==========================================================
  // DELETE /api/documents/:id/share/:shareId - Revoke sharing access
  // Owner-only, verifies the share exists before deleting
  // ==========================================================
  router.delete('/documents/:id/share/:shareId', userLimit(30), async (req, res) => {
    const shareId = uuid(req.params.shareId);
    const share = result(await req.db.from('document_shares').delete().eq('document_id', req.documentId)
      .eq('id', shareId).select('id').maybeSingle());
    if (!share) throw new HttpError(404, 'Share not found');
    res.json({ success: true });
  });

  return router;
}

module.exports = { documentsRouter };