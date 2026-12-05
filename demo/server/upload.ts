/**
 * Demo only: a file sent as a request's body (a picture for the reception TV or the stock shop). Production's routes
 * read the bytes and resize them on the server (sharp). The demo's server can't wait for a picture to decode, so the
 * browser does that part first (demo/uploads.ts, called by demo/install.ts) and the route gets this: the file's first
 * bytes, to be checked as production checks them, and the picture already resized to the size that route keeps.
 * Kept in the browser like everything else in the demo.
 */
export type Upload = {
  upload: true;
  /** From the X-Filename header, as production reads it. */
  name: string;
  /** The browser's word for the type (never trusted: `head` is what's checked). */
  type: string;
  size: number;
  /** The file's first 16 bytes. */
  head: number[];
  /** The resized picture, or null if the browser couldn't read it. */
  dataUrl: string | null;
  /** The original's size in pixels (0 if it couldn't be read). */
  srcWidth: number;
  srcHeight: number;
};

export const isUpload = (v: unknown): v is Upload => !!v && typeof v === "object" && (v as Upload).upload === true && Array.isArray((v as Upload).head);

/** How each route wants its picture: the TV fills 1920×1080 (cropping), the stock shop keeps a 600px thumbnail. */
export type UploadShape = { mode: "cover"; width: number; height: number; type: "image/jpeg"; quality: number } | { mode: "fit"; max: number; type: "image/webp"; quality: number };

export function uploadShape(method: string, pathname: string): UploadShape | null {
  if (method === "PUT" && pathname === "/api/staff/tv/upload") return { mode: "cover", width: 1920, height: 1080, type: "image/jpeg", quality: 0.72 };
  if (method === "PUT" && /^\/api\/staff\/stock\/[^/]+\/image$/.test(pathname)) return { mode: "fit", max: 600, type: "image/webp", quality: 0.82 };
  return null;
}

/** Bytes in a data: URL's payload (base64), for the demo's storage limits. */
export const dataUrlBytes = (u: string) => Math.round(((u.length - u.indexOf(",") - 1) * 3) / 4);
