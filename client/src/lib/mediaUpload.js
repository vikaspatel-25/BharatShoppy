import { apiFetch } from "@/lib/apiClient";
import { compressImage } from "@/lib/imageCompressor";
import { toMessage } from "@/lib/formatDate";

/**
 * Uploads product photos straight to Cloudinary with a signature from our server.
 * Moved unchanged in behaviour from the old upload modal: compress to 1200px at 0.82,
 * sign once per batch, send the signed allowed_formats, and return { url, publicId } pairs.
 *
 * onProgress({ index, total, percent }) is called as each photo uploads.
 * Errors are always thrown as Error objects with a string message.
 */
export async function uploadProductPhotos(files, { storeId, onProgress } = {}) {
  if (!storeId) throw new Error("Your store could not be found. Refresh the page and try again.");
  return uploadImages(files, { signUrl: `/api/vendor/store/${encodeURIComponent(storeId)}/media/sign`, maxSize: 1200, onProgress });
}

/** Uploads one home page banner photo (admin only). Kept wider than item photos, because it spans the page. */
export async function uploadBannerPhoto(file, { onProgress } = {}) {
  const [asset] = await uploadImages([file], { signUrl: "/api/admin/banners/media/sign", maxSize: 1920, onProgress });
  if (!asset) throw new Error("Choose a JPG, PNG or WebP photo.");
  return asset;
}

async function uploadImages(files, { signUrl, maxSize, onProgress }) {
  const list = Array.from(files || []).filter((f) => f && typeof f.type === "string" && f.type.startsWith("image/"));
  if (list.length === 0) return [];

  const signRes = await apiFetch(signUrl, { method: "POST" });
  if (!signRes.ok) {
    const body = await signRes.json().catch(() => ({}));
    throw new Error(toMessage(body, "Photo upload isn't available right now. Try again later."));
  }
  const sign = await signRes.json();

  const uploaded = [];
  for (let i = 0; i < list.length; i += 1) {
    onProgress?.({ index: i, total: list.length, percent: 0 });
    const dataUrl = await compressImage(list[i], { maxWidth: maxSize, maxHeight: maxSize, quality: 0.82 });
    if (!dataUrl) continue;

    const form = new FormData();
    form.append("file", dataUrl);
    form.append("api_key", sign.apiKey);
    form.append("timestamp", sign.timestamp);
    form.append("signature", sign.signature);
    form.append("folder", sign.folder);
    if (sign.allowed_formats) form.append("allowed_formats", sign.allowed_formats);

    const result = await postWithProgress(`https://api.cloudinary.com/v1_1/${sign.cloudName}/image/upload`, form, (percent) =>
      onProgress?.({ index: i, total: list.length, percent })
    );
    uploaded.push({ url: result.secure_url, publicId: result.public_id });
  }
  return uploaded;
}

/**
 * Reads the first bytes of a file to verify its true kind ('image', 'pdf', or null).
 * Prevents renamed/spoofed files from being uploaded.
 */
export async function detectFileKind(file) {
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const ascii = (from, to) => String.fromCharCode(...head.slice(from, to));
  if (ascii(0, 4) === "%PDF") return "pdf";
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "image";
  if (head[0] === 0x89 && ascii(1, 4) === "PNG") return "image";
  if (ascii(0, 4) === "GIF8") return "image";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image";
  return null;
}

/**
 * Uploads a registration KYC/GST document or outlet photo directly to Cloudinary.
 */
export async function uploadApplicationFile(file, { email, kind = "kyc_doc" } = {}) {
  if (!file) throw new Error("Please select a file to upload.");
  if (!email) throw new Error("Verify your email before uploading documents.");

  const fileKind = await detectFileKind(file);
  const allowedKinds = kind === "outlet_photo" ? ["image"] : ["image", "pdf"];
  if (!fileKind || !allowedKinds.includes(fileKind)) {
    const expected = allowedKinds.map((k) => (k === "pdf" ? "PDF" : "JPG/PNG/WebP image")).join(" or ");
    throw new Error(`"${file.name}" is not a valid ${expected} file.`);
  }

  const maxBytes = kind === "outlet_photo" ? 5 * 1024 * 1024 : 10 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error(`"${file.name}" exceeds the ${kind === "outlet_photo" ? 5 : 10} MB size limit.`);
  }

  const signRes = await apiFetch("/api/vendor/apply/media/sign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, kind, fileKind }),
  });
  if (!signRes.ok) {
    const body = await signRes.json().catch(() => ({}));
    throw new Error(toMessage(body, "Document upload authorization failed."));
  }
  const sign = await signRes.json();

  const form = new FormData();
  form.append("file", file);
  form.append("api_key", sign.apiKey);
  form.append("timestamp", sign.timestamp);
  form.append("signature", sign.signature);
  form.append("folder", sign.folder);
  if (sign.allowed_formats) form.append("allowed_formats", sign.allowed_formats);

  const resourceType = fileKind === "pdf" ? "raw" : "image";
  const result = await postWithProgress(`https://api.cloudinary.com/v1_1/${sign.cloudName}/${resourceType}/upload`, form, () => {});
  return {
    url: result.secure_url,
    publicId: result.public_id,
    originalName: file.name,
    resourceType,
  };
}

function postWithProgress(url, body, onPercent) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onPercent(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText || "{}");
      } catch {
        data = {};
      }
      if (xhr.status >= 200 && xhr.status < 300 && data.secure_url) {
        onPercent(100);
        resolve(data);
      } else {
        reject(new Error(toMessage(data.error || data, "A photo couldn't be uploaded. Check your connection and try again.")));
      }
    };
    xhr.onerror = () => reject(new Error("A photo couldn't be uploaded. Check your connection and try again."));
    xhr.send(body);
  });
}
