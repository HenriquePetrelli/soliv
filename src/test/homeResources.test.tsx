import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import HomeResources from '@/components/home/HomeResources';

const Where = () => <output>{useLocation().pathname}</output>;
const view = () => render(<MemoryRouter><HomeResources /><Where /></MemoryRouter>);

describe('Seus recursos', () => {
  it('separa os recursos por momento', () => {
    view();
    const names = (group: string) =>
      within(screen.getByRole('list', { name: group })).getAllByRole('button').map((b) => b.textContent);
    expect(names('Para agora')).toEqual(['Respiração Guiada', 'Sons Terapêuticos', 'Plano de Segurança']);
    expect(names('Para o dia a dia')).toEqual(['Meu Diário', 'Melhorar hábitos', 'Grupos de Apoio']);
  });

  it.each([
    ['Respiração Guiada', '/breathing'],
    ['Sons Terapêuticos', '/sounds'],
    ['Plano de Segurança', '/safety-plan'],
    ['Meu Diário', '/journal'],
    ['Melhorar hábitos', '/habitos'],
    ['Grupos de Apoio', '/support-groups'],
  ])('%s abre %s', (name, path) => {
    view();
    fireEvent.click(screen.getByRole('button', { name }));
    expect(screen.getByRole('status')).toHaveTextContent(path);
  });
});
