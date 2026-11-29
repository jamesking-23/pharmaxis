/**
 * Filters raw barcode detections from the camera into deliberate scans.
 *
 * - A code must be seen in two consecutive frames within `confirmWindowMs`
 *   (rejects single-frame misreads of damaged or partially visible codes).
 * - After a scan is accepted, the same code is ignored for `cooldownMs`
 *   (prevents repeated accidental scans while the phone is still pointed at it).
 * - While `paused`, everything is ignored (e.g. while a lookup is running).
 */
export interface ScanGuardOptions {
  confirmWindowMs?: number;
  cooldownMs?: number;
  /** Codes from these symbologies are accepted on the first read (QR/DataMatrix carry checksums). */
  singleReadTypes?: string[];
}

export class ScanGuard {
  private candidate: { data: string; at: number } | null = null;
  private last: { data: string; at: number } | null = null;
  paused = false;
  private readonly confirmWindowMs: number;
  private readonly cooldownMs: number;
  private readonly singleRead: Set<string>;

  constructor(opts: ScanGuardOptions = {}) {
    this.confirmWindowMs = opts.confirmWindowMs ?? 700;
    this.cooldownMs = opts.cooldownMs ?? 2500;
    this.singleRead = new Set(opts.singleReadTypes ?? ["qr", "datamatrix"]);
  }

  /** Returns the normalised code when the detection should be acted on, otherwise null. */
  offer(raw: string, type: string, now = Date.now()): string | null {
    if (this.paused) return null;
    const data = raw.trim();
    if (!data) return null;
    if (this.last && this.last.data === data && now - this.last.at < this.cooldownMs) return null;
    const confirmed =
      this.singleRead.has(type.toLowerCase()) ||
      (this.candidate !== null && this.candidate.data === data && now - this.candidate.at <= this.confirmWindowMs);
    if (!confirmed) {
      this.candidate = { data, at: now };
      return null;
    }
    this.candidate = null;
    this.last = { data, at: now };
    return data;
  }

  /** Forget the cooldown, e.g. when the user explicitly taps "Scan again". */
  reset() {
    this.candidate = null;
    this.last = null;
    this.paused = false;
  }
}
