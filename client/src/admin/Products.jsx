import { useState } from 'react';
import { Plus, Pencil, Archive, X, Package } from 'lucide-react';

import api, { errorMessage } from '../lib/api.js';
import MediaUploader from './MediaUploader.jsx';

const emptyProduct = {
  title: '',
  slug: '',
  description: '',
  regularPrice: '',
  salePrice: '',
  stock: 0,
  imagesText: '',
  highlightsText: '',
  active: false
};

export default function Products({ products, onChanged }) {
  const [draft, setDraft] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');

  function openEditor(product = null) {
    setError('');
    setSuccess('');
    setEditingId(product?._id || null);

    setDraft(product ? {
      title: product.title,
      slug: product.slug,
      description: product.description || '',
      regularPrice: product.regularPrice,
      salePrice: product.salePrice,
      stock: product.stock,
      imagesText: (product.images || []).join('\n'),
      highlightsText: (product.highlights || []).join('\n'),
      active: product.active,
      expectedVersion: product.__v ?? 0
    } : { ...emptyProduct });
  }

  function update(key, value) {
    setDraft(previous => ({
      ...previous,
      [key]: value
    }));
  }

  const filtered = products.filter(product =>
    `${product.title} ${product.slug}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  async function saveProduct(event) {
    event.preventDefault();
    setError('');
    setSuccess('');
    setBusy(true);

    try {
      const regularPrice = Number(draft.regularPrice);
      const salePrice = Number(draft.salePrice);
      const stock = Number(draft.stock);

      if (
        regularPrice < 1 ||
        salePrice < 1 ||
        salePrice > regularPrice ||
        stock < 0 ||
        ![regularPrice, salePrice, stock].every(Number.isInteger)
      ) {
        throw new Error('Please enter valid price and stock information.');
      }

      const images = draft.imagesText
        .split('\n')
        .map(value => value.trim())
        .filter(Boolean);

      if (images.some(value => {
        try {
          return new URL(value).protocol !== 'https:';
        } catch {
          return true;
        }
      })) {
        throw new Error('Please enter valid HTTPS image URLs.');
      }

      const payload = {
        title: draft.title.trim(),
        slug: draft.slug.trim(),
        description: draft.description,
        regularPrice,
        salePrice,
        stock,
        images,
        highlights: draft.highlightsText
          .split('\n')
          .map(value => value.trim())
          .filter(Boolean),
        active: draft.active,
        ...(editingId ? {
          expectedVersion: draft.expectedVersion
        } : {})
      };

      const response = editingId
        ? await api.patch(`/admin/products/${editingId}`, payload)
        : await api.post('/admin/products', payload);

      onChanged(response.data.product);

      setDraft(null);
      setEditingId(null);
      setSuccess('Product saved successfully.');

    } catch (err) {
      setError(errorMessage(err) || err.message);
    } finally {
      setBusy(false);
    }
  }

  async function archiveProduct(product) {
    if (!window.confirm(`Archive "${product.title}"?`)) return;

    setBusy(true);
    setError('');

    try {
      const { data } = await api.delete(`/admin/products/${product._id}`);

      onChanged(data.product);

      setSuccess('Product archived successfully.');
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
          <h1>Products</h1>
          <p>Manage products, prices, images and stock.</p>
        </div>

        <button className="btn primary"
          disabled={busy || uploading} onClick={() => openEditor()}>
          <Plus size={18} /> Add Product
        </button>
      </div>

      {error && <div className="alert error">{error}</div>}
      {success && <div className="alert success">{success}</div>}

      {draft && (
        <form className="panel editor-panel"
          onSubmit={saveProduct}>

          <div className="section-heading">
            <h2>{editingId ? 'Edit Product' : 'New Product'}</h2>

            <button type="button"
              className="icon-btn"
              aria-label="Close editor"
              disabled={busy || uploading}
              onClick={() => setDraft(null)}>
              <X size={22} />
            </button>
          </div>

          <div className="form-grid">

            <label className="field">
              Product Name
              <input required value={draft.title}
                onChange={e => update('title', e.target.value)}
                placeholder="Enter product name" />
            </label>

            <label className="field">
              Product Slug
              <input required value={draft.slug}
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                onChange={e => update('slug', e.target.value)}
                placeholder="premium-product" />
            </label>

            <label className="field span-full">
              Description
              <textarea rows={4} value={draft.description}
                onChange={e => update('description', e.target.value)} />
            </label>

            <label className="field">
              Regular Price (৳)
              <input required type="number" min="1"
                value={draft.regularPrice}
                onChange={e => update('regularPrice', e.target.value)} />
            </label>

            <label className="field">
              Sale Price (৳)
              <input required type="number" min="1"
                value={draft.salePrice}
                onChange={e => update('salePrice', e.target.value)} />
            </label>

            <label className="field">
              Available Stock
              <input required type="number" min="0"
                value={draft.stock}
                onChange={e => update('stock', e.target.value)} />
            </label>

            <label className="check-row">
              <input type="checkbox" checked={draft.active}
                onChange={e => update('active', e.target.checked)} />
              Publish Product
            </label>

            <div className="field span-full">
              <span>Product Images</span>

              <MediaUploader
                multiple
                category="products"
                images={draft.imagesText.split('\n').filter(Boolean)}
                onChange={images => update('imagesText', images.join('\n'))}
                onBusyChange={setUploading}
                disabled={busy || uploading}
              />
            </div>

            <label className="field span-full">
              Product Highlights — one per line
              <textarea rows={4} value={draft.highlightsText}
                onChange={e => update('highlightsText', e.target.value)}
                placeholder="Cash on Delivery" />
            </label>

          </div>

          <div className="form-actions">
            <button type="button" className="btn secondary"
              disabled={busy || uploading}
              onClick={() => setDraft(null)}>
              Cancel
            </button>

            <button className="btn primary" disabled={busy || uploading}>
              {busy ? 'Saving...' : 'Save Product'}
            </button>
          </div>
        </form>
      )}

      <section className="panel">
        <div className="section-heading">
          <h2>All Products ({products.length})</h2>
          <input className="search-input"
            placeholder="Search products..."
            value={search}
            onChange={e => setSearch(e.target.value)} />
        </div>

        <div className="table-scroll">
          <table className="data-table">

            <thead>
              <tr>
                <th>Product</th>
                <th>Price</th>
                <th>Stock</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {filtered.map(product => (
                <tr key={product._id}>
                  <td>
                    <div className="product-cell">
                      {product.images?.[0] ? (
                        <img src={product.images[0]} alt="" />
                      ) : (
                        <div className="product-placeholder">
                          <Package size={20} />
                        </div>
                      )}

                      <div>
                        <strong>{product.title}</strong>
                        <small>{product.slug}</small>
                      </div>
                    </div>
                  </td>

                  <td>৳{product.salePrice.toLocaleString()}</td>

                  <td>{product.stock}</td>

                  <td>
                    <span className={`status ${product.active ? 'published' : 'draft'}`}>
                      {product.active ? 'Published' : 'Draft'}
                    </span>
                  </td>

                  <td>
                    <div className="table-actions">
                      <button className="icon-btn"
                        aria-label="Edit product"
                        disabled={busy || uploading}
                        onClick={() => openEditor(product)}>
                        <Pencil size={17} />
                      </button>

                      <button className="icon-btn danger"
                        aria-label="Archive product"
                        disabled={busy || uploading || !product.active}
                        onClick={() => archiveProduct(product)}>
                        <Archive size={17} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>

          </table>

          {!filtered.length && (
            <div className="empty-state">
              <Package size={34} />
              <h3>No products found</h3>
              <p>Add a product to get started.</p>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
