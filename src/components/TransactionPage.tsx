import { useRef, useState } from "react";
import type { Product, TransactionItem, TransactionLineDraft, TransactionType } from "../types";
import {
  compareProductNames,
  formatIntegerInputElement,
  formatNumberWithDots,
  getUnitOptionsWithCustom,
  parseIntegerAmount,
  rupiah,
} from "../utils/warung";

import type { ReceiptPreviewData } from "./ReceiptModal";

interface TransactionPageProps {
  active: boolean;
  headerDate: string;
  products: Product[];
  customUnits: string[];
  onRegisterUnits: (units: string[]) => void;
  onSaveTransaction: (payload: {
    type: TransactionType;
    expenseKind: "" | "stok" | "umum";
    items: TransactionItem[];
    total: number;
    received: number;
    change: number;
    shortage: number;
    onSuccessReset: () => void;
  }) => void;
  onPrintReceipt: (receipt: ReceiptPreviewData) => void;
  onRequestConfirmDiscard: (onConfirm: () => void) => void;
  onShowToast: (msg: string) => void;
}

let lineUidSequence = 0;

function createEmptyLine(defaultUnit: string): TransactionLineDraft {
  return {
    uid: ++lineUidSequence,
    productId: null,
    name: "",
    unitSelect: defaultUnit,
    customUnit: "",
    defaultUnit,
    price: "",
    quantity: "1",
  };
}

