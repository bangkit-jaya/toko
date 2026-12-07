import { useEffect, useRef, useState } from "react";
import type { TransactionItem } from "../types";
import { rupiah } from "../utils/warung";

interface BonModalProps {
  open: boolean;
  items: TransactionItem[];
  existingNames?: string[];
  onClose: () => void;
  onConfirm: (customerName: string) => void;
  onShowToast: (msg: string) => void;
}

export function BonModal({
  open,
  items,
  existingNames = [],
  onClose,
  onConfirm,
  onShowToast,
}: BonModalProps) {
  const [name, setName] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setName("");
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      onShowToast("Masukkan nama pembeli untuk catatan bon.");
      inputRef.current?.focus();
      return;
    }
    onConfirm(trimmed);
  };

  return (
    <div
      className={`modal-backdrop ${open ? "open" : ""}`}
      id="bonModal"
      aria-hidden={!open}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form className="modal-card" id="bonForm" onSubmit={handleSubmit}>
        <div className="modal-heading">
          <div>
            <p className="eyebrow">CATATAN BON</p>
            <h2>Keterangan pembeli</h2>
          </div>
          <button
            type="button"
            className="modal-close"
            id="closeBonModal"
            aria-label="Tutup"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <p className="bon-modal-help">
          Masukkan nama pembeli untuk menyimpan catatan bon dan transaksi ini.
        </p>
        <label>
          Nama pembeli
          <input
            ref={inputRef}
            name="name"
            list="bonCustomerNameList"
            required
            maxLength={80}
            placeholder="Contoh: Pak Budi"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <datalist id="bonCustomerNameList">
            {existingNames.map((existingName) => (
              <option key={existingName} value={existingName} />
            ))}
          </datalist>
        </label>
        <section className="bon-purchase-details" aria-labelledby="bonPurchaseHeading">
          <h3 id="bonPurchaseHeading">Rincian barang yang dibeli</h3>
          <ul className="bon-purchase-list" id="bonPurchaseItems">
            {items.map((item, idx) => (
              <li key={`${item.name}-${idx}`}>
                <span>
                  {item.name}
                  <small>
                    {item.quantity.toLocaleString("id-ID")} {item.unit}
                  </small>
                </span>
                <strong>{rupiah(item.total)}</strong>
              </li>
            ))}
          </ul>
        </section>
        <div className="modal-actions">
          <button
            type="button"
            className="secondary-button"
            id="cancelBonModal"
            onClick={onClose}
          >
            Batal
          </button>
          <button className="primary-button" type="submit">
            Simpan bon &amp; transaksi
          </button>
        </div>
      </form>
    </div>
  );
}
