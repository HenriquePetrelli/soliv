import { describe, it, expect, vi, beforeEach } from 'vitest';

const calls: string[] = [];
const uploadMock = vi.fn();
const signUpMock = vi.fn();
const rpcMock = vi.fn();
const invokeMock = vi.fn();
const signOutMock = vi.fn();
const getUserMock = vi.fn();
const updateUserMock = vi.fn();

vi.mock('@/integrations/supabase/client', () => {
  const table = () => ({ delete: () => ({ eq: () => Promise.resolve({ error: null }) }) });
  return {
    supabase: {
      auth: {
        signUp: (...a: unknown[]) => { calls.push('signUp'); return signUpMock(...a); },
        signOut: (...a: unknown[]) => { calls.push('signOut'); return signOutMock(...a); },
        getUser: () => getUserMock(),
        updateUser: (...a: unknown[]) => { calls.push('updateUser'); return updateUserMock(...a); },
      },
      storage: {
        from: () => ({
          upload: (path: string, ...rest: unknown[]) => { calls.push(`upload:${path.split('/')[0]}`); return uploadMock(path, ...rest); },
          getPublicUrl: (path: string) => ({ data: { publicUrl: `https://x/storage/v1/object/public/documents/${path}` } }),
          list: () => Promise.resolve({ data: [] }),
          remove: () => Promise.resolve({ error: null }),
        }),
      },
      from: table,
      rpc: (...a: unknown[]) => { calls.push('rpc'); return rpcMock(...a); },
      functions: { invoke: (name: string, ...a: unknown[]) => { calls.push(`fn:${name}`); return invokeMock(name, ...a); } },
    },
  };
});

import { PsychologistService } from '@/services/psychologist.service';

const form = {
  email: 'psi@exemplo.com', password: 'calma2024', fullName: 'Psi Teste', cpf: '12345678909', crp: '06/12345',
  specialty: 'Ansiedade', areaAtendimento: ['Online'], bio: 'x'.repeat(60), state: 'ES', city: 'Apiacá', phone: '27999990000',
};
const file = new File(['conteudo'], 'Time de Folha.png', { type: 'image/png' });
const identity = new File(['rg'], 'cnh.pdf', { type: 'application/pdf' });
const docs = { crp: file, identity };
const USER = '11111111-1111-4111-8111-111111111111';

