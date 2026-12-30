
process.env.NEXT_BD_SERVERLESS = '1';
process.env.NODE_ENV = 'production';

const { default: app } = await import('../server/src/server.js');

export default function handler(req, res) {
  const url = new URL(req.url || '/', 'http://next-bd.internal');

  const page = url.searchParams.get('__nb_page');

  if (
    url.pathname === '/api/index' &&
    page !== null &&
    page.startsWith('/') &&
    !page.startsWith('//') &&
    page !== '/api' &&
    !page.startsWith('/api/') &&
    !/[?#\\\r\n]/.test(page)
  ) {
    url.searchParams.delete('__nb_page');

    const query = url.searchParams.toString();

    req.url = page + (query ? '?' + query : '');
  }

  return app(req, res);
}
