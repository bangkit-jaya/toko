import type {
  BonEntry,
  BonInstallment,
  BonItemSummary,
  BonRecord,
  Product,
  Transaction,
  TransactionType,
} from "../types";

export const UNIT_OPTIONS = [
  "botol",
  "buah",
  "bungkus",
  "cup",
  "dus",
  "gelas",
  "gram",
  "ikat",
  "kaleng",
  "kali",
  "karung",
  "kg",
  "lembar",
  "liter",
  "meter",
  "ml",
  "ons",
  "pack",
  "pcs",
  "porsi",
  "sachet",
] as const;

export function bonNameKey(name: string): string {
  return String(name || "").trim().toLocaleLowerCase("id-ID");
}

export function productCatalogKey(
  name: string,
  unit: string,
  transactionType: TransactionType = "Pemasukan"
): string {
  return `${String(name || "").trim().toLocaleLowerCase("id-ID")}\u0000${String(unit || "")
    .trim()
    .toLocaleLowerCase("id-ID")}\u0000${transactionType}`;
}

export function mergeRegisteredUnits(existing: string[], additions: string[]): string[] {
  const seen = new Set<string>(UNIT_OPTIONS.map((u) => u.toLocaleLowerCase("id-ID")));
  const custom: string[] = [];

  for (const raw of [...existing, ...additions]) {
    const trimmed = String(raw || "").trim().slice(0, 20);
    if (!trimmed) continue;
    const normalized = trimmed.toLocaleLowerCase("id-ID");
    if (normalized === "lainnya" || seen.has(normalized)) continue;
    seen.add(normalized);
    custom.push(trimmed);
  }

  return custom.sort((a, b) => a.localeCompare(b, "id-ID", { sensitivity: "base" }));
}

export function getUnitOptionsWithCustom(
  customValue?: string,
  registeredUnits: string[] = []
): string[] {
  const seen = new Set<string>();
  const options: string[] = [];

  for (const raw of [...UNIT_OPTIONS, ...registeredUnits, String(customValue || "")]) {
    const trimmed = String(raw || "").trim();
    if (!trimmed) continue;
    const normalized = trimmed.toLocaleLowerCase("id-ID");
    if (normalized === "lainnya" || seen.has(normalized)) continue;
    seen.add(normalized);
    options.push(trimmed);
  }

  return options.sort((a, b) => a.localeCompare(b, "id-ID", { sensitivity: "base" }));
}

const memoryStorage = new Map<string, string>();
const FREE_TRIAL_STARTED_AT_KEY = "warungku-free-trial-started-at";
const FREE_TRIAL_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

export function getOrStartFreeTrialStartedAt(now = Date.now()): number {
  if (typeof window === "undefined") return now;

  let saved: string | null = null;
  try {
    saved = window.localStorage.getItem(FREE_TRIAL_STARTED_AT_KEY);
  } catch (error) {
    console.error("Tidak dapat membaca tanggal mulai masa gratis dari browser.", error);
  }

  saved ??= memoryStorage.get(FREE_TRIAL_STARTED_AT_KEY) ?? null;
  if (saved === null) {
    saved = String(now);
    memoryStorage.set(FREE_TRIAL_STARTED_AT_KEY, saved);
    try {
      window.localStorage.setItem(FREE_TRIAL_STARTED_AT_KEY, saved);
    } catch (error) {
      console.error("Tidak dapat menyimpan tanggal mulai masa gratis di browser.", error);
    }
  }

  const startedAt = Number(saved);
  if (!Number.isSafeInteger(startedAt) || startedAt < 0) {
    throw new Error("Tanggal mulai masa gratis tersimpan tidak valid.");
  }
  return startedAt;
}

export function isFreeTrialExpired(startedAt: number, now = Date.now()): boolean {
  return now - startedAt >= FREE_TRIAL_DURATION_MS;
}

export function isOfflinePrototypeMode(): boolean {
  if (typeof window === "undefined") return false;
  if (window.location.protocol === "file:") return true;
  if (typeof document !== "undefined") {
    const meta = document.querySelector('meta[name="warung-prototype-mode"]');
    if (meta?.getAttribute("content") === "offline-file") return true;
  }
  return false;
}

export function hasStoredWarungState(): boolean {
  const keys = ["warungku-data", "warungku-products", "warungku-transactions"];
  for (const key of keys) {
    try {
      if (localStorage.getItem(key) !== null) return true;
    } catch {
      // Ignore storage read errors and check memory fallback
    }
    if (memoryStorage.has(key)) return true;
  }
  return false;
}

