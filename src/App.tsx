import { useCallback, useEffect, useRef, useState } from "react";
import { BonModal } from "./components/BonModal";
import { CatalogPage } from "./components/CatalogPage";
import { ConfirmModal } from "./components/ConfirmModal";
import { ContactPromptModal } from "./components/ContactPromptModal";
import { DashboardPage } from "./components/DashboardPage";
import {
  GoogleSheetsImportModal,
  type BulkImportItem,
} from "./components/GoogleSheetsImportModal";
import { HistoryPage } from "./components/HistoryPage";
import { NavIcon } from "./components/NavIcons";
import { ProductModal } from "./components/ProductModal";
import { PWAInstallButton } from "./components/PWAInstallButton";
import { ReceiptModal, type ReceiptPreviewData } from "./components/ReceiptModal";
import { ReportPage } from "./components/ReportPage";
import { ReportPrintModal } from "./components/ReportPrintModal";
import { TransactionPage } from "./components/TransactionPage";
import type {
  BonEntry,
  BonRecord,
  ConfirmState,
  PageId,
  Product,
  ReportData,
  Transaction,
  TransactionItem,
  TransactionType,
} from "./types";
import {
  bonNameKey,
  compareProductNames,
  createTransactionId,
  formatHeaderDate,
  getOrStartFreeTrialStartedAt,
  isFreeTrialExpired,
  loadInitialWarungState,
  localDateKey,
  mergeRegisteredUnits,
  productCatalogKey,
  rupiah,
  transactionDescription,
  writeWarungState,
} from "./utils/warung";

const NAV_ITEMS: Array<{ id: PageId; label: string }> = [
  { id: "dashboard", label: "Dashboard" },
  { id: "katalog", label: "Katalog" },
  { id: "transaksi", label: "Transaksi" },
  { id: "riwayat", label: "Riwayat" },
  { id: "laporan", label: "Laporan" },
];
interface PendingBonTransaction {
  type: TransactionType;
  expenseKind: "" | "stok" | "umum";
  items: TransactionItem[];
  total: number;
  received: number;
  change: number;
  shortage: number;
  onSuccessReset: () => void;
}

const NON_KEYBOARD_INPUT_TYPES = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "hidden",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
]);

function isEditableKeyboardElement(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement) {
    return !el.readOnly && !el.disabled;
  }
  if (el instanceof HTMLInputElement) {
    if (el.readOnly || el.disabled) return false;
    return !NON_KEYBOARD_INPUT_TYPES.has((el.type || "text").toLowerCase());
  }
  return el instanceof HTMLElement && el.isContentEditable;
}

