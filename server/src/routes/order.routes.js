import express from 'express';
import mongoose from 'mongoose';
import crypto from 'node:crypto';
import { rateLimit } from 'express-rate-limit';

import Product from '../models/Product.js';
import Order from '../models/Order.js';
import Settings from '../models/Settings.js';
import { requireAdmin } from '../middleware/auth.js';

export const publicOrderRouter = express.Router();
export const adminOrderRouter = express.Router();

const districts = (
  "Bagerhat|Bandarban|Barguna|Barishal|Bhola|Bogura|Brahmanbaria|" +
  "Chandpur|Chapainawabganj|Chattogram|Chuadanga|Cox's Bazar|" +
  "Cumilla|Dhaka|Dinajpur|Faridpur|Feni|Gaibandha|Gazipur|" +
  "Gopalganj|Habiganj|Jamalpur|Jashore|Jhalokati|Jhenaidah|" +
  "Joypurhat|Khagrachhari|Khulna|Kishoreganj|Kurigram|Kushtia|" +
  "Lakshmipur|Lalmonirhat|Madaripur|Magura|Manikganj|Meherpur|" +
  "Moulvibazar|Munshiganj|Mymensingh|Naogaon|Narail|Narayanganj|" +
  "Narsingdi|Natore|Netrokona|Nilphamari|Noakhali|Pabna|" +
  "Panchagarh|Patuakhali|Pirojpur|Rajbari|Rajshahi|Rangamati|" +
  "Rangpur|Satkhira|Shariatpur|Sherpur|Sirajganj|Sunamganj|" +
  "Sylhet|Tangail|Thakurgaon"
).split('|');

const statuses = [
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled'
];

class OrderError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function cleanText(value, maximum) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maximum);
}

function validateOrder(body) {
  const customer = body?.customer || {};

  const name = cleanText(customer.name, 100);

  const phone = cleanText(customer.phone, 25)
    .replace(/[\s-]/g, '')
    .replace(/^\+?880/, '0');

  const email = cleanText(customer.email, 254);
  const district = cleanText(customer.district, 50);
  const postCode = cleanText(customer.postCode, 10);
  const address = cleanText(customer.address, 500);

  const quantity = body?.quantity;
  const expectedTotal = body?.expectedTotal;

  if (
    !mongoose.isValidObjectId(body?.productId) ||
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    quantity > 100 ||
    !Number.isSafeInteger(expectedTotal) ||
    expectedTotal < 1
  ) {
    throw new OrderError(400, 'Invalid product or quantity.');
  }

  if (name.length < 2 || !/^01[3-9]\d{8}$/.test(phone)) {
    throw new OrderError(400, 'Enter a valid name and mobile number.');
  }

  if (!districts.includes(district) || address.length < 8) {
    throw new OrderError(400, 'Enter a valid district and delivery address.');
  }

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new OrderError(400, 'Invalid email address.');
  }

  if (postCode && !/^\d{4}$/.test(postCode)) {
    throw new OrderError(400, 'Invalid post code.');
  }

  if (!['cod', 'bkash', 'nagad'].includes(body.paymentMethod)) {
    throw new OrderError(400, 'Invalid payment method.');
  }

  const transactionId = body.paymentMethod === 'cod'
    ? ''
    : cleanText(body.transactionId, 100);

  if (body.paymentMethod !== 'cod' && transactionId.length < 5) {
    throw new OrderError(400, 'Enter a valid transaction reference.');
  }

  if (
    typeof body.requestId !== 'string' ||
    !/^[a-zA-Z0-9_-]{16,80}$/.test(body.requestId)
  ) {
    throw new OrderError(400, 'Invalid order request.');
  }

  return {
    requestId: body.requestId,
    productId: body.productId,
    quantity,
    expectedTotal,
    paymentMethod: body.paymentMethod,
    transactionId,
    customer: {
      name,
      phone,
      email,
      district,
      postCode,
      address
    }
  };
}

function summary(order) {
  return {
    orderNumber: order.orderNumber,
    total: order.total,
    status: order.status,
    paymentStatus: order.paymentStatus
  };
}

function checkExisting(order, hash) {
  if (order.requestHash !== hash) {
    throw new OrderError(409, 'Order request already used.');
  }

  return summary(order);
}

const orderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false
});

publicOrderRouter.get('/districts', (req, res) => {
  res.json({ success: true, districts });
});

