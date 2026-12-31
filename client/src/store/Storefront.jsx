import { useEffect, useRef, useState } from 'react';
import {
  Routes, Route, Link, Navigate, useNavigate, useLocation
} from 'react-router-dom';

import {
  ShoppingBag,
  Plus,
  Minus,
  X,
  Check,
  Package,
  Truck,
  Shield,
  Heart,
  CreditCard,
  ZoomIn,
  ArrowRight
} from 'lucide-react';

import api, { errorMessage } from '../lib/api.js';
import './storefront.css';
import Checkout from './Checkout.jsx';

import {
  hasTracking,
  readTrackingConsent,
  writeTrackingConsent,
  updateTrackingPermission,
  trackPage,
  trackProduct,
  trackPurchase
} from '../lib/tracking.js';

const money = value => `৳${Number(value || 0).toLocaleString('en-BD')}`;

const icons = {
  check: Check,
  truck: Truck,
  shield: Shield,
  heart: Heart,
  package: Package,
  'credit-card': CreditCard
};

function readCart() {
  try {
    return JSON.parse(localStorage.getItem('nextbd-cart')) || {};
  } catch {
    return {};
  }
}


function Brand() {
  return (
    <Link to="/" className="nb-brand" aria-label="Next BD">
      <img src="/branding/logo.svg" alt="Next BD" />
    </Link>
  );
}

function Header({ settings, cartQty, onCart }) {
  return (
    <header className="nb-header">
      <div className="nb-container nb-header-inner">
        <Brand branding={settings.branding} />

        <nav className="nb-navigation">
          <a href="/#product">প্রোডাক্ট</a>

          {settings.gallery?.enabled && (
            <a href="/#gallery">গ্যালারি</a>
          )}

          {settings.features?.enabled && (
            <a href="/#features">বৈশিষ্ট্য</a>
          )}
        </nav>

        <button className="nb-cart-button" onClick={onCart}>
          <ShoppingBag size={20} />
          <span>Cart</span>
          <b>{cartQty}</b>
        </button>
      </div>
    </header>
  );
}



function formatDescription(description) {
  const blocks = description.trim().split(/\n\s*\n/);

  function validLabel(value) {
    return value.length > 0 &&
      value.length <= 60 &&
      /^[\p{L}\p{N}]/u.test(value) &&
      !/[,;.!?]/.test(value);
  }

  function inlineRow(line) {
    const match = line.match(
      /^(.{1,60}?)(?:\s+[-–—]\s+|:\s+)(.+)$/
    );

    if (!match || !validLabel(match[1].trim())) {
      return null;
    }

    return {
      label: match[1].trim(),
      value: match[2].trim()
    };
  }

  return blocks.map(block => {
    const lines = block
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(Boolean);

    const inline = lines.map(inlineRow);

    if (lines.length >= 2 && inline.every(Boolean)) {
      return { type: 'overview', rows: inline };
    }

    const afterHeading = lines.slice(1).map(inlineRow);

    if (
      lines.length >= 3 &&
      validLabel(lines[0]) &&
      afterHeading.every(Boolean)
    ) {
      return {
        type: 'overview',
        heading: lines[0],
        rows: afterHeading
      };
    }

    if (lines.length >= 6 && lines.length % 2 === 0) {
      const rows = [];

      for (let i = 0; i < lines.length; i += 2) {
        if (!validLabel(lines[i])) {
          return { type: 'text', text: block };
        }

        rows.push({
          label: lines[i],
          value: lines[i + 1]
        });
      }

      return { type: 'specifications', rows };
    }

    return { type: 'text', text: block };
  });
}

