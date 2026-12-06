'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import Navbar from '@/components/Navbar';
import { apiUrl, authHeaders } from '@/lib/api';

interface DashboardOrder {
  id?: number | string;
  _id?: string;
  total?: number;
  status: string;
  createdAt?: string;
  timestamp?: string;
  customer?: { name?: string; email?: string };
}

interface DashboardProduct {
  id?: number | string;
  _id?: string;
  name: string;
  category?: string;
  price?: number;
  stock?: number;
  inStock?: boolean;
}

interface ActivityPoint {
  date?: string;
  month?: string;
  orders: number;
  revenue?: number;
}

interface DashboardAnalytics {
  totalOrders?: number;
  pendingOrders?: number;
  deliveredOrders?: number;
  totalRevenue?: number;
  weeklyData?: ActivityPoint[];
  monthlyData?: ActivityPoint[];
}

type DashboardErrors = { analytics: string | null; orders: string | null; products: string | null };
type DashboardResponse = {
  success?: boolean;
  message?: string;
  statistics?: DashboardAnalytics;
  orders?: DashboardOrder[];
  products?: DashboardProduct[];
};
type DashboardRequestResults = [
  PromiseSettledResult<DashboardAnalytics>,
  PromiseSettledResult<DashboardOrder[]>,
  PromiseSettledResult<DashboardProduct[]>,
];

const EMPTY_ACTIVITY: ActivityPoint[] = [];
const EMPTY_DASHBOARD_ERRORS: DashboardErrors = { analytics: null, orders: null, products: null };

