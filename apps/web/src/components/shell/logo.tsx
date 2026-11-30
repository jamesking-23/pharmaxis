/**
 * PharmAxis mark. "gold" (default) sits on the dark emerald surfaces of the app and website;
 * "emerald" is for light backgrounds.
 */
export function Logo({ className, variant = "gold" }: { className?: string; variant?: "gold" | "emerald" }) {
  const [bg, fg, x] = variant === "gold" ? ["#C9A85C", "#0B2E24", "#0B2E24"] : ["#14533F", "#FFFDF8", "#E8CF8F"];
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="7" fill={bg} />
      <path d="M11 8h6.5a5.5 5.5 0 0 1 0 11H14v5h-3V8Zm3 3v5h3.4a2.5 2.5 0 0 0 0-5H14Z" fill={fg} />
      <path d="M20.5 19.5 25 24m0-4.5L20.5 24" stroke={x} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
