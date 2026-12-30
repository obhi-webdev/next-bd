import './admin.css';
import { useEffect, useState } from 'react';
import { Routes, Route, NavLink, Navigate, Link } from 'react-router-dom';

import {
  LayoutDashboard,
  Package,
  Settings as SettingsIcon,
  LogOut,
  ShoppingBag,
  ExternalLink,
  Menu,
  X,
  ShieldCheck
} from 'lucide-react';

import api, { errorMessage } from '../lib/api.js';
import Products from './Products.jsx';
import Settings from './Settings.jsx';
import Orders from './Orders.jsx';

function Login({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleLogin(event) {
    event.preventDefault();
    setBusy(true);
    setError('');

    try {
      const { data } = await api.post('/admin/auth/login', {
        email,
        password
      });

      onLogin(data.admin);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <form className="login-card" onSubmit={handleLogin}>
        <div className="brand-mark">N</div>

        <h1>Welcome to Next BD</h1>
        <p className="muted">Sign in to manage your store.</p>

        {error && <div className="alert error">{error}</div>}

        <label className="field">
          Email address
          <input type="email" value={email}
            onChange={e => setEmail(e.target.value)}
            autoComplete="username" required />
        </label>

        <label className="field">
          Password
          <input type="password" value={password}
            onChange={e => setPassword(e.target.value)}
            autoComplete="current-password" required />
        </label>

        <button className="btn primary full" disabled={busy}>
          {busy ? 'Signing in...' : 'Sign in securely'}
        </button>

        <p className="security-note">
          <ShieldCheck size={16} />
          Protected Admin Access
        </p>
      </form>
    </main>
  );
}

function Overview({ products, settings }) {
  const active = products.filter(p => p.active).length;
  const stock = products.reduce((sum, p) => sum + p.stock, 0);

  const cards = [
    { title: 'Total Products', value: products.length },
    { title: 'Published Products', value: active },
    { title: 'Available Stock', value: stock },
    { title: 'Store Name', value: settings.branding?.name || 'Next BD' }
  ];

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Overview</h1>
          <p>Manage your Next BD storefront.</p>
        </div>

        <Link to="/admin/products" className="btn primary">
          Manage Products
        </Link>
      </div>

      <div className="stats-grid">
        {cards.map(card => (
          <div className="panel stat-card" key={card.title}>
            <span className="muted">{card.title}</span>
            <strong>{card.value}</strong>
          </div>
        ))}
      </div>

      <section className="panel">
        <h2>Store Management</h2>

        <div className="quick-grid">
          <Link className="quick-link" to="/admin/products">
            <Package size={24} />
            <div>
              <strong>Products</strong>
              <p>Manage prices, images and inventory.</p>
            </div>
          </Link>

          <Link className="quick-link" to="/admin/settings">
            <SettingsIcon size={24} />
            <div>
              <strong>Website Settings</strong>
              <p>Customize your landing page and branding.</p>
            </div>
          </Link>
        </div>
      </section>
    </>
  );
}

function Workspace({ admin, onLogout }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    let alive = true;

    Promise.all([
      api.get('/admin/products'),
      api.get('/admin/settings')
    ]).then(([productResponse, settingsResponse]) => {
      if (alive) {
        setData({
          products: productResponse.data.products,
          settings: settingsResponse.data.settings
        });
      }
    }).catch(err => {
      if (alive) setError(errorMessage(err));
    });

    return () => { alive = false; };
  }, []);

  const nav = [
    { to: '/admin', name: 'Overview', icon: LayoutDashboard },
    { to: '/admin/products', name: 'Products', icon: Package },
    { to: '/admin/orders', name: 'Orders', icon: ShoppingBag },
    { to: '/admin/settings', name: 'Website Settings', icon: SettingsIcon }
  ];

  function updateProducts(product) {
    setData(previous => ({
      ...previous,
      products: previous.products.some(p => p._id === product._id)
        ? previous.products.map(p => p._id === product._id ? product : p)
        : [product, ...previous.products]
    }));
  }

  return (
    <div className="admin-layout">
      {mobileOpen && (
        <button className="sidebar-overlay"
          aria-label="Close sidebar"
          onClick={() => setMobileOpen(false)} />
      )}

      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">N</div>
          <div>
            <strong>Next BD</strong>
            <small>Store Administration</small>
          </div>
          <button className="mobile-close icon-btn"
            onClick={() => setMobileOpen(false)}>
            <X size={20} />
          </button>
        </div>

        <nav className="navigation">
          {nav.map(({ to, name, icon: Icon }) => (
            <NavLink key={to} to={to}
              end={to === '/admin'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `nav-item ${isActive ? 'active' : ''}`
              }>
              <Icon size={19} />
              {name}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <a href="/" target="_blank" rel="noreferrer"
            className="nav-item">
            <ExternalLink size={18} />
            View Website
          </a>

          <button className="nav-item logout" onClick={onLogout}>
            <LogOut size={18} />
            Sign Out
          </button>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <button className="mobile-menu icon-btn"
            onClick={() => setMobileOpen(true)}>
            <Menu size={23} />
          </button>

          <div className="topbar-label">
            <ShoppingBag size={19} />
            <span>Store Management</span>
          </div>

          <div className="admin-profile">
            <div className="avatar">
              {admin.name?.charAt(0) || 'N'}
            </div>
            <div>
              <strong>{admin.name}</strong>
              <small>{admin.role}</small>
            </div>
          </div>
        </header>

        <main className="workspace-content">
          {error ? (
            <div className="panel">
              <div className="alert error">{error}</div>
              <button className="btn secondary"
                onClick={() => window.location.reload()}>
                Try Again
              </button>
            </div>
          ) : !data ? (
            <div className="panel">Loading your store...</div>
          ) : (
            <Routes>
              <Route index element={
                <Overview products={data.products}
                  settings={data.settings} />
              } />

              <Route path="products" element={
                <Products products={data.products}
                  onChanged={updateProducts} />
              } />

              <Route path="orders" element={<Orders />} />

              <Route path="settings" element={
                <Settings
                  settings={data.settings}
                  products={data.products}
                  onChanged={settings =>
                    setData(previous => ({ ...previous, settings }))
                  } />
              } />

              <Route path="*" element={
                <Navigate to="/admin" replace />
              } />
            </Routes>
          )}
        </main>
      </div>
    </div>
  );
}

export default function Admin() {
  const [admin, setAdmin] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState('');

  useEffect(() => {
    let alive = true;

    api.get('/admin/auth/me')
      .then(({ data }) => {
        if (alive) setAdmin(data.admin);
      })
      .catch(error => {
        if (alive && error.response?.status !== 401) {
          setSessionError(errorMessage(error));
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => { alive = false; };
  }, []);

  async function logout() {
    try {
      await api.post('/admin/auth/logout');
      setAdmin(null);
    } catch (error) {
      window.alert(errorMessage(error));
    }
  }

  if (loading) {
    return <main className="center-screen">Checking session...</main>;
  }

  if (sessionError) {
    return (
      <main className="center-screen">
        <p>{sessionError}</p>
        <button className="btn primary"
          onClick={() => window.location.reload()}>
          Retry
        </button>
      </main>
    );
  }

  if (!admin) return <Login onLogin={setAdmin} />;

  return <Workspace admin={admin} onLogout={logout} />;
}
