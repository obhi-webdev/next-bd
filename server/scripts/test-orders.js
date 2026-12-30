import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import net from 'node:net';

import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const testDB =
  'next-bd-integration-' + crypto.randomBytes(8).toString('hex');

let child;
let ownedDatabase = false;
let passed = 0;

function check(condition, label) {
  if (!condition) {
    throw new Error('CHECK_FAILED: ' + label);
  }

  passed++;
  console.log('PASS:', label);
}

async function freePort() {
  const server = net.createServer();

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  const port = server.address().port;

  await new Promise(resolve => server.close(resolve));

  return port;
}

async function stopServer() {
  if (!child?.pid ||
      child.exitCode !== null ||
      child.signalCode !== null) return;

  await new Promise(resolve => {
    child.once('exit', resolve);
    child.kill('SIGTERM');

    setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGKILL');
      }
      resolve();
    }, 2000).unref();
  });
}

try {
  if (!process.env.MONGODB_URI) {
    throw new Error('Missing database configuration');
  }

  console.log('=== ISOLATED ORDER INTEGRATION TEST ===');
  console.log('Test database:', testDB);

  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: testDB,
    autoCreate: false,
    autoIndex: false,
    serverSelectionTimeoutMS: 10000
  });

  if (mongoose.connection.name !== testDB) {
    throw new Error('Incorrect database connection');
  }

  const collections = await mongoose.connection.db
    .listCollections({}, { nameOnly: true })
    .toArray();

  if (collections.length !== 0) {
    throw new Error('Test database is not empty');
  }

  ownedDatabase = true;

  const { default: Product } =
    await import('../src/models/Product.js');

  const { default: Order } =
    await import('../src/models/Order.js');

  const { default: Settings } =
    await import('../src/models/Settings.js');

  const { default: Admin } =
    await import('../src/models/Admin.js');

  const product = await Product.create({
    title: 'Integration Test Product',
    slug: 'integration-test-product',
    regularPrice: 750,
    salePrice: 600,
    stock: 5,
    active: true
  });

  await Settings.create({
    key: 'main',
    featuredProductId: product._id,
    delivery: {
      insideDhaka: 80,
      outsideDhaka: 130
    },
    payment: {
      codEnabled: true,
      bkashEnabled: false,
      nagadEnabled: false
    }
  });

  const password = crypto.randomBytes(24).toString('hex');
  const email = 'test-admin@example.invalid';

  await Admin.create({
    name: 'Integration Test Admin',
    email,
    passwordHash: await bcrypt.hash(password, 12),
    role: 'superadmin'
  });

  const port = await freePort();

  child = spawn(process.execPath, ['src/server.js'], {
    env: {
      ...process.env,
      NODE_ENV: 'development',
      PORT: String(port),
      MONGODB_DB: testDB
    },
    stdio: 'ignore'
  });

  child.on('error', () => {});

  const base = `http://127.0.0.1:${port}`;

  let ready = false;

  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      const response = await fetch(base + '/api/health', {
        signal: AbortSignal.timeout(1000)
      });

      if (response.ok) {
        ready = true;
        break;
      }
    } catch {
      // Wait for the isolated server.
    }

    await delay(500);
  }

  check(ready, 'Isolated API started');

  async function request(path, {
    method = 'GET',
    body,
    cookie
  } = {}) {
    const response = await fetch(base + path, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });

    return {
      status: response.status,
      data: await response.json(),
      cookie: response.headers.get('set-cookie')?.split(';')[0]
    };
  }

  async function stock() {
    return (await Product.findById(product._id)).stock;
  }

  function newOrder(overrides = {}) {
    return {
      requestId: crypto.randomUUID(),
      productId: product.id,
      quantity: 2,
      expectedTotal: 1280,
      paymentMethod: 'cod',
      customer: {
        name: 'Integration Test',
        phone: '01700000000',
        district: 'Dhaka',
        address: 'Test address only'
      },
      ...overrides
    };
  }

  const unauth = await request('/api/admin/orders');

  check(unauth.status === 401, 'Admin orders authentication required');

  const tampered = await request('/api/public/orders', {
    method: 'POST',
    body: newOrder({ expectedTotal: 1 })
  });

  check(tampered.status === 409, 'Price tampering blocked');
  check(await stock() === 5, 'Invalid price does not reduce stock');

  const oversized = await request('/api/public/orders', {
    method: 'POST',
    body: newOrder({
      quantity: 6,
      expectedTotal: 3680
    })
  });

  check(oversized.status === 409, 'Insufficient stock blocked');
  check(await stock() === 5, 'Insufficient stock leaves inventory unchanged');

  const disabledPayment = await request('/api/public/orders', {
    method: 'POST',
    body: newOrder({
      paymentMethod: 'bkash',
      transactionId: 'TEST12345'
    })
  });

  check(disabledPayment.status === 400, 'Disabled payment method blocked');

  const input = newOrder();

  const first = await request('/api/public/orders', {
    method: 'POST',
    body: input
  });

  check(first.status === 201, 'Valid customer order created');
  check(first.data.order.total === 1280, 'Server order amount correct');
  check(await stock() === 3, 'Stock deducted correctly');

  const duplicate = await request('/api/public/orders', {
    method: 'POST',
    body: input
  });

  check(
    duplicate.status === 200 &&
    duplicate.data.order.orderNumber === first.data.order.orderNumber,
    'Duplicate order returns original order'
  );

  check(await stock() === 3, 'Duplicate order does not deduct stock again');

  check(
    await Order.countDocuments() === 1,
    'Only one order stored'
  );

  const alteredRequest = await request('/api/public/orders', {
    method: 'POST',
    body: {
      ...input,
      customer: {
        ...input.customer,
        name: 'Different Customer'
      }
    }
  });

  check(alteredRequest.status === 409, 'Reused request with altered data blocked');

  const login = await request('/api/admin/auth/login', {
    method: 'POST',
    body: { email, password }
  });

  check(
    login.status === 200 && Boolean(login.cookie),
    'Secure admin login successful'
  );

  const orders = await request('/api/admin/orders', {
    cookie: login.cookie
  });

  check(
    orders.status === 200 && orders.data.orders.length === 1,
    'Admin order list available'
  );

  const staleUpdate = await request(
    `/api/admin/products/${product.id}`, {
      method: 'PATCH',
      cookie: login.cookie,
      body: {
        stock: 99,
        expectedVersion: product.__v
      }
    }
  );

  check(staleUpdate.status === 409, 'Stale admin stock update blocked');
  check(await stock() === 3, 'Stale update leaves correct stock');

  const orderId = orders.data.orders[0]._id;

  const cancelled = await request(
    `/api/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      cookie: login.cookie,
      body: { status: 'cancelled' }
    }
  );

  check(cancelled.status === 200, 'Admin order cancellation successful');
  check(await stock() === 5, 'Cancelled order restores stock');

  await request(`/api/admin/orders/${orderId}/status`, {
    method: 'PATCH',
    cookie: login.cookie,
    body: { status: 'cancelled' }
  });

  check(await stock() === 5, 'Repeated cancellation does not duplicate stock');

  const simultaneous = await Promise.all([
    request('/api/public/orders', {
      method: 'POST',
      body: newOrder({
        quantity: 4,
        expectedTotal: 2480
      })
    }),

    request('/api/public/orders', {
      method: 'POST',
      body: newOrder({
        quantity: 4,
        expectedTotal: 2480
      })
    })
  ]);

  const accepted = simultaneous.filter(item => item.status === 201);
  const rejected = simultaneous.filter(item => item.status === 409);

  check(
    accepted.length === 1 && rejected.length === 1,
    'Concurrent overselling prevented'
  );

  check(await stock() === 1, 'Concurrent orders preserve correct stock');


  // Manual payment integration checks

  await Settings.updateOne(
    { key: 'main' },
    {
      $set: {
        'payment.bkashEnabled': true,
        'payment.bkashNumber': '01700000000'
      }
    }
  );

  const manual = await request('/api/public/orders', {
    method: 'POST',
    body: newOrder({
      quantity: 1,
      expectedTotal: 680,
      paymentMethod: 'bkash',
      transactionId: 'TEST-MANUAL-001',
      customer: {
        ...input.customer,
        name: '=TEST CUSTOMER'
      }
    })
  });

  check(manual.status === 201, 'Manual payment order created');

  check(
    manual.data.order.paymentStatus === 'awaiting_verification',
    'Manual payment is not automatically verified'
  );

  const manualList = await request('/api/admin/orders', {
    cookie: login.cookie
  });

  const manualOrder = manualList.data.orders.find(
    item => item.orderNumber === manual.data.order.orderNumber
  );

  check(Boolean(manualOrder), 'Manual order visible in dashboard');

  const verified = await request(
    '/api/admin/orders/' + manualOrder._id + '/payment',
    {
      method: 'PATCH',
      cookie: login.cookie,
      body: { paymentStatus: 'verified' }
    }
  );


  console.log('=== PAYMENT VERIFICATION DIAGNOSTIC ===');

  console.log(JSON.stringify({
    httpStatus: verified.status,
    success: verified.data?.success,
    message: verified.data?.message,
    returnedPaymentStatus: verified.data?.order?.paymentStatus,
    originalPaymentMethod: manualOrder.paymentMethod,
    originalPaymentStatus: manualOrder.paymentStatus,
    originalOrderStatus: manualOrder.status,
    transactionReferencePresent: Boolean(manualOrder.transactionId)
  }, null, 2));

  check(
    verified.status === 200 &&
    verified.data.order.paymentStatus === 'verified',
    'Admin manual payment verification successful'
  );

  const paidSummary = await request('/api/admin/orders/summary', {
    cookie: login.cookie
  });

  check(
    paidSummary.status === 200 &&
    paidSummary.data.summary.verifiedPaymentValue === 680,
    'Verified payment summary is accurate'
  );

  const paidCancel = await request(
    '/api/admin/orders/' + manualOrder._id + '/status',
    {
      method: 'PATCH',
      cookie: login.cookie,
      body: { status: 'cancelled' }
    }
  );

  check(
    paidCancel.status === 409,
    'Verified order cannot be cancelled before refund record'
  );

  const refunded = await request(
    '/api/admin/orders/' + manualOrder._id + '/payment',
    {
      method: 'PATCH',
      cookie: login.cookie,
      body: { paymentStatus: 'refunded' }
    }
  );

  check(
    refunded.status === 200 &&
    refunded.data.order.paymentStatus === 'refunded',
    'Manual refund record successful'
  );

  const refundedCancel = await request(
    '/api/admin/orders/' + manualOrder._id + '/status',
    {
      method: 'PATCH',
      cookie: login.cookie,
      body: { status: 'cancelled' }
    }
  );

  check(
    refundedCancel.status === 200,
    'Refunded order cancellation successful'
  );

  check(
    await stock() === 1,
    'Refunded cancellation restores correct stock'
  );

  const finalSummary = await request('/api/admin/orders/summary', {
    cookie: login.cookie
  });

  check(
    finalSummary.data.summary.totalOrders === 3 &&
    finalSummary.data.summary.cancelledOrders === 2 &&
    finalSummary.data.summary.pendingOrders === 1 &&
    finalSummary.data.summary.orderValue === 2480 &&
    finalSummary.data.summary.refundedValue === 680,
    'Order performance summary accurate'
  );

  const csvResponse = await fetch(
    base + '/api/admin/orders/export?status=cancelled',
    {
      headers: { Cookie: login.cookie }
    }
  );

  const csv = await csvResponse.text();

  check(
    csvResponse.status === 200 &&
    csvResponse.headers.get('content-type').includes('text/csv'),
    'Authenticated CSV export successful'
  );

  check(
    csv.includes(manualOrder.orderNumber),
    'Filtered CSV contains correct order'
  );

  check(
    csv.includes("'=TEST CUSTOMER"),
    'CSV formula injection protection successful'
  );

  const codList = await request('/api/admin/orders', {
    cookie: login.cookie
  });

  const codOrder = codList.data.orders.find(
    item => item.status === 'pending' &&
      item.paymentMethod === 'cod'
  );

  check(Boolean(codOrder), 'Pending COD order available');

  const prematureVerification = await request(
    '/api/admin/orders/' + codOrder._id + '/payment',
    {
      method: 'PATCH',
      cookie: login.cookie,
      body: { paymentStatus: 'verified' }
    }
  );

  check(
    prematureVerification.status === 409,
    'Undelivered COD payment verification blocked'
  );

  for (const status of [
    'confirmed',
    'processing',
    'shipped',
    'delivered'
  ]) {

    const result = await request(
      '/api/admin/orders/' + codOrder._id + '/status',
      {
        method: 'PATCH',
        cookie: login.cookie,
        body: { status }
      }
    );

    check(
      result.status === 200,
      'Order transition to ' + status
    );
  }

  const codVerified = await request(
    '/api/admin/orders/' + codOrder._id + '/payment',
    {
      method: 'PATCH',
      cookie: login.cookie,
      body: { paymentStatus: 'verified' }
    }
  );

  check(
    codVerified.status === 200,
    'Delivered COD payment verification successful'
  );


  // SINGLE_LANDING_PAGE_TESTS

  const landingUnauthorized = await request(
    '/api/admin/products/landing'
  );

  check(
    landingUnauthorized.status === 401,
    'Landing editor requires authentication'
  );

  const currentLanding = await request(
    '/api/admin/products/landing',
    { cookie: login.cookie }
  );

  check(
    currentLanding.status === 200,
    'Current landing product loaded'
  );

  const previousLanding = currentLanding.data.product;

  const landingPayload = {
    title: 'Next BD Test Product',
    description: 'Single landing page integration test',
    regularPrice: 1500,
    salePrice: 1200,
    stock: 25,
    images: ['https://example.com/test-product.jpg'],
    expectedId: previousLanding?._id || null,
    expectedVersion: previousLanding?.__v ?? null,
    replaceProduct: false
  };

  const publishedLanding = await request(
    '/api/admin/products/landing',
    {
      method: 'PUT',
      cookie: login.cookie,
      body: landingPayload
    }
  );

  check(
    publishedLanding.status === 200,
    'Single product published successfully'
  );

  const firstLanding = publishedLanding.data.product;

  check(
    firstLanding.active === true,
    'Landing product automatically activated'
  );

  const publicLanding = await request('/api/public/landing');

  check(
    publicLanding.data.product?._id === firstLanding._id,
    'Published product appears on public landing page'
  );

  check(
    publicLanding.data.settings?.seo?.title ===
      'Next BD Test Product | Next BD',
    'Dynamic product SEO updated'
  );

  const staleLanding = await request(
    '/api/admin/products/landing',
    {
      method: 'PUT',
      cookie: login.cookie,
      body: {
        ...landingPayload,
        expectedId: firstLanding._id,
        expectedVersion: firstLanding.__v - 1
      }
    }
  );

  check(
    staleLanding.status === 409,
    'Stale landing product update blocked'
  );

  const invalidLanding = await request(
    '/api/admin/products/landing',
    {
      method: 'PUT',
      cookie: login.cookie,
      body: {
        ...landingPayload,
        expectedId: firstLanding._id,
        expectedVersion: firstLanding.__v,
        salePrice: 5000
      }
    }
  );

  check(
    invalidLanding.status === 400,
    'Invalid landing price rejected'
  );

  const replacementLanding = await request(
    '/api/admin/products/landing',
    {
      method: 'PUT',
      cookie: login.cookie,
      body: {
        ...landingPayload,
        title: 'Replacement Test Product',
        stock: 8,
        expectedId: firstLanding._id,
        expectedVersion: firstLanding.__v,
        replaceProduct: true
      }
    }
  );

  check(
    replacementLanding.status === 200 &&
    replacementLanding.data.product?._id !== firstLanding._id,
    'Replacement product receives separate identity'
  );

  const productRecords = await request(
    '/api/admin/products',
    { cookie: login.cookie }
  );

  check(
    productRecords.data.products.filter(p => p.active).length === 1,
    'Only one landing product remains active'
  );

  check(
    productRecords.data.products.some(p =>
      p._id === firstLanding._id &&
      !p.active &&
      p.stock === 25
    ),
    'Previous product archived without deleting inventory'
  );

  const finalLanding = await request('/api/public/landing');

  check(
    finalLanding.data.product?._id ===
      replacementLanding.data.product._id,
    'Replacement product displayed on landing page'
  );

  console.log(`=== ALL ${passed} CHECKS PASSED ===`);

} catch (error) {

  console.error(
    error.message?.startsWith('CHECK_FAILED:')
      ? error.message
      : 'Integration test failed: ' + error.name
  );

  process.exitCode = 1;

} finally {

  await stopServer();

  if (
    ownedDatabase &&
    mongoose.connection.readyState === 1 &&
    mongoose.connection.name === testDB &&
    testDB.startsWith('next-bd-integration-')
  ) {
    try {
      await mongoose.connection.dropDatabase();

      console.log('Temporary test database cleaned up.');
    } catch {
      console.error('Test database cleanup failed:', testDB);
      process.exitCode = 1;
    }
  }

  await mongoose.disconnect();

  console.log('Production Next BD database was not modified.');
}
