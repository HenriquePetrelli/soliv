import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { forgetPatientHomeRow } from '@/lib/patientHomeRow';
import { getSessionUser } from '@/lib/currentUser';
import { useToast } from '@/hooks/use-toast';
import { useMoodLog } from '@/hooks/useMoodLog';
import { cn } from '@/lib/utils';
import { MOOD_OPTIONS, getMoodOptionByValue, type MoodOption } from '@/components/moodOptions';

/*
 * Humor do dia na tela inicial. Antes ficava num bloco fechado (registrar
 * pedia dois toques) e, no celular, numa grade de 2 colunas que deixava
 * "Muito Mal" sozinho na última linha. Agora:
 * - sem registro hoje: as cinco opções numa linha, um toque registra;
 * - já registrado: uma linha compacta "Hoje: Bem" com "Alterar", que reabre
 *   as opções no próprio cartão.
 * Sem caixa de recomendação depois da escolha. "Ocultar" fica no canto do
 * título (some ao alterar, dando lugar a "Cancelar").
 */

interface MoodCheckInProps {
  currentValue: number | null;
  onMoodSelected: (value: number) => void;
}

const MoodCheckIn = ({ currentValue, onMoodSelected }: MoodCheckInProps) => {
  const { toast } = useToast();
  const { logMood, saving } = useMoodLog();
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState<number | null>(null);
  const [isHiding, setIsHiding] = useState(false);

  const selected = getMoodOptionByValue(currentValue);
  const showOptions = !selected || editing;

  const handleSelect = async (mood: MoodOption) => {
    if (saving) return;
    if (mood.value === currentValue) {
      setEditing(false);
      return;
    }
    setPending(mood.value);
    const ok = await logMood(mood.value);
    setPending(null);
    if (ok) {
      onMoodSelected(mood.value);
      setEditing(false);
    }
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

  if (!showOptions && selected) {
    const Icon = selected.Icon;
    return (
      <section aria-label="Humor de hoje" className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
        <span className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-xl', selected.bgClass)}>
          <Icon className={cn('h-6 w-6', selected.colorClass)} />
        </span>
        <p className="min-w-0 flex-1 text-sm text-muted-foreground sm:text-base">
          Hoje: <strong className={cn('font-semibold', selected.colorClass)}>{selected.label}</strong>
        </p>
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="min-h-11 shrink-0 rounded-lg px-3 text-sm font-medium text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Alterar
        </button>
      </section>
    );
  }

  return (
    <section aria-labelledby="humor-titulo" className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="humor-titulo" className="text-base font-semibold text-foreground">
          Como você está hoje?
        </h2>
        {editing ? (
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="min-h-9 shrink-0 rounded-md px-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Cancelar
          </button>
        ) : (
          <button
            type="button"
            onClick={handleHide}
            disabled={isHiding}
            className="min-h-9 shrink-0 rounded-md border border-border px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50 sm:text-sm"
          >
            {isHiding ? 'Ocultando...' : 'Ocultar'}
          </button>
        )}
      </div>

      <div role="group" aria-labelledby="humor-titulo" className="mt-3 grid grid-cols-5 gap-2 sm:gap-3">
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
                'flex min-h-[64px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl border px-1 py-3 transition-[background-color,border-color,transform] duration-200 sm:py-4',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card',
                'active:scale-95 disabled:cursor-not-allowed disabled:opacity-60',
                isSelected ? `${mood.borderClass} ${mood.bgClass}` : 'border-border/60 bg-background hover:border-foreground/20',
                pending === mood.value && 'animate-pulse',
              )}
            >
              <Icon className={cn('h-6 w-6 sm:h-7 sm:w-7', isSelected ? mood.colorClass : 'text-muted-foreground')} />
              <span
                className={cn(
                  'text-center text-[11px] font-medium leading-tight sm:text-sm',
                  isSelected ? mood.colorClass : 'text-muted-foreground',
                )}
              >
                {mood.label}
              </span>
            </button>
          );
        })}
      </div>

    </section>
  );
};

export default MoodCheckIn;
