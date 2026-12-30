import express from 'express';
import Settings from '../models/Settings.js';
import Product from '../models/Product.js';

const router = express.Router();

router.get('/landing', async (req, res) => {
  const settings =
    await Settings.findOne({ key: 'main' }) ||
    new Settings({ key: 'main' });

  let product = null;

  if (settings.featuredProductId) {
    product = await Product.findOne({
      _id: settings.featuredProductId,
      active: true
    }).lean();

  } else {
    product = await Product.findOne({
      active: true
    }).sort({ createdAt: -1 }).lean();
  }

  res.json({
    success: true,
    settings,
    product
  });
});

export default router;
