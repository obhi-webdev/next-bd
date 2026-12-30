const metaInitialized = new Set();
const gaInitialized = new Set();
const purchaseEvents = new Set();

const consentKey = 'nextbd-tracking-consent';

function metaId(config) {
  const id = config?.metaPixelId || '';
  return /^\d{5,25}$/.test(id) ? id : '';
}

function gaId(config) {
  const id = config?.googleAnalyticsId || '';
  return /^G-[A-Z0-9]+$/.test(id) ? id : '';
}

export function hasTracking(config) {
  return Boolean(metaId(config) || gaId(config));
}

export function readTrackingConsent() {
  try {
    const value = localStorage.getItem(consentKey);

    return ['granted', 'denied'].includes(value)
      ? value
      : null;
  } catch {
    return null;
  }
}

export function writeTrackingConsent(value) {
  try {
    if (value) {
      localStorage.setItem(consentKey, value);
    } else {
      localStorage.removeItem(consentKey);
    }
  } catch {
    // Consent remains available for the current page session.
  }
}

export function updateTrackingPermission(allowed) {
  if (typeof window.fbq === 'function') {
    window.fbq('consent', allowed ? 'grant' : 'revoke');
  }

  if (typeof window.gtag === 'function') {
    window.gtag('consent', 'update', {
      analytics_storage: allowed ? 'granted' : 'denied',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied'
    });
  }
}

function initializeMeta(id) {
  if (!id) return;

  if (!window.fbq) {

    const fbq = function (...args) {
      if (fbq.callMethod) {
        fbq.callMethod(...args);
      } else {
        fbq.queue.push(args);
      }
    };

    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = '2.0';
    fbq.queue = [];

    window.fbq = fbq;

    if (!window._fbq) window._fbq = fbq;

    const script = document.createElement('script');

    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';

    document.head.appendChild(script);
  }

  if (!metaInitialized.has(id)) {
    window.fbq('consent', 'grant');
    window.fbq('init', id);

    metaInitialized.add(id);
  }
}

function initializeGA(id) {
  if (!id) return;

  if (!window.gtag) {
    window.dataLayer = window.dataLayer || [];

    window.gtag = function () {
      window.dataLayer.push(arguments);
    };

    window.gtag('consent', 'default', {
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied'
    });

    window.gtag('js', new Date());

    const script = document.createElement('script');

    script.async = true;
    script.src =
      'https://www.googletagmanager.com/gtag/js?id=' +
      encodeURIComponent(id);

    document.head.appendChild(script);
  }

  if (!gaInitialized.has(id)) {
    window.gtag('config', id, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false
    });

    gaInitialized.add(id);
  }
}

function sendMeta(config, name, params = {}, eventId) {
  const id = metaId(config);

  if (!id) return false;

  try {
    initializeMeta(id);

    const args = ['trackSingle', id, name, params];

    if (eventId) {
      args.push({ eventID: eventId });
    }

    window.fbq(...args);

    return true;
  } catch {
    return false;
  }
}

function sendGA(config, name, params = {}) {
  const id = gaId(config);

  if (!id) return false;

  try {
    initializeGA(id);

    window.gtag('event', name, {
      ...params,
      send_to: id
    });

    return true;
  } catch {
    return false;
  }
}

function item(product, quantity) {
  return {
    item_id: String(product._id),
    item_name: product.title,
    price: Number(product.salePrice),
    quantity
  };
}

function metaProduct(product, quantity, value) {
  return {
    content_ids: [String(product._id)],
    content_type: 'product',
    contents: [{
      id: String(product._id),
      quantity,
      item_price: Number(product.salePrice)
    }],
    num_items: quantity,
    value,
    currency: 'BDT'
  };
}

export function trackPage(config, pathname) {
  sendMeta(config, 'PageView');

  sendGA(config, 'page_view', {
    page_location: window.location.origin + pathname,
    page_title: document.title
  });
}

export function trackProduct(config, type, product, quantity = 1) {
  const events = {
    view: ['ViewContent', 'view_item'],
    add: ['AddToCart', 'add_to_cart'],
    checkout: ['InitiateCheckout', 'begin_checkout']
  };

  const names = events[type];

  if (!names || !product || quantity < 1) return;

  const value = Number(product.salePrice) * quantity;

  sendMeta(
    config,
    names[0],
    metaProduct(product, quantity, value)
  );

  sendGA(config, names[1], {
    currency: 'BDT',
    value,
    items: [item(product, quantity)]
  });
}

function alreadySent(key) {
  if (purchaseEvents.has(key)) return true;

  try {
    return sessionStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function remember(key) {
  purchaseEvents.add(key);

  try {
    sessionStorage.setItem(key, '1');
  } catch {
    // In-memory duplicate protection remains active.
  }
}

export function trackPurchase(config, order, product, quantity) {
  if (!order?.orderNumber || !product || quantity < 1) return;

  const subtotal = Number(product.salePrice) * quantity;
  const total = Number(order.total);

  if (!Number.isFinite(total) || total < subtotal) return;

  const id = order.orderNumber;

  const metaKey = `nextbd:meta:${metaId(config)}:${id}`;
  const gaKey = `nextbd:ga:${gaId(config)}:${id}`;

  if (metaId(config) && !alreadySent(metaKey)) {

    const sent = sendMeta(
      config,
      'Purchase',
      metaProduct(product, quantity, total),
      id
    );

    if (sent) remember(metaKey);
  }

  if (gaId(config) && !alreadySent(gaKey)) {

    const sent = sendGA(config, 'purchase', {
      transaction_id: id,
      value: subtotal,
      shipping: total - subtotal,
      currency: 'BDT',
      items: [item(product, quantity)]
    });

    if (sent) remember(gaKey);
  }
}
