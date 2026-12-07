import { useState } from "react";
import { usePWAInstall } from "../hooks/usePWAInstall";

interface PWAInstallButtonProps {
  variant?: "compact" | "sidebar";
}

export function PWAInstallButton({ variant = "compact" }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`pwa-install-btn ${variant === "sidebar" ? "pwa-install-btn-sidebar" : ""}`}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2.1"
            d="M4 16v1a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-1m-4-4-4 4m0 0-4-4m4 4V4"
          />
        </svg>
        <span>Instal Aplikasi</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`pwa-install-btn ${variant === "sidebar" ? "pwa-install-btn-sidebar" : ""}`}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2.1"
              d="M4 16v1a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-1m-4-4-4 4m0 0-4-4m4 4V4"
            />
          </svg>
          <span>Instal di iOS</span>
        </button>

        {showIOSGuide && (
          <div
            className="modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="iosInstallModalTitle"
            onClick={(event) => {
              if (event.target === event.currentTarget) setShowIOSGuide(false);
            }}
          >
            <div className="modal-card pwa-ios-modal-card">
              <div className="modal-heading">
                <h2 id="iosInstallModalTitle">Instal Bangkit Jaya</h2>
                <button
                  type="button"
                  className="modal-close"
                  aria-label="Tutup panduan instalasi"
                  onClick={() => setShowIOSGuide(false)}
                >
                  ×
                </button>
              </div>
              <p className="pwa-ios-guide-text">
                1. Ketuk tombol <strong>Bagikan (Share)</strong> di bilah Safari.
                <br />
                2. Pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.
              </p>
              <div className="modal-actions">
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => setShowIOSGuide(false)}
                >
                  Mengerti
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