function ProductDetails({ product }) {
  const [expanded, setExpanded] = useState(false);

  const description = product.description?.trim();

  if (!description) return null;

  const blocks = formatDescription(description);

  const canExpand = blocks.some(block =>
    block.rows
      ? block.rows.length > 8
      : block.text.length > 900
  );

  return (
    <section id="details"
      className="nb-section nb-details-section">

      <div className="nb-container">
        <div className="nb-detail-panel">

          <div className="nb-detail-heading">
            <h2>প্রোডাক্টের বিস্তারিত তথ্য</h2>
          </div>

          <div className="nb-detail-copy">

            {blocks.map((block, index) => (
              <div className="nb-description-block" key={index}>

                {block.rows ? (
                  <>
                    <h3>
                      {block.heading ||
                        (block.type === 'overview'
                          ? 'Quick Overview'
                          : 'Specifications')}
                    </h3>

                    <dl className={
                      block.type === 'overview'
                        ? 'nb-spec-grid'
                        : 'nb-spec-table'
                    }>

                      {(expanded
                        ? block.rows
                        : block.rows.slice(0, 8)
                      ).map((row, i) => (
                        <div className="nb-spec-row" key={i}>
                          <dt>{row.label}</dt>
                          <dd>{row.value}</dd>
                        </div>
                      ))}

                    </dl>
                  </>
                ) : (
                  <p className="nb-description-paragraph">
                    {expanded || block.text.length <= 900
                      ? block.text
                      : block.text.slice(0, 900) + '…'}
                  </p>
                )}

              </div>
            ))}

            {canExpand && (
              <button
                type="button"
                className="nb-expand-details"
                aria-expanded={expanded}
                onClick={() => setExpanded(value => !value)}>
                {expanded
                  ? 'সংক্ষিপ্ত বিবরণ দেখুন ↑'
                  : 'সম্পূর্ণ বিবরণ দেখুন ↓'}
              </button>
            )}

          </div>

        </div>
      </div>
    </section>
  );
}

