import { Clock, Lock, Wallet } from "lucide-react";
import type { AccessBanner as Banner } from "@pharmaxis/core";

const TONES: Record<Banner["tone"], string> = {
  info: "border-info-600/30 bg-info-50 text-info-600",
  warning: "border-warning-600/30 bg-warning-50 text-warning-700",
  danger: "border-danger-600/30 bg-danger-50 text-danger-700",
};

/** Subscription notice under the top bar: trial countdown, renewal reminder, or read-only notice. */
export function AccessBanner({ banner }: { banner: Banner | null }) {
  if (!banner) return null;
  if (banner.compact) {
    return (
      <div role="status" data-testid="access-banner" className={`border-b px-4 py-1.5 text-xs ${TONES[banner.tone]}`}>
        <p className="mx-auto flex max-w-[1440px] items-center gap-2 sm:px-2 lg:px-4">
          <Clock className="size-3.5 shrink-0" />
          <span>
            <strong className="font-semibold">{banner.title}.</strong> {banner.body}
          </span>
        </p>
      </div>
    );
  }
  const Icon = banner.blocked ? Lock : Clock;
  return (
    <div role={banner.blocked ? "alert" : "status"} data-testid="access-banner" className={`border-b px-4 py-2.5 text-sm ${TONES[banner.tone]}`}>
      <div className="mx-auto flex max-w-[1440px] flex-col gap-1 sm:px-2 lg:px-4">
        <p className="flex items-start gap-2">
          <Icon className="mt-0.5 size-4 shrink-0" />
          <span>
            <strong className="font-semibold">{banner.title}.</strong> {banner.body}
          </span>
        </p>
        {banner.payment && (
          <p className="flex items-start gap-2 whitespace-pre-line">
            <Wallet className="mt-0.5 size-4 shrink-0" />
            <span>
              <strong className="font-semibold">How to pay:</strong> {banner.payment}
            </span>
          </p>
        )}
      </div>
    </div>
  );
}
