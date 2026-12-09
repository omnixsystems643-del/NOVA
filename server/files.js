'use strict';

const path = require('node:path');
const zlib = require('node:zlib');
const { NovaError } = require('./errors');

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per file
const MAX_FILES_PER_REQUEST = 5;
const MAX_EXTRACTED_CHARS = 32000;

const ALLOWED_TYPES = {
  '.png': { mime: 'image/png', kind: 'image' },
  '.jpg': { mime: 'image/jpeg', kind: 'image' },
  '.jpeg': { mime: 'image/jpeg', kind: 'image' },
  '.webp': { mime: 'image/webp', kind: 'image' },
  '.pdf': { mime: 'application/pdf', kind: 'document' },
  '.txt': { mime: 'text/plain', kind: 'document' },
  '.csv': { mime: 'text/csv', kind: 'document' },
  '.json': { mime: 'application/json', kind: 'document' },
  '.docx': {
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    kind: 'document'
  }
};

function sanitizeFilename(name) {
  const base = path.basename(String(name || 'file')).replace(/[^\w.\- ()\u0600-\u06FF]/g, '_');
  return base.slice(0, 120) || 'attachment';
}

function verifyMagicBytes(ext, buf) {
  if (!Buffer.isBuffer(buf) || buf.length === 0) return false;
  switch (ext) {
    case '.png':
      return buf.length >= 8 &&
        buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47 &&
        buf[4] === 0x0D && buf[5] === 0x0A && buf[6] === 0x1A && buf[7] === 0x0A;
    case '.jpg':
    case '.jpeg':
      return buf.length >= 3 && buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF;
    case '.webp':
      return buf.length >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP';
    case '.pdf':
      return buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
    case '.docx':
      return buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4B && (buf[2] === 0x03 || buf[2] === 0x05);
    case '.txt':
    case '.csv':
    case '.json': {
      // Reject binary NUL bytes
      for (let i = 0; i < Math.min(buf.length, 4096); i++) {
        if (buf[i] === 0) return false;
      }
      if (ext === '.json') {
        try {
          JSON.parse(buf.toString('utf8'));
        } catch (_) {
          return false;
        }
      }
      return true;
    }
    default:
      return false;
  }
}

function extractTextFromPdfBuffer(buf) {
  const raw = buf.toString('latin1');
  const chunks = [];

  // Attempt to inflate FlateDecode streams and extract BT..ET / (...) Tj text operators
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match;
  while ((match = streamRegex.exec(raw)) !== null && chunks.join('').length < MAX_EXTRACTED_CHARS) {
    const streamData = Buffer.from(match[1], 'latin1');
    let textSource = '';
    try {
      textSource = zlib.inflateSync(streamData).toString('utf8');
    } catch (_) {
      textSource = match[1];
    }
    const parenMatches = textSource.match(/\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*T[jJ]/g);
    if (parenMatches) {
      for (const pm of parenMatches) {
        const inner = pm.replace(/\)\s*T[jJ]$/, '').slice(1)
          .replace(/\\n/g, '\n')
          .replace(/\\r/g, '')
          .replace(/\\([()\\])/g, '$1');
        if (inner.trim()) chunks.push(inner);
      }
    }
  }

  // Fallback: scan uncompressed literal text operators
  if (chunks.length === 0) {
    const fallbackMatches = raw.match(/\(([^()\\]{2,200})\)\s*T[jJ]/g);
    if (fallbackMatches) {
      for (const fm of fallbackMatches) {
        chunks.push(fm.replace(/\)\s*T[jJ]$/, '').slice(1));
      }
    }
  }

  const extracted = chunks.join(' ').replace(/\s+/g, ' ').trim();
  if (!extracted) {
    return '[PDF uploaded: no extractable plain text found; it may be a scanned or image-based PDF.]';
  }
  return extracted.slice(0, MAX_EXTRACTED_CHARS);
}

function extractTextFromDocxBuffer(buf) {
  // Parse ZIP local file headers for word/document.xml
  let offset = 0;
  while (offset + 30 <= buf.length) {
    if (buf.readUInt32LE(offset) !== 0x04034B50) break;
    const compression = buf.readUInt16LE(offset + 8);
    const compressedSize = buf.readUInt32LE(offset + 18);
    const fileNameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + fileNameLen + extraLen;
    const fileName = buf.subarray(nameStart, nameStart + fileNameLen).toString('utf8');
    const dataEnd = dataStart + compressedSize;

    if (fileName === 'word/document.xml' && dataEnd <= buf.length) {
      const payload = buf.subarray(dataStart, dataEnd);
      let xml = '';
      if (compression === 0) {
        xml = payload.toString('utf8');
      } else if (compression === 8) {
        xml = zlib.inflateRawSync(payload).toString('utf8');
      }
      const text = xml
        .replace(/<\/w:p>/g, '\n')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/[ \t]+/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
      return (text || '[Empty DOCX document]').slice(0, MAX_EXTRACTED_CHARS);
    }

    if (compressedSize === 0 && compression === 0) break;
    offset = dataEnd;
  }
  return '[DOCX uploaded: could not locate word/document.xml]';
}

function processUploadedFile({ name, base64 }) {
  if (typeof name !== 'string' || typeof base64 !== 'string' || !base64.trim()) {
    throw new NovaError('VALIDATION_ERROR', 'File name and base64 content are required.');
  }

  const safeName = sanitizeFilename(name);
  const ext = path.extname(safeName).toLowerCase();
  const spec = ALLOWED_TYPES[ext];
  if (!spec) {
    throw new NovaError('UNSUPPORTED_FILE_TYPE', `Unsupported file extension "${ext}". Allowed: ${Object.keys(ALLOWED_TYPES).join(', ')}`);
  }

  // Strip optional data URL prefix
  const cleanB64 = base64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  let buf;
  try {
    buf = Buffer.from(cleanB64, 'base64');
  } catch (_) {
    throw new NovaError('VALIDATION_ERROR', 'Invalid base64 file encoding.');
  }

  if (buf.length === 0) {
    throw new NovaError('VALIDATION_ERROR', 'Uploaded file is empty.');
  }
  if (buf.length > MAX_FILE_BYTES) {
    throw new NovaError('UPLOAD_TOO_LARGE', `File "${safeName}" (${buf.length} bytes) exceeds 10 MB limit.`);
  }

  if (!verifyMagicBytes(ext, buf)) {
    throw new NovaError('UNSUPPORTED_FILE_TYPE', `File content of "${safeName}" does not match expected ${ext} signature.`);
  }

  const result = {
    name: safeName,
    mimeType: spec.mime,
    kind: spec.kind,
    size: buf.length
  };

  if (spec.kind === 'image') {
    result.base64 = buf.toString('base64');
  } else {
    let extracted = '';
    if (ext === '.txt' || ext === '.csv' || ext === '.json') {
      extracted = buf.toString('utf8').slice(0, MAX_EXTRACTED_CHARS);
    } else if (ext === '.pdf') {
      extracted = extractTextFromPdfBuffer(buf);
    } else if (ext === '.docx') {
      extracted = extractTextFromDocxBuffer(buf);
    }
    result.extractedText = extracted;
  }

  return result;
}

module.exports = {
  MAX_FILE_BYTES,
  MAX_FILES_PER_REQUEST,
  ALLOWED_TYPES,
  sanitizeFilename,
  verifyMagicBytes,
  processUploadedFile
};
