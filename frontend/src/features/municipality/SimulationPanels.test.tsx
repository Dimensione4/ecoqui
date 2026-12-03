import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/test/render';
import { generateDemoReports } from './demo-data';
import { CategoryBars, ResponseTimeCard, RouteCard, SimulationControls, TrendChart } from './SimulationPanels';

const NOW = Date.parse('2026-12-03T10:00:00Z');
const reports = generateDemoReports('typicalWeek', NOW);

describe('SimulationControls', () => {
  it('spento: solo l\'interruttore; acceso: banner "dati simulati" e scelta dello scenario', async () => {
    const onToggle = vi.fn();
    const onScenario = vi.fn();
    const { rerender } = renderWithIntl(
      <SimulationControls on={false} scenario="typicalWeek" onToggle={onToggle} onScenario={onScenario} />,
    );
    expect(screen.queryByText('Dati simulati — non sono segnalazioni reali')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch', { name: 'Modalità simulazione' }));
    expect(onToggle).toHaveBeenCalledWith(true);

    rerender(
      <SimulationControls on scenario="typicalWeek" onToggle={onToggle} onScenario={onScenario} />,
    );
    expect(screen.getByText('Dati simulati — non sono segnalazioni reali')).toBeVisible();
    await userEvent.click(screen.getByRole('radio', { name: 'Discarica abusiva' }));
    expect(onScenario).toHaveBeenCalledWith('illegalDump');
  });
});

describe('pannelli simulati', () => {
  it('grafico, categorie, tempi di risposta e giro si disegnano con testi accessibili', () => {
    renderWithIntl(
      <>
        <TrendChart reports={reports} now={NOW} />
        <CategoryBars reports={reports} />
        <ResponseTimeCard reports={reports} />
        <RouteCard reports={reports} />
      </>,
    );
    expect(screen.getByRole('img', { name: /Grafico a barre: \d+ segnalazioni in 30 giorni/ })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: /per tipo di rifiuto/ })).toBeInTheDocument();
    expect(screen.getByText('Tempi di risposta')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Schema del giro/ })).toBeInTheDocument();
    expect(screen.getAllByText('Simulato').length).toBeGreaterThanOrEqual(4);
  });
});
