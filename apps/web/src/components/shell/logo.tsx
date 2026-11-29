export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="7" fill="#087F83" />
      <path d="M11 8h6.5a5.5 5.5 0 0 1 0 11H14v5h-3V8Zm3 3v5h3.4a2.5 2.5 0 0 0 0-5H14Z" fill="#fff" />
      <path d="M20.5 19.5 25 24m0-4.5L20.5 24" stroke="#EAF3F4" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
