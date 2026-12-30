import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import Settings from '../models/Settings.js';

const clientDist = fileURLToPath(
  new URL('../../../client/dist/', import.meta.url)
);

function escapeHtml(value) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    character => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[character]
  );
}

function renderHTML(template, settings, privatePage) {
  const title = privatePage
    ? 'Next BD'
    : settings?.seo?.title ||
      settings?.branding?.name ||
      'Next BD';

  const description = settings?.seo?.description || '';
  const image = settings?.seo?.ogImage || '';
  const favicon = settings?.branding?.faviconUrl || '';

  const tags = [
    `<title>${escapeHtml(title)}</title>`
  ];

  if (privatePage) {

    tags.push(
      '<meta name="robots" content="noindex,nofollow">'
    );

  } else {

    tags.push(
      `<meta property="og:title" content="${escapeHtml(title)}">`,
      '<meta property="og:type" content="website">'
    );

    if (description) {
      tags.push(
        `<meta name="description" content="${escapeHtml(description)}">`,
        `<meta property="og:description" content="${escapeHtml(description)}">`
      );
    }

    if (image) {
      tags.push(
        `<meta property="og:image" content="${escapeHtml(image)}">`
      );
    }
  }

  if (favicon) {
    tags.push(
      `<link rel="icon" href="${escapeHtml(favicon)}">`
    );
  }

  return template
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<link\b[^>]*\brel=["']icon["'][^>]*\/?>/gi, '')
    .replace(/<meta\b[^>]*(?:name|property)=["'](?:description|og:[^"']+|robots)["'][^>]*>/gi, '')
    .replace('</head>', tags.join('\n') + '\n</head>');
}

export function mountProductionStorefront(app) {
  const indexFile = path.join(clientDist, 'index.html');

  if (!fs.existsSync(indexFile)) {
    throw new Error('Production frontend build not found');
  }

  const template = fs.readFileSync(indexFile, 'utf8');

  app.use(express.static(clientDist, {
    index: false,
    maxAge: '1h',
    setHeaders(res, filePath) {
      if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        res.setHeader(
          'Cache-Control',
          'public, max-age=31536000, immutable'
        );
      }
    }
  }));

  app.get(/.*/, async (req, res, next) => {

    if (
      req.path === '/api' ||
      req.path.startsWith('/api/') ||
      req.path.startsWith('/assets/')
    ) {
      return next();
    }

    const privatePage =
      /^\/admin(?:\/|$)/.test(req.path) ||
      req.path === '/checkout';

    const settings = await Settings
      .findOne({ key: 'main' })
      .lean();

    res.setHeader(
      'Cache-Control',
      privatePage ? 'no-store' : 'no-cache'
    );

    res.type('html').send(
      renderHTML(template, settings, privatePage)
    );
  });

  console.log('Production storefront enabled');
}
