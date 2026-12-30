import express from 'express';
import mongoose from 'mongoose';

import Settings from '../models/Settings.js';
import Product from '../models/Product.js';
import { requireAdmin } from '../middleware/auth.js';

const router = express.Router();

const allowedFields = [
  'branding',
  'featuredProductId',
  'hero',
  'gallery',
  'features',
  'trust',
  'delivery',
  'payment',
  'checkout',
  'footer',
  'seo',
  'tracking'
];

router.use(requireAdmin);

router.get('/', async (req, res) => {
  const settings =
    await Settings.findOne({ key: 'main' }) ||
    new Settings({ key: 'main' });

  res.json({
    success: true,
    settings
  });
});

router.patch('/', async (req, res) => {
  const body = req.body;

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid settings data'
    });
  }

  if (body.featuredProductId !== undefined &&
      body.featuredProductId !== null) {

    if (!mongoose.isValidObjectId(body.featuredProductId) ||
        !(await Product.exists({ _id: body.featuredProductId }))) {
      return res.status(400).json({
        success: false,
        message: 'Invalid featured product'
      });
    }
  }

  const settings =
    await Settings.findOne({ key: 'main' }) ||
    new Settings({ key: 'main' });

  for (const key of allowedFields) {
    if (Object.hasOwn(body, key)) {
      settings.set(key, body[key]);
    }
  }

  await settings.save();

  res.json({
    success: true,
    settings
  });
});

export default router;
