import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { BottomSheet } from './bottom-sheet';
import { Button, buttonStyles } from './button';
import { Card } from './card';
import { Chip } from './chip';
import { Fab } from './fab';
import { Icon } from './icon';
import { IconButton } from './icon-button';
import { Stepper } from './stepper';
import { TextArea, TextField } from './text-field';
import { Toggle } from './toggle';

describe('Button', () => {
  it('è un bottone con il nome visibile e chiama onClick', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Invia</Button>);
    await userEvent.click(screen.getByRole('button', { name: 'Invia' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('non è un submit per errore: type="button" di default', () => {
    render(<Button>Ok</Button>);
    expect(screen.getByRole('button')).toHaveAttribute('type', 'button');
  });

  it('in caricamento è disabilitato e segnala aria-busy', () => {
    render(<Button loading>Invio</Button>);
    const button = screen.getByRole('button', { name: 'Invio' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
  });

  it('rispetta disabled', async () => {
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        No
      </Button>,
    );
    await userEvent.click(screen.getByRole('button'));
    expect(onClick).not.toHaveBeenCalled();
  });

  it("buttonStyles garantisce l'area di tocco minima e la pillola", () => {
    const classes = buttonStyles({ variant: 'primary' });
    expect(classes).toContain('touch-target');
    expect(classes).toContain('rounded-full');
  });
});

describe('IconButton e Fab', () => {
  it('IconButton usa label come nome accessibile', () => {
    render(<IconButton icon="close" label="Chiudi" />);
    expect(screen.getByRole('button', { name: 'Chiudi' })).toBeInTheDocument();
  });

  it('Fab ha un nome accessibile e la dimensione da 56px (size-14)', () => {
    render(<Fab label="Segnala" />);
    const fab = screen.getByRole('button', { name: 'Segnala' });
    expect(fab.className).toContain('size-14');
  });
});

describe('Icon', () => {
  it('è decorativa (aria-hidden) senza titolo', () => {
    const { container } = render(<Icon name="map" />);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it("è un'immagine con nome se ha un titolo", () => {
    render(<Icon name="warning" title="Attenzione" />);
    expect(screen.getByRole('img', { name: 'Attenzione' })).toBeInTheDocument();
  });
});

describe('Chip', () => {
  function Group() {
    const [value, setValue] = useState('a');
    return (
      <fieldset>
        <legend>Categoria</legend>
        {['a', 'b'].map((v) => (
          <Chip
            key={v}
            name="cat"
            value={v}
            label={`Voce ${v}`}
            checked={value === v}
            onChange={() => setValue(v)}
          />
        ))}
      </fieldset>
    );
  }

  it('è un gruppo radio accessibile con stato checked', async () => {
    render(<Group />);
    expect(screen.getByRole('group', { name: 'Categoria' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Voce a' })).toBeChecked();
    await userEvent.click(screen.getByText('Voce b'));
    expect(screen.getByRole('radio', { name: 'Voce b' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Voce a' })).not.toBeChecked();
  });
});

describe('Toggle', () => {
  it('è uno switch con etichetta e descrizione', async () => {
    const onChange = vi.fn();
    render(
      <Toggle
        label="Anonimo"
        hint="Il nome non sarà visibile"
        checked={false}
        onChange={onChange}
      />,
    );
    const toggle = screen.getByRole('switch', { name: 'Anonimo' });
    expect(toggle).toHaveAccessibleDescription('Il nome non sarà visibile');
    await userEvent.click(toggle);
    expect(onChange).toHaveBeenCalled();
  });
});

describe('TextField e TextArea', () => {
  it('collega etichetta, suggerimento ed errore al campo', () => {
    render(
      <TextField label="Email" hint="La useremo solo per l'accesso" error="Email non valida" />,
    );
    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription("La useremo solo per l'accesso Email non valida");
    expect(screen.getByRole('alert')).toHaveTextContent('Email non valida');
  });

  it('senza errore non marca il campo come non valido', () => {
    render(<TextArea label="Descrizione" />);
    expect(screen.getByLabelText('Descrizione')).not.toHaveAttribute('aria-invalid');
  });
});

describe('Stepper', () => {
  const steps = [
    { id: 'photo', label: 'Foto' },
    { id: 'details', label: 'Dettagli' },
    { id: 'confirm', label: 'Conferma' },
  ];

  it('marca il passo corrente con aria-current="step" e mostra il testo di avanzamento', () => {
    render(<Stepper steps={steps} current={2} label="Avanzamento" progressText="Passo 2 di 3" />);
    expect(screen.getByText('Passo 2 di 3')).toBeVisible();
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]).not.toHaveAttribute('aria-current');
    expect(items[1]).toHaveAttribute('aria-current', 'step');
    expect(screen.getByRole('list', { name: 'Avanzamento' })).toBeInTheDocument();
  });

  it('riempie i segmenti già fatti e quello corrente, e lascia vuoti gli altri', () => {
    const { container } = render(
      <Stepper steps={steps} current={2} label="Avanzamento" progressText="Passo 2 di 3" />,
    );
    const states = [...container.querySelectorAll('[data-state]')].map((el) => el.getAttribute('data-state'));
    expect(states).toEqual(['done', 'current', 'todo']);
    // il riflesso scorre solo sul segmento corrente e si spegne con prefers-reduced-motion
    expect(container.querySelectorAll('.stepper-shimmer')).toHaveLength(1);
    expect(container.querySelector('.stepper-shimmer')?.className).toContain('motion-reduce:hidden');
  });
});

describe('forme squadrate', () => {
  it('Button: la forma "square" usa il raggio piccolo al posto della pillola', () => {
    expect(buttonStyles({ shape: 'square' })).toContain('rounded-sm');
    expect(buttonStyles({ shape: 'square' })).not.toContain('rounded-full');
    expect(buttonStyles()).toContain('rounded-full');
  });

  it('Card: la forma "square" usa rounded-sm', () => {
    render(
      <Card shape="square" data-testid="card">
        x
      </Card>,
    );
    expect(screen.getByTestId('card').className).toContain('rounded-sm');
    expect(screen.getByTestId('card').className).not.toContain('rounded-lg');
  });
});

describe('Card', () => {
  it('applica il livello di vetro richiesto', () => {
    render(
      <Card level={2} data-testid="card">
        x
      </Card>,
    );
    expect(screen.getByTestId('card').className).toContain('glass-2');
  });
});

describe('BottomSheet', () => {
  function Sheet() {
    const [open, setOpen] = useState(false);
    return (
      <BottomSheet
        title="Vicino a te"
        summary="2 segnalazioni"
        expanded={open}
        onExpandedChange={setOpen}
      >
        <p>Contenuto</p>
      </BottomSheet>
    );
  }

  it('si apre e si chiude con il bottone e aggiorna aria-expanded', async () => {
    render(<Sheet />);
    const toggle = screen.getByRole('button', { name: /Vicino a te/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Contenuto')).not.toBeVisible();
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Contenuto')).toBeVisible();
  });
});
