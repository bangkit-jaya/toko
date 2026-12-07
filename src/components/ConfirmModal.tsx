import type { ConfirmState } from "../types";

interface ConfirmModalProps {
  confirmState: ConfirmState | null;
  onCancel: () => void;
}

export function ConfirmModal({ confirmState, onCancel }: ConfirmModalProps) {
  const open = Boolean(confirmState);
  return (
    <div
      className={`modal-backdrop ${open ? "open" : ""}`}
      aria-hidden={!open}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="modal-card" role="dialog" aria-modal="true">
        <div className="modal-heading">
          <div>
            <p className="eyebrow">KONFIRMASI</p>
            <h2>{confirmState?.title || "Konfirmasi"}</h2>
          </div>
          <button
            type="button"
            className="modal-close"
            aria-label="Tutup"
            onClick={onCancel}
          >
            ×
          </button>
        </div>
        <p className="confirm-modal-message">{confirmState?.message || ""}</p>
        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onCancel}>
            Batal
          </button>
          <button
            type="button"
            className="primary-button"
            onClick={() => {
              const fn = confirmState?.onConfirm;
              onCancel();
              fn?.();
            }}
          >
            {confirmState?.confirmLabel || "Lanjutkan"}
          </button>
        </div>
      </div>
    </div>
  );
}
