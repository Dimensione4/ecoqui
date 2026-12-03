import type { Map as MapLibreMap, StyleImageMetadata } from 'maplibre-gl';
import { colors, wasteColors } from '@/lib/design/tokens';
import { avatarByKey } from '@/features/profile-avatar/avatars';
import { parsePinImageId, pinStatusColor, type PinSpec } from './pins';

/**
 * Disegna i segnaposto su canvas e li registra nella mappa solo quando servono
 * (evento `styleimagemissing`): un'immagine per combinazione avatar × stato × pericolo.
 * Solo browser: le parti pure (chiavi, espressioni) sono in pins.ts.
 */

/** Dimensioni in pixel CSS (con un margine per l'ombra). */
const W = 48;
const H = 62;
const CX = W / 2;
const CY = 24;
const R = 20; // raggio della testa
const TIP_Y = 58;

export function supportsPinImages(): boolean {
  try {
    return Boolean(document.createElement('canvas').getContext('2d'));
  } catch {
    return false;
  }
}

/** Contorno a goccia: cerchio con punta, tangente al cerchio nel punto di attacco. */
function teardropPath(ctx: CanvasRenderingContext2D, radius: number, cy: number, tipY: number) {
  const phi = Math.acos(radius / (tipY - cy));
  ctx.beginPath();
  ctx.moveTo(CX, tipY);
  ctx.lineTo(CX + radius * Math.sin(phi), cy + radius * Math.cos(phi));
  ctx.arc(CX, cy, radius, Math.PI / 2 - phi, Math.PI / 2 + phi, true);
  ctx.closePath();
}

const avatarCache = new Map<string, Promise<HTMLImageElement | null>>();

function loadAvatar(key: string): Promise<HTMLImageElement | null> {
  let cached = avatarCache.get(key);
  if (!cached) {
    cached = new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = avatarByKey(key).srcSmall;
    });
    avatarCache.set(key, cached);
  }
  return cached;
}

function pixelRatio(): number {
  return Math.min(3, Math.max(1, Math.round(window.devicePixelRatio || 1)));
}

/** Disegna il pin; senza `avatar` la testa mostra un fondo neutro (segnaposto provvisorio). */
export function drawPin(spec: PinSpec, avatar: HTMLImageElement | null): ImageData {
  const ratio = pixelRatio();
  const canvas = document.createElement('canvas');
  canvas.width = W * ratio;
  canvas.height = H * ratio;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('canvas 2d non disponibile');
  ctx.scale(ratio, ratio);

  // Corpo del pin con ombra morbida, colore = stato.
  ctx.save();
  ctx.shadowColor = 'rgba(11, 21, 14, 0.35)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 2;
  teardropPath(ctx, R, CY, TIP_Y);
  ctx.fillStyle = pinStatusColor(spec.status);
  ctx.fill();
  ctx.restore();

  // Bordo bianco sottile attorno alla goccia, per staccarla da strade e satellite.
  teardropPath(ctx, R, CY, TIP_Y);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2;
  ctx.strokeStyle = colors['surface-container-lowest'];
  ctx.stroke();

  // Disco interno chiaro con l'avatar ritagliato.
  const inner = R - 4.5;
  ctx.beginPath();
  ctx.arc(CX, CY, inner, 0, Math.PI * 2);
  ctx.fillStyle = colors['surface-container-lowest'];
  ctx.fill();
  if (avatar) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(CX, CY, inner - 1, 0, Math.PI * 2);
    ctx.clip();
    const side = (inner - 1) * 2;
    ctx.drawImage(avatar, CX - side / 2, CY - side / 2, side, side);
    ctx.restore();
  }

  // Badge "pericoloso": cerchietto rosso con punto esclamativo, in alto a destra.
  if (spec.hazard) {
    const bx = CX + R * 0.78;
    const by = CY - R * 0.78;
    ctx.beginPath();
    ctx.arc(bx, by, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = wasteColors.hazardous;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = colors['surface-container-lowest'];
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', bx, by + 0.5);
  }

  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/**
 * Registra i pin alla bisogna. Appena richiesto, il pin compare subito senza avatar; quando
 * l'avatar è scaricato lo sostituisce (nessun lampo e nessuna immagine mancante).
 * Restituisce la funzione per rimuovere l'ascoltatore.
 */
export function installPinImages(map: MapLibreMap): () => void {
  const meta = (): Partial<StyleImageMetadata> => ({ pixelRatio: pixelRatio() });

  const onMissing = (event: { id: string }) => {
    const spec = parsePinImageId(event.id);
    if (!spec || map.hasImage(event.id)) return;
    try {
      map.addImage(event.id, drawPin(spec, null), meta());
    } catch {
      return;
    }
    void loadAvatar(spec.avatar).then((img) => {
      if (!img) return;
      try {
        if (!map.hasImage(event.id)) return;
        map.updateImage(event.id, drawPin(spec, img));
      } catch {
        // la mappa può essere stata rimossa nel frattempo: niente da fare
      }
    });
  };

  map.on('styleimagemissing', onMissing);
  return () => {
    map.off('styleimagemissing', onMissing);
  };
}
