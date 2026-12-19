"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Camera } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Notice } from "@/components/ui/states";
import { cn } from "@/components/ui/cn";

type Detector = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf", "qr_code", "data_matrix"];

/** The browser's own barcode reader (Chrome, Edge, Android) or, where missing (Safari/iPhone, Firefox), a WebAssembly one. */
async function makeDetector(): Promise<Detector> {
  const Native = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
  if (Native) return new Native({ formats: FORMATS });
  const { BarcodeDetector } = await import("barcode-detector/ponyfill");
  return new BarcodeDetector({ formats: FORMATS as never }) as unknown as Detector;
}

/** True once mounted in a browser that can open a camera (HTTPS or localhost). */
const noSubscribe = () => () => {};
export function useCameraAvailable() {
  return useSyncExternalStore(noSubscribe, () => !!navigator.mediaDevices?.getUserMedia, () => false);
}

/** Camera dialog that reports the first barcode it sees. */
export function CameraScanner({ onClose, onDetect }: { onClose: () => void; onDetect: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const detectRef = useRef(onDetect);
  useEffect(() => { detectRef.current = onDetect; }, [onDetect]);
  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    (async () => {
      try {
        const detector = await makeDetector();
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (stopped || !video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        const tick = async () => {
          if (stopped || !video.current) return;
          const codes = await detector.detect(video.current).catch(() => []);
          if (codes[0]?.rawValue) { stopped = true; return detectRef.current(codes[0].rawValue); }
          raf = requestAnimationFrame(() => void tick());
        };
        void tick();
      } catch (e) {
        const name = e instanceof Error ? e.name : "";
        setErr(name === "NotAllowedError" ? "Camera permission was refused. Allow camera access for this site in the browser settings, or type the barcode instead." : name === "NotFoundError" ? "No camera was found on this device. Type the barcode instead." : e instanceof Error ? e.message : "Camera unavailable");
      }
    })();
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  return (
    <Modal open onClose={onClose} title="Scan barcode" description="Point the camera at the barcode and hold steady." size="md">
      {err ? <Notice tone="danger">{err}</Notice> : <video ref={video} className="aspect-video w-full rounded-md bg-black object-cover" muted playsInline />}
    </Modal>
  );
}

/** A barcode text input with a camera button that fills it by scanning. Uncontrolled: submits with its form. */
export function BarcodeInput({ id, name, defaultValue, placeholder = "Scan or type", invalid, className }: { id: string; name: string; defaultValue?: string; placeholder?: string; invalid?: boolean; className?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const camera = useCameraAvailable();
  return (
    <div className={cn("flex gap-2", className)}>
      <input ref={input} id={id} name={name} defaultValue={defaultValue} placeholder={placeholder} aria-invalid={invalid || undefined} className="input min-w-0 flex-1 font-mono" autoComplete="off" />
      {camera && (
        <button type="button" onClick={() => setOpen(true)} aria-label="Scan barcode with the camera" title="Scan with the camera"
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md border border-line-strong bg-white px-3 text-sm font-medium text-brand-700 hover:bg-brand-50">
          <Camera className="size-4" aria-hidden /><span className="hidden sm:inline">Scan</span>
        </button>
      )}
      {open && (
        <CameraScanner onClose={() => setOpen(false)} onDetect={(code) => {
          setOpen(false);
          if (input.current) { input.current.value = code; input.current.dispatchEvent(new Event("input", { bubbles: true })); input.current.focus(); }
        }} />
      )}
    </div>
  );
}
