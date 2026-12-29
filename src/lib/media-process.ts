/**
 * What happens to an uploaded image (posting step 04): check the real type from its bytes, scan it,
 * re-encode it (which drops EXIF, GPS and camera data), make three sizes, and fingerprint it.
 */
import sharp from "sharp";

export const IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/tiff",
] as const;
export type ImageMime = (typeof IMAGE_TYPES)[number];

/** The type the bytes really are, ignoring the file name and the browser's claim. */
export function sniff(b: Buffer): ImageMime | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return "image/png";
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP")
    return "image/webp";
  if (b.toString("ascii", 4, 8) === "ftyp" && /^avi[fs]$/.test(b.toString("ascii", 8, 12)))
    return "image/avif";
  if (
    (b[0] === 0x49 && b[1] === 0x49 && b[2] === 0x2a && b[3] === 0x00) ||
    (b[0] === 0x4d && b[1] === 0x4d && b[2] === 0x00 && b[3] === 0x2a)
  )
    return "image/tiff";
  return null;
}

// Built from two halves so this source file itself doesn't look like the test virus to scanners.
export const EICAR = [
  "X5O!P%@AP[4\\PZX54(P^)7CC)7}$",
  "EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*",
].join("");

/**
 * Virus scan (I7). TODO(I7): replace with a ClamAV service once one is chosen. Until then this
 * rejects the EICAR test signature and anything that isn't a real image, and the re-encode below
 * means no original bytes are ever served to anyone.
 */
export function scan(b: Buffer): { clean: boolean; reason?: string } {
  if (b.includes(Buffer.from(EICAR)))
    return { clean: false, reason: "The file failed the virus check." };
  return { clean: true };
}

export const SIZES = [400, 800, 1600] as const;

export type Processed = {
  width: number;
  height: number;
  outputs: Array<{ size: number; data: Buffer }>;
  phash: string;
};

/** Re-encode to JPEG at 3 widths. Sharp writes no metadata unless asked, so EXIF/GPS are gone. */
export async function processImage(input: Buffer): Promise<Processed> {
  const base = sharp(input, { limitInputPixels: 300_000_000, failOn: "error" }).rotate();
  const meta = await base.clone().metadata();
  const oriented = await base.clone().toBuffer({ resolveWithObject: true });
  const width = oriented.info.width;
  const height = oriented.info.height;
  if (!meta.format || width < 50 || height < 50) throw new Error("too_small");
  const outputs = await Promise.all(
    SIZES.map(async (size) => ({
      size,
      data: await sharp(oriented.data)
        .resize({ width: Math.min(size, width), withoutEnlargement: true })
        .flatten({ background: "#ffffff" })
        .jpeg({ quality: 82, mozjpeg: true })
        .toBuffer(),
    })),
  );
  return { width, height, outputs, phash: await dhash(oriented.data) };
}

/** 64-bit difference hash: robust to resizing and recompression, so re-uploads are found. */
export async function dhash(input: Buffer): Promise<string> {
  const px = await sharp(input).grayscale().resize(9, 8, { fit: "fill" }).raw().toBuffer();
  let bits = "";
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) bits += px[y * 9 + x] > px[y * 9 + x + 1] ? "1" : "0";
  return bits;
}

export const hamming = (a: string, b: string) => {
  let d = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++;
  return d;
};
