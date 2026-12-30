import { useEffect, useState } from 'react';
import { Save, ExternalLink } from 'lucide-react';

import api, { errorMessage } from '../lib/api.js';
import MediaUploader from './MediaUploader.jsx';

function createDraft(product) {
  return {
    title: product?.title || '',
    description: product?.description || '',
    regularPrice: product?.regularPrice ?? '',
    salePrice: product?.salePrice ?? '',
    stock: product?.stock ?? 0,
    images: product?.images || []
  };
}

export default function Products({ onChanged }) {
  const [product, setProduct] = useState(null);
  const [draft, setDraft] = useState(null);
  const [replaceProduct, setReplaceProduct] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let alive = true;

    api.get('/admin/products/landing')
      .then(({ data }) => {
        if (!alive) return;

        setProduct(data.product);
        setDraft(createDraft(data.product));
      })
      .catch(err => {
        if (alive) setError(errorMessage(err));
      });

    return () => { alive = false; };
  }, []);

  function update(key, value) {
    setDraft(previous => ({
      ...previous,
      [key]: value
    }));
  }

  async function save(event) {
    event.preventDefault();

    setError('');
    setSuccess('');
    setBusy(true);

    try {
      if (
        draft.stock === '' ||
        !draft.images.length
      ) {
        throw new Error('Stock and product images are required.');
      }

      const { data } = await api.put('/admin/products/landing', {
        title: draft.title,
        description: draft.description,
        regularPrice: Number(draft.regularPrice),
        salePrice: Number(draft.salePrice),
        stock: Number(draft.stock),
        images: draft.images,
        expectedId: product?._id || null,
        expectedVersion: product?.__v ?? null,
        replaceProduct
      });

      setProduct(data.product);
      setDraft(createDraft(data.product));
      setReplaceProduct(false);

      onChanged(data.product, data.settings);

      setSuccess('Landing page published successfully.');

    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Landing Page Editor</h1>
          <p>Update your product and publish instantly.</p>
        </div>

        <a href="/" target="_blank" rel="noreferrer"
          className="btn secondary">
          <ExternalLink size={17} /> View Website
        </a>
      </div>

      {error && <div className="alert error">{error}</div>}

      {success && (
        <div className="alert success">{success}</div>
      )}

      {!draft ? (
        <div className="panel">
          {error ? 'Unable to load product.' : 'Loading product...'}
        </div>
      ) : (
        <form className="panel editor-panel" onSubmit={save}>

          <div className="section-heading">
            <h2>Product Information</h2>

            <span className={`status ${product?.active ? 'published' : 'draft'}`}>
              {product?.active ? 'Live' : 'Draft'}
            </span>
          </div>

          <div className="form-grid">

            <label className="field span-full">
              Product Name
              <input required maxLength={200}
                value={draft.title}
                onChange={e => update('title', e.target.value)}
                placeholder="Enter product name" />
            </label>

            <label className="field span-full">
              Product Description
              <textarea rows={6} maxLength={5000}
                value={draft.description}
                onChange={e => update('description', e.target.value)}
                placeholder="Describe your product..." />
            </label>

            <label className="field">
              Regular Price (৳)
              <input type="number" min="1" required
                value={draft.regularPrice}
                onChange={e => update('regularPrice', e.target.value)} />
            </label>

            <label className="field">
              Selling Price (৳)
              <input type="number" min="1" required
                value={draft.salePrice}
                onChange={e => update('salePrice', e.target.value)} />
            </label>

            <label className="field">
              Available Stock
              <input type="number" min="0" required
                value={draft.stock}
                onChange={e => update('stock', e.target.value)} />
            </label>

            <div className="field span-full">
              <span>Product Images</span>

              <MediaUploader
                multiple
                category="products"
                images={draft.images}
                onChange={images => update('images', images)}
                onBusyChange={setUploading}
                disabled={busy || uploading}
              />
            </div>

            {product?.active && (
              <label className="check-row span-full">
                <input
                  type="checkbox"
                  checked={replaceProduct}
                  onChange={e => {
                    setReplaceProduct(e.target.checked);

                    if (e.target.checked) update('stock', '');
                  }}
                />
                Replace with a completely different product
              </label>
            )}

          </div>

          <div className="form-actions">
            <button type="submit" className="btn primary"
              disabled={busy || uploading}>
              <Save size={18} />
              {busy ? 'Publishing...' : 'Save & Publish'}
            </button>
          </div>

        </form>
      )}
    </>
  );
}
