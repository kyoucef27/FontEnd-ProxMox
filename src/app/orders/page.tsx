'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Navbar from '@/components/Navbar';
import { formatDistanceToNow } from 'date-fns';
import { apiUrl, assetUrl, authHeaders } from '@/lib/api';
import { useAdminDialog } from '@/lib/useAdminDialog';
import { useToast } from '@/components/ToastProvider';

type OrderStatus = 'pending' | 'delivered' | 'returned';
interface OrderItem {
  productId: string;
  quantity: number;
  product?: { name?: string; price?: number; category?: string; pictures?: string[]; stock?: number; inStock?: boolean } | null;
}
interface Customer { name?: string; email?: string; address?: string; city?: string; phone?: string }
interface Order {
  id?: number | string;
  _id: string;
  items: OrderItem[];
  total: number;
  customer?: Customer;
  timestamp?: string;
  status: OrderStatus;
  deliveryDate?: string;
  returnDate?: string;
  statusHistory?: { status: string; timestamp: string; note?: string }[];
  createdAt: string;
}
interface Analytics { totalOrders: number; pendingOrders: number; deliveredOrders: number; returnedOrders: number }
type SortKey = 'reference' | 'customer' | 'items' | 'total' | 'createdAt' | 'status';

const statuses: Array<'all' | OrderStatus> = ['all', 'pending', 'delivered', 'returned'];
const pageSize = 10;