function ProductHero({ product, settings, onAdd, onOrder }) {
  const [quantity, setQuantity] = useState(1);

  const available = product.stock > 0;
  const qty = Math.min(quantity, Math.max(product.stock, 1));
  const discount = product.regularPrice - product.salePrice;

  return (
    <section className="nb-hero" id="product">
      <div className="nb-container nb-hero-grid">

        <div className="nb-hero-image">
          {product.images?.[0] ? (
            <img src={product.images[0]} alt={product.title} />
          ) : (
            <div className="nb-image-placeholder">
              <Package size={64} />
            </div>
          )}
        </div>

        <div className="nb-product-content">

          {settings.hero?.eyebrow && (
            <span className="nb-eyebrow">
              {settings.hero.eyebrow}
            </span>
          )}

          <h1>{settings.hero?.headline || product.title}</h1>



          <div className="nb-price-row">
            <strong>{money(product.salePrice)}</strong>

            {discount > 0 && (
              <>
                <del>{money(product.regularPrice)}</del>

                <span className="nb-discount">
                  SAVE {money(discount)}
                </span>
              </>
            )}
          </div>

          <div className={`nb-stock ${available ? 'available' : 'unavailable'}`}>
            <span />
            {available
              ? `স্টকে আছে — ${product.stock}টি`
              : 'স্টক শেষ'}
          </div>

          {!!product.highlights?.length && (
            <div className="nb-highlights">
              {product.highlights.map((item, index) => (
                <div key={index}>
                  <Check size={17} />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          )}


          {product.description?.trim() && (
            <div className="nb-hero-summary">
              <p>
                {product.description
                  .trim()
                  .replace(/\s+/g, ' ')
                  .slice(0, 180)}
                {product.description.trim().length > 180 ? '…' : ''}
              </p>
              <a href="#details">বিস্তারিত দেখুন ↓</a>
            </div>
          )}

          <div className="nb-purchase-row">

            <div className="nb-quantity">
              <button aria-label="Decrease quantity"
                disabled={qty <= 1}
                onClick={() => setQuantity(qty - 1)}>
                <Minus size={17} />
              </button>

              <span>{qty}</span>

              <button aria-label="Increase quantity"
                disabled={!available || qty >= product.stock}
                onClick={() => setQuantity(qty + 1)}>
                <Plus size={17} />
              </button>
            </div>

            <button className="nb-button nb-outline"
              disabled={!available}
              onClick={() => onAdd(qty)}>
              <ShoppingBag size={18} />
              {settings.hero?.cartButtonText || 'Add to Cart'}
            </button>
          </div>

          <button className="nb-button nb-primary"
            disabled={!available}
            onClick={() => onOrder(qty)}>
            {settings.hero?.orderButtonText || 'এখনই অর্ডার করুন'}
            <ArrowRight size={20} />
          </button>

          {settings.payment?.codEnabled && (
            <div className="nb-payment-note">
              <Shield size={16} />
              Cash on Delivery Available
            </div>
          )}

        </div>
      </div>

      <div className="nb-mobile-order-bar">
        <div>
          <small>মোট মূল্য</small>
          <strong>
            ৳{Number(product.salePrice * qty).toLocaleString('en-US')}
          </strong>
        </div>

        <button
          className="nb-button nb-primary"
          disabled={!available}
          onClick={() => onOrder(qty)}>
          {available ? 'এখনই অর্ডার করুন' : 'স্টক শেষ'}
        </button>
      </div>
    </section>
  );
}

function Gallery({ product, settings }) {
  const [selected, setSelected] = useState(0);
  const [zoom, setZoom] = useState(false);

  const images = product.images || [];
  const index = Math.min(selected, Math.max(images.length - 1, 0));

  useEffect(() => {
    if (!zoom) return;

    function handleKey(event) {
      if (event.key === 'Escape') setZoom(false);
    }

    window.addEventListener('keydown', handleKey);

    return () => window.removeEventListener('keydown', handleKey);
  }, [zoom]);

  if (!settings?.enabled || !images.length) return null;

  return (
    <section id="gallery" className="nb-section">
      <div className="nb-container">

        <div className="nb-section-heading centered">
          <h2>{settings.heading}</h2>

          {settings.description && <p>{settings.description}</p>}
        </div>

        <div className="nb-gallery-layout">

          <div className="nb-thumbnails">
            {images.map((url, i) => (
              <button key={i}
                className={i === index ? 'active' : ''}
                aria-label={`View product image ${i + 1}`}
                onClick={() => setSelected(i)}>
                <img src={url} alt="" loading="lazy" />
              </button>
            ))}
          </div>

          <div className="nb-gallery-main">
            <img src={images[index]}
              alt={product.title}
              loading="lazy" />

            <button className="nb-zoom-button"
              aria-label="Zoom product image"
              onClick={() => setZoom(true)}>
              <ZoomIn size={21} />
            </button>
          </div>

        </div>
      </div>

      {zoom && (
        <div className="nb-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Product image">

          <button className="nb-lightbox-backdrop"
            aria-label="Close preview"
            onClick={() => setZoom(false)} />

          <img src={images[index]} alt={product.title} />

          <button className="nb-lightbox-close"
            aria-label="Close preview"
            onClick={() => setZoom(false)}>
            <X size={24} />
          </button>
        </div>
      )}
    </section>
  );
}

function Features({ features }) {
  if (!features?.enabled ||
      (!features.items?.length && !features.description)) {
    return null;
  }

  return (
    <section id="features" className="nb-section nb-feature-section">
      <div className="nb-container nb-feature-layout">

        <div className="nb-section-heading">
          <h2>{features.heading}</h2>
          {features.description && <p>{features.description}</p>}
        </div>

        <div className="nb-feature-grid">

          {features.items?.map((item, index) => {
            const Icon = icons[item.icon] || Check;

            return (
              <article className="nb-feature-card" key={index}>
                <span className="nb-feature-icon">
                  <Icon size={23} />
                </span>

                <h3>{item.title}</h3>

                {item.description && <p>{item.description}</p>}
              </article>
            );
          })}

        </div>

      </div>
    </section>
  );
}

function Trust({ trust }) {
  if (!trust?.enabled || !trust.items?.length) return null;

  return (
    <section className="nb-section">
      <div className="nb-container nb-trust-grid">

        {trust.items.map((item, index) => {
          const Icon = icons[item.icon] || Check;

          return (
            <article className="nb-trust-card" key={index}>
              <Icon size={27} />
              <h3>{item.title}</h3>
              {item.description && <p>{item.description}</p>}
            </article>
          );
        })}

      </div>
    </section>
  );
}

function Footer({ settings, product }) {
  const contact = settings.footer || {};
  const delivery = settings.delivery || {};
  const payment = settings.payment || {};

  const methods = [
    payment.codEnabled && 'Cash on Delivery',
    payment.bkashEnabled && 'bKash',
    payment.nagadEnabled && 'Nagad'
  ].filter(Boolean);

  const whatsapp = String(contact.whatsapp || '')
    .replace(/\D/g, '');

  const whatsappNumber = whatsapp.startsWith('01')
    ? '88' + whatsapp
    : whatsapp;

  const hasContact = Boolean(
    contact.phone ||
    contact.email ||
    whatsappNumber ||
    contact.facebookUrl
  );

  return (
    <footer className="nb-footer nb-footer-v2">
      <div className="nb-container">

        <div className="nb-footer-main">

          <div className="nb-footer-brand">
            <Brand branding={settings.branding} />

            <p>
              {contact.description ||
                'অনলাইনে অর্ডার ও সারাদেশে ডেলিভারি।'}
            </p>

            {hasContact && (
              <div className="nb-footer-contact">

                {contact.phone && (
                  <a href={'tel:' + contact.phone.replace(/[^\d+]/g, '')}>
                    {contact.phone}
                  </a>
                )}

                {whatsappNumber && (
                  <a href={'https://wa.me/' + whatsappNumber}
                    target="_blank" rel="noreferrer">
                    WhatsApp ↗
                  </a>
                )}

                {contact.email && (
                  <a href={'mailto:' + contact.email}>
                    {contact.email}
                  </a>
                )}

                {contact.facebookUrl && (
                  <a href={contact.facebookUrl}
                    target="_blank" rel="noreferrer">
                    Facebook ↗
                  </a>
                )}

              </div>
            )}
          </div>

          <div className="nb-footer-links">
            <h3>Quick Links</h3>

            <a href="/#product">প্রোডাক্ট</a>

            {product?.description?.trim() && (
              <a href="/#details">প্রোডাক্টের বিস্তারিত</a>
            )}

            {settings.gallery?.enabled &&
              Boolean(product?.images?.length) && (
                <a href="/#gallery">গ্যালারি</a>
              )}

            {settings.features?.enabled &&
              Boolean(settings.features?.items?.length) && (
                <a href="/#features">বৈশিষ্ট্য</a>
              )}
          </div>

          <div className="nb-footer-info">

            <div className="nb-footer-info-card">
              <h3>Delivery Information</h3>

              {Number.isFinite(delivery.insideDhaka) && (
                <div className="nb-footer-info-row">
                  <span>ঢাকার ভিতরে</span>
                  <strong>৳{delivery.insideDhaka}</strong>
                </div>
              )}

              {Number.isFinite(delivery.outsideDhaka) && (
                <div className="nb-footer-info-row">
                  <span>ঢাকার বাইরে</span>
                  <strong>৳{delivery.outsideDhaka}</strong>
                </div>
              )}
            </div>

            {methods.length > 0 && (
              <div className="nb-footer-info-card">
                <h3>Payment Methods</h3>

                <div className="nb-footer-payment">
                  {methods.map(method => (
                    <span key={method}>{method}</span>
                  ))}
                </div>
              </div>
            )}

          </div>

        </div>

        <div className="nb-footer-bottom">
          <span>
            © {new Date().getFullYear()} Next BD.
            All rights reserved.
          </span>

          <button type="button"
            className="nb-back-to-top"
            onClick={() => window.scrollTo({
              top: 0,
              behavior: 'smooth'
            })}>
            Back to top ↑
          </button>
        </div>

      </div>
    </footer>
  );
}

function CartDrawer({ product, quantity, onChange, onClose, onCheckout }) {
  return (
    <div className="nb-cart-overlay">

      <button className="nb-cart-backdrop"
        aria-label="Close cart"
        onClick={onClose} />

      <aside className="nb-cart-drawer"
        role="dialog" aria-modal="true"
        aria-label="Shopping Cart">

        <div className="nb-drawer-heading">
          <h2>Your Cart ({quantity})</h2>

          <button className="nb-icon-button"
            aria-label="Close cart"
            onClick={onClose}>
            <X size={23} />
          </button>
        </div>

        {product && quantity > 0 ? (
          <>
            <div className="nb-cart-item">
              {product.images?.[0] && (
                <img src={product.images[0]} alt={product.title} />
              )}

              <div>
                <h3>{product.title}</h3>
                <strong>{money(product.salePrice * quantity)}</strong>

                <div className="nb-quantity small">
                  <button aria-label="Decrease quantity"
                    onClick={() => onChange(quantity - 1)}>
                    <Minus size={15} />
                  </button>

                  <span>{quantity}</span>

                  <button aria-label="Increase quantity"
                    disabled={quantity >= product.stock}
                    onClick={() => onChange(quantity + 1)}>
                    <Plus size={15} />
                  </button>
                </div>

                <button className="nb-remove"
                  onClick={() => onChange(0)}>
                  Remove
                </button>
              </div>
            </div>

            <div className="nb-cart-total">
              <div>
                <span>Subtotal</span>
                <strong>{money(product.salePrice * quantity)}</strong>
              </div>

              <button className="nb-button nb-primary"
                onClick={onCheckout}>
                Checkout <ArrowRight size={18} />
              </button>
            </div>
          </>
        ) : (
          <div className="nb-empty">
            <ShoppingBag size={42} />
            <h3>Your cart is empty</h3>

            <button className="nb-button nb-outline"
              onClick={onClose}>
              Continue Shopping
            </button>
          </div>
        )}

      </aside>
    </div>
  );
}

export default function Storefront() {
  const navigate = useNavigate();
  const location = useLocation();

  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [cart, setCart] = useState(readCart);
  const [cartOpen, setCartOpen] = useState(false);
  const [consent, setConsent] = useState(readTrackingConsent);

  const lastTrackingPage = useRef(null);

  useEffect(() => {
    let alive = true;

    api.get('/public/landing')
      .then(response => {
        if (alive) setData(response.data);
      })
      .catch(err => {
        if (alive) setError(errorMessage(err));
      });

    return () => { alive = false; };
  }, []);

  const settings = data?.settings;
  const product = data?.product;

  useEffect(() => {
    if (settings) {
      document.title = settings.seo?.title ||
        settings.branding?.name || 'Next BD';
    }
  }, [settings]);

  function changeCart(quantity) {
    const maximum = product?.stock || 0;
    const next = {
      productId: product?._id,
      quantity: Math.max(0, Math.min(quantity, maximum))
    };

    setCart(next);

    try {
      localStorage.setItem('nextbd-cart', JSON.stringify(next));
    } catch {
      // Shopping cart can continue without persistent storage.
    }
  }

  const cartQty = product && cart.productId === product._id
    ? Math.max(0, Math.min(
      Number(cart.quantity) || 0,
      product.stock
    ))
    : 0;

  const tracking = settings?.tracking;

  const trackingConfigured = hasTracking(tracking);

  const trackingAllowed = trackingConfigured && (
    tracking?.consentMode === 'direct' ||
    consent === 'granted'
  );

  useEffect(() => {
    updateTrackingPermission(trackingAllowed);

    if (!trackingAllowed) {
      lastTrackingPage.current = null;
      return;
    }

    const key = [
      tracking?.metaPixelId,
      tracking?.googleAnalyticsId,
      location.pathname
    ].join(':');

    if (lastTrackingPage.current === key) return;

    lastTrackingPage.current = key;

    trackPage(tracking, location.pathname);

    if (location.pathname === '/' && product) {
      trackProduct(tracking, 'view', product, 1);
    }

    if (location.pathname === '/checkout' &&
        product && cartQty > 0) {
      trackProduct(tracking, 'checkout', product, cartQty);
    }

  }, [trackingAllowed, tracking, location.pathname, product, cartQty]);

  function chooseTracking(value) {
    writeTrackingConsent(value);
    setConsent(value);
  }

  function openCheckout(quantity) {
    changeCart(quantity);
    setCartOpen(false);
    navigate('/checkout');
    window.scrollTo(0, 0);
  }

  if (error) {
    return (
      <main className="nb-loading">
        <h2>Unable to load the storefront</h2>
        <p>{error}</p>
        <button onClick={() => window.location.reload()}>
          Try Again
        </button>
      </main>
    );
  }

  if (!data) {
    return <main className="nb-loading">Loading Next BD...</main>;
  }

  return (
    <div className="nb-store" style={{
      '--nb-primary': settings.branding?.primaryColor || '#154b39',
      '--nb-background': settings.branding?.backgroundColor || '#f8f8f5'
    }}>

      <Header settings={settings} cartQty={cartQty}
        onCart={() => setCartOpen(true)} />

      <Routes>

        <Route index element={
          product ? (
            <>
              <ProductHero key={product._id}
                product={product} settings={settings}
                onAdd={quantity => {
                  const added = Math.min(
                    quantity,
                    Math.max(0, product.stock - cartQty)
                  );

                  if (trackingAllowed && added > 0) {
                    trackProduct(tracking, 'add', product, added);
                  }

                  changeCart(cartQty + quantity);
                  setCartOpen(true);
                }}
                onOrder={openCheckout} />


              <ProductDetails product={product} />

              <Gallery key={product._id}
                product={product}
                settings={settings.gallery} />

              <Features features={settings.features} />

              <Trust trust={settings.trust} />
            </>
          ) : (
            <main className="nb-empty-store">
              <Package size={60} />
              <h1>Next BD</h1>
              <p>নতুন প্রোডাক্ট শীঘ্রই আসছে।</p>
            </main>
          )
        } />

        <Route path="checkout" element={
          <Checkout
            product={product}
            quantity={cartQty}
            settings={settings}
            onComplete={order => {
              if (trackingAllowed) {
                trackPurchase(tracking, order, product, cartQty);
              }
              changeCart(0);
              api.get('/public/landing')
                .then(response => setData(response.data))
                .catch(() => {});
            }}
          />
        } />

        <Route path="*" element={<Navigate to="/" replace />} />

      </Routes>

      <Footer settings={settings} product={product} />

      {trackingConfigured && tracking?.consentMode !== 'direct' && (
        <div className="nb-tracking-preferences">
          <button onClick={() => chooseTracking(null)}>
            Tracking Preferences
          </button>
        </div>
      )}

      {trackingConfigured &&
        tracking?.consentMode !== 'direct' &&
        !consent && (
          <aside className="nb-consent-banner">
            <div>
              <strong>Analytics & Marketing</strong>
              <p>
                ওয়েবসাইট ব্যবহারের তথ্য বিশ্লেষণ এবং বিজ্ঞাপনের
                কার্যকারিতা পরিমাপের জন্য ঐচ্ছিক Tracking ব্যবহার করা হয়।
              </p>
            </div>

            <div className="nb-consent-actions">
              <button className="nb-button nb-outline"
                onClick={() => chooseTracking('denied')}>
                Decline
              </button>

              <button className="nb-button nb-primary"
                onClick={() => chooseTracking('granted')}>
                Accept
              </button>
            </div>
          </aside>
        )}

      {cartOpen && (
        <CartDrawer product={product}
          quantity={cartQty}
          onChange={changeCart}
          onClose={() => setCartOpen(false)}
          onCheckout={() => openCheckout(cartQty)} />
      )}

    </div>
  );
}
