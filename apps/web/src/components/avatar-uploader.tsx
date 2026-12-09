"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Trash2 } from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { setProfilePhoto } from "@/app/(app)/account/photo-actions";
import { AutoInfo } from "@/components/ui/info-tip";

const MAX_INPUT_BYTES = 10 * 1024 * 1024;

/** Centre-crops and downsizes an image to a 256×256 WebP (≈10–30 KB) before upload. */
async function toAvatarBlob(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
  if (!blob) throw new Error("Could not process the image");
  return blob;
}

export function AvatarUploader({ userId, name, src, size = "lg" }: { userId: string; name: string; src?: string | null; size?: "md" | "lg" }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  // Marks the input once hydrated (its change handler is attached); E2E tests wait for it.
  useEffect(() => { input.current?.setAttribute("data-ready", "true"); }, []);

  async function upload(file: File) {
    if (!file.type.startsWith("image/")) return toast.error("Choose an image file (JPG, PNG or WebP).");
    if (file.size > MAX_INPUT_BYTES) return toast.error("That image is larger than 10 MB.");
    setBusy(true);
    try {
      const blob = await toAvatarBlob(file);
      const path = `${userId}/${crypto.randomUUID()}.webp`;
      const { error } = await getBrowserSupabase().storage.from("avatars").upload(path, blob, { contentType: "image/webp", upsert: false });
      if (error) throw new Error(error.message);
      const res = await setProfilePhoto(userId, path);
      if (!res.ok) throw new Error(res.message);
      setPreview(URL.createObjectURL(blob));
      toast.success("Photo updated");
      start(() => router.refresh());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove() {
    setBusy(true);
    const res = await setProfilePhoto(userId, null);
    setBusy(false);
    if (!res.ok) return toast.error(res.message ?? "Could not remove the photo");
    setPreview(null);
    toast.success("Photo removed");
    start(() => router.refresh());
  }

  const shown = preview ?? src;
  return (
    <div className="flex items-center gap-4">
      <Avatar name={name} src={shown} size={size} />
      <div className="flex flex-wrap gap-2">
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} aria-label={`Upload photo for ${name}`} />
        <Button size="sm" variant="secondary" icon={<Camera className="size-4" />} loading={busy} onClick={() => input.current?.click()}>
          {shown ? "Change photo" : "Add photo"}
        </Button>
        {shown && (
          <Button size="sm" variant="ghost" icon={<Trash2 className="size-4" />} disabled={busy} onClick={remove}>
            Remove
          </Button>
        )}
        <AutoInfo label="Profile photo" />
      </div>
    </div>
  );
}
