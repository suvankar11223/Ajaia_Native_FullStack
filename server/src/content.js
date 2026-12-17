const MarkdownIt = require('markdown-it');
const sanitize = require('sanitize-html');
const { HttpError, title } = require('./validation');
const path = require('node:path');

const maxContentBytes = 1024 * 1024;              // 1MB max document content
const maxUploadBytes = 128 * 1024;                // 128KB max upload file
const markdown = new MarkdownIt({ html: false }); // XSS-safe: no raw HTML in markdown

/**
 * Sanitize HTML content to prevent XSS.
 * Only allow a whitelist of tags and attributes.
 * Used both on import and before DB storage.
 */
function cleanHtml(html) {
  return sanitize(html, {
    allowedTags: ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'del', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'ul', 'ol', 'li', 'blockquote', 'a', 'code', 'pre', 'hr'],
    allowedAttributes: { a: ['href'] },
    allowedClasses: { code: ['language-*'] },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowProtocolRelative: false,
    nestingLimit: 40,
  });
}

/**
 * Validate and process content string.
 * - Must be a string (no null/undefined binary blobs)
 * - Must not contain null bytes
 * - Must be within size limit (after cleaning)
 * - Returns cleaned, safe HTML
 */
function content(value) {
  if (typeof value !== 'string' || value.includes('\0')) {
    throw new HttpError(400, 'Content must be HTML text');
  }
  if (Buffer.byteLength(value) > maxContentBytes) {
    throw new HttpError(413, 'Document is too large');
  }
  const cleaned = cleanHtml(value);
  if (Buffer.byteLength(cleaned) > maxContentBytes) {
    throw new HttpError(413, 'Document is too large after sanitization');
  }
  return cleaned;
}

/**
 * Import a file (TXT or MD) and convert to the canonical HTML format.
 * - Validates file extension and encoding
 * - Escapes HTML-sensitive characters in plain text
 * - Markdown → HTML via markdown-it (html: false for XSS safety)
 * - Returns { title, content } ready for DB insert
 */
function importFile(file) {
  if (!file) throw new HttpError(400, 'Choose a TXT or Markdown file');

  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(file.buffer).replace(/\r\n?/g, '\n');
  } catch {
    throw new HttpError(400, 'The file must use UTF-8 encoding');
  }

  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)) {
    throw new HttpError(400, 'The file contains unsupported control characters');
  }

  const extension = path.extname(file.originalname);
  const html = extension.toLowerCase() === '.md'
    ? markdown.render(text)  // Markdown → safe HTML (no raw HTML)
    : text.replaceAll('&', '&amp;')
          .replaceAll('<', '&lt;')
          .replaceAll('>', '&gt;')
          .split(/\n{2,}/).map((paragraph) => '<p>' + paragraph.replaceAll('\n', '<br>') + '</p>').join('');

  return {
    title: title(path.basename(file.originalname, extension).trim().slice(0, 150) || 'Imported Document'),
    content: content(html),  // Final sanitization pass
  };
}

module.exports = { cleanHtml, content, importFile, maxUploadBytes };