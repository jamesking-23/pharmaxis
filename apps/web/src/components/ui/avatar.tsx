import { cn } from "./cn";

export function initialsOf(name: string) {
  return name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

const sizes = { xs: "size-6 text-[10px]", sm: "size-8 text-xs", md: "size-10 text-sm", lg: "size-20 text-xl" } as const;

/** Profile photo with an initials fallback. `src` is a signed URL from lib/avatars. */
export function Avatar({ name, src, size = "sm", className }: { name: string; src?: string | null; size?: keyof typeof sizes; className?: string }) {
  return (
    <span className={cn("relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-forest-900 font-semibold text-gold-300 ring-1 ring-gold-500/30", sizes[size], className)} aria-hidden>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed, short-lived storage URL
        <img src={src} alt="" className="size-full object-cover" referrerPolicy="no-referrer" />
      ) : (
        initialsOf(name) || "?"
      )}
    </span>
  );
}