export default function Home() {
  const [analytics, setAnalytics] = useState<DashboardAnalytics | null>(null);
  const [orders, setOrders] = useState<DashboardOrder[]>([]);
  const [products, setProducts] = useState<DashboardProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [dashboardErrors, setDashboardErrors] = useState<DashboardErrors>(EMPTY_DASHBOARD_ERRORS);
  const [requestVersion, setRequestVersion] = useState(0);
  const dashboardRequestRef = useRef<Promise<DashboardRequestResults> | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const readJson = async (path: string): Promise<DashboardResponse> => {
      const response = await fetch(apiUrl(path), { headers: authHeaders() });
      const data = await response.json();
      if (!response.ok || data.success === false) throw new Error(data.message || `Request failed (HTTP ${response.status}).`);
      return data;
    };
    const request = dashboardRequestRef.current || Promise.allSettled([
      readJson('/api/order/analytics').then((data) => {
        if (!data.statistics) throw new Error('Analytics response did not include statistics.');
        return data.statistics;
      }),
      readJson('/api/order').then((data) => {
        if (!Array.isArray(data.orders)) throw new Error('Orders response did not include an order list.');
        return data.orders;
      }),
      readJson('/api/products').then((data) => {
        if (!Array.isArray(data.products)) throw new Error('Inventory response did not include a product list.');
        return data.products;
      }),
    ]) as Promise<DashboardRequestResults>;
    dashboardRequestRef.current = request;
    request.then((results) => {
      if (!active) return;
      const [analyticsResult, ordersResult, productsResult] = results;
      setAnalytics(analyticsResult.status === 'fulfilled' ? analyticsResult.value : null);
      setOrders(ordersResult.status === 'fulfilled' ? ordersResult.value : []);
      setProducts(productsResult.status === 'fulfilled' ? productsResult.value : []);
      setDashboardErrors({
        analytics: analyticsResult.status === 'rejected' ? (analyticsResult.reason instanceof Error ? analyticsResult.reason.message : 'Analytics could not be loaded.') : null,
        orders: ordersResult.status === 'rejected' ? (ordersResult.reason instanceof Error ? ordersResult.reason.message : 'Orders could not be loaded.') : null,
        products: productsResult.status === 'rejected' ? (productsResult.reason instanceof Error ? productsResult.reason.message : 'Inventory could not be loaded.') : null,
      });
    }).finally(() => {
      if (dashboardRequestRef.current === request) dashboardRequestRef.current = null;
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [requestVersion]);

  const revenue = analytics?.totalRevenue ?? (!dashboardErrors.orders ? orders
    .filter((order) => order.status === 'delivered')
    .reduce((sum, order) => sum + (Number(order.total) || 0), 0) : null);
  const pendingOrders = analytics?.pendingOrders ?? (!dashboardErrors.orders ? orders.filter((order) => order.status === 'pending').length : null);
  const totalOrders = analytics?.totalOrders ?? (!dashboardErrors.orders ? orders.length : null);
  const activity = analytics?.weeklyData ?? analytics?.monthlyData ?? EMPTY_ACTIVITY;
  const chartActivity = activity.slice(-7);
  const maxActivity = Math.max(1, ...chartActivity.map((point) => Number(point.orders) || 0));
  const inventorySnapshot = useMemo(
    () => [...products].sort((a, b) => (Number(a.stock) || 0) - (Number(b.stock) || 0)).slice(0, 4),
    [products],
  );
  const currentDate = new Date().toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
  const dashboardErrorMessages = Object.values(dashboardErrors).filter((message): message is string => Boolean(message));

  return (
    <div className="admin-layout">
      <Navbar />
      <main className="admin-main">
        <header className="page-header">
          <div>
            <p className="page-kicker">Operations / {currentDate}</p>
            <h1 className="page-title">Overview</h1>
            <p className="page-description">A live view of order fulfillment and catalog inventory.</p>
          </div>
          <div className="page-actions">
            <Link href="/orders" className="admin-button-secondary">Review orders</Link>
            <Link href="/upload" className="admin-button">Ingest asset</Link>
          </div>
        </header>

        {dashboardErrorMessages.length > 0 && <div className="admin-alert admin-section" role="alert"><span>{dashboardErrorMessages.join(' · ')}</span><button type="button" className="admin-button-secondary" disabled={loading} onClick={() => { setLoading(true); setRequestVersion((version) => version + 1); }}>{loading ? 'Retrying…' : 'Retry dashboard'}</button></div>}

        <section className="admin-section admin-kpi-grid" aria-label="Operational metrics">
          <div className="admin-kpi"><div className="admin-kpi-label">Catalog items</div><div className="admin-kpi-value">{loading || dashboardErrors.products ? '—' : products.length}</div><div className="admin-kpi-hint">Products returned by inventory</div></div>
          <div className="admin-kpi"><div className="admin-kpi-label">Orders</div><div className="admin-kpi-value">{loading || totalOrders === null ? '—' : totalOrders}</div><div className="admin-kpi-hint">All recorded orders</div></div>
          <div className="admin-kpi"><div className="admin-kpi-label">Pending</div><div className="admin-kpi-value admin-kpi-accent">{loading || pendingOrders === null ? '—' : pendingOrders}</div><div className="admin-kpi-hint">Awaiting fulfillment</div></div>
          <div className="admin-kpi"><div className="admin-kpi-label">Delivered revenue</div><div className="admin-kpi-value">{loading || revenue === null ? '—' : revenue.toLocaleString()}</div><div className="admin-kpi-hint">DZD · from returned order data</div></div>
        </section>

        <section className="admin-section">
          <div className="section-heading"><div><h2 className="section-title">Order activity</h2><p className="section-note">Order counts returned by analytics.</p></div></div>
          {loading ? <div className="admin-state">Loading activity…</div> : dashboardErrors.analytics ? <div className="admin-state">Activity could not be loaded.</div> : activity.length === 0 ? <div className="admin-state admin-panel">No activity data is available.</div> : (
            <div className="admin-chart" role="img" aria-label={`Order activity across ${activity.length} returned periods`}>
              {chartActivity.map((point, index) => {
                const count = Number(point.orders) || 0;
                const label = point.date ? new Date(point.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : point.month || `Period ${index + 1}`;
                return <div className="admin-chart-column" key={`${point.date || point.month || 'period'}-${index}`} title={`${label}: ${count} orders`}><span className="admin-chart-value">{count}</span><span className="admin-chart-bar" style={{ height: `${Math.max(3, (count / maxActivity) * 88)}%` }} /><span className="admin-chart-label">{label}</span></div>;
              })}
            </div>
          )}
        </section>

        <div className="admin-section admin-split-grid">
          <section className="admin-panel">
            <div className="admin-panel-header"><div><h2 className="section-title">Recent orders</h2><p className="section-note">Latest records from the order endpoint.</p></div><Link href="/orders" className="admin-button-quiet">View all</Link></div>
            {loading ? <div className="admin-state">Loading recent orders…</div> : dashboardErrors.orders ? <div className="admin-state">Orders could not be loaded.</div> : orders.length === 0 ? <div className="admin-state orders-empty-state"><div className="admin-state-title">No orders yet</div><p>Order records will appear here when available.</p></div> : (
              <div className="admin-table-wrap"><table className="admin-table" style={{ minWidth: 520 }}><thead><tr><th>Order</th><th>Customer</th><th>Amount</th><th>Status</th></tr></thead><tbody>
                {orders.slice(0, 5).map((order) => { const id = String(order.id ?? order._id ?? ''); return <tr key={id}><td className="table-number">#{id.slice(-8) || '—'}</td><td><div className="table-primary">{order.customer?.name || 'Guest'}</div><div className="table-secondary">{order.customer?.email || 'No email'}</div></td><td className="table-number">{(Number(order.total) || 0).toLocaleString()} DZD</td><td><span className={`admin-chip ${order.status === 'pending' ? 'admin-chip-gold' : ''}`}>{order.status}</span></td></tr>; })}
              </tbody></table></div>
            )}
          </section>

          <section className="admin-panel">
            <div className="admin-panel-header"><div><h2 className="section-title">Inventory snapshot</h2><p className="section-note">Lowest returned stock values.</p></div><Link href="/products" className="admin-button-quiet">Inventory</Link></div>
            {loading ? <div className="admin-state">Loading inventory…</div> : dashboardErrors.products ? <div className="admin-state">Inventory could not be loaded.</div> : inventorySnapshot.length === 0 ? <div className="admin-state orders-empty-state"><div className="admin-state-title">No inventory records</div><p>Catalog items will appear here when available.</p></div> : <div className="admin-panel-body inventory-snapshot-list" style={{ display: 'grid', gap: 14 }}>
              {inventorySnapshot.map((product) => { const id = String(product.id ?? product._id ?? product.name); return <div key={id} className="inventory-snapshot-row"><div className="inventory-snapshot-copy"><div className="table-primary" title={product.name}>{product.name}</div><div className="table-secondary">{product.category || 'Unclassified'}</div></div><span className="admin-chip">{Number.isInteger(product.stock) ? product.stock : '—'} in stock</span></div>; })}
            </div>}
          </section>
        </div>
      </main>
      <footer className="admin-footer"><span>Velurian · Admin workspace</span><span>Operational records from live APIs</span></footer>
    </div>
  );
}
