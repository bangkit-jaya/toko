import { useEffect, useMemo, useRef, useState } from "react";
import logoUrl from "../assets/aistudio/logo_c1b523d5.jpg";
import type { ReportData, ReportDetailRow, Transaction } from "../types";
import {
  formatDate,
  formatTime,
  localDateKey,
  rupiah,
  transactionTypeOf,
  transactionValue,
} from "../utils/warung";

interface ReportPageProps {
  active: boolean;
  headerDate: string;
  todayKey: string;
  transactions: Transaction[];
  onPrintReport: (report: ReportData) => void;
}

const CALENDAR_WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

function shiftMonthKey(monthKey: string, delta: number): string {
  const [year, month] = monthKey.split("-").map(Number);
  const next = new Date(year, month - 1 + delta, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`;
}

function formatDailySelectionLabel(sortedDates: string[]): string {
  if (!sortedDates.length) return "Belum ada tanggal dipilih";
  if (sortedDates.length === 1) {
    return new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date(`${sortedDates[0]}T00:00:00`));
  }

  const shortFormatter = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const dayMonthFormatter = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
  });

  if (sortedDates.length <= 3) {
    const years = new Set(sortedDates.map((d) => d.slice(0, 4)));
    if (years.size === 1) {
      const firstPart = sortedDates
        .slice(0, -1)
        .map((d) => dayMonthFormatter.format(new Date(`${d}T00:00:00`)))
        .join(", ");
      const lastPart = shortFormatter.format(
        new Date(`${sortedDates[sortedDates.length - 1]}T00:00:00`)
      );
      return `${firstPart}, ${lastPart}`;
    }
    return sortedDates
      .map((d) => shortFormatter.format(new Date(`${d}T00:00:00`)))
      .join(", ");
  }

  const first = shortFormatter.format(new Date(`${sortedDates[0]}T00:00:00`));
  const last = shortFormatter.format(
    new Date(`${sortedDates[sortedDates.length - 1]}T00:00:00`)
  );
  return `${sortedDates.length} hari dipilih (${first} – ${last})`;
}

export function ReportPage({
  active,
  headerDate,
  todayKey,
  transactions,
  onPrintReport,
}: ReportPageProps) {
  const [period, setPeriod] = useState<"daily" | "monthly">("daily");
  const [selectedDates, setSelectedDates] = useState<string[]>(() => [todayKey]);
  const [calendarMonth, setCalendarMonth] = useState<string>(() => todayKey.slice(0, 7));
  const [calendarOpen, setCalendarOpen] = useState<boolean>(false);
  const [periodMenuOpen, setPeriodMenuOpen] = useState<boolean>(false);
  const [selectedMonth, setSelectedMonth] = useState<string>("");
  const prevTodayRef = useRef(todayKey);
  const prevActiveRef = useRef(active);
  const periodMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const wasActive = prevActiveRef.current;
    prevActiveRef.current = active;
    if (!wasActive && active) {
      setPeriod("daily");
      setSelectedDates([todayKey]);
      setCalendarMonth(todayKey.slice(0, 7));
      setCalendarOpen(false);
      setPeriodMenuOpen(false);
    }
  }, [active, todayKey]);

  useEffect(() => {
    const previousToday = prevTodayRef.current;
    if (previousToday === todayKey) return;
    prevTodayRef.current = todayKey;

    if (period === "daily") {
      setSelectedDates((prev) =>
        prev.length === 1 && prev[0] === previousToday ? [todayKey] : prev
      );
      setCalendarMonth((prev) =>
        prev === previousToday.slice(0, 7) ? todayKey.slice(0, 7) : prev
      );
    }
  }, [todayKey, period]);

  useEffect(() => {
    if (!periodMenuOpen) return;
    const handleOutside = (event: PointerEvent) => {
      if (
        periodMenuRef.current &&
        event.target instanceof Node &&
        !periodMenuRef.current.contains(event.target)
      ) {
        setPeriodMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", handleOutside);
    return () => document.removeEventListener("pointerdown", handleOutside);
  }, [periodMenuOpen]);

  useEffect(() => {
    if (!calendarOpen && !periodMenuOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setCalendarOpen(false);
        setPeriodMenuOpen(false);
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [calendarOpen, periodMenuOpen]);

  useEffect(() => {
    const isCalendarActive = active && period === "daily" && calendarOpen;
    document.body.classList.toggle("report-calendar-open", isCalendarActive);
    return () => {
      document.body.classList.remove("report-calendar-open");
    };
  }, [active, period, calendarOpen]);

  const monthKeys = useMemo(
    () =>
      [...new Set(transactions.map((tx) => localDateKey(tx.date).slice(0, 7)))].sort((a, b) =>
        b.localeCompare(a)
      ),
    [transactions]
  );

  const datesWithTransactions = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach((tx) => set.add(localDateKey(tx.date)));
    return set;
  }, [transactions]);

  const effectiveMonth = useMemo(() => {
    if (monthKeys.includes(selectedMonth)) return selectedMonth;
    const currentMonthKey = todayKey.slice(0, 7);
    if (monthKeys.includes(currentMonthKey)) return currentMonthKey;
    return monthKeys[0] || "";
  }, [monthKeys, selectedMonth, todayKey]);

  const sortedSelectedDates = useMemo(
    () => [...new Set(selectedDates)].sort(),
    [selectedDates]
  );

  const toggleDateSelection = (dateKey: string) => {
    setSelectedDates((prev) =>
      prev.includes(dateKey)
        ? prev.filter((item) => item !== dateKey)
        : [...prev, dateKey].sort()
    );
  };

  const [calYear, calMonth] = calendarMonth.split("-").map(Number);
  const daysInCalendarMonth = new Date(calYear, calMonth, 0).getDate();
  const firstWeekdayOffset = (new Date(calYear, calMonth - 1, 1).getDay() + 6) % 7;
  const calendarMonthLabel = new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
  }).format(new Date(calYear, calMonth - 1, 1));

  const calendarDays = useMemo(() => {
    return Array.from({ length: daysInCalendarMonth }, (_, idx) => {
      const dayNumber = idx + 1;
      const dateKey = `${calendarMonth}-${String(dayNumber).padStart(2, "0")}`;
      return {
        dayNumber,
        dateKey,
        hasTransactions: datesWithTransactions.has(dateKey),
        isToday: dateKey === todayKey,
      };
    });
  }, [calendarMonth, daysInCalendarMonth, datesWithTransactions, todayKey]);

  const reportData: ReportData = useMemo(() => {
    let periodLabel: string;
    let selectedTransactions: Transaction[];

    if (period === "monthly") {
      selectedTransactions = transactions.filter(
        (tx) => localDateKey(tx.date).slice(0, 7) === effectiveMonth
      );
      if (effectiveMonth) {
        const [year, month] = effectiveMonth.split("-").map(Number);
        periodLabel = new Intl.DateTimeFormat("id-ID", {
          month: "long",
          year: "numeric",
        }).format(new Date(year, month - 1, 1));
      } else {
        periodLabel = "Belum ada bulan dalam riwayat";
      }
    } else {
      const targetSet = new Set(sortedSelectedDates);
      selectedTransactions = sortedSelectedDates.length
        ? transactions.filter((tx) => targetSet.has(localDateKey(tx.date)))
        : [];
      periodLabel = formatDailySelectionLabel(sortedSelectedDates);
    }

    const incomeTransactions = selectedTransactions.filter(
      (tx) => transactionTypeOf(tx) === "Pemasukan"
    );
    const expenseTransactions = selectedTransactions.filter(
      (tx) => transactionTypeOf(tx) === "Pengeluaran"
    );
    const income = incomeTransactions.reduce((sum, tx) => sum + transactionValue(tx), 0);
    const expense = expenseTransactions.reduce((sum, tx) => sum + transactionValue(tx), 0);
    const details: ReportDetailRow[] = [...selectedTransactions]
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .flatMap((tx) =>
        tx.items.map((item) => ({
          date: tx.date,
          type: tx.expenseKind === "bon" ? "Bon" : transactionTypeOf(tx),
          name: item.name,
          quantity: item.quantity,
          unit: item.unit,
          price: item.price,
          total: item.total,
        }))
      );

    return {
      title: period === "monthly" ? "Laporan Bulanan Toko" : "Laporan Harian Toko",
      periodLabel,
      income,
      expense,
      net: income - expense,
      incomeCount: incomeTransactions.length,
      expenseCount: expenseTransactions.length,
      details,
    };
  }, [period, effectiveMonth, sortedSelectedDates, transactions]);

  const dailyButtonSummary = useMemo(() => {
    if (!sortedSelectedDates.length) return "Pilih hari (0)";
    if (sortedSelectedDates.length === 1) {
      return formatDate(`${sortedSelectedDates[0]}T00:00:00`);
    }
    return `${sortedSelectedDates.length} hari dipilih`;
  }, [sortedSelectedDates]);

  const selectAllTxDaysInCalendarMonth = () => {
    const monthTxDates = calendarDays
      .filter((day) => day.hasTransactions)
      .map((day) => day.dateKey);
    if (!monthTxDates.length) return;
    setSelectedDates((prev) => [...new Set([...prev, ...monthTxDates])].sort());
  };

  return (
    <section className={`page-view ${active ? "active" : ""}`} id="page-laporan">
      <div className="report-pdf-header">
        <div className="report-print-brand">
          <img
            id="reportPdfLogo"
            src={logoUrl}
            alt="Logo PD Bangkit Jaya"
          />
          <div>
            <strong>PD BANGKIT JAYA</strong>
          </div>
        </div>
        <p id="reportPrintPeriod" className="report-print-date">
          {reportData.periodLabel}
        </p>
      </div>

      <div className="page-heading page-heading-wrap">
        <div className="page-date-row">
          <time className="page-header-date" data-header-date>
            {headerDate}
          </time>
        </div>
        <div className="page-title-card heading-row report-header-card">
          <div className="catalog-title">
            <span
              className="section-page-logo page-title-logo"
              role="img"
              aria-label="Logo Bangkit Jaya"
            ></span>
            <div className="page-title-copy">
              <h1>Laporan Toko</h1>
              <p>Pilih periode laporan harian atau bulanan.</p>
            </div>
          </div>
        </div>
      </div>

      <div className="report-controls">
        <div className="report-period-field" ref={periodMenuRef}>
          <span>Periode</span>
          <button
            type="button"
            id="reportPeriod"
            className="report-period-trigger"
            aria-haspopup="listbox"
            aria-expanded={periodMenuOpen}
            onClick={() => setPeriodMenuOpen((prev) => !prev)}
          >
            <span>{period === "daily" ? "Harian" : "Bulanan"}</span>
            <small aria-hidden="true">▾</small>
          </button>
          {periodMenuOpen && (
            <div
              className="report-period-menu"
              role="listbox"
              aria-label="Pilih periode laporan"
            >
              <button
                type="button"
                role="option"
                aria-selected={period === "daily"}
                className={`report-period-option ${period === "daily" ? "active" : ""}`}
                onClick={() => {
                  setPeriod("daily");
                  setPeriodMenuOpen(false);
                  setCalendarOpen(true);
                }}
              >
                Harian
              </button>
              <button
                type="button"
                role="option"
                aria-selected={period === "monthly"}
                className={`report-period-option ${period === "monthly" ? "active" : ""}`}
                onClick={() => {
                  setPeriod("monthly");
                  setPeriodMenuOpen(false);
                  setCalendarOpen(false);
                }}
              >
                Bulanan
              </button>
            </div>
          )}
        </div>
        <div className="report-calendar-toggle-field" hidden={period !== "daily"}>
          <span>Tanggal</span>
          <button
            type="button"
            id="reportCalendarToggle"
            className="report-calendar-toggle"
            aria-expanded={calendarOpen}
            onClick={() => setCalendarOpen(true)}
          >
            <span>📅 {dailyButtonSummary}</span>
            <small aria-hidden="true">▾</small>
          </button>
        </div>
        <label id="reportMonthControl" hidden={period !== "monthly"}>
          Bulan
          <select
            id="reportMonth"
            value={effectiveMonth}
            disabled={monthKeys.length === 0}
            onChange={(e) => setSelectedMonth(e.target.value)}
          >
            {monthKeys.length ? (
              monthKeys.map((monthKey) => {
                const [year, month] = monthKey.split("-").map(Number);
                const label = new Intl.DateTimeFormat("id-ID", {
                  month: "long",
                  year: "numeric",
                }).format(new Date(year, month - 1, 1));
                return (
                  <option key={monthKey} value={monthKey}>
                    {label}
                  </option>
                );
              })
            ) : (
              <option value="">Belum ada bulan dalam riwayat</option>
            )}
          </select>
        </label>
        <button
          type="button"
          className="primary-button report-print-button"
          id="printReport"
          disabled={period === "daily" && sortedSelectedDates.length === 0}
          onClick={() => onPrintReport(reportData)}
        >
          <span>🖨</span> Print laporan
        </button>
      </div>

      {period === "daily" && calendarOpen && (
        <aside
          className="report-calendar-popup"
          id="reportCalendarModal"
          role="dialog"
          aria-label="Pilih tanggal laporan harian"
        >
          <div className="report-calendar-popup-top">
            <div className="report-calendar-nav">
              <button
                type="button"
                className="report-cal-nav-btn"
                aria-label="Bulan sebelumnya"
                onClick={() => setCalendarMonth((prev) => shiftMonthKey(prev, -1))}
              >
                ‹
              </button>
              <strong>{calendarMonthLabel}</strong>
              <button
                type="button"
                className="report-cal-nav-btn"
                aria-label="Bulan berikutnya"
                onClick={() => setCalendarMonth((prev) => shiftMonthKey(prev, 1))}
              >
                ›
              </button>
            </div>
            <div className="report-calendar-popup-tools">
              <button
                type="button"
                className="report-cal-quick-btn"
                onClick={() => {
                  setCalendarMonth(todayKey.slice(0, 7));
                  setSelectedDates([todayKey]);
                }}
              >
                Hari ini
              </button>
              <button
                type="button"
                className="report-cal-quick-btn"
                onClick={selectAllTxDaysInCalendarMonth}
                disabled={!calendarDays.some((d) => d.hasTransactions)}
                title="Centang semua tanggal yang ada transaksi"
              >
                Ada trx
              </button>
              <button
                type="button"
                className="report-cal-quick-btn"
                onClick={() => setSelectedDates([])}
                disabled={sortedSelectedDates.length === 0}
              >
                Reset
              </button>
              <button
                type="button"
                className="report-cal-close-btn"
                aria-label="Tutup kalender"
                onClick={() => setCalendarOpen(false)}
              >
                ×
              </button>
            </div>
          </div>

          <div className="report-calendar-weekdays">
            {CALENDAR_WEEKDAYS.map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>

          <div className="report-calendar-grid">
            {Array.from({ length: firstWeekdayOffset }, (_, idx) => (
              <span key={`empty-${idx}`} className="report-cal-spacer" aria-hidden="true" />
            ))}
            {calendarDays.map((day) => {
              const checked = sortedSelectedDates.includes(day.dateKey);
              return (
                <label
                  key={day.dateKey}
                  className={`report-cal-day ${checked ? "checked" : ""} ${
                    day.hasTransactions ? "has-tx" : ""
                  } ${day.isToday ? "today" : ""}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleDateSelection(day.dateKey)}
                    aria-label={`Pilih tanggal ${formatDate(`${day.dateKey}T00:00:00`)}`}
                  />
                  <span className="report-cal-check" aria-hidden="true">
                    {checked ? "✓" : ""}
                  </span>
                  <span className="report-cal-num">{day.dayNumber}</span>
                  {day.hasTransactions && <i className="report-cal-dot" aria-hidden="true" />}
                </label>
              );
            })}
          </div>
        </aside>
      )}

      <p className="report-period-summary" id="reportPeriodSummary" aria-live="polite">
        {reportData.title} · {reportData.periodLabel}
      </p>
      <div className="report-summary" id="reportStats">
        <p>
          Total masuk: <strong className="amount-in">{rupiah(reportData.income)}</strong>
        </p>
        <p>
          Total keluar: <strong className="amount-out">{rupiah(reportData.expense)}</strong>
        </p>
        <p>
          Selisih: <strong>{rupiah(reportData.net)}</strong>
        </p>
      </div>

      <section className="panel report-details-panel">
        <div className="panel-heading">
          <div>
            <h2>Rincian barang</h2>
            <p id="reportDetailsCount">{reportData.details.length} rincian barang</p>
          </div>
        </div>
        <div className="table-scroll">
          <table className="report-details-table">
            <thead>
              <tr>
                <th>TANGGAL &amp; WAKTU</th>
                <th>JENIS</th>
                <th>BARANG / KEPERLUAN</th>
                <th>JUMLAH</th>
                <th>HARGA SATUAN</th>
                <th>TOTAL</th>
              </tr>
            </thead>
            <tbody id="reportDetailsRows">
              {reportData.details.length ? (
                reportData.details.map((detail, index) => (
                  <tr key={`${detail.date}-${index}`}>
                    <td>
                      {formatDate(detail.date)} · {formatTime(detail.date)}
                    </td>
                    <td>
                      <span
                        className={`type-badge ${
                          detail.type === "Pemasukan"
                            ? "income"
                            : detail.type === "Bon"
                              ? "bon"
                              : "expense"
                        }`}
                      >
                        {detail.type}
                      </span>
                    </td>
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
      </section>
    </section>
  );
}
