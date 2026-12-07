import type { User } from "firebase/auth";
import { useEffect, useMemo, useState } from "react";
import {
  extractSpreadsheetId,
  fetchSheetValues,
  fetchSpreadsheetMetadata,
  getAccessToken,
  googleSignIn,
  initAuth,
  logoutGoogle,
  parseSheetPrice,
  SheetsAuthError,
  type SpreadsheetMetadata,
} from "../services/googleSheets";
import type { Product } from "../types";
import { compareProductNames, guessUnit, productCatalogKey, rupiah } from "../utils/warung";

export interface BulkImportItem {
  name: string;
  unit: string;
  price: number;
}

interface GoogleSheetsImportModalProps {
  open: boolean;
  existingProducts: Product[];
  onClose: () => void;
  onImport: (items: BulkImportItem[], duplicateMode: "skip" | "update") => boolean;
  onShowToast: (msg: string) => void;
}

function columnLetter(index: number): string {
  let n = index + 1;
  let result = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function detectColumnMapping(headers: string[]) {
  const normalized = headers.map((h) => h.toLowerCase().trim());
  const nameIdx = normalized.findIndex((h) =>
    /(nama|barang|produk|item|menu)/.test(h)
  );
  const unitIdx = normalized.findIndex((h) => /(satuan|unit|kemasan)/.test(h));
  const priceIdx = normalized.findIndex((h) =>
    /(harga|price|nominal|jual|tarif)/.test(h)
  );

  return {
    nameCol: nameIdx >= 0 ? nameIdx : 0,
    unitCol: unitIdx >= 0 ? unitIdx : headers.length >= 3 ? 1 : -1,
    priceCol:
      priceIdx >= 0
        ? priceIdx
        : headers.length >= 3
          ? 2
          : headers.length >= 2
            ? 1
            : -1,
  };
}

export function GoogleSheetsImportModal({
  open,
  existingProducts,
  onClose,
  onImport,
  onShowToast,
}: GoogleSheetsImportModalProps) {
  const [needsAuth, setNeedsAuth] = useState<boolean>(() => !getAccessToken());
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(() => getAccessToken());
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [sheetInput, setSheetInput] = useState("");
  const [isLoadingSheet, setIsLoadingSheet] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [metadata, setMetadata] = useState<SpreadsheetMetadata | null>(null);
  const [selectedTab, setSelectedTab] = useState("");
  const [rawRows, setRawRows] = useState<string[][]>([]);

  const [hasHeader, setHasHeader] = useState(true);
  const [nameCol, setNameCol] = useState(0);
  const [unitCol, setUnitCol] = useState(1);
  const [priceCol, setPriceCol] = useState(2);
  const [duplicateMode, setDuplicateMode] = useState<"skip" | "update">("skip");

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedUser, accessToken) => {
        setUser(signedUser);
        setToken(accessToken);
        setNeedsAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setErrorMessage("");
    try {
      const result = await googleSignIn();
      setToken(result.accessToken);
      setUser(result.user);
      setNeedsAuth(false);
    } catch (err) {
      const error = err as { code?: string; message?: string };
      if (error.code === "auth/popup-closed-by-user") {
        setErrorMessage("Login Google dibatalkan.");
      } else {
        setErrorMessage(
          error.message || "Gagal masuk dengan Google. Silakan coba lagi."
        );
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logoutGoogle();
    setToken(null);
    setUser(null);
    setNeedsAuth(true);
    setMetadata(null);
    setRawRows([]);
    setSelectedTab("");
  };

  const loadTabRows = async (
    spreadsheetId: string,
    tabTitle: string,
    activeToken: string
  ) => {
    setIsLoadingSheet(true);
    setErrorMessage("");
    try {
      const values = await fetchSheetValues(spreadsheetId, tabTitle, activeToken);
      setRawRows(values);
      if (values.length > 0) {
        const detected = detectColumnMapping(values[0]);
        setNameCol(detected.nameCol);
        setUnitCol(detected.unitCol);
        setPriceCol(detected.priceCol);
      }
    } catch (err) {
      if (err instanceof SheetsAuthError) {
        setNeedsAuth(true);
        setToken(null);
      }
      setErrorMessage(
        err instanceof Error ? err.message : "Gagal membaca data sheet."
      );
      setRawRows([]);
    } finally {
      setIsLoadingSheet(false);
    }
  };

  const handleLoadSpreadsheet = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const activeToken = token || getAccessToken();
    if (!activeToken) {
      setNeedsAuth(true);
      setErrorMessage("Silakan masuk dengan Google terlebih dahulu.");
      return;
    }

    const spreadsheetId = extractSpreadsheetId(sheetInput);
    if (!spreadsheetId) {
      setErrorMessage(
        "Link atau ID Google Sheet tidak valid. Contoh: https://docs.google.com/spreadsheets/d/..."
      );
      return;
    }

    setIsLoadingSheet(true);
    setErrorMessage("");
    try {
      const meta = await fetchSpreadsheetMetadata(spreadsheetId, activeToken);
      if (!meta.sheetTitles.length) {
        throw new Error("Spreadsheet tidak memiliki tab sheet yang dapat dibaca.");
      }
      setMetadata(meta);
      const firstTab = meta.sheetTitles[0];
      setSelectedTab(firstTab);
      await loadTabRows(meta.spreadsheetId, firstTab, activeToken);
    } catch (err) {
      if (err instanceof SheetsAuthError) {
        setNeedsAuth(true);
        setToken(null);
      }
      setErrorMessage(
        err instanceof Error ? err.message : "Gagal memuat Google Sheet."
      );
      setMetadata(null);
      setRawRows([]);
    } finally {
      setIsLoadingSheet(false);
    }
  };

  const handleTabChange = async (nextTab: string) => {
    setSelectedTab(nextTab);
    const activeToken = token || getAccessToken();
    if (!metadata || !activeToken || !nextTab) return;
    await loadTabRows(metadata.spreadsheetId, nextTab, activeToken);
  };

  const maxColumns = useMemo(() => {
    return rawRows.reduce((max, row) => Math.max(max, row.length), 0);
  }, [rawRows]);

  const columnOptions = useMemo(() => {
    const headerRow = rawRows[0] || [];
    return Array.from({ length: maxColumns }, (_, idx) => ({
      index: idx,
      label: `Kolom ${columnLetter(idx)}${
        hasHeader && headerRow[idx] ? ` (${headerRow[idx]})` : ""
      }`,
    }));
  }, [rawRows, maxColumns, hasHeader]);

  const existingByKey = useMemo(() => {
    const map = new Map<string, Product>();
    existingProducts.forEach((p) => {
      map.set(productCatalogKey(p.name, p.unit, p.transactionType || "Pemasukan"), p);
    });
    return map;
  }, [existingProducts]);

  const parsedRows = useMemo(() => {
    if (!rawRows.length) return [];
    const dataRows = hasHeader ? rawRows.slice(1) : rawRows;
    const seenKeys = new Set<string>();

    return dataRows
      .filter((row) => row.some((cell) => cell.trim() !== ""))
      .map((row, idx) => {
        const rawName = (row[nameCol] || "").trim().slice(0, 60);
        const rawUnit = unitCol >= 0 ? (row[unitCol] || "").trim().slice(0, 20) : "";
        const rawPrice = priceCol >= 0 ? row[priceCol] || "" : "";
        const price = priceCol >= 0 ? parseSheetPrice(rawPrice) : 0;
        const unit = rawUnit || guessUnit(rawName);
        const key = productCatalogKey(rawName, unit, "Pemasukan");

        let status: "new" | "update" | "skip" | "invalid" = "new";
        let reason = "";

        if (!rawName || price === null) {
          status = "invalid";
          reason = !rawName ? "Nama kosong" : "Harga tidak valid";
        } else if (seenKeys.has(key)) {
          status = "skip";
          reason = "Duplikat di sheet";
        } else {
          seenKeys.add(key);
          if (existingByKey.has(key)) {
            if (duplicateMode === "update") {
              status = "update";
              reason = "Perbarui katalog";
            } else {
              status = "skip";
              reason = "Sudah ada di katalog";
            }
          } else {
            status = "new";
            reason = "Produk baru";
          }
        }

        return {
          rowNumber: hasHeader ? idx + 2 : idx + 1,
          name: rawName || "(Kosong)",
          unit,
          price,
          status,
          reason,
        };
      });
  }, [rawRows, hasHeader, nameCol, unitCol, priceCol, duplicateMode, existingByKey]);

  const importableItems: BulkImportItem[] = useMemo(
    () =>
      parsedRows
        .filter((row) => (row.status === "new" || row.status === "update") && row.price !== null)
        .map((row) => ({
          name: row.name,
          unit: row.unit,
          price: row.price as number,
        }))
        .sort(compareProductNames),
    [parsedRows]
  );

  const newCount = parsedRows.filter((r) => r.status === "new").length;
  const updateCount = parsedRows.filter((r) => r.status === "update").length;
  const skippedCount = parsedRows.filter(
    (r) => r.status === "skip" || r.status === "invalid"
  ).length;

  const handleConfirmImport = () => {
    if (!importableItems.length) {
      onShowToast("Tidak ada baris produk yang siap diimpor.");
      return;
    }
    const ok = onImport(importableItems, duplicateMode);
    if (ok) {
      onClose();
    }
  };

  return (
    <div
      className={`modal-backdrop ${open ? "open" : ""}`}
      id="sheetsImportModal"
      aria-hidden={!open}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-card sheets-import-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheetsImportTitle"
      >
        <div className="modal-heading">
          <div>
            <p className="eyebrow">IMPOR MASSAL</p>
            <h2 id="sheetsImportTitle">Impor dari Google Sheet</h2>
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

        {needsAuth ? (
          <div className="sheets-auth-box">
            <p className="sheets-helper-text">
              Masuk dengan akun Google untuk membaca daftar barang dari Google Sheet Anda
              secara aman (hanya akses baca).
            </p>
            <button
              type="button"
              className="gsi-material-button"
              disabled={isLoggingIn}
              onClick={handleLogin}
            >
              <div className="gsi-material-button-state"></div>
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: "block" }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    ></path>
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    ></path>
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    ></path>
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    ></path>
                    <path fill="none" d="M0 0h48v48H0z"></path>
                  </svg>
                </div>
                <span className="gsi-material-button-contents">
                  {isLoggingIn ? "Menghubungkan..." : "Sign in with Google"}
                </span>
                <span style={{ display: "none" }}>Sign in with Google</span>
              </div>
            </button>
          </div>
        ) : (
          <>
            <div className="sheets-account-bar">
              <span>
                Terhubung: <strong>{user?.email || user?.displayName || "Akun Google"}</strong>
              </span>
              <button
                type="button"
                className="secondary-button"
                onClick={handleLogout}
              >
                Ganti akun
              </button>
            </div>

            <form className="sheets-url-form" onSubmit={handleLoadSpreadsheet}>
              <label>
                Link atau ID Google Sheet
                <div className="sheets-url-row">
                  <input
                    type="text"
                    placeholder="Tempel link Google Sheet di sini..."
                    value={sheetInput}
                    onChange={(e) => setSheetInput(e.target.value)}
                    required
                  />
                  <button
                    type="submit"
                    className="primary-button"
                    disabled={isLoadingSheet}
                  >
                    {isLoadingSheet ? "Memuat..." : "Muat Sheet"}
                  </button>
                </div>
              </label>
            </form>

            <p className="sheets-tip">
              Format kolom yang disarankan: <strong>Nama Barang</strong>,{" "}
              <strong>Satuan</strong>, dan <strong>Harga Satuan</strong>.
            </p>
          </>
        )}

        {errorMessage && (
          <div className="sheets-error-banner" role="alert">
            {errorMessage}
          </div>
        )}

        {!needsAuth && metadata && (
          <div className="sheets-mapping-section">
            <div className="sheets-file-title">
              <strong>{metadata.title}</strong>
              <label className="sheets-inline-check">
                <input
                  type="checkbox"
                  checked={hasHeader}
                  onChange={(e) => setHasHeader(e.target.checked)}
                />
                <span>Baris pertama adalah judul kolom</span>
              </label>
            </div>

            <div className="sheets-mapping-grid">
              <label>
                Pilih Tab Sheet
                <select
                  value={selectedTab}
                  onChange={(e) => handleTabChange(e.target.value)}
                  disabled={isLoadingSheet}
                >
                  {metadata.sheetTitles.map((title) => (
                    <option key={title} value={title}>
                      {title}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Jika nama &amp; satuan sudah ada
                <select
                  value={duplicateMode}
                  onChange={(e) =>
                    setDuplicateMode(e.target.value as "skip" | "update")
                  }
                >
                  <option value="skip">Lewati produk yang ada</option>
                  <option value="update">Perbarui harga &amp; satuan</option>
                </select>
              </label>
            </div>

            {maxColumns > 0 && (
              <div className="sheets-columns-grid">
                <label>
                  Kolom Nama Barang
                  <select
                    value={nameCol}
                    onChange={(e) => setNameCol(Number(e.target.value))}
                  >
                    {columnOptions.map((opt) => (
                      <option key={opt.index} value={opt.index}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Kolom Satuan
                  <select
                    value={unitCol}
                    onChange={(e) => setUnitCol(Number(e.target.value))}
                  >
                    <option value={-1}>Otomatis dari nama (pcs/kg/dll)</option>
                    {columnOptions.map((opt) => (
                      <option key={opt.index} value={opt.index}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Kolom Harga Satuan
                  <select
                    value={priceCol}
                    onChange={(e) => setPriceCol(Number(e.target.value))}
                  >
                    <option value={-1}>Kosongkan / isi nanti (Rp 0)</option>
                    {columnOptions.map((opt) => (
                      <option key={opt.index} value={opt.index}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            {parsedRows.length > 0 ? (
              <>
                <div className="sheets-preview-summary">
                  <span className="sheets-stat-chip new">{newCount} baru</span>
                  {updateCount > 0 && (
                    <span className="sheets-stat-chip update">
                      {updateCount} diperbarui
                    </span>
                  )}
                  {skippedCount > 0 && (
                    <span className="sheets-stat-chip skip">
                      {skippedCount} dilewati
                    </span>
                  )}
                </div>

                <div className="sheets-preview-scroll">
                  <table className="sheets-preview-table">
                    <thead>
                      <tr>
                        <th>BARIS</th>
                        <th>NAMA BARANG</th>
                        <th>SATUAN</th>
                        <th>HARGA</th>
                        <th>STATUS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsedRows.slice(0, 100).map((row) => (
                        <tr key={row.rowNumber}>
                          <td>{row.rowNumber}</td>
                          <td>{row.name}</td>
                          <td>{row.unit}</td>
                          <td>{row.price !== null ? rupiah(row.price) : "-"}</td>
                          <td>
                            <span className={`sheets-row-badge ${row.status}`}>
                              {row.reason}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {parsedRows.length > 100 && (
                  <p className="sheets-tip">
                    Menampilkan 100 baris pertama dari {parsedRows.length} baris.
                    Semua baris valid tetap akan diimpor.
                  </p>
                )}
              </>
            ) : (
              !isLoadingSheet && (
                <p className="sheets-empty-preview">
                  Tidak ada baris data yang ditemukan pada tab ini.
                </p>
              )
            )}
          </div>
        )}

        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onClose}>
            Tutup
          </button>
          {!needsAuth && metadata && (
            <button
              type="button"
              className="primary-button"
              disabled={importableItems.length === 0 || isLoadingSheet}
              onClick={handleConfirmImport}
            >
              Impor {importableItems.length} Produk
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
