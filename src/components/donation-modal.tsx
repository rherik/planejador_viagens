import { AnimatePresence, motion } from "motion/react";
import { Copy, Download, Check } from "lucide-react";
import { useState } from "react";

const PIX_KEY = "fe628783-9bf4-4ad9-8028-f238f98f5a5c";

export function DonationModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const generateQRCode = () => {
    return `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(PIX_KEY)}`;
  };

  const copyKey = async () => {
    await navigator.clipboard.writeText(PIX_KEY);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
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
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 overflow-y-auto">
          {/* Toast Notification for Copy */}
          <AnimatePresence>
            {copied && (
              <motion.div
                initial={{ opacity: 0, y: -20, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -20, scale: 0.9 }}
                className="fixed top-6 left-1/2 -translate-x-1/2 z-[70] flex items-center gap-2 rounded-full bg-green-600 px-4 py-2 text-sm font-semibold text-white shadow-xl"
              >
                <Check className="size-4" />
                Chave Pix copiada com sucesso!
              </motion.div>
            )}
          </AnimatePresence>

          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.2 }}
            className="my-auto w-full max-w-sm sm:max-w-md rounded-2xl border border-line bg-surface p-4 sm:p-6 shadow-2xl bg-opacity-95"
          >
            <h3 className="text-lg sm:text-xl font-display font-bold">Apoie o Rota Livre</h3>
            <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm text-muted">
              Se o planejador te ajudou, considere uma contribuição voluntária via Pix! Qualquer valor é bem-vindo.
            </p>

            <div className="mt-4 sm:mt-6 text-center">
              <div className="mx-auto mb-3 inline-block rounded-xl border border-line bg-bg p-2.5 shadow-inner">
                <img
                  src={generateQRCode()}
                  alt="QR Code Pix Rota Livre"
                  className="h-36 w-36 sm:h-44 sm:w-44 rounded-lg"
                />
              </div>
              <p className="text-xs text-muted">Escaneie o QR Code ou copie a chave abaixo</p>
            </div>

            <div className="mt-3 sm:mt-4 rounded-xl border border-line bg-bg/50 p-2.5 sm:p-3">
              <p className="text-[10px] sm:text-xs text-muted uppercase tracking-wider font-semibold">Chave Pix (Aleatória):</p>
              <code className="mt-1 block select-all text-xs sm:text-sm font-mono text-primary break-all">
                {PIX_KEY}
              </code>
            </div>

            <div className="mt-4 sm:mt-5 flex flex-col sm:flex-row justify-end gap-2">
              <button
                type="button"
                onClick={copyKey}
                className="flex items-center justify-center gap-1.5 rounded-full bg-surface-2 border border-line px-4 py-2.5 text-xs sm:text-sm font-medium text-fg hover:border-primary transition"
              >
                <Copy className="size-4" />
                Copiar chave Pix
              </button>
              <button
                type="button"
                onClick={downloadQR}
                className="flex items-center justify-center gap-1.5 rounded-full bg-primary px-4 py-2.5 text-xs sm:text-sm font-semibold text-primary-ink transition hover:opacity-90"
              >
                <Download className="size-4" />
                Baixar QR Code
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="mt-3 w-full rounded-full border border-line px-4 py-2 text-xs sm:text-sm font-medium hover:border-primary transition"
            >
              Fechar
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}