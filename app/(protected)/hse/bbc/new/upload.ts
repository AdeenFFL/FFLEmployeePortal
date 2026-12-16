import { createClient } from "@/lib/supabase/client";

// Helpers for the New BBC upload: make phone photos smaller, and upload with a progress number.

const MAX_SIDE = 1600; // px, longest side after shrinking
const SHRINK_FROM = 500_000; // bytes; smaller photos are sent as they are

// A phone photo (often 4-10 MB) becomes a ~1600px JPEG of a few hundred KB. Videos, GIFs and
// anything the browser cannot read (e.g. HEIC on some browsers) are returned unchanged.
export async function shrinkPhoto(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type)) return file;
  if (file.size < SHRINK_FROM) return file;
  try {
    const bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
    });
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#fff"; // transparent PNG areas become white, not black
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.82),
    );
    if (!blob || blob.size >= file.size) return file;
    const base = file.name.replace(/\.[^.]+$/, "") || "photo";
    return new File([blob], `${base}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

// Thrown when the upload could not reach the server (no signal, dropped connection).
export class UploadNetworkError extends Error {}

// Same upload as supabase-js uploadToSignedUrl (one-off signed URL, then PUT), but through
// XMLHttpRequest so we get progress events. The bucket's own rules (size, types, the observer's
// folder) still apply: createSignedUploadUrl checks them for this user.
export async function uploadWithProgress(
  bucket: string,
  path: string,
  file: File,
  onProgress: (percent: number) => void,
): Promise<void> {
  const { data, error } = await createClient()
    .storage.from(bucket)
    .createSignedUploadUrl(path);
  if (error || !data) throw new Error(error?.message ?? "Upload refused.");

  const body = new FormData();
  body.append("cacheControl", "3600");
  body.append("", file);

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", data.signedUrl);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.setRequestHeader(
      "apikey",
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    );
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable)
        onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let message = `error ${xhr.status}`;
      try {
        const parsed = JSON.parse(xhr.responseText) as {
          message?: string;
          error?: string;
        };
        message = parsed.message ?? parsed.error ?? message;
      } catch {
        // not JSON: keep the status message
      }
      reject(new Error(message));
    };
    xhr.onerror = () => reject(new UploadNetworkError());
    xhr.send(body);
  });
}
