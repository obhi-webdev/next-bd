import { useEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ShieldCheck, CheckCircle, Truck } from 'lucide-react';

import api, { errorMessage } from '../lib/api.js';

const money = value => `৳${Number(value || 0).toLocaleString('en-BD')}`;

export default function Checkout({
  product,
  quantity,
  settings,
  onComplete
}) {
  const [districts, setDistricts] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState(null);

  const requestRef = useRef(null);

  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    district: '',
    postCode: '',
    address: '',
    transactionId: ''
  });

  const paymentOptions = [
    {
      id: 'cod',
      label: 'Cash on Delivery',
      enabled: settings.payment?.codEnabled
    },
    {
      id: 'bkash',
      label: 'bKash Payment',
      enabled: settings.payment?.bkashEnabled &&
        Boolean(settings.payment?.bkashNumber)
    },
    {
      id: 'nagad',
      label: 'Nagad Payment',
      enabled: settings.payment?.nagadEnabled &&
        Boolean(settings.payment?.nagadNumber)
    }
  ].filter(item => item.enabled);

  const [paymentMethod, setPaymentMethod] = useState(
    paymentOptions[0]?.id || ''
  );

  useEffect(() => {
    let alive = true;

    api.get('/public/orders/districts')
      .then(({ data }) => {
        if (alive) setDistricts(data.districts);
      })
      .catch(err => {
        if (alive) setError(errorMessage(err));
      });

    return () => { alive = false; };
  }, []);

  function change(key, value) {
    setForm(previous => ({
      ...previous,
      [key]: value
    }));
  }

  const subtotal = (product?.salePrice || 0) * quantity;

  const delivery = !form.district
    ? 0
    : form.district === 'Dhaka'
      ? settings.delivery?.insideDhaka || 0
      : settings.delivery?.outsideDhaka || 0;

  const total = subtotal + delivery;

  async function submitOrder(event) {
    event.preventDefault();

    if (busy || !product || !quantity) return;

    setBusy(true);
    setError('');

    try {
      const payload = {
        productId: product._id,
        quantity,
        expectedTotal: total,
        paymentMethod,
        transactionId: paymentMethod === 'cod'
          ? ''
          : form.transactionId,
        customer: {
          name: form.name,
          phone: form.phone,
          email: settings.checkout?.showEmail ? form.email : '',
          district: form.district,
          postCode: settings.checkout?.showPostCode ? form.postCode : '',
          address: form.address
        }
      };

      const signature = JSON.stringify(payload);

      if (!requestRef.current ||
          requestRef.current.signature !== signature) {
        requestRef.current = {
          signature,
          id: crypto.randomUUID()
        };
      }

      const { data } = await api.post('/public/orders', {
        ...payload,
        requestId: requestRef.current.id
      });

      setOrder(data.order);
      onComplete(data.order);

      window.scrollTo(0, 0);

    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (order) {
    return (
      <main className="nb-section nb-order-success">
        <div className="nb-success-card">
          <CheckCircle size={70} />

          <h1>আপনার অর্ডার গ্রহণ করা হয়েছে!</h1>

          <p>আপনার অর্ডারটি যাচাইয়ের অপেক্ষায় রয়েছে।</p>

          <div className="nb-order-reference">
            <span>Order Number</span>
            <strong>{order.orderNumber}</strong>
          </div>

          <div className="nb-summary-line total">
            <span>Order Total</span>
            <strong>{money(order.total)}</strong>
          </div>

          {order.paymentStatus === 'awaiting_verification' && (
            <p>আপনার পেমেন্ট যাচাই করা হবে।</p>
          )}

          <Link className="nb-button nb-primary" to="/">
            Continue Shopping
          </Link>
        </div>
      </main>
    );
  }

  if (!product || !quantity) {
    return <Navigate to="/" replace />;
  }

  return (
    <main className="nb-section nb-checkout-preview">
      <div className="nb-container">

        <div className="nb-section-heading">
          <Link to="/" className="nb-back-link">
            ← Continue Shopping
          </Link>

          <h2>
            {settings.checkout?.heading ||
              'আপনার অর্ডার কনফার্ম করুন'}
          </h2>

          <p>সঠিক ডেলিভারি তথ্য দিয়ে আপনার অর্ডার সম্পন্ন করুন।</p>
        </div>

        {error && <div className="alert error">{error}</div>}

        <form className="nb-preview-grid"
          onSubmit={submitOrder}>

          <div>

            <section className="nb-checkout-card">
              <h3>Delivery Information</h3>

              <div className="nb-checkout-fields">

                <label>
                  আপনার নাম
                  <input required
                    autoComplete="name"
                    placeholder="সম্পূর্ণ নাম"
                    value={form.name}
                    onChange={e => change('name', e.target.value)} />
                </label>

                <label>
                  মোবাইল নম্বর
                  <input required type="tel"
                    autoComplete="tel"
                    placeholder="01XXXXXXXXX"
                    value={form.phone}
                    onChange={e => change('phone', e.target.value)} />
                </label>

                {settings.checkout?.showEmail && (
                  <label>
                    Email (Optional)
                    <input type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={form.email}
                      onChange={e => change('email', e.target.value)} />
                  </label>
                )}

                <label>
                  জেলা
                  <select required value={form.district}
                    onChange={e => change('district', e.target.value)}>
                    <option value="">Select District</option>

                    {districts.map(district => (
                      <option key={district} value={district}>
                        {district}
                      </option>
                    ))}
                  </select>
                </label>

                {settings.checkout?.showPostCode && (
                  <label>
                    Post Code (Optional)
                    <input inputMode="numeric"
                      pattern="[0-9]{4}"
                      placeholder="2200"
                      value={form.postCode}
                      onChange={e => change('postCode', e.target.value)} />
                  </label>
                )}

                <label className="nb-full-field">
                  সম্পূর্ণ ঠিকানা
                  <textarea required rows={4}
                    autoComplete="street-address"
                    placeholder="বাসা, রোড, এলাকা ও থানা"
                    value={form.address}
                    onChange={e => change('address', e.target.value)} />
                </label>

              </div>
            </section>

            <section className="nb-checkout-card nb-payment-card">
              <h3>Payment Method</h3>

              {!paymentOptions.length && (
                <p>বর্তমানে কোনো পেমেন্ট মাধ্যম চালু নেই।</p>
              )}

              {paymentOptions.map(item => (
                <label className="nb-delivery-option" key={item.id}>
                  <input type="radio"
                    name="payment"
                    value={item.id}
                    checked={paymentMethod === item.id}
                    onChange={() => setPaymentMethod(item.id)} />

                  <strong>{item.label}</strong>
                </label>
              ))}

              {['bkash', 'nagad'].includes(paymentMethod) && (
                <div className="nb-manual-payment">
                  <p>Manual Payment Number:</p>

                  <strong>
                    {paymentMethod === 'bkash'
                      ? settings.payment.bkashNumber
                      : settings.payment.nagadNumber}
                  </strong>

                  <label>
                    Transaction ID
                    <input required
                      value={form.transactionId}
                      onChange={e => change('transactionId', e.target.value)}
                      placeholder="Enter transaction reference" />
                  </label>

                  <small>
                    Payment verification is completed manually by the store.
                  </small>
                </div>
              )}
            </section>

          </div>

          <section className="nb-checkout-card nb-order-summary">

            <h3>Order Summary</h3>

            <div className="nb-cart-item">
              {product.images?.[0] && (
                <img src={product.images[0]} alt={product.title} />
              )}

              <div>
                <strong>{product.title}</strong>
                <p>{quantity} × {money(product.salePrice)}</p>
              </div>
            </div>

            <div className="nb-summary-line">
              <span>Subtotal</span>
              <strong>{money(subtotal)}</strong>
            </div>

            <div className="nb-summary-line">
              <span><Truck size={15} /> Delivery</span>

              <strong>
                {form.district ? money(delivery) : 'Select District'}
              </strong>
            </div>

            <div className="nb-summary-line total">
              <span>Total</span>
              <strong>{money(total)}</strong>
            </div>

            <button className="nb-button nb-primary"
              type="submit"
              disabled={busy || !form.district || !paymentMethod}>
              {busy
                ? 'Submitting Order...'
                : `${settings.checkout?.buttonText || 'অর্ডার কনফার্ম করুন'} — ${money(total)}`}
            </button>

            <p className="nb-payment-note">
              <ShieldCheck size={16} />
              Secure Order Submission
            </p>

          </section>

        </form>
      </div>
    </main>
  );
}
