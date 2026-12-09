import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, act } from '@testing-library/react';

const check = vi.fn();
const unlock = vi.fn();
let loading = true;

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' }, userType: 'patient' }) }));
vi.mock('@/hooks/useAchievements', () => ({
  useAchievements: () => ({ loading, checkAchievements: check, unlockAchievement: unlock }),
}));

import AchievementWatcher from '@/components/achievements/AchievementWatcher';
import { requestAchievementCheck, requestAchievementUnlock } from '@/lib/achievementEvents';

describe('AchievementWatcher', () => {
  beforeEach(() => {
    check.mockReset();
    unlock.mockReset();
    loading = true;
    vi.useFakeTimers();
  });

  it('confere logo depois de uma gravação, juntando pedidos seguidos', () => {
    loading = false;
    render(<AchievementWatcher />);
    act(() => {
      requestAchievementCheck();
      requestAchievementCheck();
      vi.advanceTimersByTime(800);
    });
    expect(check).toHaveBeenCalledTimes(1);
  });

  it('guarda pedidos feitos antes de as conquistas carregarem', () => {
    const { rerender } = render(<AchievementWatcher />);
    act(() => {
      requestAchievementUnlock('Seus Padrões');
      requestAchievementCheck();
      vi.advanceTimersByTime(800);
    });
    expect(unlock).not.toHaveBeenCalled();
    expect(check).not.toHaveBeenCalled();
    loading = false;
    rerender(<AchievementWatcher />);
    expect(unlock).toHaveBeenCalledWith('Seus Padrões');
    expect(check).toHaveBeenCalledTimes(1);
  });
});
