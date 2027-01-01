import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { forgetPatientHomeRow } from '@/lib/patientHomeRow';
import { getSessionUser } from '@/lib/currentUser';
import { useToast } from '@/hooks/use-toast';
import { useMoodLog } from '@/hooks/useMoodLog';
import { cn } from '@/lib/utils';
import { HOME_STRIP_HEIGHT } from '@/components/home/homeStrip';
import { MOOD_OPTIONS, getMoodOptionByValue, type MoodOption } from '@/components/moodOptions';

/*
 * Humor do dia na tela inicial: título em cima e as cinco opções numa faixa
 * só, sempre à vista; um toque registra. Já registrado, o título vira "Hoje
 * você está: Bem" e a opção fica marcada; tocar em outra troca. Os dois
 * estados têm a mesma altura, para a tela não pular ao escolher.
 * Com 640px ou mais de cartão, ícone e nome lado a lado; mais estreito
 * (celular, ou com "Meus hábitos" aberto ao lado), o nome vai embaixo. Conta a
 * largura do cartão (variante card-wide), não a da janela.
 */

interface MoodCheckInProps {
  currentValue: number | null;
  onMoodSelected: (value: number) => void;
}

const MoodCheckIn = ({ currentValue, onMoodSelected }: MoodCheckInProps) => {
  const { toast } = useToast();
  const { logMood, saving } = useMoodLog();
  const [pending, setPending] = useState<number | null>(null);
  const [isHiding, setIsHiding] = useState(false);

  const selected = getMoodOptionByValue(currentValue);

  const handleSelect = async (mood: MoodOption) => {
    if (saving || mood.value === currentValue) return;
    setPending(mood.value);
    const ok = await logMood(mood.value);
    setPending(null);
    if (ok) onMoodSelected(mood.value);
  };

  const handleHide = async () => {
    window.dispatchEvent(new CustomEvent('moodToggleChanged', { detail: { enabled: false } }));
    setIsHiding(true);
    try {
      const { data: { user } } = await getSessionUser();
      if (!user) return;
      forgetPatientHomeRow();
      const { error } = await supabase.from('patients').update({ daily_mood_enabled: false }).eq('user_id', user.id);
      if (error) {
        window.dispatchEvent(new CustomEvent('moodToggleChanged', { detail: { enabled: true } }));
        toast({ title: 'Erro', description: 'Não foi possível ocultar o humor diário.', variant: 'destructive' });
        return;
      }
      toast({ title: 'Humor diário ocultado', description: 'Você pode reativar nas configurações do perfil.' });
    } finally {
      setIsHiding(false);
    }
  };

  return (
    <div className="min-w-0 [container-type:inline-size]">
      <section
        aria-labelledby="humor-titulo"
        className={cn('flex flex-col justify-center gap-2 rounded-2xl border border-border bg-card px-4 pb-4 pt-3 shadow-sm', HOME_STRIP_HEIGHT)}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="humor-titulo" aria-live="polite" className="min-w-0 text-base font-semibold text-foreground lg:text-lg">
            {selected ? (
              <>
                Hoje você está: <span className={selected.colorClass}>{selected.label}</span>
              </>
            ) : (
              'Como você está hoje?'
            )}
          </h2>
          {/* A área de toque passa do texto (after:-inset-2). */}
          <button
            type="button"
            onClick={handleHide}
            disabled={isHiding}
            className="relative shrink-0 rounded-md text-sm font-medium text-muted-foreground transition-colors after:absolute after:-inset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            {isHiding ? 'Ocultando...' : 'Ocultar'}
          </button>
        </div>

        <div
          role="group"
          aria-label="Humor de hoje"
          className="grid grid-cols-5 divide-x divide-border overflow-hidden rounded-xl border border-border card-wide:grid-cols-[1.25fr_1fr_1fr_1fr_1.25fr]"
        >
          {MOOD_OPTIONS.map((mood) => {
            const Icon = mood.Icon;
            const isSelected = currentValue === mood.value;
            return (
              <button
                key={mood.value}
                type="button"
                aria-pressed={isSelected}
                onClick={() => handleSelect(mood)}
                disabled={saving && pending !== mood.value}
                className={cn(
                  'flex min-h-[3.875rem] min-w-0 flex-col items-center justify-center gap-1 px-0.5 transition-colors duration-200',
                  'card-wide:min-h-11 card-wide:flex-row card-wide:gap-1.5',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                  'disabled:cursor-not-allowed disabled:opacity-60',
                  isSelected ? mood.bgClass : 'hover:bg-muted/60',
                  pending === mood.value && 'animate-pulse',
                )}
              >
                <Icon className={cn('h-5 w-5 shrink-0', mood.colorClass)} />
                {/* Estreito, "Muito Bem" vai em duas linhas (w-min). */}
                <span
                  className={cn(
                    'w-min text-center text-[0.6875rem] leading-tight card-wide:w-auto card-wide:whitespace-nowrap card-wide:text-sm',
                    isSelected ? `font-semibold ${mood.colorClass}` : 'font-medium text-foreground',
                  )}
                >
                  {mood.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default MoodCheckIn;
