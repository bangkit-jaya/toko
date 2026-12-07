import { useState } from "react";
import type { Product } from "../types";
import { compareProductNames, rupiah } from "../utils/warung";

interface CatalogPageProps {
  active: boolean;
  headerDate: string;
  products: Product[];
  onAddProduct: () => void;
  onImportGoogleSheet: () => void;
  onEditProduct: (product: Product) => void;
  onDeleteProduct: (product: Product) => void;
}

export function CatalogPage({
  active,
  headerDate,
  products,
  onAddProduct,
  onImportGoogleSheet,
  onEditProduct,
  onDeleteProduct,
}: CatalogPageProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filtered = [...products]
    .sort(compareProductNames)
    .filter((product) => product.name.toLowerCase().includes(normalizedQuery));

  return (
    <section className={`page-view ${active ? "active" : ""}`} id="page-katalog">
      <div className="page-heading page-heading-wrap catalog-heading">
        <div className="page-date-row">
          <time className="page-header-date" data-header-date>
            {headerDate}
          </time>
        </div>
        <div className="page-title-card heading-row catalog-header-card">
          <div className="catalog-title">
            <span
              className="catalog-logo page-title-logo"
              role="img"
              aria-label="Logo Bangkit Jaya"
            ></span>
            <div className="page-title-copy">
              <h1>Katalog</h1>
              <p>Daftar barang dan harga untuk transaksi</p>
            </div>
          </div>
          <button className="primary-button" id="addProductButton" onClick={onAddProduct}>
            <span>＋</span> Tambah produk
          </button>
        </div>
        <div className="catalog-below-header-actions">
          <button
            type="button"
            className="secondary-button catalog-sheets-button"
            id="importSheetsButton"
            onClick={onImportGoogleSheet}
          >
            Impor Google Sheet
          </button>
        </div>
      </div>

      <section className="panel catalog-panel">
        <div className="catalog-toolbar">
          <div>
            <h2>Daftar referensi</h2>
            <p>Nama, satuan, dan harga untuk input transaksi</p>
          </div>
          <label className="search-box">
            <span>⌕</span>
            <input
              id="catalogSearch"
              type="search"
              placeholder="Cari nama produk..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </label>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>NAMA BARANG</th>
                <th>SATUAN</th>
                <th>HARGA SATUAN</th>
              </tr>
            </thead>
            <tbody id="catalogRows">
              {filtered.length ? (
                filtered.map((product) => (
                  <tr
                    key={product.id}
                    className={
                      product.transactionType === "Pengeluaran"
                        ? "catalog-row-expense"
                        : undefined
                    }
                  >
                    <td data-label="Nama barang">
                      <div className="product-name-cell">
                        <strong>{product.name}</strong>
                      </div>
                    </td>
                    <td data-label="Satuan">{product.unit}</td>
                    <td data-label="Harga satuan">
                      <div className="catalog-price-actions">
                        <strong className="catalog-price-value">{rupiah(product.price)}</strong>
                        <div className="catalog-row-actions">
                          <button
                            type="button"
                            className="catalog-action edit"
                            onClick={() => onEditProduct(product)}
                            aria-label={`Edit ${product.name}`}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="catalog-action delete"
                            onClick={() => onDeleteProduct(product)}
                            aria-label={`Hapus ${product.name}`}
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={3} className="empty-table">
                    {products.length
                      ? "Barang tidak ditemukan."
                      : "Katalog masih kosong. Tambahkan referensi barang untuk mempercepat input transaksi."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}
