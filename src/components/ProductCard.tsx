'use client';

import Image from 'next/image';
import { useState } from 'react';
import { assetUrl } from '@/lib/api';
import { useAdminDialog } from '@/lib/useAdminDialog';

export type Product = {
  id?: number | string;
  _id?: string;
  name: string;
  price: number;
  desc: string;
  fullDesc: string;
  category: string;
  productType: string;
  platform: string;
  subscriptionDuration?: string;
  deliveryMethod?: string;
  views: number;
  stars: number;
  sold: number;
  stock: number;
  pictures: string[];
  inStock: boolean;
};

type ProductCardProps = {
  product: Product;
  onDelete: (productId: string) => void;
  onInspect?: (product: Product) => void;
};

export default function ProductCard({ product, onDelete, onInspect }: ProductCardProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const productId = (product.id ?? product._id)?.toString() || '';
  useAdminDialog(showConfirmation, () => setShowConfirmation(false));

  const confirmDelete = async () => {
    if (isDeleting || !productId) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await onDelete(productId);
      setShowConfirmation(false);
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Could not remove this product.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <article className="admin-panel" style={{ overflow: 'hidden' }}>
      <button type="button" onClick={() => onInspect?.(product)} className="admin-button-quiet" style={{ display: 'block', width: '100%', padding: 0, border: 0, textAlign: 'left' }} aria-label={`Inspect ${product.name}`}>
        {product.pictures?.[0] ? <Image src={assetUrl(product.pictures[0])} alt={product.name} width={640} height={420} style={{ display: 'block', width: '100%', aspectRatio: '4 / 3', objectFit: 'cover' }} /> : <div className="admin-preview-image">No product image</div>}
      </button>
      <div className="admin-panel-body">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}><div><span className="admin-chip admin-chip-gold">{product.category}</span><h2 className="section-title" style={{ marginTop: 10 }}>{product.name}</h2></div><span className="table-number">{Number(product.price).toLocaleString()} DZD</span></div>
        <p className="section-note">{product.desc}</p>
        <div className="admin-panel-header" style={{ padding: '12px 0 0', marginTop: 14 }}><span className="table-secondary">Stock {product.stock} · Sold {product.sold || 0}</span><div className="page-actions"><button type="button" className="admin-button-quiet" onClick={() => onInspect?.(product)}>Inspect</button><button type="button" className="admin-button-danger" onClick={() => { setDeleteError(null); setShowConfirmation(true); }}>Remove</button></div></div>
      </div>
      {showConfirmation && <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !isDeleting) setShowConfirmation(false); }}><section className="admin-modal" role="dialog" tabIndex={-1} aria-modal="true" aria-labelledby="delete-product-title"><header className="admin-modal-header"><div><p className="page-kicker">Catalog action</p><h3 id="delete-product-title" className="section-title">Remove {product.name}?</h3></div></header><div className="admin-modal-body"><p className="section-note">This removes the product record using the existing catalog delete action.</p>{deleteError && <div className="admin-alert" role="alert">{deleteError}</div>}</div><footer className="admin-modal-footer"><button type="button" className="admin-button-secondary" disabled={isDeleting} onClick={() => setShowConfirmation(false)}>Cancel</button><button type="button" className="admin-button-danger" disabled={isDeleting} onClick={() => void confirmDelete()}>{isDeleting ? 'Removing…' : 'Confirm remove'}</button></footer></section></div>}
    </article>
  );
}
