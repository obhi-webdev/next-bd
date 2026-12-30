import { useState } from 'react';
import { Save, Plus, Trash2 } from 'lucide-react';

import api, { errorMessage } from '../lib/api.js';
import MediaUploader from './MediaUploader.jsx';

const tabs = [
  { id: 'branding', label: 'Branding' },
  { id: 'content', label: 'Page Content' },
  { id: 'checkout', label: 'Checkout & Delivery' },
  { id: 'contact', label: 'Contact & Footer' },
  { id: 'integrations', label: 'SEO & Tracking' }
];

const allowedSections = [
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

export default function Settings({ settings, products, onChanged }) {
  const [draft, setDraft] = useState(() => structuredClone(settings));
  const [tab, setTab] = useState('branding');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  function update(section, field, value) {
    setDraft(previous => ({
      ...previous,
      [section]: {
        ...previous[section],
        [field]: value
      }
    }));
  }

  function field(section, name, label, type = 'text') {
    const value = draft[section]?.[name];

    if (type === 'tracking-mode') {
      return (
        <label className="field">
          {label}

          <select value={value || 'consent'}
            onChange={e => update(section, name, e.target.value)}>
            <option value="consent">Consent First</option>
            <option value="direct">Direct Tracking</option>
          </select>
        </label>
      );
    }

    if (type === 'media') {
      return (
        <div className="field span-full" key={name}>
          <span>{label}</span>

          <MediaUploader
            category={section === 'seo' ? 'seo' : 'branding'}
            images={value ? [value] : []}
            onChange={images => update(section, name, images[0] || '')}
            onBusyChange={setUploading}
            disabled={busy || uploading}
          />
        </div>
      );
    }

    return type === 'checkbox' ? (
      <label className="check-row" key={name}>
        <input type="checkbox"
          checked={Boolean(value)}
          onChange={e => update(section, name, e.target.checked)} />
        {label}
      </label>
    ) : (
      <label className={`field ${type === 'textarea' ? 'span-full' : ''}`}
        key={name}>
        {label}

        {type === 'textarea' ? (
          <textarea rows={4} value={value ?? ''}
            onChange={e => update(section, name, e.target.value)} />
        ) : (
          <input type={type}
            min={type === 'number' ? 0 : undefined}
            value={value ?? ''}
            onChange={e => update(section, name, e.target.value)} />
        )}
      </label>
    );
  }

  function group(title, section, fields) {
    return (
      <section className="panel settings-panel">
        <h2>{title}</h2>

        <div className="form-grid">
          {fields.map(([key, label, type]) =>
            field(section, key, label, type)
          )}
        </div>
      </section>
    );
  }

  function cards(section, title) {
    const items = draft[section]?.items || [];

    function editCard(index, key, value) {
      update(section, 'items', items.map((item, i) =>
        index === i ? { ...item, [key]: value } : item
      ));
    }

    return (
      <section className="panel settings-panel">
        <div className="section-heading">
          <h2>{title}</h2>

          <button type="button" className="btn secondary"
            onClick={() => update(section, 'items', [
              ...items,
              { icon: 'check', title: '', description: '' }
            ])}>
            <Plus size={16} /> Add Card
          </button>
        </div>

        {items.map((item, index) => (
          <div className="feature-editor" key={index}>

            <div className="form-grid">
              <label className="field">
                Icon
                <select value={item.icon || 'check'}
                  onChange={e => editCard(index, 'icon', e.target.value)}>
                  <option value="check">Check</option>
                  <option value="truck">Delivery</option>
                  <option value="shield">Shield</option>
                  <option value="heart">Heart</option>
                  <option value="package">Package</option>
                  <option value="credit-card">Payment</option>
                </select>
              </label>

              <label className="field">
                Title
                <input value={item.title} required
                  onChange={e => editCard(index, 'title', e.target.value)} />
              </label>

              <label className="field span-full">
                Description
                <textarea rows={2} value={item.description || ''}
                  onChange={e => editCard(index, 'description', e.target.value)} />
              </label>
            </div>

            <button type="button" className="icon-btn danger"
              aria-label="Remove card"
              onClick={() => update(
                section,
                'items',
                items.filter((_, i) => i !== index)
              )}>
              <Trash2 size={18} />
            </button>

          </div>
        ))}
      </section>
    );
  }

  async function saveSettings(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');

    try {
      const payload = {};

      for (const key of allowedSections) {
        if (Object.hasOwn(draft, key)) {
          payload[key] = draft[key];
        }
      }

      for (const key of ['insideDhaka', 'outsideDhaka']) {
        const raw = payload.delivery[key];
        const value = Number(raw);

        if (raw === '' || !Number.isInteger(value) || value < 0) {
          throw new Error('Invalid delivery charge.');
        }

        payload.delivery = {
          ...payload.delivery,
          [key]: value
        };
      }

      const { data } = await api.patch('/admin/settings', payload);

      setDraft(structuredClone(data.settings));
      onChanged(data.settings);
      setSuccess('Website settings saved successfully.');

    } catch (err) {
      setError(errorMessage(err) || err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={saveSettings}>

      <div className="page-heading">
        <div>
          <h1>Website Settings</h1>
          <p>Customize your entire Next BD storefront.</p>
        </div>

        <button className="btn primary" disabled={busy || uploading}>
          <Save size={18} />
          {busy ? 'Saving...' : 'Save Changes'}
        </button>
      </div>

      {error && <div className="alert error">{error}</div>}
      {success && <div className="alert success">{success}</div>}

      <div className="settings-tabs">
        {tabs.map(item => (
          <button type="button" key={item.id}
            className={tab === item.id ? 'active' : ''}
            disabled={uploading} onClick={() => setTab(item.id)}>
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'branding' && (
        <>
          {group('Brand Identity', 'branding', [
            ['name', 'Store Name'],
            ['logoUrl', 'Website Logo', 'media'],
            ['faviconUrl', 'Website Favicon', 'media'],
            ['primaryColor', 'Primary Color', 'color'],
            ['backgroundColor', 'Background Color', 'color']
          ])}

          <section className="panel settings-panel">
            <h2>Featured Product</h2>

            <label className="field">
              Landing Page Product

              <select
                value={draft.featuredProductId || ''}
                onChange={e => setDraft(previous => ({
                  ...previous,
                  featuredProductId: e.target.value || null
                }))}>
                <option value="">Latest Published Product</option>

                {products.map(product => (
                  <option key={product._id}
                    value={product._id}>
                    {product.title}
                    {!product.active ? ' (Draft)' : ''}
                  </option>
                ))}
              </select>
            </label>
          </section>
        </>
      )}

      {tab === 'content' && (
        <>
          {group('Hero Section', 'hero', [
            ['eyebrow', 'Offer Label'],
            ['headline', 'Main Headline'],
            ['subheading', 'Description', 'textarea'],
            ['orderButtonText', 'Order Button Text'],
            ['cartButtonText', 'Cart Button Text']
          ])}

          {group('Product Gallery', 'gallery', [
            ['enabled', 'Show Gallery', 'checkbox'],
            ['heading', 'Gallery Heading'],
            ['description', 'Gallery Description', 'textarea']
          ])}

          {group('Product Features', 'features', [
            ['enabled', 'Show Features', 'checkbox'],
            ['heading', 'Section Heading'],
            ['description', 'Section Description', 'textarea']
          ])}

          {cards('features', 'Feature Cards')}

          {group('Trust Section', 'trust', [
            ['enabled', 'Show Trust Section', 'checkbox']
          ])}

          {cards('trust', 'Trust Cards')}
        </>
      )}

      {tab === 'checkout' && (
        <>
          {group('Checkout Page', 'checkout', [
            ['heading', 'Page Heading'],
            ['buttonText', 'Confirm Order Button'],
            ['showEmail', 'Show Email Field', 'checkbox'],
            ['showPostCode', 'Show Post Code Field', 'checkbox']
          ])}

          {group('Delivery Charges (BDT)', 'delivery', [
            ['insideDhaka', 'Inside Dhaka', 'number'],
            ['outsideDhaka', 'Outside Dhaka', 'number']
          ])}

          {group('Payment Methods', 'payment', [
            ['codEnabled', 'Cash on Delivery', 'checkbox'],
            ['bkashEnabled', 'Manual bKash Payment', 'checkbox'],
            ['nagadEnabled', 'Manual Nagad Payment', 'checkbox'],
            ['bkashNumber', 'bKash Number'],
            ['nagadNumber', 'Nagad Number']
          ])}
        </>
      )}

      {tab === 'contact' && (
        group('Footer & Contact', 'footer', [
          ['description', 'Footer Description', 'textarea'],
          ['phone', 'Support Phone'],
          ['email', 'Support Email', 'email'],
          ['whatsapp', 'WhatsApp Number'],
          ['facebookUrl', 'Facebook Page URL', 'url']
        ])
      )}

      {tab === 'integrations' && (
        <>
          {group('SEO Settings', 'seo', [
            ['title', 'SEO Page Title'],
            ['description', 'Meta Description', 'textarea'],
            ['ogImage', 'Social Sharing Image', 'media']
          ])}

          {group('Tracking Settings', 'tracking', [
            ['metaPixelId', 'Meta Pixel ID'],
            ['googleAnalyticsId', 'Google Analytics Measurement ID'],
            ['consentMode', 'Tracking Mode', 'tracking-mode']
          ])}
        </>
      )}

    </form>
  );
}
