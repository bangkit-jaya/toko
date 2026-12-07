import { useEffect, useRef, useState } from "react";
import type { BonRecord, Transaction } from "../types";
import { PWAInstallButton } from "./PWAInstallButton";
import {
  formatDate,
  formatIntegerInputElement,
  localDateKey,
  parseIntegerAmount,
  rupiah,
  transactionTypeOf,
  transactionValue,
} from "../utils/warung";

interface DashboardPageProps {
  active: boolean;
  headerDate: string;
  todayKey: string;
  transactions: Transaction[];
  bonRecords: BonRecord[];
  onRecordBonPayment: (bonId: string, amount: number) => boolean;
  onShowToast: (msg: string) => void;
}

type PieSliceId = "income" | "expense" | "bon";

function polarToCartesian(cx: number, cy: number, r: number, angleInDegrees: number) {
  const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(angleInRadians),
    y: cy + r * Math.sin(angleInRadians),
  };
}

function describePieSlice(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
): string {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? "0" : "1";
  return [
    "M",
    cx,
    cy,
    "L",
    start.x,
    start.y,
    "A",
    r,
    r,
    0,
    largeArcFlag,
    0,
    end.x,
    end.y,
    "Z",
  ].join(" ");
}

export function DashboardPage({
  active,
  headerDate,
  todayKey,
  transactions,
  bonRecords,
  onRecordBonPayment,
  onShowToast,
}: DashboardPageProps) {
  const [bonModes, setBonModes] = useState<Record<string, "" | "full" | "partial">>({});
  const [bonAmounts, setBonAmounts] = useState<Record<string, string>>({});
  const [selectedPieSlice, setSelectedPieSlice] = useState<PieSliceId | null>(null);
  const installmentInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const cashflowScrollRef = useRef<HTMLDivElement | null>(null);

  const currentDayKey = todayKey;
  const now = new Date();
  const monthKey = currentDayKey.slice(0, 7);
  const monthTransactions = transactions.filter(
    (transaction) => localDateKey(transaction.date).slice(0, 7) === monthKey
  );
  const monthIncomeTransactions = monthTransactions.filter(
    (transaction) => transactionTypeOf(transaction) === "Pemasukan"
  );
  const monthExpenseTransactions = monthTransactions.filter(
    (transaction) =>
      transactionTypeOf(transaction) === "Pengeluaran" && transaction.expenseKind !== "bon"
  );
  const monthBonTransactions = monthTransactions.filter(
    (transaction) =>
      transactionTypeOf(transaction) === "Pengeluaran" && transaction.expenseKind === "bon"
  );
  const monthIncome = monthIncomeTransactions.reduce(
    (sum, transaction) => sum + transactionValue(transaction),
    0
  );
  const monthExpense = monthExpenseTransactions.reduce(
    (sum, transaction) => sum + transactionValue(transaction),
    0
  );
  const monthBonIssued = monthBonTransactions.reduce(
    (sum, transaction) => sum + transactionValue(transaction),
    0
  );
  const monthTotalExpense = monthExpense + monthBonIssued;
  const monthBon = bonRecords.reduce((sum, record) => sum + record.amount, 0);

  const amountForDay = (dateKey: string, type: "Pemasukan" | "Pengeluaran") =>
    transactions
      .filter(
        (transaction) =>
          localDateKey(transaction.date) === dateKey && transactionTypeOf(transaction) === type
      )
      .reduce((sum, transaction) => sum + transactionValue(transaction), 0);

  const todayIncome = amountForDay(currentDayKey, "Pemasukan");
  const monthLabel = new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
  }).format(now);

  const [currentYear, currentMonth] = monthKey.split("-").map(Number);
  const daysInMonth = new Date(currentYear, currentMonth, 0).getDate();
  const weekdayFormatter = new Intl.DateTimeFormat("id-ID", { weekday: "short" });
  const monthDays = Array.from({ length: daysInMonth }, (_, idx) => {
    const dayNum = idx + 1;
    const dateObj = new Date(currentYear, currentMonth - 1, dayNum);
    return {
      key: `${monthKey}-${String(dayNum).padStart(2, "0")}`,
      weekday: weekdayFormatter.format(dateObj).replace(".", ""),
      dateLabel: String(dayNum),
    };
  });

  const incomes = monthDays.map((day) =>
    transactions
      .filter(
        (tx) =>
          localDateKey(tx.date) === day.key && transactionTypeOf(tx) === "Pemasukan"
      )
      .reduce((sum, tx) => sum + transactionValue(tx), 0)
  );
  const expenses = monthDays.map((day) =>
    transactions
      .filter(
        (tx) =>
          localDateKey(tx.date) === day.key &&
          transactionTypeOf(tx) === "Pengeluaran" &&
          tx.expenseKind !== "bon"
      )
      .reduce((sum, tx) => sum + transactionValue(tx), 0)
  );
  const kasbons = monthDays.map((day) =>
    transactions
      .filter(
        (tx) =>
          localDateKey(tx.date) === day.key &&
          transactionTypeOf(tx) === "Pengeluaran" &&
          tx.expenseKind === "bon"
      )
      .reduce((sum, tx) => sum + transactionValue(tx), 0)
  );
  const max = Math.max(1, ...incomes, ...expenses, ...kasbons);

  useEffect(() => {
    if (!active) return;
    const container = cashflowScrollRef.current;
    if (!container) return;
    const todayEl = container.querySelector<HTMLElement>(".chart-column.today");
    if (todayEl) {
      const targetLeft =
        todayEl.offsetLeft - container.clientWidth / 2 + todayEl.clientWidth / 2;
      container.scrollLeft = Math.max(0, targetLeft);
    }
  }, [active, currentDayKey]);

  useEffect(() => {
    if (!selectedPieSlice) return;
    const handleOutsideInteraction = (event: Event) => {
      const target = event.target;
      if (target instanceof Element && target.closest("#monthlyPie .monthly-pie-slice")) {
        return;
      }
      setSelectedPieSlice(null);
    };
    document.addEventListener("pointerdown", handleOutsideInteraction);
    return () => {
      document.removeEventListener("pointerdown", handleOutsideInteraction);
    };
  }, [selectedPieSlice]);

  const monthTotal = monthIncome + monthExpense + monthBon;

  const pieSlices: Array<{
    id: PieSliceId;
    label: string;
    color: string;
    value: number;
  }> = [
    {
      id: "income",
      label: "Pemasukan",
      color: "#16a34a",
      value: monthIncome,
    },
    {
      id: "expense",
      label: "Pengeluaran",
      color: "#dc2626",
      value: monthExpense,
    },
    {
      id: "bon",
      label: "Bon aktif",
      color: "#eab308",
      value: monthBon,
    },
  ];

  let currentPieAngle = 0;
  const activePieSegments = monthTotal
    ? pieSlices
        .filter((slice) => slice.value > 0)
        .map((slice) => {
          const sweep = (slice.value / monthTotal) * 360;
          const startAngle = currentPieAngle;
          const endAngle = currentPieAngle + sweep;
          currentPieAngle = endAngle;
          return { ...slice, startAngle, endAngle, sweep };
        })
    : [];

  const selectedPieInfo = selectedPieSlice
    ? pieSlices.find((slice) => slice.id === selectedPieSlice) || null
    : null;

  const sortedBonRecords = [...bonRecords].sort(
    (first, second) => new Date(first.createdAt).getTime() - new Date(second.createdAt).getTime()
  );
  const totalOwed = sortedBonRecords.reduce((sum, record) => sum + record.amount, 0);

  const handleModeChange = (record: BonRecord, mode: "" | "full" | "partial") => {
    if (mode === "full") {
      onRecordBonPayment(record.id, record.amount);
      setBonModes((prev) => ({ ...prev, [record.id]: "" }));
      return;
    }
    setBonModes((prev) => ({ ...prev, [record.id]: mode }));
    if (mode === "partial") {
      setTimeout(() => {
        installmentInputRefs.current[record.id]?.focus();
      }, 0);
    }
  };

  const handleSavePartial = (recordId: string) => {
    const raw = bonAmounts[recordId] || "";
    const amount = parseIntegerAmount(raw);
    if (amount === null) {
      onShowToast("Masukkan nominal cicilan.");
      installmentInputRefs.current[recordId]?.focus();
      return;
    }
    const ok = onRecordBonPayment(recordId, amount);
    if (ok) {
      setBonModes((prev) => ({ ...prev, [recordId]: "" }));
      setBonAmounts((prev) => ({ ...prev, [recordId]: "" }));
    }
  };

  return (
    <section className={`page-view ${active ? "active" : ""}`} id="page-dashboard">
      <div className="page-heading page-heading-wrap">
        <div className="page-date-row page-date-row-install">
          <PWAInstallButton variant="compact" />
          <time className="page-header-date" data-header-date>
            {headerDate}
          </time>
        </div>
        <div className="page-title-card dashboard-heading">
          <span
            className="dashboard-logo page-title-logo"
            role="img"
            aria-label="Logo Bangkit Jaya"
          ></span>
          <div className="page-title-copy">
            <h1>BANGKIT JAYA</h1>
            <p className="subheading">Blok Kedungkacip, Tanjungkerta, Kroya, Indramayu</p>
          </div>
        </div>
      </div>

      <section className="balance-card" aria-label="Ringkasan saldo dan arus kas">
        <div className="balance-main">
          <div className="balance-top">
            <span>Saldo</span>
            <span className="balance-period" id="balancePeriod">
              {monthLabel}
            </span>
          </div>
          <strong className="balance-value" id="statBalance">
            {rupiah(monthIncome - monthTotalExpense)}
          </strong>
        </div>
        <div className="balance-metrics">
          <article className="balance-metric">
            <span className="balance-metric-label">Omzet</span>
            <strong id="statRevenueToday">{rupiah(todayIncome)}</strong>
          </article>
          <article className="balance-metric">
            <span className="balance-metric-label">Total masuk</span>
            <strong id="statTotalIncome">{rupiah(monthIncome)}</strong>
          </article>
          <article className="balance-metric">
            <span className="balance-metric-label">Total keluar</span>
            <strong id="statTotalExpense">{rupiah(monthTotalExpense)}</strong>
          </article>
        </div>
      </section>

      <div className="dashboard-grid">
        <section className="panel sales-panel">
          <div className="panel-heading">
            <div>
              <h2>Arus kas bulanan</h2>
              <p>{monthLabel}</p>
            </div>
            <span className="chart-legend">
              <i className="legend-income"></i>Masuk{" "}
              <i className="legend-expense"></i>Keluar{" "}
              <i className="legend-kasbon"></i>Kasbon
            </span>
          </div>
          <div className="chart-wrap">
            <div
              className="chart-scroll"
              ref={cashflowScrollRef}
              aria-label={`Grafik arus kas bulanan ${monthLabel}, geser ke kanan atau kiri`}
            >
              <div className="chart cashflow-chart" id="cashflowChart">
                {monthDays.map((day, index) => (
                  <div
                    key={day.key}
                    className={`chart-column ${day.key === currentDayKey ? "today" : ""}`}
                  >
                    <div className="chart-bars">
                      <span
                        className="chart-bar income-bar"
                        style={{ height: `${Math.max((incomes[index] / max) * 100, 3)}%` }}
                        title={`${day.weekday}, ${day.dateLabel} · Masuk ${rupiah(incomes[index])}`}
                      ></span>
                      <span
                        className="chart-bar expense-bar"
                        style={{ height: `${Math.max((expenses[index] / max) * 100, 3)}%` }}
                        title={`${day.weekday}, ${day.dateLabel} · Keluar ${rupiah(expenses[index])}`}
                      ></span>
                      <span
                        className="chart-bar kasbon-bar"
                        style={{ height: `${Math.max((kasbons[index] / max) * 100, 3)}%` }}
                        title={`${day.weekday}, ${day.dateLabel} · Kasbon ${rupiah(kasbons[index])}`}
                      ></span>
                    </div>
                    <span className="chart-day">
                      <span>{day.weekday}</span>
                      <span>{day.dateLabel}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="panel monthly-panel">
          <div className="panel-heading">
            <div>
              <h2>Periode {monthLabel}</h2>
            </div>
          </div>
          <div className="monthly-layout">
            <div className="monthly-chart-summary">
              <div className="monthly-pie-wrap">
                <svg
                  className="monthly-pie-svg"
                  id="monthlyPie"
                  viewBox="0 0 120 120"
                  role="img"
                  aria-label={`Diagram periode ${monthLabel}: pemasukan ${rupiah(monthIncome)}, pengeluaran ${rupiah(monthExpense)}, bon ${rupiah(monthBon)}`}
                >
                  {activePieSegments.length === 0 ? (
                    <circle
                      cx={60}
                      cy={60}
                      r={54}
                      fill="#c2d2ea"
                      stroke="#073399"
                      strokeWidth={2}
                      className="monthly-pie-slice"
                      onClick={() => setSelectedPieSlice(null)}
                    />
                  ) : (
                    activePieSegments.map((segment) => {
                      const isSelected = selectedPieSlice === segment.id;
                      const isFullCircle = segment.sweep >= 359.99;
                      const handleSelect = () =>
                        setSelectedPieSlice((prev) =>
                          prev === segment.id ? null : segment.id
                        );

                      return isFullCircle ? (
                        <circle
                          key={segment.id}
                          cx={60}
                          cy={60}
                          r={isSelected ? 56 : 54}
                          fill={segment.color}
                          stroke="#073399"
                          strokeWidth={isSelected ? 2 : 1.2}
                          className={`monthly-pie-slice ${isSelected ? "selected" : ""}`}
                          onClick={handleSelect}
                        />
                      ) : (
                        <path
                          key={segment.id}
                          d={describePieSlice(
                            60,
                            60,
                            isSelected ? 56 : 54,
                            segment.startAngle,
                            segment.endAngle
                          )}
                          fill={segment.color}
                          stroke="#073399"
                          strokeWidth={isSelected ? 2 : 1.2}
                          strokeLinejoin="round"
                          className={`monthly-pie-slice ${isSelected ? "selected" : ""}`}
                          onClick={handleSelect}
                        />
                      );
                    })
                  )}
                </svg>
              </div>
              {selectedPieInfo && (
                <p className="monthly-pie-info" aria-live="polite">
                  <i style={{ background: selectedPieInfo.color }}></i>
                  <span>{selectedPieInfo.label}</span>
                  <strong>{rupiah(selectedPieInfo.value)}</strong>
                </p>
              )}
            </div>
          </div>
        </section>
      </div>

      <section className="panel dashboard-bon-panel">
        <div className="panel-heading">
          <div>
            <h2>Catatan bon</h2>
          </div>
          <span className="bon-count" id="dashboardBonCount">
            {sortedBonRecords.length} bon · {rupiah(totalOwed)}
          </span>
        </div>
        <div className="dashboard-bon-list" id="dashboardBonList">
          {sortedBonRecords.length ? (
            sortedBonRecords.map((record) => {
              const mode = bonModes[record.id] || "";
              const entries =
                record.entries && record.entries.length > 0
                  ? record.entries
                  : [
                      {
                        transactionId: record.transactionId,
                        createdAt: record.createdAt,
                        amount: record.amount,
                        originalAmount:
                          record.items.reduce((sum, item) => sum + item.total, 0) ||
                          record.amount,
                        items: record.items,
                      },
                    ];

              const datedGroupsMap = new Map<
                string,
                {
                  dateKey: string;
                  dateLabel: string;
                  items: typeof record.items;
                  originalTotal: number;
                }
              >();
              [...entries]
                .sort(
                  (a, b) =>
                    new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
                )
                .forEach((entry) => {
                  const dateKey = localDateKey(entry.createdAt);
                  const existingGroup = datedGroupsMap.get(dateKey);
                  const entryTotal =
                    Number(entry.originalAmount) ||
                    entry.items.reduce((sum, item) => sum + item.total, 0) ||
                    entry.amount;
                  if (existingGroup) {
                    existingGroup.items.push(...entry.items);
                    existingGroup.originalTotal += entryTotal;
                  } else {
                    datedGroupsMap.set(dateKey, {
                      dateKey,
                      dateLabel: formatDate(entry.createdAt),
                      items: [...entry.items],
                      originalTotal: entryTotal,
                    });
                  }
                });
              const datedGroups = Array.from(datedGroupsMap.values());
              const hasMultipleDates = datedGroups.length > 1;
              const installments = record.installments || [];

              return (
                <article key={record.id} className="dashboard-bon-row">
                  <strong className="dashboard-bon-name">{record.name}</strong>
                  <small className="dashboard-bon-date">
                    {hasMultipleDates
                      ? `${datedGroups.length} tanggal`
                      : datedGroups[0]?.dateLabel || formatDate(record.createdAt)}
                  </small>
                  <div className="dashboard-bon-products">
                    {hasMultipleDates ? (
                      <div className="dashboard-bon-dated-list">
                        {datedGroups.map((group) => (
                          <div key={group.dateKey} className="dashboard-bon-dated-item">
                            <span className="dashboard-bon-entry-date">
                              {group.dateLabel}:
                            </span>{" "}
                            <span>
                              {group.items.length
                                ? group.items
                                    .map(
                                      (item) =>
                                        `${item.name} ${item.quantity.toLocaleString("id-ID")} ${item.unit}`
                                    )
                                    .join(", ")
                                : "Rincian barang tidak tersedia"}
                            </span>
                            {group.originalTotal > 0 && (
                              <span className="dashboard-bon-entry-subtotal">
                                {" "}
                                ({rupiah(group.originalTotal)})
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <small>
                        {record.items.length
                          ? record.items
                              .map(
                                (item) =>
                                  `${item.name} ${item.quantity.toLocaleString("id-ID")} ${item.unit}`
                              )
                              .join(", ")
                          : "Rincian barang tidak tersedia"}
                      </small>
                    )}

                    {installments.length > 0 && (
                      <div className="dashboard-bon-installments">
                        {installments.map((inst, idx) => (
                          <div
                            key={`${inst.date}-${idx}`}
                            className="dashboard-bon-installment-line"
                          >
                            <span>Cicilan {formatDate(inst.date)}</span>
                            <strong>−{rupiah(inst.amount)}</strong>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <strong className="dashboard-bon-amount">{rupiah(record.amount)}</strong>
                  <div className="bon-payment-controls">
                    <select
                      value={mode}
                      onChange={(e) =>
                        handleModeChange(record, e.target.value as "" | "full" | "partial")
                      }
                      aria-label={`Pilih pelunasan atau cicilan untuk ${record.name}`}
                    >
                      <option value="">Pilih pembayaran</option>
                      <option value="full">Pelunasan</option>
                      <option value="partial">Cicilan</option>
                    </select>
                    <div className="bon-installment-entry" hidden={mode !== "partial"}>
                      <input
                        ref={(el) => {
                          installmentInputRefs.current[record.id] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="Nominal cicilan (Rp)"
                        value={bonAmounts[record.id] || ""}
                        onChange={(e) => {
                          const formatted = formatIntegerInputElement(e.currentTarget);
                          setBonAmounts((prev) => ({ ...prev, [record.id]: formatted }));
                        }}
                        aria-label={`Nominal cicilan untuk ${record.name}`}
                      />
                      <button
                        type="button"
                        className="bon-repayment-button"
                        onClick={() => handleSavePartial(record.id)}
                      >
                        Simpan cicilan
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          ) : (
            <p className="empty-bon-list">Belum ada bon yang belum lunas.</p>
          )}
        </div>
      </section>
    </section>
  );
}
