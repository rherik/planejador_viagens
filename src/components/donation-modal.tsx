import { AnimatePresence, motion } from "motion/react";
import { Copy, Download } from "lucide-react";

const PIX_KEY = "fe628783-9bf4-4ad9-8028-f238f98f5a5c";

export function DonationModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const generateQRCode = () => {
    return `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(PIX_KEY)}`;
  };

  const copyKey = async () => {
    await navigator.clipboard.writeText(PIX_KEY);
  };

  const downloadQR = async () => {
    const response = await fetch(generateQRCode());
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "qrcode-pix-rota-livre.png";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.2 }}
            className="my-auto w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl"
          >
            <h3 className="text-xl font-display font-bold">Apoie o Rota Livre</h3>
            <p className="mt-2 text-sm text-muted">
              Se o planejador te ajudou, considere uma contribuição voluntária via Pix! Qualquer valor é bem-vindo.
            </p>

            <div className="mt-6">
              <img
                src={generateQRCode()}
                alt="QR Code Pix Rota Livre"
                className="mx-auto mb-4 h-44 w-44 rounded-lg border border-line bg-bg p-2"
              />
              <p className="text-center text-xs text-muted">Copie e cole o Pix ou escaneie o QR</p>
            </div>

            <div className="mt-4 rounded-lg border border-line bg-bg/50 p-3">
              <p className="text-xs text-muted">Chave Pix (Aleatória):</p>
              <code className="block select-all text-sm font-mono text-primary break-all">
                {PIX_KEY}
              </code>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={copyKey}
                className="flex items-center gap-1.5 rounded-full bg-surface px-3.5 py-2 text-sm font-medium text-muted hover:text-fg"
              >
                <Copy className="size-4" />
                Copiar chave
              </button>
              <button
                type="button"
                onClick={downloadQR}
                className="flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-ink"
              >
                <Download className="size-4" />
                Baixar QR
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="mt-4 w-full rounded-full border border-line px-4 py-2 text-sm font-medium hover:border-primary"
            >
              Fechar
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}