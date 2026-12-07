import type { PageId } from "../types";

export function NavIcon({ page }: { page: PageId }) {
  switch (page) {
    case "dashboard":
      return (
        <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 9.5 4.6 4.5A1.5 1.5 0 0 1 6 3.5h12a1.5 1.5 0 0 1 1.4 1L21 9.5" />
          <path d="M3 9.5a2.25 2.25 0 0 0 4.5 0 2.25 2.25 0 0 0 4.5 0 2.25 2.25 0 0 0 4.5 0 2.25 2.25 0 0 0 4.5 0" />
          <path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8" />
          <path d="M9.5 21v-5.5h5V21" />
        </svg>
      );
    case "katalog":
      return (
        <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12.59 2.59A2 2 0 0 0 11.17 2H4a2 2 0 0 0-2 2v7.17a2 2 0 0 0 .59 1.42l8.59 8.59a2 2 0 0 0 2.82 0l7.17-7.17a2 2 0 0 0 0-2.82Z" />
          <circle cx="7.5" cy="7.5" r="1.5" />
        </svg>
      );
    case "transaksi":
      return (
        <span className="nav-icon nav-transaksi-logo" role="img" aria-hidden="true"></span>
      );
    case "riwayat":
      return (
        <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
          <path d="M12 7.5V12l3 2" />
        </svg>
      );
    case "laporan":
      return (
        <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 9V3.5A1.5 1.5 0 0 1 7.5 2h9A1.5 1.5 0 0 1 18 3.5V9" />
          <path d="M6 18H4.5A2.5 2.5 0 0 1 2 15.5v-4A2.5 2.5 0 0 1 4.5 9h15a2.5 2.5 0 0 1 2.5 2.5v4a2.5 2.5 0 0 1-2.5 2.5H18" />
          <rect x="6" y="14" width="12" height="8" rx="1" />
          <path d="M9 17.5h6M9 19.5h4" />
        </svg>
      );
  }
}