export default function App() {
  const [freeTrialStartedAt] = useState(() => getOrStartFreeTrialStartedAt());
  const [initialState] = useState(() => loadInitialWarungState());
  const [products, setProducts] = useState<Product[]>(initialState.products);
  const [transactions, setTransactions] = useState<Transaction[]>(initialState.transactions);
  const [bonRecords, setBonRecords] = useState<BonRecord[]>(initialState.bonRecords);
  const [customUnits, setCustomUnits] = useState<string[]>(initialState.customUnits);

  const [activePage, setActivePage] = useState<PageId>("dashboard");
  const [todayKey, setTodayKey] = useState<string>(() => localDateKey(new Date()));
  const [headerDate, setHeaderDate] = useState<string>(() => formatHeaderDate(new Date()));

  const [toastMessage, setToastMessage] = useState("");
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  const [contactPromptOpen, setContactPromptOpen] = useState(false);
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [sheetsModalOpen, setSheetsModalOpen] = useState(false);
  const [receiptPreview, setReceiptPreview] = useState<ReceiptPreviewData | null>(null);
  const [reportPreview, setReportPreview] = useState<ReportData | null>(null);

  const [pendingBonTx, setPendingBonTx] = useState<PendingBonTransaction | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  const mainAreaRef = useRef<HTMLElement | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    setToastVisible(true);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastVisible(false);
    }, 2800);
  }, []);

  const showContactPromptIfTrialExpired = () => {
    if (isFreeTrialExpired(freeTrialStartedAt)) {
      setContactPromptOpen(true);
    }
  };

  useEffect(() => {
    document.body.classList.toggle("dashboard-page", activePage === "dashboard");
    document.body.classList.toggle("catalog-page", activePage === "katalog");
    document.body.classList.toggle("transaction-page", activePage === "transaksi");
  }, [activePage]);

  useEffect(() => {
    let baselineHeight = window.visualViewport?.height ?? window.innerHeight;
    let wasShrunkByKeyboard = false;
    let blurTimer: number | null = null;

    const clearBlurTimer = () => {
      if (blurTimer !== null) {
        window.clearTimeout(blurTimer);
        blurTimer = null;
      }
    };

    const syncViewport = () => {
      const currentHeight = window.visualViewport?.height ?? window.innerHeight;
      const editableFocused = isEditableKeyboardElement(document.activeElement);

      if (!editableFocused) {
        baselineHeight = currentHeight;
        wasShrunkByKeyboard = false;
        setKeyboardOpen(false);
        return;
      }

      if (currentHeight > baselineHeight) {
        baselineHeight = currentHeight;
      }

      const heightDrop = baselineHeight - currentHeight;
      if (heightDrop > 120) {
        wasShrunkByKeyboard = true;
        setKeyboardOpen(true);
      } else if (wasShrunkByKeyboard && heightDrop <= 80) {
        wasShrunkByKeyboard = false;
        setKeyboardOpen(false);
      }
    };

    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target instanceof Element ? event.target : document.activeElement;
      if (isEditableKeyboardElement(target)) {
        clearBlurTimer();
        setKeyboardOpen(true);
      }
    };

    const handleFocusOut = () => {
      clearBlurTimer();
      blurTimer = window.setTimeout(() => {
        if (!isEditableKeyboardElement(document.activeElement)) {
          wasShrunkByKeyboard = false;
          setKeyboardOpen(false);
        }
      }, 80);
    };

    const handleOrientationChange = () => {
      wasShrunkByKeyboard = false;
      window.setTimeout(() => {
        baselineHeight = window.visualViewport?.height ?? window.innerHeight;
        if (!isEditableKeyboardElement(document.activeElement)) {
          setKeyboardOpen(false);
        }
      }, 150);
    };

    document.addEventListener("focusin", handleFocusIn);
    document.addEventListener("focusout", handleFocusOut);
    window.visualViewport?.addEventListener("resize", syncViewport);
    window.addEventListener("resize", syncViewport);
    window.addEventListener("orientationchange", handleOrientationChange);

    return () => {
      clearBlurTimer();
      document.removeEventListener("focusin", handleFocusIn);
      document.removeEventListener("focusout", handleFocusOut);
      window.visualViewport?.removeEventListener("resize", syncViewport);
      window.removeEventListener("resize", syncViewport);
      window.removeEventListener("orientationchange", handleOrientationChange);
    };
  }, []);

  useEffect(() => {
    document.body.classList.toggle("keyboard-open", keyboardOpen);
    return () => {
      document.body.classList.remove("keyboard-open");
    };
  }, [keyboardOpen]);

  useEffect(() => {
    let timerId: number;
    const scheduleMidnightRefresh = () => {
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        1
      );
      timerId = window.setTimeout(() => {
        const refreshedNow = new Date();
        setTodayKey(localDateKey(refreshedNow));
        setHeaderDate(formatHeaderDate(refreshedNow));
        scheduleMidnightRefresh();
      }, nextMidnight.getTime() - now.getTime());
    };
    scheduleMidnightRefresh();
    return () => window.clearTimeout(timerId);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setProductModalOpen(false);
        setEditingProduct(null);
        setSheetsModalOpen(false);
        setReceiptPreview(null);
        setReportPreview(null);
        setPendingBonTx(null);
        setConfirmState(null);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  const changePage = (page: PageId) => {
    setActivePage(page);
    if (mainAreaRef.current) mainAreaRef.current.scrollTop = 0;
    window.scrollTo(0, 0);
  };

  const registerUnits = useCallback(
    (units: string[]) => {
      setCustomUnits((prev) => {
        const nextCustomUnits = mergeRegisteredUnits(prev, units);
        if (
          nextCustomUnits.length === prev.length &&
          nextCustomUnits.every((u, idx) => u === prev[idx])
        ) {
          return prev;
        }
        writeWarungState(products, transactions, bonRecords, nextCustomUnits, showToast);
        return nextCustomUnits;
      });
    },
    [bonRecords, products, showToast, transactions]
  );

  const commitTransaction = (
    payload: PendingBonTransaction,
    bonCustomerName?: string
  ) => {
    const nextProducts = [...products];
    const addedCatalogProducts: Product[] = [];
    const preparedItems = payload.items.map((rawItem) => {
      const item = { ...rawItem };
      const itemKey = productCatalogKey(item.name, item.unit, payload.type);
      const existingIndex = nextProducts.findIndex(
        (product) =>
          productCatalogKey(product.name, product.unit, product.transactionType || "Pemasukan") ===
          itemKey
      );
      if (existingIndex >= 0) {
        const existingProduct = nextProducts[existingIndex];
        if ((Number(existingProduct.price) || 0) <= 0 && item.price > 0) {
          nextProducts[existingIndex] = {
            ...existingProduct,
            price: item.price,
          };
        }
        item.productId = existingProduct.id;
        return item;
      }
      const product: Product = {
        id: `p${Date.now()}${Math.random().toString(36).slice(2, 7)}`,
        name: item.name,
        unit: item.unit,
        price: item.price,
        transactionType: payload.type,
      };
      item.productId = product.id;
      nextProducts.push(product);
      addedCatalogProducts.push(product);
      return item;
    });
    nextProducts.sort(compareProductNames);
    const nextCustomUnits = mergeRegisteredUnits(
      customUnits,
      preparedItems.map((item) => item.unit)
    );

    const date = new Date().toISOString();
    const transactionId = createTransactionId(date);
    const nextTransactions = [...transactions];
    const nextBonRecords = [...bonRecords];

    if (payload.shortage > 0 && bonCustomerName) {
      if (payload.received > 0) {
        const itemSummary = transactionDescription({ items: preparedItems } as Transaction);
        nextTransactions.push({
          id: transactionId,
          date,
          type: "Pemasukan",
          expenseKind: "",
          payment: "Tunai (sebagian bon)",
          items: [
            {
              productId: null,
              name: `Tunai sebagian - ${bonCustomerName} (${itemSummary})`,
              unit: "kali",
              quantity: 1,
              price: payload.received,
              total: payload.received,
            },
          ],
          total: payload.received,
          cashReceived: payload.received,
          change: 0,
        });
      }

      const bonItemSummaries = preparedItems.map((item) => ({
        name: item.name,
        unit: item.unit,
        quantity: item.quantity,
        total: item.total,
      }));
      const newBonEntry: BonEntry = {
        transactionId,
        createdAt: date,
        amount: payload.shortage,
        originalAmount: payload.shortage,
        items: bonItemSummaries,
      };
      const targetNameKey = bonNameKey(bonCustomerName);
      const existingBonIndex = nextBonRecords.findIndex(
        (record) => bonNameKey(record.name) === targetNameKey
      );

      let bonId: string;
      let displayBonName = bonCustomerName;
      if (existingBonIndex >= 0) {
        const existingBon = nextBonRecords[existingBonIndex];
        bonId = existingBon.id;
        displayBonName = existingBon.name;
        const existingEntries: BonEntry[] =
          existingBon.entries && existingBon.entries.length > 0
            ? existingBon.entries
            : [
                {
                  transactionId: existingBon.transactionId,
                  createdAt: existingBon.createdAt,
                  amount: existingBon.amount,
                  originalAmount:
                    existingBon.items.reduce((sum, item) => sum + item.total, 0) ||
                    existingBon.amount,
                  items: existingBon.items,
                },
              ];
        nextBonRecords[existingBonIndex] = {
          ...existingBon,
          amount: existingBon.amount + payload.shortage,
          items: [...existingBon.items, ...bonItemSummaries],
          entries: [...existingEntries, newBonEntry],
        };
      } else {
        bonId = `BON-${transactionId}`;
        nextBonRecords.push({
          id: bonId,
          name: bonCustomerName,
          amount: payload.shortage,
          createdAt: date,
          transactionId,
          items: bonItemSummaries,
          entries: [newBonEntry],
          installments: [],
        });
      }

      nextTransactions.push({
        id: `${transactionId}-BON`,
        date,
        type: "Pengeluaran",
        expenseKind: "bon",
        payment: "Bon pelanggan",
        items: [
          {
            productId: null,
            name: `Bon pelanggan - ${displayBonName}`,
            unit: "kali",
            quantity: 1,
            price: payload.shortage,
            total: payload.shortage,
          },
        ],
        total: payload.shortage,
        bonId,
      });
    } else {
      nextTransactions.push({
        id: transactionId,
        date,
        type: payload.type,
        expenseKind: payload.expenseKind,
        payment: "Tunai",
        items: preparedItems,
        total: payload.total,
        cashReceived: payload.type === "Pemasukan" ? payload.received : payload.total,
        change: payload.type === "Pemasukan" ? payload.change : 0,
      });
    }

    if (!writeWarungState(nextProducts, nextTransactions, nextBonRecords, nextCustomUnits, showToast)) {
      return;
    }

    setProducts(nextProducts);
    setTransactions(nextTransactions);
    setBonRecords(nextBonRecords);
    setCustomUnits(nextCustomUnits);
    payload.onSuccessReset();

    const successMessage =
      payload.shortage > 0 && bonCustomerName
        ? payload.received > 0
          ? `Tunai ${rupiah(payload.received)} masuk pemasukan, bon ${rupiah(payload.shortage)} atas nama ${bonCustomerName} dicatat sebagai pengeluaran.`
          : `Bon ${rupiah(payload.shortage)} atas nama ${bonCustomerName} dicatat sebagai pengeluaran.`
        : `${payload.type} berhasil dicatat sebesar ${rupiah(payload.total)}.`;
    showToast(
      addedCatalogProducts.length
        ? `${successMessage} ${addedCatalogProducts.length} barang baru otomatis masuk katalog.`
        : successMessage
    );
  };

  const handleSaveTransaction = (payload: PendingBonTransaction) => {
    showContactPromptIfTrialExpired();
    if (payload.shortage > 0) {
      setPendingBonTx(payload);
      return;
    }
    commitTransaction(payload);
  };

  const handleRecordBonPayment = (bonId: string, amount: number): boolean => {
    const bon = bonRecords.find((record) => record.id === bonId);
    if (!bon) return false;
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      showToast("Masukkan nominal cicilan yang valid.");
      return false;
    }
    if (amount > bon.amount) {
      showToast(`Nominal tidak boleh melebihi sisa bon ${rupiah(bon.amount)}.`);
      return false;
    }
    const remaining = bon.amount - amount;
    const isSettled = remaining === 0;
    const date = new Date().toISOString();
    const repayMonth = localDateKey(date).slice(0, 7);
    const repaymentName = isSettled
      ? `Bayar bon (${bon.name})`
      : `Bayar bon (${bon.name}) (cicilan)`;

    const sourceEntries: BonEntry[] =
      bon.entries && bon.entries.length > 0
        ? bon.entries
        : [
            {
              transactionId: bon.transactionId,
              createdAt: bon.createdAt,
              amount: bon.amount,
              originalAmount:
                bon.items.reduce((sum, item) => sum + item.total, 0) || bon.amount,
              items: bon.items,
            },
          ];

    let paymentLeft = amount;
    let sameMonthReductionTotal = 0;
    const sameMonthReductionByTxId = new Map<string, number>();

    const updatedEntries = sourceEntries.map((entry) => {
      if (paymentLeft <= 0 || entry.amount <= 0) return entry;
      const applied = Math.min(entry.amount, paymentLeft);
      paymentLeft -= applied;
      if (localDateKey(entry.createdAt).slice(0, 7) === repayMonth) {
        sameMonthReductionTotal += applied;
        if (entry.transactionId) {
          const bonTxId = `${entry.transactionId}-BON`;
          sameMonthReductionByTxId.set(
            bonTxId,
            (sameMonthReductionByTxId.get(bonTxId) || 0) + applied
          );
        }
      }
      return {
        ...entry,
        amount: entry.amount - applied,
      };
    });

    const transaction: Transaction = {
      id: createTransactionId(date),
      date,
      type: "Pemasukan",
      expenseKind: "",
      payment: isSettled ? "Tunai - pelunasan bon" : "Tunai - cicilan bon",
      kind: isSettled ? "pelunasan_bon" : "cicilan_bon",
      bonId: bon.id,
      items: [
        {
          productId: null,
          name: repaymentName,
          unit: "kali",
          quantity: 1,
          price: amount,
          total: amount,
        },
      ],
      total: amount,
    };

    let remainingUnmatchedReduction = sameMonthReductionTotal;
    sameMonthReductionByTxId.forEach((val) => {
      remainingUnmatchedReduction -= val;
    });

    let nextTransactions = transactions.flatMap((tx) => {
      const isMatchingBonExpense =
        tx.type === "Pengeluaran" &&
        tx.expenseKind === "bon" &&
        localDateKey(tx.date).slice(0, 7) === repayMonth;

      if (!isMatchingBonExpense) return [tx];

      const directReduction = sameMonthReductionByTxId.get(tx.id) || 0;
      let reduction = directReduction;
      if (reduction === 0 && remainingUnmatchedReduction > 0 && tx.bonId === bon.id) {
        const txTotal = Number(tx.total) || 0;
        reduction = Math.min(txTotal, remainingUnmatchedReduction);
        remainingUnmatchedReduction -= reduction;
      }

      if (reduction <= 0) return [tx];

      const nextExpenseTotal = Math.max(0, (Number(tx.total) || 0) - reduction);
      if (nextExpenseTotal === 0) {
        return [];
      }
      return [
        {
          ...tx,
          total: nextExpenseTotal,
          items: tx.items.map((item, idx) =>
            idx === 0
              ? { ...item, price: nextExpenseTotal, total: nextExpenseTotal }
              : item
          ),
        },
      ];
    });
    nextTransactions = [...nextTransactions, transaction];

    const nextInstallments = [
      ...(bon.installments || []),
      { amount, date },
    ];
    const nextBonRecords = remaining
      ? bonRecords.map((record) =>
          record.id === bon.id
            ? {
                ...record,
                amount: remaining,
                entries: updatedEntries,
                installments: nextInstallments,
              }
            : record
        )
      : bonRecords.filter((record) => record.id !== bon.id);

    if (!writeWarungState(products, nextTransactions, nextBonRecords, customUnits, showToast)) {
      return false;
    }
    setTransactions(nextTransactions);
    setBonRecords(nextBonRecords);
    const hasSameMonthReduction = sameMonthReductionTotal > 0;
    showToast(
      isSettled
        ? hasSameMonthReduction
          ? `Bayar bon (${bon.name}) lunas (${rupiah(amount)}). Masuk ke pemasukan dan mengurangi pengeluaran bulan ini.`
          : `Bayar bon (${bon.name}) lunas (${rupiah(amount)}). Masuk ke pemasukan tanpa mengubah pengeluaran.`
        : hasSameMonthReduction
          ? `Cicilan bon ${bon.name} ${rupiah(amount)} disimpan. Sisa bon: ${rupiah(remaining)}.`
          : `Cicilan bon ${bon.name} ${rupiah(amount)} disimpan ke pemasukan. Sisa bon: ${rupiah(remaining)}.`
    );
    return true;
  };

  const handleSaveProduct = (data: {
    id: string | null;
    name: string;
    unit: string;
    price: number;
    transactionType: TransactionType;
  }): boolean => {
    const wasEditing = Boolean(data.id);
    const nextProducts = data.id
      ? products
          .map((product) =>
            product.id === data.id
              ? {
                  ...product,
                  name: data.name,
                  unit: data.unit,
                  price: data.price,
                  transactionType: data.transactionType,
                }
              : product
          )
          .sort(compareProductNames)
      : [
          ...products,
          {
            id: `p${Date.now()}`,
            name: data.name,
            unit: data.unit,
            price: data.price,
            transactionType: data.transactionType,
          },
        ].sort(compareProductNames);

    const nextCustomUnits = mergeRegisteredUnits(customUnits, [data.unit]);
    if (!writeWarungState(nextProducts, transactions, bonRecords, nextCustomUnits, showToast)) {
      return false;
    }
    setProducts(nextProducts);
    setCustomUnits(nextCustomUnits);
    showToast(
      wasEditing
        ? `${data.name} berhasil diperbarui.`
        : `${data.name} berhasil ditambahkan ke katalog.`
    );
    return true;
  };

  const handleDeleteProduct = (product: Product) => {
    setConfirmState({
      title: "Hapus produk",
      message: `Hapus "${product.name}" dari katalog? Riwayat transaksi tidak akan dihapus.`,
      confirmLabel: "Hapus",
      onConfirm: () => {
        const nextProducts = products.filter((entry) => entry.id !== product.id);
        if (!writeWarungState(nextProducts, transactions, bonRecords, customUnits, showToast)) {
          return;
        }
        setProducts(nextProducts);
        showToast(`${product.name} dihapus dari katalog.`);
      },
    });
  };

  const handleBulkImportProducts = (
    items: BulkImportItem[],
    duplicateMode: "skip" | "update"
  ): boolean => {
    const nextProducts = [...products];
    const indexByProductKey = new Map<string, number>();
    nextProducts.forEach((p, idx) => {
      indexByProductKey.set(
        productCatalogKey(p.name, p.unit, p.transactionType || "Pemasukan"),
        idx
      );
    });

    let addedCount = 0;
    let updatedCount = 0;

    items.forEach((item, offset) => {
      const key = productCatalogKey(item.name, item.unit, "Pemasukan");
      const existingIdx = indexByProductKey.get(key);
      if (existingIdx !== undefined) {
        if (duplicateMode === "update") {
          nextProducts[existingIdx] = {
            ...nextProducts[existingIdx],
            name: item.name,
            unit: item.unit,
            price: item.price,
          };
          updatedCount += 1;
        }
        return;
      }
      const newProduct: Product = {
        id: `p${Date.now()}-${offset}-${Math.random().toString(36).slice(2, 6)}`,
        name: item.name,
        unit: item.unit,
        price: item.price,
        transactionType: "Pemasukan",
      };
      indexByProductKey.set(key, nextProducts.length);
      nextProducts.push(newProduct);
      addedCount += 1;
    });

    nextProducts.sort(compareProductNames);
    const nextCustomUnits = mergeRegisteredUnits(
      customUnits,
      items.map((item) => item.unit)
    );
    if (!writeWarungState(nextProducts, transactions, bonRecords, nextCustomUnits, showToast)) {
      return false;
    }

    setProducts(nextProducts);
    setCustomUnits(nextCustomUnits);
    if (addedCount > 0 && updatedCount > 0) {
      showToast(
        `${addedCount} produk baru ditambahkan dan ${updatedCount} produk diperbarui dari Google Sheet.`
      );
    } else if (updatedCount > 0) {
      showToast(`${updatedCount} produk berhasil diperbarui dari Google Sheet.`);
    } else {
      showToast(`${addedCount} produk berhasil diimpor ke katalog.`);
    }
    return true;
  };

  const activeLabel =
    NAV_ITEMS.find((item) => item.id === activePage)?.label || "Dashboard";

  return (
    <>
      <div className="app-shell">
        <aside className="sidebar" id="sidebar">
          <a
            className="brand"
            href="#dashboard"
            aria-label="Bangkit Jaya"
            onClick={(e) => {
              e.preventDefault();
              changePage("dashboard");
            }}
          >
            <span
              className="brand-mark"
              role="img"
              aria-label="Logo Bangkit Jaya"
            ></span>
            <span className="brand-name">PD BANGKIT JAYA</span>
          </a>

          <span className="nav-caption">MENU UTAMA</span>
          <nav className="main-nav" aria-label="Menu utama">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                className={`nav-item ${activePage === item.id ? "active" : ""}`}
                data-page={item.id}
                onClick={() => changePage(item.id)}
              >
                <NavIcon page={item.id} />
                {item.label}
              </button>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <PWAInstallButton variant="sidebar" />
          </div>
        </aside>

        <main className="main-area" ref={mainAreaRef}>
          <header className="topbar">
            <div className="breadcrumb">
              <span>Bangkit Jaya</span>
              <b>/</b>
              <strong id="pageCrumb">{activeLabel}</strong>
            </div>
            <div className="topbar-actions">
              <span className="today-label" id="todayLabel">
                {headerDate}
              </span>
              <button
                className="icon-button notification-button"
                aria-label="Notifikasi"
              >
                ♧<i></i>
              </button>
            </div>
          </header>

          <div className="page-content">
            <DashboardPage
              active={activePage === "dashboard"}
              headerDate={headerDate}
              todayKey={todayKey}
              transactions={transactions}
              bonRecords={bonRecords}
              onRecordBonPayment={handleRecordBonPayment}
              onShowToast={showToast}
            />

            <TransactionPage
              active={activePage === "transaksi"}
              headerDate={headerDate}
              products={products}
              customUnits={customUnits}
              onRegisterUnits={registerUnits}
              onSaveTransaction={handleSaveTransaction}
              onPrintReceipt={(receipt) => {
                showContactPromptIfTrialExpired();
                setReceiptPreview(receipt);
              }}
              onRequestConfirmDiscard={(onConfirm) =>
                setConfirmState({
                  title: "Batalkan rincian?",
                  message: "Rincian yang sudah diisi akan dihapus. Lanjutkan?",
                  confirmLabel: "Lanjutkan",
                  onConfirm,
                })
              }
              onShowToast={showToast}
            />

            <CatalogPage
              active={activePage === "katalog"}
              headerDate={headerDate}
              products={products}
              onAddProduct={() => {
                setEditingProduct(null);
                setProductModalOpen(true);
              }}
              onImportGoogleSheet={() => setSheetsModalOpen(true)}
              onEditProduct={(product) => {
                setEditingProduct(product);
                setProductModalOpen(true);
              }}
              onDeleteProduct={handleDeleteProduct}
            />

            <HistoryPage
              active={activePage === "riwayat"}
              headerDate={headerDate}
              transactions={transactions}
              bonRecords={bonRecords}
            />

            <ReportPage
              active={activePage === "laporan"}
              headerDate={headerDate}
              todayKey={todayKey}
              transactions={transactions}
              onPrintReport={(report) => {
                showContactPromptIfTrialExpired();
                setReportPreview(report);
              }}
            />
          </div>
        </main>
      </div>

      <nav
        className="bottom-nav"
        aria-label="Navigasi utama"
        aria-hidden={keyboardOpen || undefined}
      >
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            className={`nav-item ${activePage === item.id ? "active" : ""}`}
            data-page={item.id}
            onClick={() => changePage(item.id)}
          >
            <NavIcon page={item.id} />
            <span className="nav-label">{item.label}</span>
          </button>
        ))}
      </nav>

      <BonModal
        open={Boolean(pendingBonTx)}
        items={pendingBonTx?.items || []}
        existingNames={bonRecords.map((record) => record.name)}
        onClose={() => setPendingBonTx(null)}
        onConfirm={(customerName) => {
          const tx = pendingBonTx;
          setPendingBonTx(null);
          if (tx) commitTransaction(tx, customerName);
        }}
        onShowToast={showToast}
      />

      <ProductModal
        open={productModalOpen}
        editingProduct={editingProduct}
        customUnits={customUnits}
        onClose={() => {
          setProductModalOpen(false);
          setEditingProduct(null);
        }}
        onSave={handleSaveProduct}
        onShowToast={showToast}
      />

      <GoogleSheetsImportModal
        open={sheetsModalOpen}
        existingProducts={products}
        onClose={() => setSheetsModalOpen(false)}
        onImport={handleBulkImportProducts}
        onShowToast={showToast}
      />

      <ReceiptModal
        receipt={receiptPreview}
        onClose={() => setReceiptPreview(null)}
        onShowToast={showToast}
      />

      <ReportPrintModal
        report={reportPreview}
        onClose={() => setReportPreview(null)}
        onShowToast={showToast}
      />

      <ConfirmModal
        confirmState={confirmState}
        onCancel={() => setConfirmState(null)}
      />

      <ContactPromptModal
        open={contactPromptOpen}
        onClose={() => setContactPromptOpen(false)}
      />

      <div
        className={`toast ${toastVisible ? "show" : ""}`}
        id="toast"
        role="status"
      >
        {toastMessage}
      </div>
    </>
  );
}
