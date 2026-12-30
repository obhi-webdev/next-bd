import { useEffect, useState } from 'react';
import { ShoppingBag, RefreshCw, X, Eye } from 'lucide-react';

import api, { errorMessage } from '../lib/api.js';

const statuses = [
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled'
];

const transitions = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: []
};

const money = value => `৳${Number(value || 0).toLocaleString()}`;

export default function Orders() {
  const [data, setData] = useState(null);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;

    api.get('/admin/orders', {
      params: { page, status }
    }).then(({ data }) => {
      if (alive) setData(data);
    }).catch(err => {
      if (alive) setError(errorMessage(err));
    });

    return () => { alive = false; };
  }, [page, status, version]);

  function refresh() {
    setError('');
    setData(null);
    setVersion(previous => previous + 1);
  }

  function changeFilter(value) {
    setStatus(value);
    setPage(1);
    setError('');
    setData(null);
  }

  async function updateStatus(order, nextStatus) {
    if (
      nextStatus === 'cancelled' &&
      !window.confirm('Cancel this order and restore its product stock?')
    ) return;

    setBusy(order._id);
    setError('');

    try {
      const { data: response } = await api.patch(
        `/admin/orders/${order._id}/status`,
        { status: nextStatus }
      );

      if (selected?._id === order._id) {
        setSelected(response.order);
      }

      refresh();

    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy('');
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Orders</h1>
          <p>Manage customer orders and delivery status.</p>
        </div>

        <button className="btn secondary" onClick={refresh}>
          <RefreshCw size={17} /> Refresh
        </button>
      </div>

      {error && <div className="alert error">{error}</div>}

      <section className="panel">

        <div className="section-heading">
          <h2>Orders ({data?.total || 0})</h2>

          <select className="search-input"
            value={status}
            onChange={e => changeFilter(e.target.value)}>

            <option value="">All Status</option>

            {statuses.map(item => (
              <option key={item} value={item}>
                {item.charAt(0).toUpperCase() + item.slice(1)}
              </option>
            ))}
          </select>
        </div>

        {!data && !error && (
          <div className="empty-state">Loading orders...</div>
        )}

        {data && (
          <>
            <div className="table-scroll">

              <table className="data-table order-table">
                <thead>
                  <tr>
                    <th>Order ID</th>
                    <th>Customer</th>
                    <th>Amount</th>
                    <th>Payment</th>
                    <th>Status</th>
                    <th>Details</th>
                  </tr>
                </thead>

                <tbody>
                  {data.orders.map(order => (
                    <tr key={order._id}>

                      <td>
                        <strong>{order.orderNumber}</strong>
                        <small className="order-date">
                          {new Date(order.createdAt).toLocaleDateString()}
                        </small>
                      </td>

                      <td>
                        {order.customer.name}
                        <small className="order-date">
                          {order.customer.phone}
                        </small>
                      </td>

                      <td>{money(order.total)}</td>

                      <td>
                        {order.paymentMethod.toUpperCase()}
                        <small className="order-date">
                          {order.paymentStatus.replaceAll('_', ' ')}
                        </small>
                      </td>

                      <td>
                        <select
                          className={`order-status ${order.status}`}
                          value={order.status}
                          disabled={
                            busy === order._id ||
                            !transitions[order.status]?.length
                          }
                          onChange={e => updateStatus(order, e.target.value)}>

                          <option value={order.status}>
                            {order.status}
                          </option>

                          {transitions[order.status]?.map(option => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td>
                        <button className="icon-btn"
                          aria-label="View order details"
                          onClick={() => setSelected(order)}>
                          <Eye size={18} />
                        </button>
                      </td>

                    </tr>
                  ))}
                </tbody>
              </table>

              {!data.orders.length && (
                <div className="empty-state">
                  <ShoppingBag size={36} />
                  <h3>No orders found</h3>
                  <p>New customer orders will appear here.</p>
                </div>
              )}

            </div>

            {data.pages > 1 && (
              <div className="form-actions">
                <button className="btn secondary"
                  disabled={page <= 1}
                  onClick={() => {
                    setData(null);
                    setPage(previous => previous - 1);
                  }}>
                  Previous
                </button>

                <span>Page {page} of {data.pages}</span>

                <button className="btn secondary"
                  disabled={page >= data.pages}
                  onClick={() => {
                    setData(null);
                    setPage(previous => previous + 1);
                  }}>
                  Next
                </button>
              </div>
            )}
          </>
        )}

      </section>

      {selected && (
        <div className="admin-modal-overlay">

          <button className="admin-modal-backdrop"
            aria-label="Close details"
            onClick={() => setSelected(null)} />

          <section className="admin-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Order details">

            <div className="section-heading">
              <h2>Order Details</h2>

              <button className="icon-btn"
                aria-label="Close details"
                onClick={() => setSelected(null)}>
                <X size={20} />
              </button>
            </div>

            <div className="order-reference">
              {selected.orderNumber}
            </div>

            <h3>Customer Information</h3>

            <div className="order-details-grid">
              <div><span>Name</span>{selected.customer.name}</div>
              <div><span>Phone</span>{selected.customer.phone}</div>
              <div><span>District</span>{selected.customer.district}</div>
              <div><span>Email</span>{selected.customer.email || '—'}</div>
              <div><span>Post Code</span>{selected.customer.postCode || '—'}</div>
              <div className="span-full">
                <span>Address</span>
                {selected.customer.address}
              </div>
            </div>

            <h3>Product & Payment</h3>

            <div className="order-details-grid">
              <div className="span-full">
                <span>Product</span>{selected.product.title}
              </div>
              <div><span>Quantity</span>{selected.product.quantity}</div>
              <div><span>Unit Price</span>{money(selected.product.unitPrice)}</div>
              <div><span>Subtotal</span>{money(selected.subtotal)}</div>
              <div><span>Delivery</span>{money(selected.deliveryCharge)}</div>
              <div><span>Payment Method</span>{selected.paymentMethod.toUpperCase()}</div>
              <div><span>Status</span>{selected.status}</div>

              {selected.transactionId && (
                <div className="span-full">
                  <span>Transaction ID</span>
                  {selected.transactionId}
                </div>
              )}
            </div>

            <div className="order-total">
              <span>Total Amount</span>
              <strong>{money(selected.total)}</strong>
            </div>

          </section>
        </div>
      )}
    </>
  );
}