export default function OrdersPage() {
  const { notify } = useToast();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [activeTab, setActiveTab] = useState<'all' | OrderStatus>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [quickRange, setQuickRange] = useState<'today' | 'week' | 'month' | null>(null);
  const [sortBy, setSortBy] = useState<SortKey>('createdAt');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [updatingOrderIds, setUpdatingOrderIds] = useState<Set<string>>(() => new Set());
  const ordersFetchInFlightRef = useRef(false);
  const analyticsFetchInFlightRef = useRef(false);
  const analyticsRefreshQueuedRef = useRef(false);
  const updatingOrderIdsRef = useRef(new Set<string>());
  useAdminDialog(Boolean(selectedOrder), () => setSelectedOrder(null));

  const fetchOrders = useCallback(async () => {
    if (ordersFetchInFlightRef.current) return;
    ordersFetchInFlightRef.current = true;
    try {
      setLoading(true);
      const response = await fetch(apiUrl('/api/order'), { headers: authHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Failed to fetch order records.');
      if (!Array.isArray(data.orders)) throw new Error('Orders response did not include an order list.');
      const ordersWithIds = data.orders.map((order: Order) => ({ ...order, _id: String(order.id ?? order._id ?? '') }));
      setOrders(ordersWithIds);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred while fetching orders.');
    } finally {
      ordersFetchInFlightRef.current = false;
      setLoading(false);
    }
  }, []);

  const fetchAnalytics = useCallback(async (forceRefresh = false) => {
    if (analyticsFetchInFlightRef.current) {
      if (forceRefresh) analyticsRefreshQueuedRef.current = true;
      return;
    }
    analyticsFetchInFlightRef.current = true;
    try {
      do {
        analyticsRefreshQueuedRef.current = false;
        try {
          const response = await fetch(apiUrl('/api/order/analytics'), { headers: authHeaders() });
          const data = await response.json();
          setAnalytics(response.ok && data.success !== false ? data.statistics || null : null);
        } catch {
          setAnalytics(null);
        }
      } while (analyticsRefreshQueuedRef.current);
    } finally {
      analyticsFetchInFlightRef.current = false;
    }
  }, []);

  useEffect(() => { void fetchOrders(); void fetchAnalytics(); }, [fetchOrders, fetchAnalytics]);
  const filteredOrders = useMemo(() => {
    let result = [...orders];
    if (activeTab !== 'all') result = result.filter((order) => order.status === activeTab);
    const term = searchTerm.trim().toLowerCase();
    if (term) result = result.filter((order) => order.customer?.name?.toLowerCase().includes(term) || order.customer?.email?.toLowerCase().includes(term) || order._id.toLowerCase().includes(term));
    if (startDate) {
      const start = new Date(startDate);
      result = result.filter((order) => new Date(order.createdAt || order.timestamp || 0) >= start);
    }
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      result = result.filter((order) => new Date(order.createdAt || order.timestamp || 0) <= end);
    }
    const direction = sortDirection === 'asc' ? 1 : -1;
    return result.sort((a, b) => {
      if (sortBy === 'total') return ((Number(a.total) || 0) - (Number(b.total) || 0)) * direction;
      if (sortBy === 'items') return ((a.items?.length || 0) - (b.items?.length || 0)) * direction;
      if (sortBy === 'status') return a.status.localeCompare(b.status) * direction;
      if (sortBy === 'customer') return String(a.customer?.name || a.customer?.email || '').localeCompare(String(b.customer?.name || b.customer?.email || '')) * direction;
      if (sortBy === 'reference') return a._id.localeCompare(b._id) * direction;
      return (new Date(a.createdAt || a.timestamp || 0).getTime() - new Date(b.createdAt || b.timestamp || 0).getTime()) * direction;
    });
  }, [orders, activeTab, searchTerm, startDate, endDate, sortBy, sortDirection]);
  const statusCounts = useMemo(() => orders.reduce((counts, order) => {
    counts[order.status] += 1;
    return counts;
  }, { pending: 0, delivered: 0, returned: 0 }), [orders]);

  const pageCount = Math.max(1, Math.ceil(filteredOrders.length / pageSize));
  const visibleOrders = filteredOrders.slice((page - 1) * pageSize, page * pageSize);

  const handleStatusChange = async (orderId: string, newStatus: OrderStatus) => {
    if (updatingOrderIdsRef.current.has(orderId)) return;
    updatingOrderIdsRef.current.add(orderId);
    setUpdatingOrderIds((current) => new Set(current).add(orderId));
    try {
      setError(null);
      const response = await fetch(apiUrl(`/api/order/status/${orderId}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ status: newStatus, note: `Order marked as ${newStatus} by admin` }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.success === false) throw new Error(data?.message || `Order update failed (HTTP ${response.status}).`);
      if (!data?.order) throw new Error('The server response did not include the updated order.');
      const orderBeforeUpdate = orders.find((order) => order._id === orderId);
      const leavesStatusFilter = activeTab !== 'all' && activeTab === orderBeforeUpdate?.status && activeTab !== newStatus;
      if (leavesStatusFilter) setPage((currentPage) => Math.min(currentPage, Math.max(1, Math.ceil((filteredOrders.length - 1) / pageSize))));
      setOrders((previous) => previous.map((order) => order._id === orderId ? { ...order, ...data.order, _id: order._id } : order));
      if (selectedOrder?._id === orderId) setSelectedOrder({ ...data.order, _id: orderId });
      notify(`Order marked ${newStatus}.`, 'success');
      void fetchAnalytics(true);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'An error occurred while updating order status.', 'error');
    } finally {
      updatingOrderIdsRef.current.delete(orderId);
      setUpdatingOrderIds((current) => {
        const next = new Set(current);
        next.delete(orderId);
        return next;
      });
    }
  };

  const localDateValue = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const setDateRange = (range: 'today' | 'week' | 'month') => {
    setPage(1);
    setQuickRange(range);
    const today = new Date();
    const todayString = localDateValue(today);
    setEndDate(todayString);
    if (range === 'today') setStartDate(todayString);
    else if (range === 'week') { const lastWeek = new Date(today); lastWeek.setDate(today.getDate() - 7); setStartDate(localDateValue(lastWeek)); }
    else { const lastMonth = new Date(today); lastMonth.setMonth(today.getMonth() - 1); setStartDate(localDateValue(lastMonth)); }
  };

  const changeSort = (key: SortKey) => {
    if (key === sortBy) setSortDirection((current) => current === 'asc' ? 'desc' : 'asc');
    else { setSortBy(key); setSortDirection(key === 'customer' || key === 'reference' || key === 'status' ? 'asc' : 'desc'); }
    setPage(1);
  };
  const sortLabel = (key: SortKey, label: string) => <button className="admin-sort-button" onClick={() => changeSort(key)}>{label}{sortBy === key ? (sortDirection === 'asc' ? ' ↑' : ' ↓') : ''}</button>;
  const openOrderDetails = (order: Order) => setSelectedOrder(order);

  return (
    <div className="admin-layout">
      <Navbar />
      <main className="admin-main">
        <header className="page-header"><div><p className="page-kicker">Operations / Fulfillment</p><h1 className="page-title">Orders</h1><p className="page-description">Review order records, customer details, and status history. Update fulfillment using the supported order actions.</p></div><span className="admin-chip">{filteredOrders.length} matching</span></header>

        {analytics && <section className="admin-section admin-kpi-grid" aria-label="Order metrics">
          <div className="admin-kpi"><div className="admin-kpi-label">All orders</div><div className="admin-kpi-value">{analytics.totalOrders}</div><div className="admin-kpi-hint">Returned by order analytics</div></div>
          <div className="admin-kpi"><div className="admin-kpi-label">Pending</div><div className="admin-kpi-value admin-kpi-accent">{analytics.pendingOrders}</div><div className="admin-kpi-hint">Awaiting fulfillment</div></div>
          <div className="admin-kpi"><div className="admin-kpi-label">Delivered</div><div className="admin-kpi-value">{analytics.deliveredOrders}</div><div className="admin-kpi-hint">Completed orders</div></div>
          <div className="admin-kpi"><div className="admin-kpi-label">Returned</div><div className="admin-kpi-value">{analytics.returnedOrders}</div><div className="admin-kpi-hint">Returned orders</div></div>
        </section>}

        {error && orders.length > 0 && <div className="admin-alert admin-section" role="alert"><span>{error}</span><button type="button" className="admin-button-quiet" onClick={() => setError(null)}>Dismiss</button></div>}

        <section className="admin-section" aria-label="Order filters">
          <div className="admin-panel">
            <div className="admin-panel-header"><div className="admin-filter-row" role="group" aria-label="Filter by order status">{statuses.map((status) => <button key={status} type="button" aria-pressed={activeTab === status} className="admin-filter" onClick={() => { setPage(1); setActiveTab(status); }}>{status === 'all' ? `All (${orders.length})` : `${status} (${statusCounts[status]})`}</button>)}</div></div>
            <div className="admin-panel-body"><div className="admin-toolbar" style={{ padding: 0, border: 0, background: 'transparent' }}>
              <label className="admin-field admin-toolbar-grow"><span className="admin-label">Search orders</span><input className="admin-input" type="search" placeholder="Order ID, customer name, email…" value={searchTerm} onChange={(event) => { setPage(1); setSearchTerm(event.target.value); }} /></label>
              <div className="admin-field"><span className="admin-label">Quick range</span><div className="admin-filter-row"><button type="button" aria-pressed={quickRange === 'today'} className="admin-filter" onClick={() => setDateRange('today')}>Today</button><button type="button" aria-pressed={quickRange === 'week'} className="admin-filter" onClick={() => setDateRange('week')}>7 days</button><button type="button" aria-pressed={quickRange === 'month'} className="admin-filter" onClick={() => setDateRange('month')}>30 days</button></div></div>
              <label className="admin-field"><span className="admin-label">From</span><input className="admin-input" type="date" value={startDate} onChange={(event) => { setPage(1); setQuickRange(null); setStartDate(event.target.value); }} /></label>
              <label className="admin-field"><span className="admin-label">To</span><input className="admin-input" type="date" value={endDate} onChange={(event) => { setPage(1); setQuickRange(null); setEndDate(event.target.value); }} /></label>
              {(searchTerm || startDate || endDate || activeTab !== 'all') && <button type="button" className="admin-button-quiet" onClick={() => { setPage(1); setSearchTerm(''); setStartDate(''); setEndDate(''); setQuickRange(null); setActiveTab('all'); }}>Clear filters</button>}
            </div></div>
          </div>
        </section>

        <section className="admin-section admin-panel" aria-label="Order ledger">
          <div className="admin-panel-header"><div><h2 className="section-title">Order ledger</h2><p className="section-note">Select Inspect to review the order, its items, and audit history.</p></div></div>
          {loading ? <div className="admin-state" role="status">Loading orders…</div> : error && orders.length === 0 ? <div className="admin-state orders-empty-state" role="alert"><div className="admin-state-title">Orders could not be loaded</div><p>{error}</p><button type="button" className="admin-button-secondary" onClick={() => void fetchOrders()}>Retry</button></div> : filteredOrders.length === 0 ? <div className="admin-state orders-empty-state"><div className="admin-state-title">{orders.length ? 'No matching orders' : 'No orders yet'}</div><p>{orders.length ? 'Adjust search, status, or date filters.' : 'Order records will appear here when available.'}</p></div> : <>
            <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>{sortLabel('reference', 'Reference')}</th><th>{sortLabel('customer', 'Customer')}</th><th>{sortLabel('items', 'Items')}</th><th>{sortLabel('total', 'Amount')}</th><th>{sortLabel('createdAt', 'Date')}</th><th>{sortLabel('status', 'Status')}</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead><tbody>
              {visibleOrders.map((order) => {
                const date = new Date(order.createdAt || order.timestamp || '');
                const customerLabel = order.customer?.name || order.customer?.email || 'Guest';
                const updating = updatingOrderIds.has(order._id);
                return <tr key={order._id}><td className="table-number">#{order._id.slice(-8) || '—'}</td><td><div className="table-primary">{customerLabel}</div><div className="table-secondary">{order.customer?.email || 'No email available'}</div></td><td>{order.items?.length || 0} {(order.items?.length || 0) === 1 ? 'item' : 'items'}</td><td className="table-number">{(Number(order.total) || 0).toLocaleString()} DZD</td><td>{Number.isNaN(date.getTime()) ? '—' : <><div>{date.toLocaleDateString()}</div><div className="table-secondary">{formatDistanceToNow(date, { addSuffix: true })}</div></>}</td><td><span className={`admin-chip ${order.status === 'pending' ? 'admin-chip-gold' : ''}`}>{order.status}</span></td><td><div className="table-actions"><button type="button" className="admin-button-quiet" onClick={() => openOrderDetails(order)}>Inspect</button>{order.status === 'pending' && <button type="button" disabled={updating} className="admin-button" onClick={() => void handleStatusChange(order._id, 'delivered')}>{updating ? 'Updating…' : 'Deliver'}</button>}{order.status === 'delivered' && <button type="button" disabled={updating} className="admin-button-secondary" onClick={() => void handleStatusChange(order._id, 'returned')}>{updating ? 'Updating…' : 'Return'}</button>}</div></td></tr>;
              })}
            </tbody></table></div>
            <div className="admin-pagination"><span>Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filteredOrders.length)} of {filteredOrders.length}</span><div className="page-actions"><button className="admin-button-secondary" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</button><span>Page {page} of {pageCount}</span><button className="admin-button-secondary" disabled={page >= pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))}>Next</button></div></div>
          </>}
        </section>
      </main>
      <footer className="admin-footer"><span>Velurian · Orders</span><span>Status changes retain the existing audit request</span></footer>

      {selectedOrder && <div className="admin-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedOrder(null); }}><section className="admin-modal" role="dialog" tabIndex={-1} aria-modal="true" aria-labelledby="order-dialog-title">
        <header className="admin-modal-header"><div><p className="page-kicker">Order record</p><h2 className="section-title" id="order-dialog-title">Order #{selectedOrder._id}</h2></div><button type="button" className="admin-button-quiet" onClick={() => setSelectedOrder(null)} aria-label="Close order details">Close</button></header>
        <div className="admin-modal-body">
          <div className="admin-detail-grid"><div className="admin-detail"><div className="admin-detail-label">Customer</div><div className="admin-detail-value">{selectedOrder.customer?.name || 'Guest'}</div></div><div className="admin-detail"><div className="admin-detail-label">Email</div><div className="admin-detail-value">{selectedOrder.customer?.email || '—'}</div></div><div className="admin-detail"><div className="admin-detail-label">Phone</div><div className="admin-detail-value">{selectedOrder.customer?.phone || '—'}</div></div><div className="admin-detail"><div className="admin-detail-label">City</div><div className="admin-detail-value">{selectedOrder.customer?.city || '—'}</div></div><div className="admin-detail"><div className="admin-detail-label">Address</div><div className="admin-detail-value">{selectedOrder.customer?.address || '—'}</div></div><div className="admin-detail"><div className="admin-detail-label">Order total</div><div className="admin-detail-value">{(Number(selectedOrder.total) || 0).toLocaleString()} DZD</div></div><div className="admin-detail"><div className="admin-detail-label">Status</div><div className="admin-detail-value"><span className={`admin-chip ${selectedOrder.status === 'pending' ? 'admin-chip-gold' : ''}`}>{selectedOrder.status}</span></div></div><div className="admin-detail"><div className="admin-detail-label">Created</div><div className="admin-detail-value">{new Date(selectedOrder.createdAt || selectedOrder.timestamp || '').toLocaleString()}</div></div>{selectedOrder.deliveryDate && <div className="admin-detail"><div className="admin-detail-label">Delivered</div><div className="admin-detail-value">{new Date(selectedOrder.deliveryDate).toLocaleString()}</div></div>}{selectedOrder.returnDate && <div className="admin-detail"><div className="admin-detail-label">Returned</div><div className="admin-detail-value">{new Date(selectedOrder.returnDate).toLocaleString()}</div></div>}</div>
          <div><div className="section-heading"><div><h3 className="section-title">Items ({selectedOrder.items?.length || 0})</h3></div></div><div className="admin-table-wrap admin-panel"><table className="admin-table" style={{ minWidth: 570 }}><thead><tr><th>Product</th><th>Unit price</th><th>Stock</th><th>Quantity</th></tr></thead><tbody>{(selectedOrder.items || []).map((item, index) => <tr key={`${item.productId}-${index}`}><td><div className="table-product">{item.product?.pictures?.[0] && <img className="table-thumb" src={assetUrl(item.product.pictures[0])} alt="" />}<div><div className="table-primary">{item.product?.name || `Product ID: ${item.productId}`}</div><div className="table-secondary">{item.product?.category || 'Digital'}</div></div></div></td><td className="table-number">{item.product?.price ? `${item.product.price.toLocaleString()} DZD` : '—'}</td><td className="table-number">{item.product ? item.product.stock : 'Unavailable'}</td><td className="table-number">×{item.quantity}</td></tr>)}</tbody></table></div></div>
          {selectedOrder.statusHistory && selectedOrder.statusHistory.length > 0 && <div><div className="section-heading"><div><h3 className="section-title">Status history</h3></div></div><div style={{ display: 'grid', gap: 8 }}>{selectedOrder.statusHistory.map((entry, index) => <div className="admin-detail" key={`${entry.timestamp}-${index}`}><div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}><strong className="table-primary">{entry.status}</strong><span className="table-secondary">{new Date(entry.timestamp).toLocaleString()}</span></div>{entry.note && <p className="section-note">{entry.note}</p>}</div>)}</div></div>}
        </div>
        <footer className="admin-modal-footer"><button type="button" className="admin-button-secondary" onClick={() => setSelectedOrder(null)}>Close details</button><div className="page-actions">{selectedOrder.status === 'pending' && <button type="button" className="admin-button" disabled={updatingOrderIds.has(selectedOrder._id)} onClick={() => void handleStatusChange(selectedOrder._id, 'delivered')}>{updatingOrderIds.has(selectedOrder._id) ? 'Updating…' : 'Mark delivered'}</button>}{selectedOrder.status === 'delivered' && <button type="button" className="admin-button-secondary" disabled={updatingOrderIds.has(selectedOrder._id)} onClick={() => void handleStatusChange(selectedOrder._id, 'returned')}>{updatingOrderIds.has(selectedOrder._id) ? 'Updating…' : 'Mark returned'}</button>}</div></footer>
      </section></div>}
    </div>
  );
}
