import { requireOptionalNativeModule } from "expo";

export type ApkDownloadStatus = {
  status: "pending" | "running" | "paused" | "successful" | "failed" | "missing";
  downloaded: number;
  total: number;
  localUri: string | null;
  reason: number;
};

type Native = {
  start(url: string, fileName: string, title: string, description: string, quiet?: boolean): string;
  status(id: string): ApkDownloadStatus;
  cancel(id: string): void;
  /** Android 12+ and this app installed itself: updates can be installed without asking. Missing in older builds. */
  canInstallSilently?(): boolean;
  /** Install via PackageInstaller; silent never shows a prompt. Missing in older builds. */
  installSession?(path: string, silent: boolean): Promise<"confirming" | "needs-user" | "success">;
};

/** Android's system download manager (null on other platforms or in builds without the module). */
export const ApkDownload = requireOptionalNativeModule<Native>("ApkDownload");
