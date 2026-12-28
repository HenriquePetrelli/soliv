import { describe, it, expect } from 'vitest';
import { Heart, Smile } from 'lucide-react';
import { MOOD_OPTIONS } from '@/components/moodOptions';
import { JOURNAL_MOODS } from '@/components/journal/journalMoods';

describe('ícones do humor', () => {
  it.each([['Home e progresso', MOOD_OPTIONS], ['Diário', JOURNAL_MOODS]])('%s: coração = Muito Bem, cara feliz = Bem', (_onde, moods) => {
    expect(moods.find((m) => m.label === 'Muito Bem')).toMatchObject({ value: 5, Icon: Heart });
    expect(moods.find((m) => m.label === 'Bem')).toMatchObject({ value: 4, Icon: Smile });
  });
});
