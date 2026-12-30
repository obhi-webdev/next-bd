import express from 'express';
import mongoose from 'mongoose';
import Product from '../models/Product.js';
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

export default router;