export function removeStorageKey(key: string) {
  memoryStorage.delete(key);
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage cleanup errors
  }
}

export function readStorageJson<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    if (value !== null) {
      return JSON.parse(value) as T;
    }
  } catch (error) {
    console.error(`Tidak dapat membaca ${key} dari penyimpanan lokal.`, error);
  }
  const memValue = memoryStorage.get(key);
  if (memValue !== undefined) {
    try {
      return JSON.parse(memValue) as T;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

export function writeWarungState(
  nextProducts: Product[],
  nextTransactions: Transaction[],
  nextBonRecords: BonRecord[],
  onErrorOrUnits?: ((msg: string) => void) | string[],
  maybeOnError?: (msg: string) => void
): boolean {
  const explicitUnits = Array.isArray(onErrorOrUnits) ? onErrorOrUnits : undefined;
  const onError = Array.isArray(onErrorOrUnits) ? maybeOnError : onErrorOrUnits;
  const savedExisting = explicitUnits
    ? explicitUnits
    : readStorageJson<{ customUnits?: unknown[] } | null>("warungku-data", null)?.customUnits;
  const harvestedUnits = [
    ...(Array.isArray(savedExisting) ? savedExisting.map((u) => String(u || "")) : []),
    ...nextProducts.map((p) => p.unit),
  ];
  const customUnits = mergeRegisteredUnits([], harvestedUnits);

  const serialized = JSON.stringify({
    products: nextProducts,
    transactions: nextTransactions,
    bon: nextBonRecords,
    customUnits,
  });
  memoryStorage.set("warungku-data", serialized);
  try {
    localStorage.setItem("warungku-data", serialized);
    return true;
  } catch (error) {
    console.error("Tidak dapat menyimpan data warung ke penyimpanan lokal.", error);
    if (isOfflinePrototypeMode()) {
      return true;
    }
    onError?.("Data gagal disimpan. Periksa ruang penyimpanan browser.");
    return false;
  }
}

export function guessUnit(name: string): string {
  const value = String(name || "").toLowerCase();
  if (value.includes("kg")) return "kg";
  if (value.includes("liter") || /\b1l\b/.test(value)) return "liter";
  if (value.includes("sachet")) return "sachet";
  if (value.includes("botol")) return "botol";
  if (value.includes("bungkus")) return "bungkus";
  return "pcs";
}

export function compareProductNames(
  first: { name: string; unit?: string; transactionType?: TransactionType },
  second: { name: string; unit?: string; transactionType?: TransactionType }
): number {
  const nameOrder = String(first.name || "")
    .trim()
    .localeCompare(String(second.name || "").trim(), "id-ID", {
      sensitivity: "base",
      numeric: true,
    });
  if (nameOrder !== 0) return nameOrder;
  const unitOrder = String(first.unit || "")
    .trim()
    .localeCompare(String(second.unit || "").trim(), "id-ID", {
      sensitivity: "base",
      numeric: true,
    });
  if (unitOrder !== 0) return unitOrder;
  return String(first.transactionType || "Pemasukan").localeCompare(
    String(second.transactionType || "Pemasukan"),
    "id-ID",
    { sensitivity: "base" }
  );
}

export function loadInitialWarungState(): {
  products: Product[];
  transactions: Transaction[];
  bonRecords: BonRecord[];
  customUnits: string[];
} {
  const savedState = readStorageJson<{
    products?: unknown[];
    transactions?: unknown[];
    bon?: unknown[];
    customUnits?: unknown[];
  } | null>("warungku-data", null);
  const legacyProducts = readStorageJson<unknown[] | null>("warungku-products", null);
  const storedProducts =
    savedState && Array.isArray(savedState.products) ? savedState.products : legacyProducts;
  const storedTransactions =
    savedState && Array.isArray(savedState.transactions)
      ? savedState.transactions
      : readStorageJson<unknown[]>("warungku-transactions", []);
  const storedBonRecords = savedState && Array.isArray(savedState.bon) ? savedState.bon : [];
  const storedCustomUnits =
    savedState && Array.isArray(savedState.customUnits)
      ? savedState.customUnits.map((u) => String(u || ""))
      : [];

  const products: Product[] = (Array.isArray(storedProducts) ? storedProducts : [])
    .map((raw): Product => {
      const p = (raw || {}) as Record<string, unknown>;
      const name = String(p.name || "").trim();
      const transactionType: TransactionType =
        p.transactionType === "Pengeluaran" ? "Pengeluaran" : "Pemasukan";
      return {
        id: String(p.id || `p${Date.now()}${Math.random().toString(36).slice(2, 7)}`),
        name,
        unit: String(p.unit || guessUnit(name)),
        price: Number(p.price) || 0,
        transactionType,
      };
    })
    .sort(compareProductNames);

  const transactions: Transaction[] = (Array.isArray(storedTransactions) ? storedTransactions : []).map(
    (raw) => {
      const t = (raw || {}) as Record<string, unknown>;
      const rawItems = Array.isArray(t.items) ? t.items : [];
      const items = rawItems.map((rawItem) => {
        const item = (rawItem || {}) as Record<string, unknown>;
        const product = products.find((entry) => entry.id === (item.productId || item.id));
        const quantity = Number(item.quantity) || 0;
        const price = Number(item.price) || 0;
        return {
          productId: (item.productId || item.id || null) as string | null,
          name: String(item.name || (product ? product.name : "Barang")),
          unit: String(item.unit || (product ? product.unit : "pcs")),
          quantity,
          price,
          total: Number(item.total) || Math.round(quantity * price),
        };
      });
      const type: TransactionType = t.type === "Pengeluaran" ? "Pengeluaran" : "Pemasukan";
      return {
        ...(t as Record<string, unknown>),
        id: String(t.id || createTransactionId(String(t.date || new Date().toISOString()))),
        date: String(t.date || new Date().toISOString()),
        type,
        expenseKind: (t.expenseKind || (type === "Pengeluaran" ? "umum" : "")) as Transaction["expenseKind"],
        payment: String(t.payment || "Tunai"),
        items,
        total: Number(t.total) || items.reduce((sum, item) => sum + item.total, 0),
      };
    }
  );

  const rawBonRecords: BonRecord[] = storedBonRecords
    .map((raw): BonRecord => {
      const record = (raw || {}) as Record<string, unknown>;
      const id = String(record.id || "");
      const name = String(record.name || "").trim();
      const amount = Number(record.amount) || 0;
      const createdAt = String(record.createdAt || new Date().toISOString());
      const transactionId = String(record.transactionId || "");
      const sourceTransaction = transactions.find((tx) => tx.id === transactionId);
      const sourceItems = Array.isArray(record.items)
        ? record.items
        : sourceTransaction
          ? sourceTransaction.items
          : [];
      const sanitizeItems = (rawList: unknown[]): BonItemSummary[] =>
        rawList.map((rawItem) => {
          const item = (rawItem || {}) as Record<string, unknown>;
          return {
            name: String(item.name || "Barang"),
            unit: String(item.unit || "pcs"),
            quantity: Number(item.quantity) || 0,
            total: Number(item.total) || 0,
          };
        });
      const items = sanitizeItems(sourceItems);

      const entries: BonEntry[] =
        Array.isArray(record.entries) && record.entries.length > 0
          ? record.entries.map((rawEntry): BonEntry => {
              const entry = (rawEntry || {}) as Record<string, unknown>;
              const entryItems = sanitizeItems(
                Array.isArray(entry.items) ? entry.items : []
              );
              const entryAmount = Number(entry.amount) || 0;
              const entryOriginalAmount =
                Number(entry.originalAmount) ||
                entryItems.reduce((sum, item) => sum + item.total, 0) ||
                entryAmount;
              return {
                transactionId: String(entry.transactionId || ""),
                createdAt: String(entry.createdAt || createdAt),
                amount: entryAmount,
                originalAmount: entryOriginalAmount,
                items: entryItems,
              };
            })
          : [
              {
                transactionId,
                createdAt,
                amount,
                originalAmount:
                  items.reduce((sum, item) => sum + item.total, 0) || amount,
                items,
              },
            ];

      const installments: BonInstallment[] = Array.isArray(record.installments)
        ? record.installments
            .map((rawInst): BonInstallment => {
              const inst = (rawInst || {}) as Record<string, unknown>;
              return {
                amount: Number(inst.amount) || 0,
                date: String(inst.date || createdAt),
              };
            })
            .filter((inst) => inst.amount > 0)
        : transactions
            .filter((tx) => tx.bonId === id && tx.kind === "cicilan_bon")
            .map((tx) => ({
              amount: Number(tx.total) || 0,
              date: tx.date,
            }))
            .filter((inst) => inst.amount > 0);

      return {
        id,
        name,
        amount,
        createdAt,
        transactionId,
        items,
        entries,
        installments,
      };
    })
    .filter((record) => record.id && record.name && record.amount > 0);

  const mergedBonMap = new Map<string, BonRecord>();
  rawBonRecords.forEach((record) => {
    const key = bonNameKey(record.name);
    const existing = mergedBonMap.get(key);
    if (!existing) {
      mergedBonMap.set(key, record);
      return;
    }
    const combinedEntries = [...(existing.entries || []), ...(record.entries || [])].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
    const combinedInstallments = [
      ...(existing.installments || []),
      ...(record.installments || []),
    ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    const earliestCreatedAt =
      new Date(existing.createdAt).getTime() <= new Date(record.createdAt).getTime()
        ? existing.createdAt
        : record.createdAt;
    mergedBonMap.set(key, {
      ...existing,
      amount: existing.amount + record.amount,
      createdAt: earliestCreatedAt,
      items: [...existing.items, ...record.items],
      entries: combinedEntries,
      installments: combinedInstallments,
    });
  });
  const bonRecords: BonRecord[] = Array.from(mergedBonMap.values());

  const customUnits = mergeRegisteredUnits(storedCustomUnits, [
    ...products.map((p) => p.unit),
    ...transactions.flatMap((t) => t.items.map((item) => item.unit)),
  ]);

  return { products, transactions, bonRecords, customUnits };
}

export function rupiah(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

export function formatNumberWithDots(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(value);
}

export function parseIntegerAmount(value: string): number | null {
  const digits = String(value).replace(/\D/g, "");
  if (!digits) return null;
  const amount = Number(digits);
  return Number.isSafeInteger(amount) ? amount : null;
}

export function formatIntegerInputElement(input: HTMLInputElement): string {
  const caretPosition = input.selectionStart;
  const digitsBeforeCaret = input.value
    .slice(0, caretPosition === null ? input.value.length : caretPosition)
    .replace(/\D/g, "").length;
  const digits = input.value.replace(/\D/g, "");
  const parsedAmount = digits ? Number(digits) : 0;
  const formatted =
    digits && Number.isSafeInteger(parsedAmount) ? formatNumberWithDots(parsedAmount) : digits;
  input.value = formatted;
  let nextCaretPosition = 0;
  let digitsPassed = 0;
  while (nextCaretPosition < formatted.length && digitsPassed < digitsBeforeCaret) {
    if (/\d/.test(formatted[nextCaretPosition])) digitsPassed += 1;
    nextCaretPosition += 1;
  }
  input.setSelectionRange(nextCaretPosition, nextCaretPosition);
  return formatted;
}

export function localDateKey(date: string | Date): string {
  const value = new Date(date);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(
    value.getDate()
  ).padStart(2, "0")}`;
}

export function formatDate(date: string | Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(date));
}

export function formatTime(date: string | Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
}

export function formatHeaderDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

export function lastDays(count: number): Array<{ key: string; label: string }> {
  const days: Array<{ key: string; label: string }> = [];
  for (let offset = count - 1; offset >= 0; offset--) {
    const date = new Date();
    date.setDate(date.getDate() - offset);
    days.push({
      key: localDateKey(date),
      label: new Intl.DateTimeFormat("id-ID", { weekday: "short" })
        .format(date)
        .replace(".", ""),
    });
  }
  return days;
}

export function transactionValue(transaction: Transaction): number {
  return Number(transaction.total) || 0;
}

export function transactionTypeOf(transaction: Transaction): TransactionType {
  return transaction.type === "Pengeluaran" ? "Pengeluaran" : "Pemasukan";
}

export function transactionDescription(transaction: Transaction): string {
  const names = transaction.items.map((item) => item.name).filter(Boolean);
  if (!names.length) return "Tanpa rincian";
  const visible = names.slice(0, 2).join(", ");
  return names.length > 2 ? `${visible}, +${names.length - 2} lainnya` : visible;
}

export function transactionBonName(transaction: Transaction, bonRecords: BonRecord[]): string {
  const transactionId = String(transaction.id || "").replace(/-BON$/, "");
  const record = bonRecords.find(
    (entry) =>
      entry.id === transaction.bonId ||
      entry.transactionId === transactionId ||
      entry.entries?.some((sub) => sub.transactionId === transactionId)
  );
  if (record) return record.name;
  const bonItem = transaction.items.find((item) => item.name.startsWith("Bon pelanggan - "));
  return bonItem ? bonItem.name.slice("Bon pelanggan - ".length) : "";
}

export function createTransactionId(date: string): string {
  const datePart = date.slice(2, 10).replace(/-/g, "");
  const uniquePart = `${Date.now()}${Math.random().toString(36).slice(2, 5)}`.slice(-7);
  return `TRX-${datePart}-${uniquePart}`;
}

export function normalizeSpokenUnit(transcript: string): string | null {
  const value = transcript.toLowerCase().trim().replace(/\s+/g, " ");
  const aliases: Record<string, string[]> = {
    pcs: ["pcs", "piece", "pieces", "buah", "biji", "satuan", "unit"],
    kg: ["kg", "kilo", "kilogram", "kilo gram"],
    gram: ["gram", "g"],
    liter: ["liter", "litre"],
    botol: ["botol"],
    bungkus: ["bungkus", "paket"],
    sachet: ["sachet", "saset"],
    dus: ["dus", "dose"],
    karung: ["karung"],
  };
  const unit = Object.keys(aliases).find((key) =>
    aliases[key].some((alias) => value === alias || value.includes(alias))
  );
  return unit || null;
}

export function parseSpokenInteger(transcript: string): number | null {
  const text = transcript
    .toLowerCase()
    .replace(/\b(rupiah|rupiahnya|rp)\b/g, " ")
    .trim();
  const numeric = text.match(/\d[\d.,]*/);
  if (numeric) {
    const number = Number(numeric[0].replace(/[.,]/g, ""));
    const multiplier = /\b(juta|jt)\b/.test(text)
      ? 1000000
      : /\b(ribu|rb)\b/.test(text)
        ? 1000
        : 1;
    return Number.isSafeInteger(number * multiplier) ? number * multiplier : null;
  }

  const words = text.replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  const values: Record<string, number> = {
    nol: 0,
    satu: 1,
    dua: 2,
    tiga: 3,
    empat: 4,
    lima: 5,
    enam: 6,
    tujuh: 7,
    delapan: 8,
    sembilan: 9,
    sepuluh: 10,
    sebelas: 11,
  };
  let total = 0;
  let group = 0;
  let current = 0;
  let found = false;
  words.forEach((word) => {
    if (Object.prototype.hasOwnProperty.call(values, word)) {
      current += values[word];
      found = true;
    } else if (word === "belas") {
      current = (current || 1) + 10;
      found = true;
    } else if (word === "puluh") {
      current = (current || 1) * 10;
      found = true;
    } else if (word === "ratus") {
      group += (current || 1) * 100;
      current = 0;
      found = true;
    } else if (word === "seratus") {
      group += 100;
      found = true;
    } else if (word === "ribu" || word === "seribu") {
      total += (group + current || 1) * 1000;
      group = 0;
      current = 0;
      found = true;
    } else if (word === "juta") {
      total += (group + current || 1) * 1000000;
      group = 0;
      current = 0;
      found = true;
    }
  });
  const result = total + group + current;
  return found && Number.isSafeInteger(result) ? result : null;
}

export function parseVoiceProductField(
  fieldName: "name" | "unit" | "price",
  transcript: string
): string | null {
  if (fieldName === "name") {
    const name = transcript.trim();
    return name ? name.slice(0, 60) : null;
  }
  if (fieldName === "unit") {
    return normalizeSpokenUnit(transcript) || transcript.trim().slice(0, 20) || null;
  }
  const number = parseSpokenInteger(transcript);
  if (number === null || !Number.isInteger(number)) return null;
  if (number <= 0) return null;
  return String(number);
}

export function productNameFromCode(value: string): string {
  const rawValue = String(value || "").trim();
  if (!rawValue) return "";
  try {
    const parsed = JSON.parse(rawValue) as Record<string, unknown>;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const name = parsed.name || parsed.productName || parsed.product_name;
      if (typeof name === "string" && name.trim()) return name.trim().slice(0, 60);
    }
  } catch {
    // Product QR codes may contain plain text rather than JSON.
  }
  return rawValue.slice(0, 60);
}
