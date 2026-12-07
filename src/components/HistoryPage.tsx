import type { BonRecord, Transaction } from "../types";
import {
  formatTime,
  rupiah,
  transactionBonName,
  transactionTypeOf,
} from "../utils/warung";

interface HistoryPageProps {
  active: boolean;
  headerDate: string;
  transactions: Transaction[];
  bonRecords: BonRecord[];
}

export function HistoryPage({
  active,
  headerDate,
  transactions,
  bonRecords,
}: HistoryPageProps) {
  const itemRows = [...transactions]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .flatMap((transaction) => {
      const type = transactionTypeOf(transaction);
      const timeLabel = formatTime(transaction.date);
      const bonName =
        transaction.expenseKind === "bon"
          ? transactionBonName(transaction, bonRecords)
          : "";

      const items = transaction.items.length
        ? transaction.items
        : [
            {
              productId: null,
              name: bonName ? `Bon (${bonName})` : "Tanpa rincian",
              unit: "kali",
              quantity: 1,
              price: Number(transaction.total) || 0,
              total: Number(transaction.total) || 0,
            },
          ];

      return items.map((item, index) => {
        const rawName =
          transaction.expenseKind === "bon" && bonName
            ? `Bon (${bonName})`
            : item.name || "Barang";
        const itemName = rawName
          .replace(/^Bayar bon atas nama (.+?) \(cicilan\)$/i, "Bayar bon ($1) (cicilan)")
          .replace(/^Bayar bon atas nama (.+)$/i, "Bayar bon ($1)");

        const quantity = Number(item.quantity) || 0;
        const unit = item.unit || "pcs";
        const price = Number(item.price) || 0;
        const total = Number(item.total) || Math.round(quantity * price);
        const detailMeta =
          unit === "kali" && quantity === 1
            ? "1 kali"
            : `${quantity.toLocaleString("id-ID")} ${unit} × ${rupiah(price)}`;

        return {
          key: `${transaction.id}-${index}`,
          type,
          itemName,
          detailMeta,
          total,
          timeLabel,
        };
      });
    });

  return (
    <section className={`page-view ${active ? "active" : ""}`} id="page-riwayat">
      <div className="page-heading page-heading-wrap">
        <div className="page-date-row">
          <time className="page-header-date" data-header-date>
            {headerDate}
          </time>
        </div>
        <div className="page-title-card">
          <span
            className="section-page-logo page-title-logo"
            role="img"
            aria-label="Logo Bangkit Jaya"
          ></span>
          <div className="page-title-copy">
            <h1>Riwayat transaksi</h1>
            <p>Rincian item dari seluruh transaksi yang dicatat.</p>
          </div>
        </div>
      </div>

      <section className="panel history-panel">
        <div className="catalog-toolbar">
          <div>
            <h2>Rincian item</h2>
            <p id="historyCount">{itemRows.length} item</p>
          </div>
        </div>
        <div className="table-scroll">
          <table className="history-table">
            <thead>
              <tr>
                <th>JENIS</th>
                <th>RINCIAN ITEM</th>
                <th>TOTAL</th>
                <th>WAKTU</th>
              </tr>
            </thead>
            <tbody id="historyRows">
              {itemRows.length ? (
                itemRows.map((row) => (
                  <tr key={row.key}>
                    <td>
                      <span
                        className={`type-badge ${row.type === "Pemasukan" ? "income" : "expense"}`}
                      >
                        {row.type}
                      </span>
                    </td>
                    <td>
                      <div className="history-item-cell">
                        <strong>{row.itemName}</strong>
                        <small>{row.detailMeta}</small>
                      </div>
                    </td>
                    <td>
                      <strong className={row.type === "Pemasukan" ? "amount-in" : "amount-out"}>
                        {rupiah(row.total)}
                      </strong>
                    </td>
                    <td className="history-time-cell">{row.timeLabel}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="empty-table">
                    Belum ada rincian item.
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
