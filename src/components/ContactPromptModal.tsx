interface ContactPromptModalProps {
  open: boolean;
  onClose: () => void;
}

export function ContactPromptModal({ open, onClose }: ContactPromptModalProps) {
  return (
    <div
      className={`modal-backdrop contact-prompt-backdrop ${open ? "open" : ""}`}
      id="contactPromptModal"
      aria-hidden={!open}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="contactPromptTitle"
      >
        <div className="modal-heading">
          <div>
            <p className="eyebrow">INFORMASI</p>
            <h2 id="contactPromptTitle">Masa gratis telah berakhir</h2>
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
        <p className="contact-prompt-message">
          Jika cocok dengan aplikasi ini, hubungi Ruhan melalui WhatsApp
          083821110706.
        </p>
        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onClose}>
            Nanti
          </button>
          <a
            className="primary-button contact-prompt-whatsapp"
            href="https://wa.me/6283821110706"
            target="_blank"
            rel="noreferrer"
          >
            Hubungi via WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}
