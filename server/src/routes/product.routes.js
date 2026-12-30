import express from 'express';
import mongoose from 'mongoose';
import Product from '../models/Product.js';
import Settings from '../models/Settings.js';
import { requireAdmin } from '../middleware/auth.js';

const router = express.Router();

router.use(requireAdmin);

const allowedFields = [
  'title',
  'slug',
  'description',
  'regularPrice',
  'salePrice',
  'stock',
  'images',
  'highlights',
  'active'
];

function cleanProduct(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    const error = new Error('Invalid product data');
    error.status = 400;
    throw error;
  }

  const data = {};

  for (const key of allowedFields) {
    if (Object.hasOwn(body, key)) {
      data[key] = body[key];
    }
  }

  return data;
}

router.get('/', async (req, res) => {
  const products = await Product.find()
    .sort({ createdAt: -1 });

  res.json({
    success: true,
    products
  });
});

router.post('/', async (req, res) => {
  const product = await Product.create(
    cleanProduct(req.body)
  );

  res.status(201).json({
    success: true,
    product
  });
});

router.patch('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid product ID'
    });
  }

  const product = await Product.findById(req.params.id);

  if (!product) {
    return res.status(404).json({
      success: false,
      message: 'Product not found'
    });
  }

  const changes = cleanProduct(req.body);

  if (
    Object.hasOwn(changes, 'stock') &&
    (
      !Number.isInteger(req.body.expectedVersion) ||
      req.body.expectedVersion !== product.__v
    )
  ) {
    return res.status(409).json({
      success: false,
      message: 'Product stock has changed. Refresh the dashboard before editing.'
    });
  }

  product.set(changes);
  await product.save();

  res.json({
    success: true,
    product
  });
});

router.delete('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid product ID'
    });
  }

  const product = await Product.findById(req.params.id);

  if (!product) {
    return res.status(404).json({
      success: false,
      message: 'Product not found'
    });
  }

  product.active = false;
  await product.save();

  res.json({
    success: true,
    message: 'Product archived successfully',
    product
  });
});


async function findLandingProduct(settings, session = null) {
  if (settings?.featuredProductId) {
    const featured = await Product.findById(
      settings.featuredProductId
    ).session(session);

    if (featured) return featured;
  }

  const published = await Product.findOne({
    active: true
  }).sort({ createdAt: -1 }).session(session);

  if (published) return published;

  return Product.findOne()
    .sort({ createdAt: -1 })
    .session(session);
}

router.get('/landing', async (req, res) => {
  const settings = await Settings.findOne({
    key: 'main'
  });

  const product = await findLandingProduct(settings);

  res.setHeader('Cache-Control', 'no-store');

  res.json({
    success: true,
    product
  });
});

router.put('/landing', async (req, res, next) => {
  const body = req.body;

  if (!body || typeof body !== 'object') {
    return res.status(400).json({
      success: false,
      message: 'Invalid product data'
    });
  }

  const {
    title,
    description,
    regularPrice,
    salePrice,
    stock,
    images,
    expectedId,
    expectedVersion,
    replaceProduct
  } = body;

  if (
    typeof title !== 'string' ||
    !title.trim() ||
    title.trim().length > 200 ||
    typeof description !== 'string' ||
    description.length > 5000 ||
    ![regularPrice, salePrice, stock].every(Number.isSafeInteger) ||
    regularPrice < 1 ||
    salePrice < 1 ||
    salePrice > regularPrice ||
    stock < 0 ||
    !Array.isArray(images) ||
    images.length < 1 ||
    images.length > 12 ||
    images.some(url =>
      typeof url !== 'string' ||
      !/^https:\/\//i.test(url)
    ) ||
    typeof replaceProduct !== 'boolean'
  ) {
    return res.status(400).json({
      success: false,
      message: 'Please provide valid product information and images.'
    });
  }

  try {
    let result;

    await mongoose.connection.transaction(async session => {

      const settings =
        await Settings.findOne({
          key: 'main'
        }).session(session) ||
        new Settings({ key: 'main' });

      const current = await findLandingProduct(
        settings,
        session
      );

      if (
        String(current?._id || '') !== String(expectedId || '') ||
        (
          current &&
          current.__v !== expectedVersion
        )
      ) {
        const error = new Error(
          'Product or stock has changed. Reload before saving.'
        );

        error.status = 409;
        throw error;
      }

      const product =
        current && !replaceProduct
          ? current
          : new Product({
              slug: 'landing-' +
                new mongoose.Types.ObjectId().toHexString()
            });

      product.set({
        title: title.trim(),
        description: description.trim(),
        regularPrice,
        salePrice,
        stock,
        images,
        active: true
      });

      await product.save({ session });

      await Product.updateMany(
        {
          _id: { $ne: product._id },
          active: true
        },
        {
          $set: { active: false },
          $inc: { __v: 1 }
        },
        { session }
      );

      settings.featuredProductId = product._id;

      // Use the current product content on the landing page.
      settings.hero.headline = '';
      settings.hero.subheading = '';

      // Automatically update product SEO.
      settings.seo.title = title.trim() + ' | Next BD';
      settings.seo.description = description.trim().slice(0, 160);
      settings.seo.ogImage = images[0];

      await settings.save({ session });

      result = {
        success: true,
        product,
        settings
      };
    });

    res.json(result);

  } catch (error) {

    if (error.status === 409 || error.name === 'VersionError') {
      return res.status(409).json({
        success: false,
        message: 'Product or stock has changed. Reload before saving.'
      });
    }

    next(error);
  }
});

export default router;
