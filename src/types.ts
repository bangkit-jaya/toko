export type PageId = "dashboard" | "katalog" | "transaksi" | "riwayat" | "laporan";

export type TransactionType = "Pemasukan" | "Pengeluaran";
export type ExpenseKind = "" | "stok" | "umum" | "bon";

export interface Product {
  id: string;
  name: string;
  unit: string;
  price: number;
  transactionType?: TransactionType;
}

export interface TransactionItem {
  productId: string | null;
  name: string;
  unit: string;
  quantity: number;
  price: number;
  total: number;
}

export interface Transaction {
  id: string;
  date: string;
  type: TransactionType;
  expenseKind: ExpenseKind;
  payment: string;
  items: TransactionItem[];
  total: number;
  cashReceived?: number;
  change?: number;
  kind?: string;
  bonId?: string;
}

export interface BonItemSummary {
  name: string;
  unit: string;
  quantity: number;
  total: number;
}

export interface BonEntry {
  transactionId: string;
  createdAt: string;
  amount: number;
  originalAmount: number;
  items: BonItemSummary[];
}

export interface BonInstallment {
  amount: number;
  date: string;
}

export interface BonRecord {
  id: string;
  name: string;
  amount: number;
  createdAt: string;
  transactionId: string;
  items: BonItemSummary[];
  entries?: BonEntry[];
  installments?: BonInstallment[];
}

export interface TransactionLineDraft {
  uid: number;
  productId: string | null;
  name: string;
  unitSelect: string;
  customUnit: string;
  defaultUnit: string;
  price: string;
  quantity: string;
}

export interface ReportDetailRow {
  date: string;
  type: "Pemasukan" | "Pengeluaran" | "Bon";
  name: string;
  quantity: number;
  unit: string;
  price: number;
  total: number;
}

export interface ReportData {
  title: string;
  periodLabel: string;
  income: number;
  expense: number;
  net: number;
  incomeCount: number;
  expenseCount: number;
  details: ReportDetailRow[];
}

export interface ConfirmState {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
}
