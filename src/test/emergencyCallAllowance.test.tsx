import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const checkSubscription = vi.fn();
vi.mock('@/contexts/SubscriptionContext', () => ({ useSubscription: () => ({ checkSubscription }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/hooks/useEmergencySession', () => ({
  useEmergencySession: () => ({ requestId: null, endSession: vi.fn() }),
}));
vi.mock('@/components/calls/VideoCallRoom', () => ({ default: () => null }));
vi.mock('@/components/calls/SosTextChatRoom', () => ({ default: () => null }));

import EmergencyCall from '@/pages/EmergencyCall';

describe('cota do SOS depois do atendimento', () => {
  it('confere a cota ao sair da sala, e não ao entrar', () => {
    const page = <MemoryRouter initialEntries={['/emergency-call']}><EmergencyCall /></MemoryRouter>;
    const { rerender, unmount } = render(page);
    rerender(page);
    expect(checkSubscription).not.toHaveBeenCalled();
    unmount();
    expect(checkSubscription).toHaveBeenCalledTimes(1);
  });
});