describe('cadastro do psicólogo: envio do documento', () => {
  beforeEach(() => {
    calls.length = 0;
    [uploadMock, signUpMock, rpcMock, invokeMock, signOutMock, getUserMock, updateUserMock].forEach((m) => m.mockReset());
    updateUserMock.mockResolvedValue({ error: null });
    signUpMock.mockResolvedValue({ data: { user: { id: USER }, session: { access_token: 't' } }, error: null });
    rpcMock.mockResolvedValue({ data: { success: true }, error: null });
    invokeMock.mockResolvedValue({ error: null });
    signOutMock.mockResolvedValue({ error: null });
  });

  it('manda o comprovante da verificação contra robôs', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'chave-publica');
    window.turnstile = { remove: vi.fn(), render: (_el: HTMLElement, o: { callback: (t: string) => void }) => { setTimeout(() => o.callback('comprovante'), 0); return 'w'; } } as never;
    uploadMock.mockResolvedValue({ error: null });
    await PsychologistService.signUpPsychologist(form, docs);
    expect(signUpMock.mock.calls[0][0].options.captchaToken).toBe('comprovante');
    vi.unstubAllEnvs();
    delete window.turnstile;
  });

  it('cria a conta antes e envia o documento para a pasta da própria pessoa', async () => {
    uploadMock.mockResolvedValue({ error: null });
    const result = await PsychologistService.signUpPsychologist(form, docs);
    expect(result.success).toBe(true);
    expect(calls).toEqual(['signUp', `upload:${USER}`, `upload:${USER}`, 'rpc', 'updateUser', 'signOut']);
    // CPF e endereço saem dos dados do login depois do cadastro.
    expect(updateUserMock.mock.calls[0][0].data).toMatchObject({ cpf: null, address: null });
    const args = rpcMock.mock.calls[0][1];
    expect(args.p_document_url).toContain(`/documents/${USER}/`);
    expect(args.p_document_url).toMatch(/\.png$/);
    expect(args.p_identity_document_url).toContain(`/documents/${USER}/`);
    expect(args.p_identity_document_url).toMatch(/\.pdf$/);
  });

  it.each([
    ['CRP', { identity }, 'crp', /CRP/],
    ['identidade ou CNH', { crp: file }, 'identity', /identidade \(RG\) ou a CNH/],
  ] as const)('sem o anexo de %s não cria a conta nem conclui o cadastro', async (_label, incomplete, kind, message) => {
    for (const result of [
      await PsychologistService.signUpPsychologist(form, incomplete),
      await PsychologistService.completePendingRegistration(incomplete),
    ]) {
      expect(result).toMatchObject({ success: false, documentError: kind });
      expect(result.error).toMatch(message);
    }
    expect(calls).toEqual([]);
  });

  it('se só a identidade falhar no envio, marca o campo dela e não cria o perfil', async () => {
    uploadMock.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { message: 'falhou' } });
    const result = await PsychologistService.signUpPsychologist(form, docs);
    expect(result).toMatchObject({ success: false, documentError: 'identity' });
    expect(calls).not.toContain('rpc');
  });

  it('se o envio falhar, marca o documento, desfaz a conta e não cria o perfil', async () => {
    uploadMock.mockResolvedValue({ error: { message: 'new row violates row-level security policy' } });
    const result = await PsychologistService.signUpPsychologist(form, docs);
    expect(result).toMatchObject({ success: false, documentError: 'crp' });
    expect(result.error).toMatch(/PDF, JPG ou PNG/);
    expect(calls).not.toContain('rpc');
    expect(calls).toContain('fn:cleanup-user');
    expect(calls.at(-1)).toBe('signOut');
  });

  it('confirmação de e-mail ligada: a conta fica criada e o cadastro termina no primeiro acesso', async () => {
    signUpMock.mockResolvedValue({ data: { user: { id: USER }, session: null }, error: null });
    const result = await PsychologistService.signUpPsychologist(form, docs);
    expect(result).toMatchObject({ success: true, needsEmailConfirmation: true });
    expect(calls.some((c) => c.startsWith('upload'))).toBe(false);
    // Antes a conta era apagada e ninguém conseguia se cadastrar.
    expect(calls).not.toContain('fn:cleanup-user');
    // Os dados do formulário vão junto para concluir depois.
    expect(signUpMock.mock.calls[0][0].options.data).toMatchObject({ bio: form.bio, city: 'Apiacá', phone: '27999990000', area_atendimento: ['Online'] });
  });

  it('no primeiro acesso, envia o documento com os dados guardados no cadastro', async () => {
    uploadMock.mockResolvedValue({ error: null });
    getUserMock.mockResolvedValue({
      data: {
        user: {
          id: USER,
          email: 'psi@exemplo.com',
          user_metadata: { full_name: 'Psi Teste', cpf: '12345678909', crp: '06/12345', specialty: 'Ansiedade', bio: form.bio, state: 'ES', city: 'Apiacá', phone: '27999990000', area_atendimento: ['Online'] },
        },
      },
    });
    const result = await PsychologistService.completePendingRegistration(docs);
    expect(result.success).toBe(true);
    expect(calls).toEqual([`upload:${USER}`, `upload:${USER}`, 'rpc', 'updateUser', 'signOut']);
    expect(rpcMock.mock.calls[0][1]).toMatchObject({ p_user_id: USER, p_crp_number: '06/12345', p_cpf: '12345678909', p_city: 'Apiacá', p_phone: '27999990000' });
  });

  it('no primeiro acesso, falha no envio não apaga a conta', async () => {
    uploadMock.mockResolvedValue({ error: { message: 'falhou' } });
    getUserMock.mockResolvedValue({
      data: { user: { id: USER, email: 'psi@exemplo.com', user_metadata: { full_name: 'Psi', cpf: '1', crp: '2' } } },
    });
    const result = await PsychologistService.completePendingRegistration(docs);
    expect(result).toMatchObject({ success: false, documentError: 'crp' });
    expect(calls).not.toContain('fn:cleanup-user');
  });
});

describe('cadastro do psicólogo: telefone', () => {
  beforeEach(() => {
    [uploadMock, signUpMock, rpcMock, invokeMock, signOutMock, getUserMock, updateUserMock].forEach((m) => m.mockReset());
    uploadMock.mockResolvedValue({ error: null });
    signUpMock.mockResolvedValue({ data: { user: { id: USER }, session: null }, error: null });
    rpcMock.mockResolvedValue({ data: { success: true }, error: null });
  });

  it.each([['incompleto', '1199'], ['celular sem o 9', '11887654321'], ['DDD com zero', '0133334444'], ['vazio', '']])(
    'telefone %s não cria a conta',
    async (_label, phone) => {
      const result = await PsychologistService.signUpPsychologist({ ...form, phone }, docs);
      expect(result).toEqual({ success: false, error: 'Digite um telefone válido com DDD' });
      expect(signUpMock).not.toHaveBeenCalled();
    },
  );

  it('telefone fixo também vale', async () => {
    await PsychologistService.signUpPsychologist({ ...form, phone: '2733334444' }, docs);
    expect(signUpMock).toHaveBeenCalledTimes(1);
    expect(signUpMock.mock.calls[0][0].options.data).toMatchObject({ phone: '2733334444' });
  });
});
