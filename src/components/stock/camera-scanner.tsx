"use client";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

type Detector = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
declare global { interface Window { BarcodeDetector?: new (o?: { formats?: string[] }) => Detector } }

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "code_93", "itf", "codabar", "qr_code", "data_matrix"];

/**
 * Lecture de codes-barres avec la caméra (téléphone, tablette ou webcam du PC).
 * Détecteur natif du navigateur quand il existe (Chrome, Edge, Android), sinon ZXing (Safari, iPhone, Firefox).
 * Un même code n'est renvoyé qu'une fois toutes les 2 secondes, pour éviter les doubles scans.
 */
export function CameraScanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");
  const last = useRef({ code: "", at: 0 });
  const cb = useRef(onCode);
  cb.current = onCode;

  useEffect(() => {
    let stop = false;
    let stream: MediaStream | null = null;
    let zxingControls: { stop: () => void } | null = null;
    const emit = (code: string) => {
      const now = Date.now();
      if (code === last.current.code && now - last.current.at < 2000) return;
      last.current = { code, at: now };
      navigator.vibrate?.(60);
      cb.current(code);
    };
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("Caméra indisponible sur cet appareil ou ce navigateur.");
        const native = window.BarcodeDetector ? new window.BarcodeDetector({ formats: FORMATS }) : null;
        if (native) {
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
          if (stop || !video.current) return;
          video.current.srcObject = stream;
          await video.current.play();
          const tick = async () => {
            if (stop || !video.current) return;
            try { const r = await native.detect(video.current); if (r[0]?.rawValue) emit(r[0].rawValue); } catch { /* image pas encore prête */ }
            setTimeout(tick, 180);
          };
          tick();
        } else {
          const { BrowserMultiFormatReader } = await import("@zxing/browser");
          const reader = new BrowserMultiFormatReader();
          if (stop || !video.current) return;
          zxingControls = await reader.decodeFromConstraints({ video: { facingMode: { ideal: "environment" } }, audio: false }, video.current, (res) => { if (res) emit(res.getText()); });
        }
      } catch (e) {
        const m = e instanceof Error ? e.message : String(e);
        setError(/denied|NotAllowed|Permission/i.test(m) ? "Accès à la caméra refusé. Autorisez la caméra pour ce site dans le navigateur, ou utilisez une douchette / la saisie au clavier." : m);
      }
    })();
    return () => {
      stop = true;
      zxingControls?.stop();
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/90 p-4" role="dialog" aria-label="Scanner avec la caméra">
      <div className="mb-3 flex items-center justify-between text-white">
        <p className="text-[15px] font-semibold">Visez le code-barres</p>
        <button onClick={onClose} className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-white/15 px-3 text-[14px] font-medium hover:bg-white/25"><X className="h-4 w-4" />Fermer</button>
      </div>
      <div className="relative mx-auto w-full max-w-xl flex-1 overflow-hidden rounded-xl bg-black">
        <video ref={video} className="h-full w-full object-cover" muted playsInline />
        <div className="pointer-events-none absolute inset-x-[12%] top-1/2 h-28 -translate-y-1/2 rounded-lg border-2 border-white/80 shadow-[0_0_0_9999px_rgb(0_0_0/0.35)]" />
      </div>
      {error ? <p className="mx-auto mt-3 max-w-xl rounded-lg bg-white p-3 text-[14px] text-danger">{error}</p> : <p className="mt-3 text-center text-[13px] text-white/70">Le scan se fait tout seul. La caméra reste ouverte pour enchaîner les pièces.</p>}
    </div>
  );
}
