'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import { Product } from '@/components/ProductCard';
import { apiUrl, assetUrl, authHeaders } from '@/lib/api';
import { useAdminDialog } from '@/lib/useAdminDialog';
import { useToast } from '@/components/ToastProvider';

type StockFilter = 'ALL' | 'IN_STOCK' | 'OUT_OF_STOCK';
type SortKey = 'newest' | 'name' | 'category' | 'price' | 'stock' | 'sold';

function ProductImageThumbnail({ src, name }: { src?: string; name: string }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(!src);
  const label = !src ? `No image attached to ${name}` : failed ? `Image unavailable for ${name}` : loaded ? `Image for ${name}` : `Loading image for ${name}`;

  return (
    <span className="table-thumb-frame" role="img" aria-label={label}>
      {(!loaded || failed) && <svg aria-hidden="true" viewBox="0 0 20 20" fill="none"><rect x="2.5" y="3" width="15" height="14" stroke="currentColor" /><circle cx="7" cy="8" r="1.5" stroke="currentColor" /><path d="m3 15 4.5-4 3 2.5 2.5-2 4 3.5" stroke="currentColor" /></svg>}
      {src && <img className="table-thumb" src={src} alt="" aria-hidden="true" onLoad={() => setLoaded(true)} onError={() => setFailed(true)} style={{ opacity: loaded && !failed ? 1 : 0 }} />}
    </span>
  );
}

