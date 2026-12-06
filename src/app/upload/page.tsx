'use client';

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import { apiUrl, assetUrl, authHeaders } from '@/lib/api';
import { useAdminDialog } from '@/lib/useAdminDialog';
import { useToast } from '@/components/ToastProvider';

interface ProductRecord {
  id?: string | number;
  name?: string;
  price?: number;
  category?: string;
  platform?: string;
  desc?: string;
  fullDesc?: string;
  productType?: string;
  subscriptionDuration?: string;
  deliveryMethod?: string;
  stock?: number;
  inStock?: boolean;
  pictures?: string[];
}

export default function UploadProductPage() {
  const router = useRouter();
  const { notify } = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const previewObjectUrls = useRef<string[]>([]);
  const submissionInFlight = useRef(false);
  const editProductRequestRef = useRef<Promise<ProductRecord> | null>(null);
  const [loadEditVersion, setLoadEditVersion] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingProduct, setIsLoadingProduct] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewImages, setPreviewImages] = useState<string[]>([]);
  const [existingImages, setExistingImages] = useState<string[]>([]);
  const [uploadedProduct, setUploadedProduct] = useState<ProductRecord | null>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [requestedEditId, setRequestedEditId] = useState<string | null>(null);
  const [previewStock, setPreviewStock] = useState('20');
  const [previewName, setPreviewName] = useState('');
  const [previewPrice, setPreviewPrice] = useState('');
  const [previewCategory, setPreviewCategory] = useState('Streaming');
  const [previewPlatform, setPreviewPlatform] = useState('');
  const [previewDesc, setPreviewDesc] = useState('');
  const isEditing = Boolean(editingId || requestedEditId);
  useAdminDialog(Boolean(selectedImage), () => setSelectedImage(null));

  useEffect(() => () => {
    previewObjectUrls.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  useEffect(() => {
    const productId = new URLSearchParams(window.location.search).get('id');
    if (!productId) return;
    setRequestedEditId(productId);
    let active = true;
    setError(null);
    setIsLoadingProduct(true);
    const request = editProductRequestRef.current || (async () => {
        const response = await fetch(apiUrl(`/api/products/${productId}`), { headers: authHeaders() });
        const data = await response.json().catch(() => null);
        if (!response.ok || data?.success === false || !data?.product) throw new Error(data?.message || `Could not load this product for editing (HTTP ${response.status}).`);
        return data.product as ProductRecord;
      })();
    editProductRequestRef.current = request;
    request.then((product) => {
        if (!active || !formRef.current) return;
        setEditingId(productId);
        setPreviewName(product.name || '');
        setPreviewPrice(String(product.price ?? ''));
        setPreviewCategory(product.category || 'Streaming');
        setPreviewPlatform(product.platform || '');
        setPreviewDesc(product.desc || '');
        setPreviewStock(String(product.stock ?? 0));
        const images = (product.pictures || []).map(assetUrl);
        setExistingImages(images);
        setPreviewImages(images);
        for (const [fieldName, value] of Object.entries({
          productType: product.productType,
          subscriptionDuration: product.subscriptionDuration,
          deliveryMethod: product.deliveryMethod,
          fullDesc: product.fullDesc,
          stock: product.stock ?? 0,
          inStock: product.inStock,
        })) {
          const field = formRef.current.elements.namedItem(fieldName) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null;
          if (!field) continue;
          if (fieldName === 'inStock' && field instanceof HTMLInputElement) field.checked = Boolean(value);
          else field.value = String(value ?? '');
        }
      }).catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load this product.');
      }).finally(() => {
        if (editProductRequestRef.current === request) editProductRequestRef.current = null;
        if (active) setIsLoadingProduct(false);
      });
    return () => { active = false; };
  }, [loadEditVersion]);

  const clearGeneratedPreviews = () => {
    previewObjectUrls.current.forEach((url) => URL.revokeObjectURL(url));
    previewObjectUrls.current = [];
  };

  const handleImageChange = (event: ChangeEvent<HTMLInputElement>) => {
    clearGeneratedPreviews();
    const files = Array.from(event.target.files || []).filter((file) => file.type.startsWith('image/'));
    const urls = files.map((file) => URL.createObjectURL(file));
    previewObjectUrls.current = urls;
    setPreviewImages(urls.length ? urls : existingImages);
  };

  const resetImageSelection = () => {
    const input = formRef.current?.elements.namedItem('pictures') as HTMLInputElement | null;
    if (input) input.value = '';
    clearGeneratedPreviews();
    setPreviewImages(existingImages);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submissionInFlight.current) return;
    submissionInFlight.current = true;
    setIsSubmitting(true);
    setError(null);
    setUploadedProduct(null);
    try {
      const formData = new FormData(event.currentTarget);
      const response = await fetch(
        editingId ? apiUrl(`/api/products/${editingId}`) : apiUrl('/api/products/upload'),
        { method: editingId ? 'PUT' : 'POST', headers: authHeaders(), body: formData },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.success === false) {
        throw new Error(data?.message || `Asset save failed (HTTP ${response.status}).`);
      }
      if (!data?.product) throw new Error('The server response did not include the saved asset.');
      if (editingId) {
        notify('Asset updated successfully.', 'success');
        router.push('/products');
        return;
      }
      notify('Asset registered successfully.', 'success');
      setUploadedProduct(data.product);
      formRef.current?.reset();
      clearGeneratedPreviews();
      setExistingImages([]);
      setPreviewImages([]);
      setPreviewName('');
      setPreviewPrice('');
      setPreviewCategory('Streaming');
      setPreviewDesc('');
      setPreviewPlatform('');
      setPreviewStock('20');
    } catch (submitError) {
      notify(submitError instanceof Error ? submitError.message : 'Asset save failed. Please review the form and retry.', 'error');
    } finally {
      submissionInFlight.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="admin-layout">
      <Navbar />
      <main className="admin-main">
        <header className="page-header"><div><p className="page-kicker">Inventory / Asset workflow</p><h1 className="page-title">{isEditing ? 'Edit asset' : 'Ingest asset'}</h1><p className="page-description">Register or update digital product details and supporting images.</p></div><div className="page-actions"><Link href="/products" className="admin-button-secondary">Back to inventory</Link></div></header>

        {error && <div className="admin-alert admin-section" role="alert"><span><strong>Could not load asset</strong><br />{error}</span><div className="page-actions"><button type="button" className="admin-button-secondary" onClick={() => { setError(null); setLoadEditVersion((version) => version + 1); }}>Retry</button><button type="button" className="admin-button-quiet" onClick={() => setError(null)}>Dismiss</button></div></div>}
        {isLoadingProduct && <div className="admin-state admin-section" role="status">Loading asset details…</div>}

        <div className="admin-section admin-split-grid">
          <form ref={formRef} onSubmit={handleSubmit} className="admin-panel admin-panel-body" aria-label="Asset information form">
            <section className="admin-form-section">
              <h2 className="admin-form-section-title">01 / Asset information</h2>
              <p className="admin-help" style={{ marginTop: -8, marginBottom: 14 }}>Identify the record and set the returned catalog stock quantity.</p>
              <div className="admin-form-grid">
                <label className="admin-field" style={{ gridColumn: '1 / -1' }}><span className="admin-label">Product name *</span><input className="admin-input" type="text" id="name" name="name" required value={previewName} onChange={(event) => setPreviewName(event.target.value)} placeholder="Product or license name" /></label>
                <label className="admin-field"><span className="admin-label">Remaining stock *</span><input className="admin-input" type="number" id="stock" name="stock" min="0" step="1" required value={previewStock} onChange={(event) => setPreviewStock(event.target.value)} /></label>
                <label className="admin-field"><span className="admin-label">Price (DZD) *</span><input className="admin-input" type="number" id="price" name="price" min="0.01" step="0.01" required value={previewPrice} onChange={(event) => setPreviewPrice(event.target.value)} placeholder="0.00" /></label>
              </div>
            </section>

            <section className="admin-form-section">
              <h2 className="admin-form-section-title">02 / Product details</h2>
              <div className="admin-form-grid">
                <label className="admin-field"><span className="admin-label">Category *</span><select className="admin-select" id="category" name="category" required value={previewCategory} onChange={(event) => setPreviewCategory(event.target.value)}><option value="Streaming">Streaming</option><option value="Gaming">Gaming</option><option value="Software">Software</option><option value="Other">Other</option></select></label>
                <label className="admin-field"><span className="admin-label">Product type *</span><select className="admin-select" id="productType" name="productType" required defaultValue="account"><option value="account">Account</option><option value="subscription">Subscription</option><option value="license">License</option><option value="gift-card">Gift Card</option></select></label>
                <label className="admin-field"><span className="admin-label">Platform *</span><input className="admin-input" type="text" id="platform" name="platform" required value={previewPlatform} onChange={(event) => setPreviewPlatform(event.target.value)} placeholder="Platform or service" /></label>
                <label className="admin-field"><span className="admin-label">Subscription duration</span><select className="admin-select" id="subscriptionDuration" name="subscriptionDuration" defaultValue="N/A"><option value="N/A">N/A</option><option value="1-month">1 month</option><option value="3-months">3 months</option><option value="6-months">6 months</option><option value="1-year">1 year</option><option value="lifetime">Lifetime</option></select></label>
                <label className="admin-field"><span className="admin-label">Delivery method</span><select className="admin-select" id="deliveryMethod" name="deliveryMethod" defaultValue="email"><option value="email">Email</option><option value="instant">Instant</option><option value="manual">Manual</option></select></label>
                <label className="admin-field" style={{ alignContent: 'end' }}><span className="admin-label">Availability</span><span style={{ display: 'flex', minHeight: 39, alignItems: 'center', gap: 9 }}><input type="checkbox" id="inStock" name="inStock" defaultChecked disabled={isEditing} /><span className="admin-help">{isEditing ? 'Availability follows remaining stock' : 'Set immediately available'}</span></span></label>
                <label className="admin-field" style={{ gridColumn: '1 / -1' }}><span className="admin-label">Short description *</span><input className="admin-input" type="text" id="desc" name="desc" required value={previewDesc} onChange={(event) => setPreviewDesc(event.target.value)} placeholder="Brief catalog description" /></label>
                <label className="admin-field" style={{ gridColumn: '1 / -1' }}><span className="admin-label">Full details {isEditing ? '' : '*'}</span><textarea className="admin-textarea" id="fullDesc" name="fullDesc" required={!isEditing} placeholder="Additional product details or delivery notes" /></label>
              </div>
            </section>

            <section className="admin-form-section">
              <h2 className="admin-form-section-title">03 / File and image selection</h2>
              <label className="admin-field"><span className="admin-label">Product images {isEditing ? '' : '*'}</span><input className="admin-input" style={{ padding: 7 }} type="file" id="pictures" name="pictures" accept="image/*" multiple required={!isEditing} onChange={handleImageChange} aria-describedby="picture-help" /><span id="picture-help" className="admin-help">Select image files. Existing images remain in place when you do not choose replacements while editing.</span></label>
              {previewImages.length > 0 && <div className="admin-preview-gallery">{previewImages.map((preview, index) => <button key={`${preview}-${index}`} type="button" className="admin-preview-thumb" onClick={() => setSelectedImage(preview)} aria-label={`Preview image ${index + 1}`}><img src={preview} alt={`${previewName || 'Asset'} image ${index + 1}`} /></button>)}</div>}
              {previewImages.length > 0 && <button className="admin-button-quiet" type="button" style={{ marginTop: 10 }} onClick={resetImageSelection}>Clear selected files</button>}
            </section>

            <section className="admin-form-section">
              <h2 className="admin-form-section-title">04 / Submission and feedback</h2>
              <p className="admin-help" style={{ margin: '0 0 14px' }}>Required fields are checked before the existing upload request is sent.</p>
              <div className="page-actions"><button className="admin-button" type="submit" disabled={isSubmitting || isLoadingProduct || Boolean(requestedEditId && !editingId)} aria-busy={isSubmitting}>{isSubmitting && <span className="admin-button-spinner" aria-hidden="true" />}{isSubmitting ? (editingId ? 'Saving…' : 'Registering…') : isEditing ? 'Save asset changes' : 'Register asset'}</button>{isEditing && <Link className="admin-button-secondary" href="/products">Cancel edit</Link>}</div>
            </section>
          </form>

          <aside style={{ display: 'grid', gap: 14 }}>
            <section className="admin-panel">
              <div className="admin-panel-header"><div><h2 className="section-title">Live preview</h2><p className="section-note">Current values from this form.</p></div></div>
              <div className="admin-panel-body">
                <div className="admin-preview">
                  {previewImages[0] ? <img className="admin-preview-image" src={previewImages[0]} alt="Primary asset preview" /> : <div className="admin-preview-image">Image preview</div>}
                  <div style={{ padding: 14 }}><span className="admin-chip admin-chip-gold">{previewCategory || 'Category'}</span><div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginTop: 12 }}><strong className="table-primary">{previewName || 'Untitled asset'}</strong><span className="table-number">{previewPrice ? Number(previewPrice).toLocaleString() : '0'} DZD</span></div><p className="page-description">{previewDesc || 'The short description will appear here.'}</p><div className="admin-detail-grid" style={{ marginTop: 12 }}><div className="admin-detail"><div className="admin-detail-label">Platform</div><div className="admin-detail-value">{previewPlatform || '—'}</div></div><div className="admin-detail"><div className="admin-detail-label">Stock</div><div className="admin-detail-value">{previewStock || '0'}</div></div></div></div>
                </div>
              </div>
            </section>

            {uploadedProduct && <section className="admin-panel"><div className="admin-panel-header"><div><h2 className="section-title">Submission receipt</h2><p className="section-note">Details returned after saving.</p></div><span className="admin-chip admin-chip-gold">Saved</span></div><div className="admin-panel-body" style={{ display: 'grid', gap: 11 }}><div><div className="admin-label">Record</div><div className="admin-detail-value">#{uploadedProduct.id ?? '—'}</div></div><div><div className="admin-label">Name</div><div className="admin-detail-value">{uploadedProduct.name || '—'}</div></div><div><div className="admin-label">Price</div><div className="admin-detail-value">{uploadedProduct.price ?? '—'} DZD</div></div><div><div className="admin-label">Category</div><div className="admin-detail-value">{uploadedProduct.category || '—'}</div></div><div className="page-actions"><Link className="admin-button-secondary" href="/products">View inventory</Link><button className="admin-button-quiet" onClick={() => setUploadedProduct(null)}>Clear receipt</button></div></div></section>}
          </aside>
        </div>
      </main>
      <footer className="admin-footer"><span>Velurian · Asset workflow</span><span>Protected administrator session</span></footer>

      {selectedImage && <div className="admin-modal-backdrop" role="presentation" onMouseDown={() => setSelectedImage(null)}><div className="admin-modal" role="dialog" tabIndex={-1} aria-modal="true" aria-label="Image preview" onMouseDown={(event) => event.stopPropagation()}><header className="admin-modal-header"><span className="section-title">Image preview</span><button type="button" className="admin-button-quiet" onClick={() => setSelectedImage(null)}>Close</button></header><div className="admin-modal-body"><img src={selectedImage} alt="Selected asset preview" style={{ display: 'block', width: '100%', maxHeight: '70vh', objectFit: 'contain' }} /></div></div></div>}
    </div>
  );
}
