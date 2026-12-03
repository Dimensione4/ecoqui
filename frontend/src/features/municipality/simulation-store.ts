'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { DEMO_SCENARIOS, type DemoScenario } from './demo-data';

/**
 * Stato della "Modalità simulazione": solo in memoria e in sessionStorage (si azzera chiudendo la scheda).
 * Non va mai in localStorage né nell'API. `since` è l'istante in cui la simulazione è stata accesa e
 * fa da "adesso" dei dati dimostrativi: così a schermo restano ferme finché non si cambia scenario.
 */
const KEY = 'ecoqui:comune:simulazione';

export interface SimulationState {
  on: boolean;
  scenario: DemoScenario;
  since: number;
}

const OFF: SimulationState = { on: false, scenario: 'typicalWeek', since: 0 };

/** Valore grezzo: è anche lo snapshot (stringa = confronto per valore, niente loop di render). */
let raw = '';
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === 'undefined') return;
  loaded = true;
  try {
    raw = window.sessionStorage.getItem(KEY) ?? '';
  } catch {
    // sessionStorage non disponibile (navigazione privata rigida): resta solo la memoria.
  }
}

export function parseSimulation(value: string): SimulationState {
  if (!value) return OFF;
  try {
    const data = JSON.parse(value) as Partial<SimulationState>;
    const scenario = DEMO_SCENARIOS.find((s) => s === data.scenario) ?? OFF.scenario;
    const since = typeof data.since === 'number' && Number.isFinite(data.since) ? data.since : 0;
    return { on: data.on === true && since > 0, scenario, since };
  } catch {
    return OFF;
  }
}

function write(state: SimulationState) {
  raw = JSON.stringify(state);
  try {
    window.sessionStorage.setItem(KEY, raw);
  } catch {
    // vedi load()
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  load();
  return raw;
}

export function useSimulation() {
  const value = useSyncExternalStore(subscribe, getSnapshot, () => '');
  const state = useMemo(() => parseSimulation(value), [value]);
  const setOn = useCallback((on: boolean) => {
    const current = parseSimulation(raw);
    write({ ...current, on, since: on ? Date.now() : current.since });
  }, []);
  const setScenario = useCallback((scenario: DemoScenario) => {
    const current = parseSimulation(raw);
    write({ ...current, scenario, since: Date.now() });
  }, []);
  return { ...state, setOn, setScenario };
}
