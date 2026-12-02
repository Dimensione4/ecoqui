import { describe, expect, it } from 'vitest';
import en from '../../messages/en.json';
import it_ from '../../messages/it.json';

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): Record<string, string> {
  return Object.entries(tree).reduce<Record<string, string>>((acc, [key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') acc[path] = value;
    else Object.assign(acc, flatten(value, path));
    return acc;
  }, {});
}

/** Nomi dei segnaposto ICU: `{name}` e `{count, plural, ...}`; ignora i testi dentro le opzioni. */
function placeholders(message: string): string[] {
  return [...message.matchAll(/\{(\w+)\s*[,}]/g)].map((m) => m[1] ?? '').sort();
}

const itFlat = flatten(it_ as Tree);
const enFlat = flatten(en as Tree);

describe('messaggi it / en', () => {
  it('hanno le stesse chiavi', () => {
    expect(Object.keys(enFlat).sort()).toEqual(Object.keys(itFlat).sort());
  });

  it('nessun testo è vuoto', () => {
    for (const [lang, flat] of [
      ['it', itFlat],
      ['en', enFlat],
    ] as const) {
      for (const [key, value] of Object.entries(flat)) {
        expect(value.trim(), `${lang}:${key}`).not.toBe('');
      }
    }
  });

  it('usano gli stessi segnaposto in entrambe le lingue', () => {
    for (const key of Object.keys(itFlat)) {
      expect(placeholders(enFlat[key] ?? ''), key).toEqual(placeholders(itFlat[key] ?? ''));
    }
  });

  it('coprono tutte le categorie, gli stati e le destinazioni del backend', () => {
    const categories = [
      'plastic',
      'paper',
      'glass',
      'metal',
      'organic',
      'residual',
      'bulky',
      'weee',
      'tyres',
      'construction',
      'hazardous',
      'mixed',
      'unknown',
    ];
    const statuses = ['submitted', 'verified', 'in_progress', 'cleaned', 'closed', 'rejected'];
    const destinations = [
      'door_to_door',
      'collection_centre',
      'booked_pickup',
      'municipality',
      'do_not_touch',
    ];
    for (const flat of [itFlat, enFlat]) {
      for (const c of categories) expect(flat[`categories.${c}`], c).toBeDefined();
      for (const s of statuses) expect(flat[`status.${s}`], s).toBeDefined();
      for (const d of destinations) expect(flat[`destination.${d}`], d).toBeDefined();
      for (const c of categories) expect(flat[`disposal.${c}`], `disposal.${c}`).toBeDefined();
    }
  });

  it('i testi del design Stitch sono quelli attesi', () => {
    expect(itFlat['auth.title']).toBe('Benvenuto in Ecoqui');
    expect(itFlat['auth.subtitle']).toBe(
      "Monitora, proteggi e trasforma l'impatto ambientale della tua comunità.",
    );
    expect(itFlat['report.details.submit']).toBe('Invia al Comune e ai volontari');
    expect(itFlat['report.details.points']).toBe('+50 EcoPunti alla verifica');
    expect(itFlat['report.details.hazard.title']).toBe('Non toccare: ci pensa il Comune');
    expect(itFlat['languageSwitch.comingSoon']).toBe('Presto disponibile');
  });
});
