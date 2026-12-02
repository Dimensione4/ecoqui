export const PNG_SIGNATURE: Buffer;
export function crc32(buf: Uint8Array): number;
export function encodePng(width: number, height: number, rgb: Uint8Array): Buffer;
