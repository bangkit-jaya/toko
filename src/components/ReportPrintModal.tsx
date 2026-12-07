import type { ReportData } from "../types";
import { formatDate, formatTime, rupiah } from "../utils/warung";

interface ReportPrintModalProps {
  report: ReportData | null;
  onClose: () => void;
  onShowToast: (msg: string) => void;
}

export function ReportPrintModal({ report, onClose, onShowToast }: ReportPrintModalProps) {
  const open = Boolean(report);

  const handleBrowserPrint = () => {
    if (!report) return;
    document.body.classList.add("printing-report");

    let printDialogOpened = false;
    const markOpened = () => {
      printDialogOpened = true;
    };
    const cleanup = () => {
      document.body.classList.remove("printing-report");
      window.removeEventListener("afterprint", cleanup);
      window.removeEventListener("beforeprint", markOpened);
    };

    window.addEventListener("beforeprint", markOpened, { once: true });
    window.addEventListener("afterprint", cleanup);

    try {
      window.focus();
      window.print();
    } catch {
      // Fallback handled below if print dialog did not trigger
    }

    if (!printDialogOpened) {
      const paper = document.getElementById("reportPrintPaper");
      if (paper) {
        const frame = document.createElement("iframe");
        frame.setAttribute("aria-hidden", "true");
        frame.style.position = "fixed";
        frame.style.right = "0";
        frame.style.bottom = "0";
        frame.style.width = "0";
        frame.style.height = "0";
        frame.style.border = "0";
        document.body.appendChild(frame);

        const doc = frame.contentDocument || frame.contentWindow?.document;
        if (doc && frame.contentWindow) {
          const printStyles = `
            @page { size: A4 portrait; margin: 7mm 8mm; }
            * { box-sizing: border-box; }
            body { margin: 0; font-family: Arial, sans-serif; color: #0a0a0a; background: #fff; }
            .report-print-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-bottom: 4px; border-bottom: 1.5px solid #073399; }
            .report-print-brand { display: flex; align-items: center; gap: 6px; min-width: 0; }
            .report-print-logo-mark { width: 22px; height: 22px; flex: none; border-radius: 5px; border: 1px solid #dbeafe; background: #fff url("${window.location.origin}/assets/aistudio/logo_c1b523d5.jpg") 50% 42% / 245% no-repeat; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            .report-print-store { display: block; color: #073399; font-size: 10.5px; font-weight: 800; line-height: 1.1; }
            .report-print-address { display: block; color: #475569; font-size: 7.5px; line-height: 1.1; margin-top: 1px; }
            .report-print-date { margin: 0 0 0 auto; text-align: right; font-size: 8.5px; font-weight: 700; color: #1f2937; max-width: 55%; line-height: 1.2; }
            .report-print-summary-line { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin: 4px 0 5px; font-size: 8.5px; color: #1f2937; white-space: nowrap; }
            .report-print-summary-line strong { font-weight: 800; }
            .amount-in { color: #065f46; }
            .amount-out { color: #991b1b; }
            table { width: 100%; border-collapse: collapse; }
            thead { background: #eef4ff; border-top: 1.5px solid #073399; border-bottom: 1.5px solid #073399; }
            th { padding: 2.5px 4px; font-size: 7.5px; font-weight: 800; text-align: left; white-space: nowrap; line-height: 1.15; }
            td { padding: 1.8px 4px; font-size: 7.5px; line-height: 1.15; border-bottom: 1px solid #cbd5e1; vertical-align: middle; }
            td:nth-child(1), td:nth-child(2), td:nth-child(4), td:nth-child(5), td:nth-child(6) { white-space: nowrap; }
            th:not(:last-child), td:not(:last-child) { border-right: 1px solid #cbd5e1; }
            th:last-child, td:last-child { text-align: right; white-space: nowrap; }
          `;
          doc.open();
          doc.write(`<!doctype html><html><head><title>Laporan PD Bangkit Jaya</title><style>${printStyles}</style></head><body>${paper.innerHTML}</body></html>`);
          doc.close();
          try {
            frame.contentWindow.addEventListener("beforeprint", markOpened, { once: true });
            frame.contentWindow.focus();
            frame.contentWindow.print();
          } catch {
            // Ignored; toast below will inform user if blocked
          }
        }
        window.setTimeout(() => {
          frame.remove();
        }, 2000);
      }
    }

    window.setTimeout(() => {
      if (!printDialogOpened) {
        cleanup();
        onShowToast(
          "Dialog printer diblokir di mode pratinjau ini. Buka aplikasi di tab browser baru untuk langsung mencetak."
        );
      }
    }, 600);

    window.setTimeout(cleanup, 10000);
  };

  return (
    <div
      className={`modal-backdrop ${open ? "open" : ""}`}
      id="reportPrintModal"
      aria-hidden={!open}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-card report-print-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reportPrintModalTitle"
      >
        <div className="modal-heading">
          <div>
            <p className="eyebrow">PRATINJAU CETAK</p>
            <h2 id="reportPrintModalTitle">Laporan Toko</h2>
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

        {report && (
          <div className="report-print-viewport">
            <div className="report-print-paper" id="reportPrintPaper">
              <div className="report-print-header">
                <div className="report-print-brand">
                  <span
                    className="report-print-logo-mark"
                    role="img"
                    aria-label="Logo PD Bangkit Jaya"
                  ></span>
                  <div className="report-print-title-block">
                    <strong className="report-print-store">PD BANGKIT JAYA</strong>
                    <small className="report-print-address">
                      Blok Kedungkacip, Tanjungkerta, Kroya, Indramayu
                    </small>
                  </div>
                </div>
                <p className="report-print-date">{report.periodLabel}</p>
              </div>

              <div className="report-print-summary-line">
                <span>
                  Total masuk: <strong className="amount-in">{rupiah(report.income)}</strong>
                </span>
                <span>
                  Total keluar: <strong className="amount-out">{rupiah(report.expense)}</strong>
                </span>
                <span>
                  Selisih: <strong>{rupiah(report.net)}</strong>
                </span>
              </div>

              <table className="report-print-table">
                <thead>
                  <tr>
                    <th>WAKTU</th>
                    <th>JENIS</th>
                    <th>BARANG / KEPERLUAN</th>
                    <th>JUMLAH</th>
                    <th>HARGA</th>
                    <th>TOTAL</th>
                  </tr>
                </thead>
                <tbody>
                  {report.details.length ? (
                    report.details.map((detail, index) => (
                      <tr key={`${detail.date}-${index}`}>
                        <td>
                          {formatDate(detail.date)} · {formatTime(detail.date)}
                        </td>
                        <td>{detail.type}</td>
                        <td>{detail.name}</td>
                        <td>
                          {Number(detail.quantity).toLocaleString("id-ID")} {detail.unit}
                        </td>
                        <td>{rupiah(detail.price)}</td>
                        <td>
                          <strong>{rupiah(detail.total)}</strong>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="empty-table">
                        Belum ada rincian barang pada periode ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="modal-actions report-modal-actions">
          <button type="button" className="secondary-button" onClick={onClose}>
            Tutup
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
