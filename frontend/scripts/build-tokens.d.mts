export interface FlatToken {
  path: string[];
  type: string | undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  value: any;
  description?: string;
}
export function flattenTokens(
  node: Record<string, unknown>,
  path?: string[],
  inheritedType?: string,
): FlatToken[];
export function toRem(value: string): string;
export function opaqueFallback(rgba: string): string;
export function generateTokens(tokens: Record<string, unknown>): { css: string; ts: string };
export function build(options?: { source?: string; outCss?: string; outTs?: string }): {
  outCss: string;
  outTs: string;
};
