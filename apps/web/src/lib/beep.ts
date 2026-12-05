/** Half-second scanner beep, played after a barcode finds a product. Never throws: sound is a nicety. */
let ctx: AudioContext | null = null;
export function scanBeep() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 2400;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.3, t + 0.01);
    gain.gain.setValueAtTime(0.3, t + 0.49);
    gain.gain.linearRampToValueAtTime(0, t + 0.5);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.5);
  } catch {
    // No audio available: scanning still works.
  }
}
