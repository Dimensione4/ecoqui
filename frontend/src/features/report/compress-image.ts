/**
 * Ridimensiona e ricodifica la foto sul dispositivo prima dell'upload:
 *  - lato lungo massimo 2048 px (meno dati mobili, upload più rapido),
 *  - WebP (ripiego JPEG se il browser non sa codificarlo),
 *  - ricodificare dal canvas elimina i metadati EXIF (posizione, modello del telefono): privacy.
 */

export const MAX_SIDE = 2048;
export const QUALITY = 0.82;

export function fitWithin(
  width: number,
  height: number,
  maxSide = MAX_SIDE,
): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxSide || longest <= 0) return { width, height };
  const scale = maxSide / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

const EXTENSIONS: Record<string, string> = { 'image/webp': 'webp', 'image/jpeg': 'jpg' };

export async function compressImage(
  file: File,
  options: { maxSide?: number; quality?: number } = {},
): Promise<File> {
  if (!file.type.startsWith('image/')) throw new Error("Il file non è un'immagine");
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, options.maxSide ?? MAX_SIDE);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas non disponibile');
    context.drawImage(bitmap, 0, 0, width, height);

    const quality = options.quality ?? QUALITY;
    let blob = await canvasToBlob(canvas, 'image/webp', quality);
    if (!blob || blob.type !== 'image/webp')
      blob = await canvasToBlob(canvas, 'image/jpeg', quality);
    if (!blob) throw new Error("Codifica dell'immagine non riuscita");

    // Nome neutro: il nome originale (es. IMG_2026...) può contenere dati personali.
    const name = `foto-${crypto.randomUUID().slice(0, 8)}.${EXTENSIONS[blob.type] ?? 'jpg'}`;
    return new File([blob], name, { type: blob.type });
  } finally {
    bitmap.close();
  }
}
