import { useState } from 'react';
import { Save } from 'lucide-react';
import api, { errorMessage } from '../lib/api.js';

export default function Settings({ settings, onChanged }) {
  const [pixel, setPixel] = useState(
    settings.tracking?.metaPixelId || ''
  );

  const [mode, setMode] = useState(
    settings.tracking?.consentMode || 'consent'
  );

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function save(event) {
    event.preventDefault();

    setBusy(true);
    setError('');
    setSuccess('');

    try {
      const { data } = await api.patch('/admin/settings', {
        tracking: {
          ...settings.tracking,
          metaPixelId: pixel.trim(),
          consentMode: mode
        }
      });

      onChanged(data.settings);
      setSuccess('Meta Pixel settings saved successfully.');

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
          <h1>Meta Pixel</h1>
          <p>Configure your Meta advertising event tracking.</p>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}
      {success && <div className="alert success">{success}</div>}

      <form className="panel" onSubmit={save}>
        <h2>Tracking Configuration</h2>

        <div className="form-grid">

          <label className="field">
            Meta Pixel ID
            <input
              value={pixel}
              inputMode="numeric"
              pattern="[0-9]{5,25}"
              maxLength={25}
              placeholder="Enter your Meta Pixel ID"
              onChange={e => setPixel(e.target.value)}
            />
          </label>

          <label className="field">
            Tracking Mode
            <select value={mode}
              onChange={e => setMode(e.target.value)}>
              <option value="consent">Consent First</option>
              <option value="direct">Direct Tracking</option>
            </select>
          </label>

        </div>

        <div className="form-actions">
          <button className="btn primary" disabled={busy}>
            <Save size={17} />
            {busy ? 'Saving...' : 'Save Pixel'}
          </button>
        </div>
      </form>

      <section className="panel">
        <h2>Configured Events</h2>

        <div className="quick-grid">
          {[
            'PageView',
            'ViewContent',
            'AddToCart',
            'InitiateCheckout',
            'Purchase'
          ].map(event => (
            <div className="quick-link" key={event}>
              <strong>{event}</strong>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
