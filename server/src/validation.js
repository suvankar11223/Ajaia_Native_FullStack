const sanitize = require('sanitize-html');
const MarkdownIt = require('markdown-it');
const path = require('node:path');

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const uuidPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

// 1. UUID validation
function uuid(value) {
  if (!uuidPattern.test(value)) throw new HttpError(400, 'Invalid ID format');
  return value;
}

// 2. Body validation
function body(value, allowed) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some((key) => !allowed.includes(key))) {
    throw new HttpError(400, 'Invalid request fields');
  }
  return value;
}

// 3. Title validation
function title(value) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 150 ||
      /[\u0000-\u001f\u007f]/.test(value)) {
    throw new HttpError(400, 'Title must contain 1 to 150 characters, no control characters');
  }
  return value.trim();
}

// 4. Email validation
function email(value) {
  if (typeof value !== 'string' || value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) {
    throw new HttpError(400, 'Enter a valid email address');
  }
  return value.trim().toLowerCase();
}

// 5. Content sanitization - only allow a whitelist of tags and attributes
const maxContentBytes = 1024 * 1024;              // 1MB max document content
const maxUploadBytes = 128 * 1024;                // 128KB max upload file
const markdown = new MarkdownIt({ html: false }); // XSS-safe: no raw HTML in markdown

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

// 6. Content validation and processing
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

// 7. File import (TXT or MD → HTML)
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

module.exports = { 
  HttpError, uuid, body, title, email,
  cleanHtml, content, importFile, maxUploadBytes
};