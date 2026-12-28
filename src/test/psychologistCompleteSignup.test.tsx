import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { getSession: () => Promise.resolve({ data: { session: {} } }) } },
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import PsychologistCompleteSignup from '@/pages/PsychologistCompleteSignup';
import { PsychologistService } from '@/services/psychologist.service';

const crp = new File(['a'], 'crp.pdf', { type: 'application/pdf' });
const cnh = new File(['b'], 'cnh.png', { type: 'image/png' });
const choose = (label: RegExp, file: File) => fireEvent.change(screen.getByLabelText(label), { target: { files: [file] } });
const send = () => fireEvent.click(screen.getByRole('button', { name: 'Enviar e concluir cadastro' }));

describe('concluir cadastro do psicólogo: dois anexos', () => {
  const submit = vi.spyOn(PsychologistService, 'completePendingRegistration');
  beforeEach(() => {
    submit.mockReset().mockResolvedValue({ success: true });
    render(<MemoryRouter><PsychologistCompleteSignup /></MemoryRouter>);
  });

  it('só envia com o CRP e a identidade ou CNH', async () => {
    send();
    expect(screen.getAllByRole('alert')).toHaveLength(2);

    choose(/Documento do CRP/, crp);
    send();
    expect(screen.getByRole('alert')).toHaveTextContent('Anexe a identidade (RG) ou a CNH.');
    expect(submit).not.toHaveBeenCalled();

    choose(/Identidade \(RG\) ou CNH/, cnh);
    send();
    await waitFor(() => expect(submit).toHaveBeenCalledWith({ crp, identity: cnh }));
    expect(await screen.findByText('Cadastro enviado')).toBeInTheDocument();
  });

  it('arquivo de tipo errado fica vermelho e não vale como anexo', () => {
    choose(/Documento do CRP/, crp);
    choose(/Identidade \(RG\) ou CNH/, new File(['x'], 'rg.docx', { type: 'application/msword' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Envie um arquivo PDF, JPG ou PNG.');
    send();
    expect(submit).not.toHaveBeenCalled();
  });
});
