import 'dotenv/config';

const base = 'http://localhost:5001';
let cookie;
let file;

try {
  const login = await fetch(base + '/api/admin/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'nextbd@gmail.com',
      password: process.env.ADMIN_PASSWORD
    })
  });

  cookie = login.headers.get('set-cookie')?.split(';')[0];

  if (!login.ok || !cookie) {
    throw new Error('Admin authentication failed');
  }

  console.log('PASS: Admin Authentication');

  const status = await fetch(base + '/api/admin/media/status', {
    headers: { Cookie: cookie }
  });

  const config = await status.json();

  if (!config.configured) {
    throw new Error('ImageKit configuration missing');
  }

  console.log('PASS: ImageKit Configuration');

  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGMQ9bYEAAESAJr1nMcXAAAAAElFTkSuQmCC',
    'base64'
  );

  const form = new FormData();

  form.append('file', new Blob([png], {
    type: 'image/png'
  }), 'next-bd-test.png');

  form.append('category', 'products');

  const upload = await fetch(base + '/api/admin/media/upload', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: form
  });

  const result = await upload.json();

  if (!upload.ok) {
    throw new Error(result.message || 'Upload failed');
  }

  file = result.file;

  console.log('PASS: Actual ImageKit Upload');

  const image = await fetch(file.url, {
    signal: AbortSignal.timeout(15000)
  });

  if (!image.ok) throw new Error('CDN access failed');

  await image.arrayBuffer();

  console.log('PASS: ImageKit CDN Access');
  console.log('=== ALL 4 MEDIA CHECKS PASSED ===');

} catch (error) {

  console.error('FAIL:', error.message);
  process.exitCode = 1;

} finally {

  if (file?.id && process.env.IMAGEKIT_PRIVATE_KEY) {
    try {
      const auth = Buffer.from(
        process.env.IMAGEKIT_PRIVATE_KEY + ':'
      ).toString('base64');

      const response = await fetch(
        `https://api.imagekit.io/v1/files/${encodeURIComponent(file.id)}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Basic ${auth}`
          },
          signal: AbortSignal.timeout(15000)
        }
      );

      console.log(response.ok
        ? 'Temporary test image removed'
        : 'Cleanup unavailable: ' + file.name);

    } catch {
      console.log('Cleanup unavailable: ' + file.name);
    }
  }

  if (cookie) {
    await fetch(base + '/api/admin/auth/logout', {
      method: 'POST',
      headers: { Cookie: cookie }
    }).catch(() => {});
  }
}
