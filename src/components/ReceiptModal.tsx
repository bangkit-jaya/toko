import { useRef } from "react";
import logoUrl from "../assets/aistudio/logo_c1b523d5.jpg";
import type { TransactionItem, TransactionType } from "../types";
import { downloadReceiptPdf } from "../utils/pdfReport";
import { formatDate, formatTime, rupiah } from "../utils/warung";

export interface ReceiptPreviewData {
  type: TransactionType;
  date: Date;
  items: TransactionItem[];
  total: number;
  cashValid: boolean;
  received: number;
  change: number;
  shortage: number;
}

interface ReceiptModalProps {
  receipt: ReceiptPreviewData | null;
  onClose: () => void;
  onShowToast: (msg: string) => void;
}

export function ReceiptModal({ receipt, onClose, onShowToast }: ReceiptModalProps) {
  const logoRef = useRef<HTMLImageElement | null>(null);
  const open = Boolean(receipt);

  const handleBrowserPrint = () => {
    if (!receipt) return;
    document.body.classList.add("printing-receipt");
    const cleanup = () => {
      document.body.classList.remove("printing-receipt");
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.print();
    window.setTimeout(cleanup, 1500);
  };

  return (
    <div
      className={`modal-backdrop ${open ? "open" : ""}`}
      id="receiptPrintModal"
      aria-hidden={!open}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-card receipt-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="receiptModalTitle"
      >
        <div className="modal-heading">
          <div>
            <p className="eyebrow">NOTA STRUK 58MM</p>
            <h2 id="receiptModalTitle">
              {receipt?.type === "Pengeluaran"
                ? "Rincian pengeluaran"
                : "Nota belanjaan"}
            </h2>
          </div>
          <button
            type="button"
            className="modal-close"
            aria-label="Tutup"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        {receipt && (
          <div className="receipt-roll-viewport">
            <div className="receipt-paper thermal-58" id="receiptPrintPaper">
              <div className="thermal-header">
                <img
                  ref={logoRef}
                  src={logoUrl}
                  alt=""
                  hidden
                />
                <span
                  className="thermal-logo-mark"
                  role="img"
                  aria-label="Logo PD Bangkit Jaya"
                ></span>
                <strong className="thermal-store-name">PD BANGKIT JAYA</strong>
                <small className="thermal-address">
                  Blok Kedungkacip, Tanjungkerta
                  <br />
                  Kroya, Indramayu
                </small>
              </div>

              <div className="thermal-divider"></div>

              <div className="thermal-meta-row">
                <span>
                  {receipt.type === "Pengeluaran"
                    ? "RINCIAN PENGELUARAN"
                    : "NOTA BELANJAAN"}
                </span>
                <span>{receipt.items.length} item</span>
              </div>
              <div className="thermal-meta-date">
                {formatDate(receipt.date)} {formatTime(receipt.date)}
              </div>

              <div className="thermal-divider"></div>

              <ul className="thermal-items-list">
                {receipt.items.map((item, idx) => (
                  <li key={`${item.name}-${idx}`} className="thermal-item">
                    <div className="thermal-item-name">{item.name}</div>
                    <div className="thermal-item-calc">
                      <span>
                        {Number(item.quantity).toLocaleString("id-ID")} {item.unit} x{" "}
                        {Number(item.price).toLocaleString("id-ID")}
                      </span>
                      <strong>{rupiah(item.total)}</strong>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="thermal-divider"></div>

              <div className="thermal-totals">
                <div className="thermal-total-row grand">
                  <span>TOTAL</span>
                  <strong>{rupiah(receipt.total)}</strong>
                </div>
                {receipt.type === "Pemasukan" && receipt.cashValid && (
                  <>
                    <div className="thermal-total-row">
                      <span>TUNAI</span>
                      <span>{rupiah(receipt.received)}</span>
                    </div>
                    {receipt.change > 0 && (
                      <div className="thermal-total-row bold">
                        <span>KEMBALIAN</span>
                        <strong>{rupiah(receipt.change)}</strong>
                      </div>
                    )}
                    {receipt.shortage > 0 && (
                      <div className="thermal-total-row bold">
                        <span>KURANG (BON)</span>
                        <strong>{rupiah(receipt.shortage)}</strong>
                      </div>
                    )}
                    {receipt.change === 0 && receipt.shortage === 0 && (
                      <div className="thermal-total-row">
                        <span>STATUS</span>
                        <span>UANG PAS</span>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="thermal-divider"></div>

              <p className="thermal-footer">
                Terima kasih telah berbelanja
                <br />
                di PD Bangkit Jaya
              </p>
            </div>
          </div>
        )}

        <div className="modal-actions receipt-modal-actions">
          <button type="button" className="secondary-button" onClick={onClose}>
            Tutup
          </button>
          <button
            type="button"
            className="secondary-button"
            onClick={() =>
              receipt && downloadReceiptPdf(receipt, logoRef.current, onShowToast)
            }
          >
            Unduh PDF (58mm)
          </button>
          <button
            type="button"
            className="primary-button"
            onClick={handleBrowserPrint}
          >
            🖨 Print sekarang
          </button>
        </div>
      </div>
    </div>
  );
}