export default function ProductsPage() {
  const { notify } = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [stockFilter, setStockFilter] = useState<StockFilter>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('newest');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [inspectingProduct, setInspectingProduct] = useState<Product | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);
  const [isUpdatingStock, setIsUpdatingStock] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const deletingProductRef = useRef<string | null>(null);
  const updatingStockRef = useRef(false);
  const refreshingRef = useRef(false);
  const productsFetchInFlightRef = useRef(false);
  useAdminDialog(Boolean(inspectingProduct), () => setInspectingProduct(null));
  useAdminDialog(Boolean(deleteTarget), () => { if (!deletingProductId) setDeleteTarget(null); });
  const pageSize = 10;

  const fetchProducts = useCallback(async (showLoading = true) => {
    if (productsFetchInFlightRef.current) return;
    productsFetchInFlightRef.current = true;
    try {
      if (showLoading) setLoading(true);
      const response = await fetch(apiUrl('/api/products'), { headers: authHeaders() });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || 'Failed to fetch product records.');
      }
      const data = await response.json();
      if (!Array.isArray(data.products)) throw new Error('Inventory response did not include a product list.');
      setProducts(data.products);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load inventory.');
    } finally {
      productsFetchInFlightRef.current = false;
      if (showLoading) setLoading(false);
    }
  }, []);

  useEffect(() => { void fetchProducts(); }, [fetchProducts]);

  const availabilityCounts = useMemo(() => products.reduce((counts, product) => {
    if (product.inStock) counts.available += 1;
    else counts.unavailable += 1;
    return counts;
  }, { available: 0, unavailable: 0 }), [products]);

  const retryProducts = async () => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    setIsRefreshing(true);
    await fetchProducts(false);
    refreshingRef.current = false;
    setIsRefreshing(false);
  };

  const handleDeleteProduct = async () => {
    const product = deleteTarget;
    const productId = (product?.id ?? product?._id)?.toString();
    if (!product || !productId || deletingProductRef.current) return;
    deletingProductRef.current = productId;
    setDeletingProductId(productId);
    try {
      const response = await fetch(apiUrl(`/api/products/${productId}`), { method: 'DELETE', headers: authHeaders() });
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.success === false) throw new Error(data?.message || `Delete failed (HTTP ${response.status}).`);
      if ((inspectingProduct?.id ?? inspectingProduct?._id)?.toString() === productId) setInspectingProduct(null);
      setProducts((previous) => previous.filter((item) => (item.id ?? item._id)?.toString() !== productId));
      setPage((currentPage) => Math.min(currentPage, Math.max(1, Math.ceil((filteredProducts.length - 1) / pageSize))));
      setDeleteTarget(null);
      notify(`${product.name} was deleted.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete product.', 'error');
    } finally {
      deletingProductRef.current = null;
      setDeletingProductId(null);
    }
  };

  const handleToggleStock = async (product: Product) => {
    const productId = (product.id ?? product._id)?.toString();
    if (!productId || updatingStockRef.current) return;
    updatingStockRef.current = true;
    try {
      setIsUpdatingStock(true);
      const newStockState = !product.inStock;
      const response = await fetch(apiUrl(`/api/products/${productId}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ inStock: newStockState }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.success === false) throw new Error(data?.message || `Availability update failed (HTTP ${response.status}).`);
      const updated = data?.product;
      if (!updated) throw new Error('The server response did not include the updated product.');
      setProducts((previous) => previous.map((item) => (item.id ?? item._id)?.toString() === productId ? { ...item, inStock: updated.inStock } : item));
      setInspectingProduct((previous) => previous && (previous.id ?? previous._id)?.toString() === productId ? { ...previous, inStock: updated.inStock } : previous);
      const leavesCurrentFilter = stockFilter === 'IN_STOCK' && product.inStock && !updated.inStock || stockFilter === 'OUT_OF_STOCK' && !product.inStock && updated.inStock;
      if (leavesCurrentFilter) setPage((currentPage) => Math.min(currentPage, Math.max(1, Math.ceil((filteredProducts.length - 1) / pageSize))));
      notify(updated.inStock ? 'Product marked available.' : 'Product marked unavailable.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error updating availability.', 'error');
    } finally {
      updatingStockRef.current = false;
      setIsUpdatingStock(false);
    }
  };

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = products.filter((product) => {
      const matchesSearch = [product.name, product.desc, product.platform, product.productType].some((value) => value?.toLowerCase().includes(query));
      const matchesCategory = selectedCategory === 'ALL' || product.category?.toUpperCase() === selectedCategory;
      const matchesStock = stockFilter === 'ALL' || (stockFilter === 'IN_STOCK' ? product.inStock === true : product.inStock === false);
      return matchesSearch && matchesCategory && matchesStock;
    });
    const direction = sortDirection === 'asc' ? 1 : -1;
    return filtered.sort((a, b) => {
      if (sortBy === 'newest') return (Number(b.id ?? b._id) - Number(a.id ?? a._id)) * (sortDirection === 'asc' ? -1 : 1);
      if (sortBy === 'price') return ((Number(a.price) || 0) - (Number(b.price) || 0)) * direction;
      if (sortBy === 'stock') return ((Number(a.stock) || 0) - (Number(b.stock) || 0)) * direction;
      if (sortBy === 'sold') return ((Number(a.sold) || 0) - (Number(b.sold) || 0)) * direction;
      const left = String(sortBy === 'name' ? a.name : a.category || '').toLowerCase();
      const right = String(sortBy === 'name' ? b.name : b.category || '').toLowerCase();
      return left.localeCompare(right) * direction;
    });
  }, [products, searchQuery, selectedCategory, stockFilter, sortBy, sortDirection]);

  const pageCount = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const visibleProducts = filteredProducts.slice((page - 1) * pageSize, page * pageSize);
  const categories = ['ALL', 'STREAMING', 'GAMING', 'SOFTWARE', 'OTHER'];

  const changeSort = (key: SortKey) => {
    setPage(1);
    if (key === sortBy) setSortDirection((current) => current === 'asc' ? 'desc' : 'asc');
    else { setSortBy(key); setSortDirection(key === 'name' || key === 'category' ? 'asc' : 'desc'); }
  };

  return (
    <div className="admin-layout">
      <Navbar />
      <main className="admin-main">
        <header className="page-header">
          <div><p className="page-kicker">Catalog / Operations</p><h1 className="page-title">Inventory</h1><p className="page-description">Search, review, and maintain the digital product catalog and available stock.</p></div>
          <div className="page-actions"><Link href="/upload" className="admin-button">Ingest asset</Link></div>
        </header>

        <section className="admin-section admin-kpi-grid" aria-label="Inventory summary">
          <div className="admin-kpi"><div className="admin-kpi-label">Products</div><div className="admin-kpi-value">{loading || error ? '—' : products.length}</div><div className="admin-kpi-hint">Catalog records</div></div>
          <div className="admin-kpi"><div className="admin-kpi-label">Available</div><div className="admin-kpi-value">{loading || error ? '—' : availabilityCounts.available}</div><div className="admin-kpi-hint">Using the existing availability field</div></div>
          <div className="admin-kpi"><div className="admin-kpi-label">Unavailable</div><div className="admin-kpi-value">{loading || error ? '—' : availabilityCounts.unavailable}</div><div className="admin-kpi-hint">Existing availability status</div></div>
          <div className="admin-kpi"><div className="admin-kpi-label">Filtered</div><div className="admin-kpi-value admin-kpi-accent">{loading || error ? '—' : filteredProducts.length}</div><div className="admin-kpi-hint">Matching this view</div></div>
        </section>

        {error && products.length > 0 && <div className="admin-alert admin-section" role="alert"><span>{error}</span><button type="button" className="admin-button-secondary" disabled={isRefreshing} onClick={() => void retryProducts()}>{isRefreshing ? 'Retrying…' : 'Retry'}</button></div>}

        <section className="admin-section" aria-label="Inventory filters">
          <div className="admin-toolbar">
            <label className="admin-field admin-toolbar-grow"><span className="admin-label">Search products</span><input className="admin-input" type="search" placeholder="Name, description, platform, type…" value={searchQuery} onChange={(event) => { setPage(1); setSearchQuery(event.target.value); }} /></label>
            <label className="admin-field"><span className="admin-label">Sort by</span><select className="admin-select" value={sortBy} onChange={(event) => changeSort(event.target.value as SortKey)}><option value="newest">Recently cataloged</option><option value="name">Product name</option><option value="category">Category</option><option value="price">Price</option><option value="stock">Stock</option><option value="sold">Units sold</option></select></label>
            <div className="admin-field"><span className="admin-label">Category</span><div className="admin-filter-row">{categories.map((category) => <button type="button" key={category} aria-pressed={selectedCategory === category} className="admin-filter" onClick={() => { setPage(1); setSelectedCategory(category); }}>{category === 'ALL' ? 'All' : category}</button>)}</div></div>
            <div className="admin-field"><span className="admin-label">Availability</span><div className="admin-filter-row">{(['ALL', 'IN_STOCK', 'OUT_OF_STOCK'] as const).map((filter) => <button type="button" key={filter} aria-pressed={stockFilter === filter} className="admin-filter" onClick={() => { setPage(1); setStockFilter(filter); }}>{filter === 'ALL' ? 'All' : filter === 'IN_STOCK' ? 'Available' : 'Unavailable'}</button>)}</div></div>
            {(searchQuery || selectedCategory !== 'ALL' || stockFilter !== 'ALL' || sortBy !== 'newest') && <button type="button" className="admin-button-quiet" onClick={() => { setPage(1); setSearchQuery(''); setSelectedCategory('ALL'); setStockFilter('ALL'); setSortBy('newest'); setSortDirection('desc'); }}>Reset filters</button>}
          </div>
        </section>

        <section className="admin-section admin-panel" aria-label="Inventory ledger">
          <div className="admin-panel-header"><div><h2 className="section-title">Product ledger</h2><p className="section-note">Stock values show the integer returned for each product.</p></div><span className="admin-chip">{filteredProducts.length} records</span></div>
          {loading ? <div className="admin-state" role="status">Loading inventory…</div> : error && products.length === 0 ? <div className="admin-state orders-empty-state" role="alert"><div className="admin-state-title">Inventory could not be loaded</div><p>{error}</p><button type="button" className="admin-button-secondary" disabled={isRefreshing} onClick={() => void retryProducts()}>{isRefreshing ? 'Retrying…' : 'Retry'}</button></div> : filteredProducts.length === 0 ? <div className="admin-state"><div className="admin-state-title">{products.length === 0 ? 'Inventory is empty' : 'No matching products'}</div><p>{products.length === 0 ? 'Use Ingest Asset to add the first catalog record.' : 'Adjust the search or filters to see other products.'}</p></div> : (
            <div className="admin-table-wrap" role="region" aria-label="Product ledger table. Scroll horizontally to reach all columns." tabIndex={0}><table className="admin-table admin-table-inventory"><colgroup><col style={{ width: '26%' }} /><col style={{ width: '9%' }} /><col style={{ width: '10%' }} /><col style={{ width: '11%' }} /><col style={{ width: '7%' }} /><col style={{ width: '7%' }} /><col style={{ width: '10%' }} /><col style={{ width: '20%' }} /></colgroup><thead><tr>
              <th><button className="admin-sort-button" onClick={() => changeSort('name')}>Product {sortBy === 'name' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}</button></th>
              <th><button className="admin-sort-button" onClick={() => changeSort('category')}>Category {sortBy === 'category' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}</button></th>
              <th>Platform</th>
              <th><button className="admin-sort-button" onClick={() => changeSort('price')}>Price {sortBy === 'price' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}</button></th>
              <th><button className="admin-sort-button" onClick={() => changeSort('stock')}>Stock {sortBy === 'stock' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}</button></th>
              <th><button className="admin-sort-button" onClick={() => changeSort('sold')}>Sold {sortBy === 'sold' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}</button></th>
              <th>Status</th><th style={{ textAlign: 'right' }}>Actions</th>
            </tr></thead><tbody>
              {visibleProducts.map((product) => {
                const productId = (product.id ?? product._id)?.toString() || '';
                return <tr key={productId}>
                  <td><div className="table-product"><ProductImageThumbnail key={`${productId}-${product.pictures?.[0] || 'no-image'}`} src={product.pictures?.[0] ? assetUrl(product.pictures[0]) : undefined} name={product.name} /><div style={{ minWidth: 0 }}><div className="table-primary" title={product.name}>{product.name}</div><div className="table-secondary" title={product.desc || 'No description provided'}>{product.desc || 'No description provided'}</div></div></div></td>
                  <td title={product.category || 'Unclassified'}>{product.category || '—'}</td><td title={product.platform || 'No platform'}>{product.platform || '—'}</td>
                  <td className="table-number">{Number(product.price || 0).toLocaleString()} DZD</td>
                  <td><span className="admin-chip">{Number.isInteger(product.stock) ? product.stock : '—'}</span></td>
                  <td className="table-number">{Number(product.sold) || 0}</td>
                  <td><span className={`admin-chip ${product.inStock ? 'admin-chip-gold' : ''}`}>{product.inStock ? 'Available' : 'Unavailable'}</span></td>
                  <td><div className="table-actions"><button type="button" className="admin-button-quiet" onClick={() => setInspectingProduct(product)}>Inspect</button><Link className="admin-button-secondary" href={`/upload?id=${encodeURIComponent(productId)}`}>Edit</Link><button type="button" className="admin-button-danger" disabled={deletingProductId === productId} onClick={() => setDeleteTarget(product)}>{deletingProductId === productId ? 'Deleting…' : 'Delete'}</button></div></td>
                </tr>;
              })}
            </tbody></table></div>
          )}
          {!loading && filteredProducts.length > 0 && <div className="admin-pagination"><span>Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filteredProducts.length)} of {filteredProducts.length}</span><div className="page-actions"><button className="admin-button-secondary" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</button><span>Page {page} of {pageCount}</span><button className="admin-button-secondary" disabled={page >= pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))}>Next</button></div></div>}
        </section>
      </main>
      <footer className="admin-footer"><span>Velurian · Inventory</span><span>Catalog records from products API</span></footer>

      {inspectingProduct && <div className="admin-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setInspectingProduct(null); }}>
        <section className="admin-modal" role="dialog" tabIndex={-1} aria-modal="true" aria-labelledby="product-dialog-title">
          <header className="admin-modal-header"><div><p className="page-kicker">Inventory record</p><h2 id="product-dialog-title" className="section-title">{inspectingProduct.name}</h2></div><button type="button" className="admin-button-quiet" onClick={() => setInspectingProduct(null)} aria-label="Close product details">Close</button></header>
          <div className="admin-modal-body">
            <div className="admin-detail-grid"><div className="admin-detail"><div className="admin-detail-label">Price</div><div className="admin-detail-value">{Number(inspectingProduct.price || 0).toLocaleString()} DZD</div></div><div className="admin-detail"><div className="admin-detail-label">Remaining stock</div><div className="admin-detail-value">{Number.isInteger(inspectingProduct.stock) ? inspectingProduct.stock : '—'}</div></div><div className="admin-detail"><div className="admin-detail-label">Status</div><div className="admin-detail-value">{inspectingProduct.inStock ? 'Available' : 'Unavailable'}</div></div><div className="admin-detail"><div className="admin-detail-label">Category / Platform</div><div className="admin-detail-value">{inspectingProduct.category || '—'} / {inspectingProduct.platform || '—'}</div></div><div className="admin-detail"><div className="admin-detail-label">Product type</div><div className="admin-detail-value">{inspectingProduct.productType || '—'}</div></div><div className="admin-detail"><div className="admin-detail-label">Delivery / duration</div><div className="admin-detail-value">{inspectingProduct.deliveryMethod || '—'} / {inspectingProduct.subscriptionDuration || '—'}</div></div><div className="admin-detail"><div className="admin-detail-label">Units sold</div><div className="admin-detail-value">{Number(inspectingProduct.sold) || 0}</div></div></div>
            {inspectingProduct.pictures?.length > 0 && <div className="admin-preview-gallery">{inspectingProduct.pictures.map((picture, index) => <div className="admin-preview-thumb" key={`${picture}-${index}`}><img src={assetUrl(picture)} alt={`${inspectingProduct.name} image ${index + 1}`} /></div>)}</div>}
            <div><div className="admin-label">Description</div><p className="page-description">{inspectingProduct.desc || 'No short description provided.'}</p><div className="admin-label" style={{ marginTop: 14 }}>Details</div><p className="page-description" style={{ whiteSpace: 'pre-line' }}>{inspectingProduct.fullDesc || 'No extended details provided.'}</p></div>
          </div>
          <footer className="admin-modal-footer"><button type="button" className="admin-button-secondary" onClick={() => setInspectingProduct(null)}>Close record</button><div className="page-actions"><Link className="admin-button-secondary" href={`/upload?id=${encodeURIComponent(String(inspectingProduct.id ?? inspectingProduct._id))}`}>Edit asset</Link><button type="button" className="admin-button" disabled={isUpdatingStock} onClick={() => void handleToggleStock(inspectingProduct)}>{isUpdatingStock ? 'Updating…' : inspectingProduct.inStock ? 'Mark unavailable' : 'Mark available'}</button></div></footer>
        </section>
      </div>}
      {deleteTarget && <div className="admin-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !deletingProductId) setDeleteTarget(null); }}><section className="admin-modal admin-confirm-dialog" role="dialog" tabIndex={-1} aria-modal="true" aria-labelledby="delete-product-title"><header className="admin-modal-header"><div><p className="page-kicker">Catalog action</p><h2 id="delete-product-title" className="section-title">Delete {deleteTarget.name}?</h2></div></header><div className="admin-modal-body"><p className="section-note">This permanently removes the product record from the catalog.</p></div><footer className="admin-modal-footer"><button type="button" className="admin-button-secondary" disabled={Boolean(deletingProductId)} onClick={() => setDeleteTarget(null)}>Cancel</button><button type="button" className="admin-button-danger" disabled={Boolean(deletingProductId)} onClick={() => void handleDeleteProduct()}>{deletingProductId ? 'Deleting…' : 'Confirm delete'}</button></footer></section></div>}
    </div>
  );
}
