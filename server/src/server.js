import 'dotenv/config';
import { mountProductionStorefront } from './services/productionStorefront.js';
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';

import { connectDB } from './config/database.js';
import authRoutes from './routes/auth.routes.js';
import productRoutes from './routes/product.routes.js';
import settingsRoutes from './routes/settings.routes.js';
import mediaRoutes from './routes/media.routes.js';
import publicRoutes from './routes/public.routes.js';
import Order from './models/Order.js';
import { publicOrderRouter, adminOrderRouter } from './routes/order.routes.js';

const app = express();

const PORT = Number(process.env.PORT || 5001);
const IS_VERCEL =
  process.env.VERCEL === '1' ||
  process.env.NEXT_BD_SERVERLESS === '1';

const IS_PRODUCTION =
  IS_VERCEL ||
  process.env.NODE_ENV === 'production';

const ALLOWED_ORIGINS = new Set(
  [
    process.env.CLIENT_ORIGIN,
    process.env.RENDER_EXTERNAL_URL,
    ...[
      process.env.VERCEL_URL,
      process.env.VERCEL_BRANCH_URL,
      process.env.VERCEL_PROJECT_PRODUCTION_URL
    ].filter(Boolean).map(host => 'https://' + host),
    IS_PRODUCTION ? '' : 'http://localhost:5174'
  ]
    .flatMap(value => (value || '').split(','))
    .map(value => value.trim())
    .filter(Boolean)
    .map(value => new URL(value).origin)
);

app.disable('x-powered-by');

if (process.env.RENDER === 'true' || IS_VERCEL) {
  app.set('trust proxy', 1);
}

app.use(helmet(IS_PRODUCTION ? {

  contentSecurityPolicy: {
    directives: {

      defaultSrc: ["'self'"],

      scriptSrc: [
        "'self'",
        'https://connect.facebook.net',
        'https://www.googletagmanager.com'
      ],

      styleSrc: [
        "'self'",
        "'unsafe-inline'",
        'https://fonts.googleapis.com'
      ],

      fontSrc: [
        "'self'",
        'https://fonts.gstatic.com',
        'data:'
      ],

      imgSrc: [
        "'self'",
        'data:',
        'https:'
      ],

      connectSrc: [
        "'self'",
        'https://*.facebook.com',
        'https://connect.facebook.net',
        'https://*.google-analytics.com',
        'https://*.analytics.google.com',
        'https://www.googletagmanager.com'
      ],

      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      formAction: ["'self'"]
    }
  }

} : {}));

app.use(cors({
  origin(origin, callback) {
    callback(null, !origin || ALLOWED_ORIGINS.has(origin));
  },
  credentials: true
}));

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

app.use((req, res, next) => {
  const unsafeMethod = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
  const origin = req.get('origin');

  if (unsafeMethod && origin && !ALLOWED_ORIGINS.has(origin)) {
    return res.status(403).json({
      success: false,
      message: 'Origin not allowed'
    });
  }

  next();
});

if (IS_VERCEL) {
  app.use(async (req, res, next) => {
    try {
      await ensureReady();
      next();
    } catch {
      res.status(503).json({
        success: false,
        message: 'Service temporarily unavailable'
      });
    }
  });
}

app.get('/api/health', (req, res) => {
  const connected = mongoose.connection.readyState === 1;

  res.status(connected ? 200 : 503).json({
    success: connected,
    service: 'Next BD API',
    status: connected ? 'running' : 'unavailable',
    database: connected ? 'connected' : 'disconnected'
  });
});

app.use('/api/admin/auth', authRoutes);
app.use('/api/admin/products', productRoutes);
app.use('/api/admin/settings', settingsRoutes);
app.use('/api/admin/media', mediaRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/public/orders', publicOrderRouter);
app.use('/api/admin/orders', adminOrderRouter);

if (IS_PRODUCTION) {
  mountProductionStorefront(app);
}

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'API endpoint not found'
  });
});

app.use((err, req, res, next) => {

  if ([
    'ValidationError',
    'CastError',
    'StrictModeError'
  ].includes(err.name)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid data'
    });
  }

  if (err.name === 'VersionError') {
    return res.status(409).json({
      success: false,
      message: 'Record changed. Refresh and try again.'
    });
  }

  if (err.code === 11000) {
    return res.status(409).json({
      success: false,
      message: 'Duplicate record'
    });
  }

  console.error('API error:', err.name);

  res.status(err.status === 400 ? 400 : 500).json({
    success: false,
    message: err.status === 400 ? 'Invalid request' : 'Internal server error'
  });
});


let readyPromise;

function ensureReady() {
  if (!readyPromise) {
    readyPromise = (async () => {
      if (
        !process.env.JWT_SECRET ||
        process.env.JWT_SECRET.length < 32
      ) {
        throw new Error('A secure JWT_SECRET is required');
      }

      await connectDB();
      await Order.init();

    })().catch(error => {
      readyPromise = undefined;
      throw error;
    });
  }

  return readyPromise;
}

async function startServer() {
  await ensureReady();

  app.listen(PORT, '0.0.0.0', () => {
    console.log('Next BD Backend running on port ' + PORT);
  });
}

if (!IS_VERCEL) {
  startServer().catch(() => {
    console.error('Startup failed. Check database configuration.');
    process.exit(1);
  });
}

export default app;
