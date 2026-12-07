import { requireOptionalNativeModule } from "expo";

export type ApkDownloadStatus = {
  status: "pending" | "running" | "paused" | "successful" | "failed" | "missing";
  downloaded: number;
  total: number;
  localUri: string | null;
  reason: number;
};

type Native = {
  start(url: string, fileName: string, title: string, description: string): string;
  status(id: string): ApkDownloadStatus;
  cancel(id: string): void;
};

/** Android's system download manager (null on other platforms or in builds without the module). */
export const ApkDownload = requireOptionalNativeModule<Native>("ApkDownload");
