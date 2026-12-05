/**
 * Demo only: reads a file sent as a request body, in the browser, before the pretend server sees it
 * (demo/server/upload.ts says why). Production resizes on the server with sharp; this does the same with a canvas.
 */
import { uploadShape, type Upload } from "./server/upload";

async function decode(blob: Blob): Promise<ImageBitmap | null> {
  try {
    return await createImageBitmap(blob);
  } catch {
    return null;
  }
}

const toDataUrl = (c: HTMLCanvasElement, type: string, quality: number) => c.toDataURL(type, quality);

export async function prepareUpload(method: string, url: URL, blob: Blob, headers: HeadersInit | undefined): Promise<Upload | null> {
  const shape = uploadShape(method, url.pathname);
  if (!shape) return null;
  const h = new Headers(headers);
  const head = Array.from(new Uint8Array(await blob.slice(0, 16).arrayBuffer()));
  const base: Upload = {
    upload: true,
    name: decodeURIComponent(h.get("x-filename") ?? (blob instanceof File ? blob.name : "picture")).slice(0, 120),
    type: blob.type,
    size: blob.size,
    head,
    dataUrl: null,
    srcWidth: 0,
    srcHeight: 0,
  };
  // Only real pictures are drawn: an SVG or a PDF renamed .png is left for the server to refuse by its first bytes.
  if (!/^image\/(png|jpeg|webp)$/.test(blob.type) && !/^(image\/|application\/octet-stream|$)/.test(blob.type)) return base;
  const bmp = await decode(blob);
  if (!bmp) return base;
  const c = document.createElement("canvas");
  const g = c.getContext("2d")!;
  if (shape.mode === "cover") {
    // Fill the frame, cropping whatever edge doesn't fit, from the centre (sharp's fit: "cover").
    c.width = shape.width;
    c.height = shape.height;
    const k = Math.max(shape.width / bmp.width, shape.height / bmp.height);
    const w = bmp.width * k;
    const hgt = bmp.height * k;
    g.drawImage(bmp, (shape.width - w) / 2, (shape.height - hgt) / 2, w, hgt);
  } else {
    const k = Math.min(1, shape.max / Math.max(bmp.width, bmp.height));
    c.width = Math.max(1, Math.round(bmp.width * k));
    c.height = Math.max(1, Math.round(bmp.height * k));
    g.drawImage(bmp, 0, 0, c.width, c.height);
  }
  return { ...base, dataUrl: toDataUrl(c, shape.type, shape.quality), srcWidth: bmp.width, srcHeight: bmp.height };
}