publicOrderRouter.post('/', orderLimiter, async (req, res, next) => {
  let session;

  try {
    const input = validateOrder(req.body);

    const hash = crypto.createHash('sha256')
      .update(JSON.stringify(input))
      .digest('hex');

    const existing = await Order.findOne({
      requestId: input.requestId
    }).select('+requestHash');

    if (existing) {
      return res.json({
        success: true,
        order: checkExisting(existing, hash)
      });
    }

    session = await mongoose.startSession();

    let result;
    let created = false;

    try {
      await session.withTransaction(async () => {
        created = false;

        const previous = await Order.findOne({
          requestId: input.requestId
        }).select('+requestHash').session(session);

        if (previous) {
          result = checkExisting(previous, hash);
          return;
        }

        const settings =
          await Settings.findOne({ key: 'main' }).session(session) ||
          new Settings({ key: 'main' });

        const product = await Product.findOne({
          _id: input.productId,
          active: true
        }).session(session);

        if (!product || product.stock < input.quantity) {
          throw new OrderError(409, 'Product unavailable or insufficient stock.');
        }

        const enabled = {
          cod: settings.payment.codEnabled,
          bkash: settings.payment.bkashEnabled &&
            Boolean(settings.payment.bkashNumber),
          nagad: settings.payment.nagadEnabled &&
            Boolean(settings.payment.nagadNumber)
        };

        if (!enabled[input.paymentMethod]) {
          throw new OrderError(400, 'Payment method unavailable.');
        }

        const subtotal = product.salePrice * input.quantity;

        const deliveryCharge = input.customer.district === 'Dhaka'
          ? settings.delivery.insideDhaka
          : settings.delivery.outsideDhaka;

        const total = subtotal + deliveryCharge;

        if (!Number.isSafeInteger(total) ||
            total !== input.expectedTotal) {
          throw new OrderError(
            409,
            'Price or delivery charge changed. Reload checkout and try again.'
          );
        }

        const stockUpdate = await Product.updateOne({
          _id: product._id,
          active: true,
          stock: { $gte: input.quantity }
        }, {
          $inc: { stock: -input.quantity, __v: 1 }
        }, { session });

        if (stockUpdate.modifiedCount !== 1) {
          throw new OrderError(409, 'Insufficient stock.');
        }

        const [order] = await Order.create([{
          orderNumber: 'NBD-' + crypto.randomBytes(8)
            .toString('hex').toUpperCase(),

          requestId: input.requestId,
          requestHash: hash,

          customer: {
            ...input.customer,
            email: settings.checkout.showEmail ? input.customer.email : '',
            postCode: settings.checkout.showPostCode
              ? input.customer.postCode : ''
          },

          product: {
            productId: product._id,
            title: product.title,
            image: product.images?.[0] || '',
            quantity: input.quantity,
            unitPrice: product.salePrice
          },

          subtotal,
          deliveryCharge,
          total,

          paymentMethod: input.paymentMethod,
          transactionId: input.transactionId,

          paymentStatus: input.paymentMethod === 'cod'
            ? 'unpaid'
            : 'awaiting_verification'
        }], { session });

        result = summary(order);
        created = true;
      });

    } catch (error) {

      if (error.code !== 11000) throw error;

      const previous = await Order.findOne({
        requestId: input.requestId
      }).select('+requestHash');

      if (!previous) throw error;

      result = checkExisting(previous, hash);
      created = false;
    }

    return res.status(created ? 201 : 200).json({
      success: true,
      order: result
    });

  } catch (error) {

    if (error instanceof OrderError) {
      return res.status(error.status).json({
        success: false,
        message: error.message
      });
    }

    next(error);

  } finally {
    if (session) await session.endSession();
  }
});

adminOrderRouter.use(requireAdmin);

adminOrderRouter.get('/', async (req, res) => {
  const filter = {};

  if (statuses.includes(req.query.status)) {
    filter.status = req.query.status;
  }

  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = 50;

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),

    Order.countDocuments(filter)
  ]);

  res.json({
    success: true,
    orders,
    total,
    page,
    pages: Math.ceil(total / limit)
  });
});

adminOrderRouter.patch('/:id/status', async (req, res, next) => {
  const target = req.body?.status;

  const transitions = {
    pending: ['confirmed', 'cancelled'],
    confirmed: ['processing', 'cancelled'],
    processing: ['shipped', 'cancelled'],
    shipped: ['delivered'],
    delivered: [],
    cancelled: []
  };

  if (!mongoose.isValidObjectId(req.params.id) ||
      !statuses.includes(target)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid request.'
    });
  }

  const session = await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(async () => {
      const order = await Order.findById(req.params.id).session(session);

      if (!order) {
        throw new OrderError(404, 'Order not found.');
      }

      if (order.status === target) {
        result = order;
        return;
      }

      if (!transitions[order.status].includes(target)) {
        throw new OrderError(409, 'Invalid status transition.');
      }

      if (target === 'cancelled') {

        if (order.paymentStatus === 'verified') {
          throw new OrderError(
            409,
            'Refund the verified payment before cancellation.'
          );
        }
        const restored = await Product.updateOne({
          _id: order.product.productId
        }, {
          $inc: { stock: order.product.quantity, __v: 1 }
        }, { session });

        if (restored.matchedCount !== 1) {
          throw new OrderError(409, 'Unable to restore product stock.');
        }
      }

      order.status = target;

      await order.save({ session });

      result = order;
    });

    res.json({ success: true, order: result });

  } catch (error) {
    if (error instanceof OrderError) {
      return res.status(error.status).json({
        success: false,
        message: error.message
      });
    }

    next(error);

  } finally {
    await session.endSession();
  }
});


