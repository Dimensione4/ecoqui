export type PathCommand = [string, ...number[]];
export interface MarkLayer {
  name: string;
  color: string;
  path: PathCommand[];
}
export const GREEN: string;
export const WHITE: string;
export const MARK_LAYERS: MarkLayer[];
export function circle(cx: number, cy: number, r: number): PathCommand[];
export function bar(x1: number, y1: number, x2: number, y2: number, width: number): PathCommand[];
export function pathToSvg(path: PathCommand[]): string;
export function flatten(path: PathCommand[], steps?: number): number[][][];
export function bounds(layers?: MarkLayer[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
};
export function markSvg(options?: { padding?: number; title?: string }): string;
export function logoSvg(options?: { title?: string }): string;
export function renderMark(options: {
  size: number;
  heightFraction: number;
  background?: string;
}): Uint8Array;