export function TransactionPage({
  active,
  headerDate,
  products,
  customUnits,
  onRegisterUnits,
  onSaveTransaction,
  onPrintReceipt,
  onRequestConfirmDiscard,
  onShowToast,
}: TransactionPageProps) {
  const [transactionType, setTransactionType] = useState<TransactionType>("Pemasukan");
  const [expenseKind, setExpenseKind] = useState<"stok" | "umum">("stok");
  const [draft, setDraft] = useState<TransactionLineDraft>(() => createEmptyLine("pcs"));
  const [addedItems, setAddedItems] = useState<TransactionLineDraft[]>([]);
  const [cashReceivedText, setCashReceivedText] = useState("");
  const [cashManual, setCashManual] = useState(false);

  const [openSuggestions, setOpenSuggestions] = useState(false);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState<number>(-1);

  const cashReceivedRef = useRef<HTMLInputElement | null>(null);
  const draftNameRef = useRef<HTMLInputElement | null>(null);

  const lineDefaultUnit = (
    type: TransactionType = transactionType,
    kind: "stok" | "umum" = expenseKind
  ) => (type === "Pengeluaran" && kind === "umum" ? "kali" : "pcs");

  const unitValue = (line: TransactionLineDraft) =>
    line.unitSelect === "lainnya" ? line.customUnit.trim() : line.unitSelect.trim();

  const isDraftModified = (line: TransactionLineDraft) =>
    line.name.trim() !== "" ||
    line.price !== "" ||
    unitValue(line) !== line.defaultUnit ||
    line.quantity !== "1";

  const hasDraft = () => cashManual || addedItems.length > 0 || isDraftModified(draft);

  const resetForm = (
    nextType: TransactionType = transactionType,
    nextKind: "stok" | "umum" = expenseKind
  ) => {
    setCashReceivedText("");
    setCashManual(false);
    setOpenSuggestions(false);
    setActiveSuggestionIndex(-1);
    setAddedItems([]);
    setDraft(createEmptyLine(lineDefaultUnit(nextType, nextKind)));
  };

  const handleSetTransactionType = (nextType: TransactionType) => {
    if (nextType === transactionType) return;
    if (hasDraft()) {
      onRequestConfirmDiscard(() => {
        setTransactionType(nextType);
        resetForm(nextType, expenseKind);
      });
      return;
    }
    setTransactionType(nextType);
    resetForm(nextType, expenseKind);
  };

  const handleChangeExpenseKind = (nextKind: "stok" | "umum") => {
    if (nextKind === expenseKind) return;
    if (hasDraft()) {
      onRequestConfirmDiscard(() => {
        setExpenseKind(nextKind);
        resetForm(transactionType, nextKind);
      });
      return;
    }
    setExpenseKind(nextKind);
    resetForm(transactionType, nextKind);
  };

  const findProductMatches = (query: string): Product[] => {
    const normalizedQuery = query.trim().toLocaleLowerCase("id-ID");
    if (!normalizedQuery) return [];
    return products
      .filter(
        (product) =>
          (product.transactionType || "Pemasukan") === transactionType &&
          product.name.toLocaleLowerCase("id-ID").startsWith(normalizedQuery)
      )
      .sort(compareProductNames)
      .slice(0, 20);
  };

  const applyCatalogProduct = (product: Product) => {
    const unitOptions = getUnitOptionsWithCustom(product.unit, customUnits);
    const matchesKnownUnit = unitOptions.some(
      (u) => u.toLocaleLowerCase("id-ID") === product.unit.toLocaleLowerCase("id-ID")
    );
    const resolvedOption =
      unitOptions.find(
        (u) => u.toLocaleLowerCase("id-ID") === product.unit.toLocaleLowerCase("id-ID")
      ) || product.unit;

    setDraft((prev) => ({
      ...prev,
      productId: product.id,
      name: product.name,
      unitSelect: matchesKnownUnit ? resolvedOption : "lainnya",
      customUnit: matchesKnownUnit ? "" : product.unit,
      price: product.price > 0 ? String(product.price) : "",
    }));
    setOpenSuggestions(false);
    setActiveSuggestionIndex(-1);
  };

  const handleDraftNameChange = (nextName: string) => {
    const selectedProduct = products.find((p) => p.id === draft.productId);
    const shouldClearProductId =
      selectedProduct &&
      selectedProduct.name.toLocaleLowerCase("id-ID") !==
        nextName.trim().toLocaleLowerCase("id-ID");

    const normalizedNextName = nextName.trim().toLocaleLowerCase("id-ID");
    const exactMatches = normalizedNextName
      ? products.filter(
          (p) =>
            (p.transactionType || "Pemasukan") === transactionType &&
            p.name.toLocaleLowerCase("id-ID") === normalizedNextName
        )
      : [];

    if (exactMatches.length === 1) {
      applyCatalogProduct(exactMatches[0]);
      return;
    }

    setDraft((prev) => ({
      ...prev,
      name: nextName,
      productId: shouldClearProductId ? null : prev.productId,
    }));
    setOpenSuggestions(true);
    setActiveSuggestionIndex(-1);
  };

  const toTransactionItem = (line: TransactionLineDraft): TransactionItem => {
    const name = line.name.trim();
    const quantity = Number(line.quantity);
    const price = Number(line.price);
    const unit = unitValue(line);
    return {
      productId: line.productId || null,
      name,
      unit,
      quantity,
      price,
      total: Math.round(quantity * price),
    };
  };

  const isValidItem = (item: TransactionItem) =>
    Boolean(item.name) &&
    Boolean(item.unit) &&
    Number.isFinite(item.quantity) &&
    item.quantity > 0 &&
    Number.isFinite(item.price) &&
    item.price > 0;

  const handleAddDraftItem = () => {
    const item = toTransactionItem(draft);
    if (!isValidItem(item)) {
      onShowToast("Lengkapi nama barang, satuan, harga satuan, dan jumlah.");
      draftNameRef.current?.focus();
      return;
    }

    onRegisterUnits([item.unit]);
    setAddedItems((prev) => [...prev, { ...draft }]);
    setDraft(createEmptyLine(lineDefaultUnit()));
    setOpenSuggestions(false);
    setActiveSuggestionIndex(-1);
    draftNameRef.current?.focus();
  };

  const addedTotal = addedItems.reduce((sum, line) => {
    const quantity = Number(line.quantity) || 0;
    const price = Number(line.price) || 0;
    return sum + Math.round(quantity * price);
  }, 0);

  const draftHasValue = draft.name.trim() !== "" || draft.price !== "";
  const draftLineTotal = Math.round((Number(draft.quantity) || 0) * (Number(draft.price) || 0));
  const total = addedTotal + (draftHasValue ? draftLineTotal : 0);

  const isCashIncome = transactionType === "Pemasukan";
  const settlement = (() => {
    if (!isCashIncome) return { received: total, change: 0, shortage: 0, valid: true };
    if (cashReceivedText === "") return { received: 0, change: 0, shortage: 0, valid: false };
    const received = parseIntegerAmount(cashReceivedText);
    if (received === null) return { received: 0, change: 0, shortage: 0, valid: false };
    return {
      received,
      change: Math.max(0, received - total),
      shortage: Math.max(0, total - received),
      valid: true,
    };
  })();

  const cashState = !settlement.valid
    ? "empty"
    : settlement.shortage > 0
      ? "short"
      : settlement.change > 0
        ? "change"
        : "exact";

  const cashMessage = !settlement.valid
    ? "Masukkan uang yang diterima."
    : settlement.shortage > 0
      ? `Kurang ${rupiah(settlement.shortage)}. Akan dicatat murni sebagai pengeluaran (bon) saat transaksi disimpan.`
      : settlement.change > 0
        ? "Kembalian terhitung otomatis."
        : "Uang pas.";

  const collectItemsForSubmission = (emptyToast: string): TransactionItem[] | null => {
    const committedItems = addedItems.map(toTransactionItem);
    const draftTouched = draft.name.trim() !== "" || draft.price !== "";
    const draftItem = toTransactionItem(draft);

    if (committedItems.length === 0) {
      if (!isValidItem(draftItem)) {
        onShowToast(emptyToast);
        return null;
      }
      return [draftItem];
    }

    if (draftTouched) {
      if (!isValidItem(draftItem)) {
        onShowToast(emptyToast);
        return null;
      }
      return [...committedItems, draftItem];
    }

    if (committedItems.some((item) => !isValidItem(item))) {
      onShowToast(emptyToast);
      return null;
    }

    return committedItems;
  };

  const handleSave = () => {
    const items = collectItemsForSubmission(
      "Lengkapi nama barang, satuan, harga satuan, dan jumlah."
    );
    if (!items) return;

    const finalTotal = items.reduce((sum, item) => sum + item.total, 0);
    const finalReceived = isCashIncome ? settlement.received : finalTotal;
    const finalChange = isCashIncome ? Math.max(0, finalReceived - finalTotal) : 0;
    const finalShortage = isCashIncome ? Math.max(0, finalTotal - finalReceived) : 0;

    if (transactionType === "Pemasukan" && !settlement.valid) {
      onShowToast("Masukkan jumlah uang tunai yang diterima.");
      cashReceivedRef.current?.focus();
      return;
    }

    onSaveTransaction({
      type: transactionType,
      expenseKind: transactionType === "Pengeluaran" ? expenseKind : "",
      items,
      total: finalTotal,
      received: finalReceived,
      change: finalChange,
      shortage: finalShortage,
      onSuccessReset: () => resetForm(transactionType, expenseKind),
    });
  };

  const handleOpenPrint = () => {
    const items = collectItemsForSubmission("Lengkapi rincian barang sebelum mencetak.");
    if (!items) return;

    onRegisterUnits(items.map((item) => item.unit));
    const finalTotal = items.reduce((sum, item) => sum + item.total, 0);
    const finalReceived = isCashIncome ? settlement.received : finalTotal;
    const finalChange = isCashIncome ? Math.max(0, finalReceived - finalTotal) : 0;
    const finalShortage = isCashIncome ? Math.max(0, finalTotal - finalReceived) : 0;

    onPrintReceipt({
      type: transactionType,
      date: new Date(),
      items,
      total: finalTotal,
      cashValid: settlement.valid,
      received: finalReceived,
      change: finalChange,
      shortage: finalShortage,
    });
  };

  const isExpense = transactionType === "Pengeluaran";
  const matches = openSuggestions ? findProductMatches(draft.name) : [];
  const suggestionsVisible = matches.length > 0;
  const unitOptions = getUnitOptionsWithCustom(
    draft.unitSelect !== "lainnya" ? draft.unitSelect : "",
    customUnits
  );
  const nameInputId = "transaction-product-name-draft";
  const suggestionListId = "transaction-product-suggestions-draft";

  return (
    <section className={`page-view ${active ? "active" : ""}`} id="page-transaksi">
      <div className="page-heading page-heading-wrap transaction-page-heading">
        <div className="page-date-row">
          <time className="page-header-date" data-header-date>
            {headerDate}
          </time>
        </div>
        <div className="page-title-card">
          <span
            className="transaction-page-logo page-title-logo"
            role="img"
            aria-label="Logo Bangkit Jaya"
          ></span>
          <div className="page-title-copy">
            <h1>Transaksi</h1>
            <p>Catat pemasukan dan pengeluaran warung</p>
          </div>
        </div>
      </div>

      <div className="transaction-type-switch" role="group" aria-label="Jenis transaksi">
        <button
          type="button"
          className={`type-choice income-choice ${transactionType === "Pemasukan" ? "active" : ""}`}
          data-type="Pemasukan"
          aria-pressed={transactionType === "Pemasukan"}
          onClick={() => handleSetTransactionType("Pemasukan")}
        >
          <span>＋</span>Pemasukan
        </button>
        <button
          type="button"
          className={`type-choice expense-choice ${transactionType === "Pengeluaran" ? "active" : ""}`}
          data-type="Pengeluaran"
          aria-pressed={transactionType === "Pengeluaran"}
          onClick={() => handleSetTransactionType("Pengeluaran")}
        >
          <span>−</span>Pengeluaran
        </button>
      </div>

      <div className="transaction-layout">
        <section className="panel transaction-lines-panel">
          <label className="expense-kind-field" id="expenseKindField" hidden={!isExpense}>
            Jenis pengeluaran
            <select
              id="expenseKind"
              value={expenseKind}
              onChange={(e) => handleChangeExpenseKind(e.target.value as "stok" | "umum")}
            >
              <option value="stok">Belanja barang dagangan</option>
              <option value="umum">Biaya umum (listrik, ongkir, dan lainnya)</option>
            </select>
          </label>

          <div className="transaction-entry-box" id="transactionEntryBox">
            <div className="line-field line-name">
              <div className="line-name-control">
                <input
                  ref={draftNameRef}
                  id={nameInputId}
                  data-field="name"
                  type="text"
                  maxLength={80}
                  autoComplete="off"
                  placeholder="Ketik nama barang..."
                  aria-label="Nama barang atau keperluan"
                  role="combobox"
                  aria-autocomplete="list"
                  aria-expanded={suggestionsVisible}
                  aria-controls={suggestionListId}
                  value={draft.name}
                  onFocus={() => {
                    if (draft.name.trim()) setOpenSuggestions(true);
                  }}
                  onChange={(e) => handleDraftNameChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (!suggestionsVisible) return;
                    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                      e.preventDefault();
                      const dir = e.key === "ArrowDown" ? 1 : -1;
                      setActiveSuggestionIndex((prev) =>
                        prev >= 0
                          ? (prev + dir + matches.length) % matches.length
                          : dir > 0
                            ? 0
                            : matches.length - 1
                      );
                    } else if (e.key === "Enter") {
                      e.preventDefault();
                      const selected =
                        matches[activeSuggestionIndex >= 0 ? activeSuggestionIndex : 0];
                      if (selected) applyCatalogProduct(selected);
                    } else if (e.key === "Escape") {
                      setOpenSuggestions(false);
                      setActiveSuggestionIndex(-1);
                    }
                  }}
                  onBlur={() => {
                    setTimeout(() => {
                      setOpenSuggestions(false);
                    }, 100);
                  }}
                />
                <div
                  className="product-suggestions"
                  id={suggestionListId}
                  role="listbox"
                  aria-label="Pilihan katalog"
                  hidden={!suggestionsVisible}
                >
                  {matches.map((product, idx) => (
                    <button
                      key={product.id}
                      type="button"
                      className="product-suggestion"
                      role="option"
                      aria-selected={idx === activeSuggestionIndex}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyCatalogProduct(product)}
                    >
                      <span className="product-suggestion-name">{product.name}</span>
                      <span className="product-suggestion-details">
                        {product.unit} ·{" "}
                        {product.price > 0 ? rupiah(product.price) : "Harga belum diisi"}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="transaction-entry-row">
              <label className="line-field">
                <span>Satuan</span>
                <select
                  data-field="unit"
                  value={draft.unitSelect}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraft((prev) => ({ ...prev, unitSelect: val }));
                  }}
                >
                  {unitOptions.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                  <option value="lainnya">Lainnya…</option>
                </select>
                <input
                  data-custom-unit
                  type="text"
                  maxLength={20}
                  placeholder="Tulis satuan"
                  aria-label="Satuan lainnya"
                  hidden={draft.unitSelect !== "lainnya"}
                  value={draft.customUnit}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraft((prev) => ({ ...prev, customUnit: val }));
                  }}
                />
              </label>

              <label className="line-field">
                <span>Harga satuan</span>
                <input
                  data-field="price"
                  type="number"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  placeholder="0"
                  value={draft.price}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraft((prev) => ({ ...prev, price: val }));
                  }}
                />
              </label>

              <div className="line-field">
                <span>Qty</span>
                <div className="entry-qty-stepper">
                  <button
                    type="button"
                    className="entry-qty-step"
                    aria-label="Kurangi qty"
                    disabled={(Number(draft.quantity) || 0) <= 1}
                    onClick={() => {
                      const current = Number(draft.quantity) || 1;
                      const next =
                        current > 1
                          ? Math.max(1, Math.round((current - 1) * 1000) / 1000)
                          : 1;
                      setDraft((prev) => ({ ...prev, quantity: String(next) }));
                    }}
                  >
                    −
                  </button>
                  <input
                    data-field="quantity"
                    type="number"
                    min="0.01"
                    step="any"
                    inputMode="decimal"
                    aria-label="Qty"
                    value={draft.quantity}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraft((prev) => ({ ...prev, quantity: val }));
                    }}
                  />
                  <button
                    type="button"
                    className="entry-qty-step"
                    aria-label="Tambah qty"
                    onClick={() => {
                      const current = Number(draft.quantity) || 0;
                      const next = Math.round((current + 1) * 1000) / 1000;
                      setDraft((prev) => ({ ...prev, quantity: String(next) }));
                    }}
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              className="add-line-button"
              id="addTransactionLine"
              onClick={handleAddDraftItem}
            >
              ＋ Tambah barang
            </button>
          </div>

          <div className="added-items-list" id="transactionLines" aria-label="Daftar transaksi">
            <div className="added-items-heading">Daftar transaksi</div>
            {addedItems.length === 0 && !draftHasValue && (
              <p className="added-items-empty">Belum ada barang yang dicatat.</p>
            )}
            {addedItems.map((line) => {
              const lineQty = Number(line.quantity) || 0;
              const linePrice = Number(line.price) || 0;
              const lineTotal = Math.round(lineQty * linePrice);
              const lineUnit = unitValue(line);

              return (
                <div key={line.uid} className="added-item-row">
                  <div className="added-item-info">
                    <strong>{line.name}</strong>
                    <span>
                      {line.quantity} {lineUnit}
                    </span>
                  </div>
                  <strong className="added-item-total">{rupiah(lineTotal)}</strong>
                  <div className="added-item-actions">
                    <button
                      type="button"
                      className="line-remove added-item-remove"
                      aria-label={`Hapus ${line.name}`}
                      onClick={() =>
                        setAddedItems((prev) =>
                          prev.filter((entry) => entry.uid !== line.uid)
                        )
                      }
                    >
                      ×
                    </button>
                  </div>
                </div>
              );
            })}
            {draftHasValue && (
              <div className="added-item-row added-item-draft">
                <div className="added-item-info">
                  <strong>{draft.name.trim() || "(Belum ada nama)"}</strong>
                  <span>
                    {draft.quantity || "0"} {unitValue(draft)}
                  </span>
                </div>
                <strong className="added-item-total">{rupiah(draftLineTotal)}</strong>
                <div className="added-item-actions">
                  <button
                    type="button"
                    className="line-remove added-item-remove"
                    aria-label="Hapus barang aktif"
                    onClick={() => {
                      setDraft(createEmptyLine(lineDefaultUnit()));
                      setOpenSuggestions(false);
                      setActiveSuggestionIndex(-1);
                    }}
                  >
                    ×
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="transaction-summary">
            <div className="summary-line transaction-total">
              <span>Total transaksi</span>
              <strong id="transactionTotal">{rupiah(total)}</strong>
            </div>
            <div className="cash-payment-fields" id="cashPaymentFields" hidden={!isCashIncome}>
              <div className="cash-fields-row">
                <label className="cash-received-label" htmlFor="cashReceived">
                  Diterima
                  <input
                    ref={cashReceivedRef}
                    id="cashReceived"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="Masukkan uang yang diterima"
                    value={cashReceivedText}
                    onChange={(e) => {
                      const formatted = formatIntegerInputElement(e.currentTarget);
                      setCashManual(true);
                      setCashReceivedText(formatted);
                    }}
                  />
                </label>
                <label className="cash-change-label" htmlFor="cashChange">
                  Kembalian (Rp)
                  <input
                    id="cashChange"
                    type="text"
                    value={formatNumberWithDots(settlement.valid ? settlement.change : 0)}
                    readOnly
                    aria-label="Kembalian otomatis"
                  />
                </label>
              </div>
              <div
                className="cash-difference"
                id="cashDifference"
                data-state={cashState}
                role="status"
              >
                {cashMessage}
              </div>
            </div>
            <button
              className="primary-button save-transaction-button"
              id="saveTransaction"
              onClick={handleSave}
            >
              <span>✓</span> Simpan transaksi
            </button>
            <button
              type="button"
              className="secondary-button print-transaction-button"
              id="printTransaction"
              onClick={handleOpenPrint}
            >
              <span>🖨</span> Print belanjaan
            </button>
            <p className="save-hint">
              Transaksi tersimpan ke riwayat dan memperbarui saldo.
            </p>
          </div>
        </section>
      </div>
    </section>
  );
}