adminOrderRouter.patch('/:id/payment', async (req, res) => {

  const target = req.body?.paymentStatus;

  if (
    !mongoose.isValidObjectId(req.params.id) ||
    !['verified', 'refunded'].includes(target)
  ) {
    return res.status(400).json({
      success: false,
      message: 'Invalid payment update.'
    });
  }

  const filter = {
    _id: req.params.id,
    status: { $ne: 'cancelled' }
  };

  if (target === 'verified') {

    filter.$or = [
      {
        paymentMethod: { $in: ['bkash', 'nagad'] },
        paymentStatus: 'awaiting_verification',
        transactionId: { $ne: '' }
      },
      {
        paymentMethod: 'cod',
        paymentStatus: 'unpaid',
        status: 'delivered'
      }
    ];

  } else {

    filter.paymentStatus = 'verified';

  }

  const order = await Order.findOneAndUpdate(
    filter,
    {
      $set: {
        paymentStatus: target
      }
    },
    {
      new: true,
      runValidators: true
    }
  );

  if (!order) {
    return res.status(409).json({
      success: false,
      message: 'Payment state does not allow this change.'
    });
  }

  res.json({
    success: true,
    order
  });

});


adminOrderRouter.get('/summary', async (req, res) => {

  const [summary] = await Order.aggregate([
    {
      $group: {
        _id: null,

        totalOrders: { $sum: 1 },

        pendingOrders: {
          $sum: {
            $cond: [{ $eq: ['$status', 'pending'] }, 1, 0]
          }
        },

        deliveredOrders: {
          $sum: {
            $cond: [{ $eq: ['$status', 'delivered'] }, 1, 0]
          }
        },

        cancelledOrders: {
          $sum: {
            $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0]
          }
        },

        orderValue: {
          $sum: {
            $cond: [
              { $ne: ['$status', 'cancelled'] },
              '$total',
              0
            ]
          }
        },

        verifiedPaymentValue: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ['$paymentStatus', 'verified'] },
                  { $ne: ['$status', 'cancelled'] }
                ]
              },
              '$total',
              0
            ]
          }
        },

        refundedValue: {
          $sum: {
            $cond: [
              { $eq: ['$paymentStatus', 'refunded'] },
              '$total',
              0
            ]
          }
        }
      }
    }
  ]);

  res.json({
    success: true,
    summary: summary || {
      totalOrders: 0,
      pendingOrders: 0,
      deliveredOrders: 0,
      cancelledOrders: 0,
      orderValue: 0,
      verifiedPaymentValue: 0,
      refundedValue: 0
    }
  });
});


adminOrderRouter.get('/export', async (req, res) => {

  const filter = {};

  if (statuses.includes(req.query.status)) {
    filter.status = req.query.status;
  }

  const orders = await Order.find(filter)
    .sort({ createdAt: -1 })
    .limit(10001)
    .lean();

  if (orders.length > 10000) {
    return res.status(413).json({
      success: false,
      message: 'Too many orders. Apply a status filter.'
    });
  }

  function csvCell(value) {
    let text = String(value ?? '');

    if (/^\s*[=+\-@]/.test(text) ||
        /^[\t\r\n]/.test(text)) {
      text = "'" + text;
    }

    return '"' + text.replaceAll('"', '""') + '"';
  }

  const rows = [[
    'Order Number',
    'Date',
    'Customer Name',
    'Phone',
    'District',
    'Address',
    'Product',
    'Quantity',
    'Unit Price',
    'Subtotal',
    'Delivery Charge',
    'Total',
    'Payment Method',
    'Payment Status',
    'Order Status'
  ]];

  for (const order of orders) {
    rows.push([
      order.orderNumber,
      order.createdAt.toISOString(),
      order.customer.name,
      order.customer.phone,
      order.customer.district,
      order.customer.address,
      order.product.title,
      order.product.quantity,
      order.product.unitPrice,
      order.subtotal,
      order.deliveryCharge,
      order.total,
      order.paymentMethod,
      order.paymentStatus,
      order.status
    ]);
  }

  const csv = '\uFEFF' +
    rows.map(row => row.map(csvCell).join(',')).join('\r\n');

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="next-bd-orders.csv"'
  );
  res.setHeader('Cache-Control', 'no-store');

  res.send(csv);
});
