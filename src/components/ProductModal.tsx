import { useEffect, useRef, useState } from "react";
import type { Product, TransactionType } from "../types";
import {
  getUnitOptionsWithCustom,
  parseVoiceProductField,
  productNameFromCode,
} from "../utils/warung";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0?: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
}

interface ProductModalProps {
  open: boolean;
  editingProduct: Product | null;
  customUnits: string[];
  onClose: () => void;
  onSave: (data: {
    id: string | null;
    name: string;
    unit: string;
    price: number;
    transactionType: TransactionType;
  }) => boolean;
  onShowToast: (msg: string) => void;
}

const VOICE_FIELDS: Array<{ name: "name" | "unit" | "price"; label: string }> = [
  { name: "name", label: "nama barang" },
  { name: "unit", label: "satuan" },
  { name: "price", label: "harga satuan" },
];

export function ProductModal({
  open,
  editingProduct,
  customUnits,
  onClose,
  onSave,
  onShowToast,
}: ProductModalProps) {
  const [name, setName] = useState("");
  const [transactionType, setTransactionType] = useState<TransactionType>("Pemasukan");
  const [unitSelect, setUnitSelect] = useState("pcs");
  const [customUnit, setCustomUnit] = useState("");
  const [price, setPrice] = useState("");
  const [entryStatus, setEntryStatus] = useState(
    "Suara mengisi nama, satuan, dan harga berurutan. Scan QR/barcode mengisi nama barang saja."
  );

  const [voiceActive, setVoiceActive] = useState(false);
  const [voiceFieldIndex, setVoiceFieldIndex] = useState(0);
  const [scanOpen, setScanOpen] = useState(false);
  const [scanStatus, setScanStatus] = useState("Arahkan kamera ke QR/barcode produk.");

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const customUnitInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const voiceRecognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceActiveRef = useRef(false);
  const voiceListeningRef = useRef(false);
  const voiceFieldIndexRef = useRef(0);
  const voiceCompletedRef = useRef(false);
  const voiceStartTimerRef = useRef<number | null>(null);

  const scanStreamRef = useRef<MediaStream | null>(null);
  const scanDetectorRef = useRef<BarcodeDetectorLike | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const scanActiveRef = useRef(false);
  const scanRequestedRef = useRef(false);

  const stopVoice = () => {
    voiceActiveRef.current = false;
    setVoiceActive(false);
    if (voiceStartTimerRef.current) {
      window.clearTimeout(voiceStartTimerRef.current);
      voiceStartTimerRef.current = null;
    }
    if (voiceRecognitionRef.current && voiceListeningRef.current) {
      voiceRecognitionRef.current.stop();
    }
    voiceListeningRef.current = false;
    voiceFieldIndexRef.current = 0;
    setVoiceFieldIndex(0);
    voiceCompletedRef.current = false;
  };

  const stopScan = () => {
    scanRequestedRef.current = false;
    scanActiveRef.current = false;
    if (scanTimerRef.current) {
      window.clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (scanStreamRef.current) {
      scanStreamRef.current.getTracks().forEach((track) => track.stop());
      scanStreamRef.current = null;
    }
    scanDetectorRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setScanOpen(false);
  };

  useEffect(() => {
    if (open) {
      if (editingProduct) {
        setName(editingProduct.name);
        setTransactionType(
          editingProduct.transactionType === "Pengeluaran" ? "Pengeluaran" : "Pemasukan"
        );
        const options = getUnitOptionsWithCustom(editingProduct.unit, customUnits);
        const matched = options.find(
          (u) =>
            u.toLocaleLowerCase("id-ID") === editingProduct.unit.toLocaleLowerCase("id-ID")
        );
        if (matched) {
          setUnitSelect(matched);
          setCustomUnit("");
        } else {
          setUnitSelect("lainnya");
          setCustomUnit(editingProduct.unit);
        }
        setPrice(editingProduct.price > 0 ? String(editingProduct.price) : "");
      } else {
        setName("");
        setTransactionType("Pemasukan");
        setUnitSelect("pcs");
        setCustomUnit("");
        setPrice("");
      }
      setEntryStatus(
        "Suara mengisi nama, satuan, dan harga berurutan. Scan QR/barcode mengisi nama barang saja."
      );
      setTimeout(() => nameInputRef.current?.focus(), 0);
    } else {
      stopVoice();
      stopScan();
    }
  }, [open, editingProduct, customUnits]);

  useEffect(() => {
    return () => {
      stopVoice();
      stopScan();
    };
  }, []);

  const applyUnitString = (value: string) => {
    const trimmed = value.trim();
    const options = getUnitOptionsWithCustom(trimmed, customUnits);
    const matched = options.find(
      (u) => u.toLocaleLowerCase("id-ID") === trimmed.toLocaleLowerCase("id-ID")
    );
    if (matched) {
      setUnitSelect(matched);
      setCustomUnit("");
    } else {
      setUnitSelect("lainnya");
      setCustomUnit(trimmed);
    }
  };

  const startVoiceRecognition = () => {
    const idx = voiceFieldIndexRef.current;
    if (!voiceActiveRef.current || idx >= VOICE_FIELDS.length || !voiceRecognitionRef.current) {
      return;
    }
    setEntryStatus(`Sebutkan ${VOICE_FIELDS[idx].label}.`);
    try {
      voiceRecognitionRef.current.start();
    } catch (error) {
      console.error("Tidak dapat memulai input suara.", error);
      voiceActiveRef.current = false;
      voiceListeningRef.current = false;
      setVoiceActive(false);
      setEntryStatus(
        "Input suara gagal dimulai. Coba lagi atau isi kolom secara manual."
      );
      onShowToast("Input suara gagal dimulai. Periksa izin mikrofon.");
    }
  };

  const handleToggleVoice = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Recognition) {
      setEntryStatus(
        "Browser ini belum mendukung input suara. Silakan isi kolom secara manual."
      );
      onShowToast("Input suara belum didukung browser ini.");
      return;
    }
    if (voiceActiveRef.current) {
      voiceActiveRef.current = false;
      setVoiceActive(false);
      if (voiceStartTimerRef.current) window.clearTimeout(voiceStartTimerRef.current);
      if (voiceRecognitionRef.current && voiceListeningRef.current) {
        voiceRecognitionRef.current.stop();
      }
      setEntryStatus(
        voiceFieldIndexRef.current > 0
          ? "Input suara dijeda. Tekan Lanjutkan suara untuk meneruskan."
          : "Input suara dihentikan."
      );
      return;
    }

    if (voiceFieldIndexRef.current >= VOICE_FIELDS.length) {
      voiceFieldIndexRef.current = 0;
      setVoiceFieldIndex(0);
    }

    if (!voiceRecognitionRef.current) {
      const recognition = new Recognition();
      recognition.lang = "id-ID";
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.onstart = () => {
        voiceListeningRef.current = true;
        if (!voiceActiveRef.current) recognition.stop();
      };
      recognition.onresult = (event) => {
        const result = event.results[event.resultIndex];
        if (!result || !result.isFinal || !result[0]) return;
        const field = VOICE_FIELDS[voiceFieldIndexRef.current];
        const value = parseVoiceProductField(field.name, result[0].transcript);
        if (value === null) {
          voiceActiveRef.current = false;
          setVoiceActive(false);
          const message = `Ucapan untuk ${field.label} belum terbaca. Coba lagi atau isi kolom secara manual.`;
          setEntryStatus(message);
          onShowToast(message);
          recognition.stop();
          return;
        }
        if (field.name === "unit") {
          applyUnitString(value);
        } else if (field.name === "name") {
          setName(value);
        } else {
          setPrice(value);
        }
        voiceFieldIndexRef.current += 1;
        setVoiceFieldIndex(voiceFieldIndexRef.current);
        if (voiceFieldIndexRef.current >= VOICE_FIELDS.length) {
          voiceCompletedRef.current = true;
          voiceActiveRef.current = false;
          setVoiceActive(false);
          setEntryStatus("Nama, satuan, dan harga berhasil diisi.");
          recognition.stop();
          return;
        }
        setEntryStatus(
          `Terisi ${field.label}. Berikutnya, sebutkan ${VOICE_FIELDS[voiceFieldIndexRef.current].label}.`
        );
      };
      recognition.onerror = (event) => {
        voiceActiveRef.current = false;
        voiceListeningRef.current = false;
        setVoiceActive(false);
        const messages: Record<string, string> = {
          "not-allowed":
            "Izin mikrofon ditolak. Aktifkan izin mikrofon untuk aplikasi atau browser.",
          "service-not-allowed": "Layanan input suara tidak diizinkan oleh browser.",
          "audio-capture": "Mikrofon tidak ditemukan atau tidak dapat digunakan.",
          network: "Input suara gagal karena layanan pengenal suara tidak tersedia.",
          "no-speech": "Suara tidak terdeteksi. Tekan tombol untuk mencoba lagi.",
        };
        const message =
          messages[event.error] ||
          "Input suara gagal. Coba lagi atau isi kolom secara manual.";
        setEntryStatus(message);
        if (event.error !== "aborted") onShowToast(message);
      };
      recognition.onend = () => {
        voiceListeningRef.current = false;
        if (voiceCompletedRef.current) {
          voiceCompletedRef.current = false;
          voiceFieldIndexRef.current = 0;
          voiceActiveRef.current = false;
          setVoiceFieldIndex(0);
          setVoiceActive(false);
          return;
        }
        if (!voiceActiveRef.current) {
          setVoiceActive(false);
          return;
        }
        voiceStartTimerRef.current = window.setTimeout(startVoiceRecognition, 450);
      };
      voiceRecognitionRef.current = recognition;
    }

    voiceActiveRef.current = true;
    setVoiceActive(true);
    startVoiceRecognition();
  };

  const scanFrame = () => {
    if (!scanActiveRef.current || !scanDetectorRef.current || !videoRef.current) return;
    scanDetectorRef.current
      .detect(videoRef.current)
      .then((codes) => {
        if (!scanActiveRef.current) return;
        const value = codes.length && codes[0].rawValue ? productNameFromCode(codes[0].rawValue) : "";
        if (value) {
          setName(value);
          stopScan();
          setEntryStatus("Nama barang berhasil diisi dari QR/barcode.");
          onShowToast("Nama barang berhasil diisi dari QR/barcode.");
          return;
        }
        scanTimerRef.current = window.setTimeout(scanFrame, 160);
      })
      .catch((error) => {
        console.error("Pemindaian kode produk gagal.", error);
        stopScan();
        const message = "Pemindaian gagal. Periksa izin kamera lalu coba lagi.";
        setEntryStatus(message);
        onShowToast(message);
      });
  };

  const handleStartScan = async () => {
    if (scanRequestedRef.current || scanActiveRef.current) {
      stopScan();
      setEntryStatus("Pemindaian dihentikan.");
      return;
    }
    const BarcodeDetectorCtor = (
      window as unknown as {
        BarcodeDetector?: {
          new (opts: { formats: string[] }): BarcodeDetectorLike;
          getSupportedFormats?: () => Promise<string[]>;
        };
      }
    ).BarcodeDetector;

    if (!BarcodeDetectorCtor) {
      const message = "Pemindai QR/barcode belum didukung browser ini.";
      setEntryStatus(message);
      onShowToast(message);
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const message =
        "Kamera tidak tersedia. Buka aplikasi melalui browser yang mendukung akses kamera.";
      setEntryStatus(message);
      onShowToast(message);
      return;
    }

    scanRequestedRef.current = true;
    setScanOpen(true);
    setScanStatus("Meminta izin kamera...");

    try {
      const supportedFormats =
        typeof BarcodeDetectorCtor.getSupportedFormats === "function"
          ? await BarcodeDetectorCtor.getSupportedFormats()
          : ["qr_code", "ean_13", "ean_8", "upc_a", "upc_e", "code_128"];
      if (!scanRequestedRef.current) return;
      const formats = ["qr_code", "ean_13", "ean_8", "upc_a", "upc_e", "code_128"].filter(
        (format) => supportedFormats.includes(format)
      );
      if (!formats.length) {
        throw new Error("Perangkat ini tidak menyediakan format QR/barcode yang didukung.");
      }
      scanDetectorRef.current = new BarcodeDetectorCtor({ formats });
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      if (!scanRequestedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      scanStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      if (!scanRequestedRef.current) return;
      scanActiveRef.current = true;
      setScanStatus("Arahkan kamera ke QR/barcode produk.");
      scanFrame();
    } catch (error) {
      console.error("Tidak dapat memulai pemindai kode produk.", error);
      if (!scanRequestedRef.current) return;
      stopScan();
      const err = error as { name?: string; message?: string };
      const message =
        err.name === "NotAllowedError" || err.name === "SecurityError"
          ? "Izin kamera ditolak. Aktifkan izin kamera untuk aplikasi atau browser."
          : err.name === "NotFoundError"
            ? "Kamera tidak ditemukan pada perangkat ini."
            : err.message || "Kamera tidak dapat dibuka. Periksa izin kamera lalu coba lagi.";
      setEntryStatus(message);
      onShowToast(message);
    }
  };

  const unitOptions = getUnitOptionsWithCustom(
    unitSelect !== "lainnya" ? unitSelect : "",
    customUnits
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const resolvedUnit =
      unitSelect === "lainnya" ? customUnit.trim() : unitSelect.trim();
    const trimmedPrice = price.trim();
    const numericPrice = trimmedPrice === "" ? 0 : Number(trimmedPrice);

    if (
      !trimmedName ||
      !resolvedUnit ||
      !Number.isFinite(numericPrice) ||
      numericPrice < 0
    ) {
      onShowToast("Periksa kembali nama, satuan, dan harga barang.");
      return;
    }

    const ok = onSave({
      id: editingProduct ? editingProduct.id : null,
      name: trimmedName,
      unit: resolvedUnit,
      price: numericPrice,
      transactionType,
    });
    if (ok) onClose();
  };

  return (
    <div
      className={`modal-backdrop ${open ? "open" : ""}`}
      id="productModal"
      aria-hidden={!open}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form className="modal-card" id="productForm" onSubmit={handleSubmit}>
        <div className="modal-heading">
          <div>
            <p className="eyebrow">KATALOG WARUNG</p>
            <h2>{editingProduct ? "Edit produk" : "Tambah produk"}</h2>
          </div>
          <button
            type="button"
            className="modal-close"
            id="closeProductModal"
            aria-label="Tutup"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <label>
          Nama barang
          <input
            ref={nameInputRef}
            name="name"
            required
            maxLength={60}
            placeholder="Contoh: Minyak goreng"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        <div className="product-entry-tools">
          <button
            type="button"
            className="secondary-button"
            id="voiceProductButton"
            aria-pressed={voiceActive}
            onClick={handleToggleVoice}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="9" y="2" width="6" height="12" rx="3" />
              <path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6" />
            </svg>
            <span id="voiceProductLabel">
              {voiceActive
                ? "Hentikan suara"
                : voiceFieldIndex > 0
                  ? "Lanjutkan suara"
                  : "Isi detail dengan suara"}
            </span>
          </button>
          <button
            type="button"
            className="secondary-button"
            id="scanProductButton"
            onClick={handleStartScan}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 7V4a1 1 0 0 1 1-1h3M17 3h3a1 1 0 0 1 1 1v3M21 17v3a1 1 0 0 1-1 1h-3M7 21H4a1 1 0 0 1-1-1v-3" />
              <path d="M7 8h3v3H7zM14 8h3M14 11h3M7 14h3v3H7zM14 15h3v2h-3z" />
            </svg>
            <span>Scan QR/barcode</span>
          </button>
        </div>

        <p className="product-entry-status" id="productEntryStatus" role="status">
          {entryStatus}
        </p>

        <div className="product-scan-panel" id="productScanPanel" hidden={!scanOpen}>
          <video
            ref={videoRef}
            id="productScanVideo"
            muted
            playsInline
            aria-label="Kamera pemindai kode produk"
          />
          <div className="product-scan-controls">
            <span id="productScanStatus" role="status">
              {scanStatus}
            </span>
            <button
              type="button"
              className="secondary-button"
              id="stopProductScan"
              onClick={() => {
                stopScan();
                setEntryStatus("Pemindaian dihentikan.");
              }}
            >
              Tutup kamera
            </button>
          </div>
        </div>

        <label>
          Satuan
          <select
            name="unit"
            required
            value={unitSelect}
            onChange={(e) => {
              const val = e.target.value;
              setUnitSelect(val);
              if (val === "lainnya") {
                setTimeout(() => customUnitInputRef.current?.focus(), 0);
              }
            }}
          >
            {unitOptions.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
            <option value="lainnya">Satuan lainnya…</option>
          </select>
        </label>

        <label
          className="custom-unit-field"
          id="customProductUnitField"
          hidden={unitSelect !== "lainnya"}
        >
          Satuan lainnya
          <input
            ref={customUnitInputRef}
            name="customUnit"
            data-custom-unit
            maxLength={20}
            placeholder="Tulis satuan"
            required={unitSelect === "lainnya"}
            value={customUnit}
            onChange={(e) => setCustomUnit(e.target.value)}
          />
        </label>

        <label>
          Harga satuan (Rp)
          <input
            name="price"
            type="number"
            min="0"
            step="1"
            placeholder="Contoh: 15000 (boleh 0)"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>

        <label>
          Jenis di transaksi
          <select
            name="transactionType"
            value={transactionType}
            onChange={(e) => setTransactionType(e.target.value as TransactionType)}
          >
            <option value="Pemasukan">Pemasukan</option>
            <option value="Pengeluaran">Pengeluaran</option>
          </select>
        </label>

        <div className="modal-actions">
          <button
            type="button"
            className="secondary-button"
            id="cancelProduct"
            onClick={onClose}
          >
            Batal
          </button>
          <button className="primary-button" type="submit">
            {editingProduct ? "Simpan perubahan" : "Simpan produk"}
          </button>
        </div>
      </form>
    </div>
  );
}
