import type { PathCommand } from './logo-geometry.mjs';

export type Paint =
  | { type: 'solid'; color: string; alpha: number }
  | { type: 'linear'; from: [number, number]; to: [number, number]; stops: Array<[number, string, number]> }
  | { type: 'radial'; c: [number, number]; rx: number; ry: number; stops: Array<[number, string, number]> };

export interface Mark3dLayer {
  name: string;
  lite?: boolean;
  path: PathCommand[];
  paint: Paint;
}
export const MARK_3D_LAYERS: Mark3dLayer[];
export function markSvg3d(options?: { padding?: number; title?: string; lite?: boolean | 'header' }): string;
export function logoSvg3d(options?: { title?: string }): string;
export function paintAt(paint: Paint, x: number, y: number): [number, number, number, number];
export function renderMark3d(options: {
  size: number;
  heightFraction: number;
  background?: string;
}): Uint8Array;
