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
 * Humor do dia na tela inicial. Antes ficava num bloco fechado (registrar
 * pedia dois toques) e, no celular, numa grade de 2 colunas que deixava
 * "Muito Mal" sozinho na última linha. Agora:
 * - sem registro hoje: as cinco opções numa linha, um toque registra;
 * - já registrado: uma linha compacta "Hoje: Bem" com "Alterar", que reabre
 *   as opções no próprio cartão.
 * Os dois estados têm a mesma altura (HOME_STRIP_HEIGHT), para a tela não pular
 * ao escolher: na tela larga, título, opções e "Ocultar" numa linha só; no
 * celular, título e "Ocultar" em cima e as opções, menores, embaixo.
 * Sem caixa de recomendação depois da escolha. "Ocultar" some ao alterar,
 * dando lugar a "Cancelar".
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
      <section aria-label="Humor de hoje" className={cn('flex items-center gap-3 rounded-2xl border border-border bg-card px-4 shadow-sm', HOME_STRIP_HEIGHT)}>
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
    <section
      aria-labelledby="humor-titulo"
      className={cn(
        'flex flex-wrap content-center items-center gap-x-3 gap-y-1 rounded-2xl border border-border bg-card px-3 shadow-sm md:flex-nowrap md:px-4',
        HOME_STRIP_HEIGHT,
      )}
    >
      <h2 id="humor-titulo" className="min-w-0 flex-1 text-sm font-semibold leading-5 text-foreground md:flex-none lg:text-base">
        Como você está hoje?
      </h2>

      <div role="group" aria-labelledby="humor-titulo" className="order-last grid basis-full grid-cols-5 gap-1 min-[360px]:gap-1.5 md:order-none md:flex md:min-w-0 md:flex-1 md:basis-auto">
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
                'flex h-10 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border transition-[background-color,border-color,transform] duration-200',
                'md:h-11 md:flex-auto md:flex-row md:gap-1.5 md:rounded-xl md:px-1.5',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card',
                'active:scale-95 disabled:cursor-not-allowed disabled:opacity-60',
                isSelected ? `${mood.borderClass} ${mood.bgClass}` : 'border-border/60 bg-background hover:border-foreground/20',
                pending === mood.value && 'animate-pulse',
              )}
            >
              <Icon className={cn('h-[1.125rem] w-[1.125rem] shrink-0 lg:h-5 lg:w-5', isSelected ? mood.colorClass : 'text-muted-foreground')} />
              <span
                className={cn(
                  'whitespace-nowrap text-[0.5625rem] font-medium leading-none min-[360px]:text-[0.625rem] sm:text-xs xl:text-sm',
                  isSelected ? mood.colorClass : 'text-muted-foreground',
                )}
              >
                {mood.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* No celular a área de toque passa do texto (after:-inset-2). */}
      <button
        type="button"
        onClick={editing ? () => setEditing(false) : handleHide}
        disabled={isHiding}
        className="relative shrink-0 rounded-md text-xs font-medium leading-5 text-muted-foreground transition-colors after:absolute after:-inset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 md:h-9 md:border md:border-border md:px-2.5 md:after:hidden md:hover:bg-muted lg:text-sm"
      >
        {editing ? 'Cancelar' : isHiding ? 'Ocultando...' : 'Ocultar'}
      </button>
    </section>
  );
};

export default MoodCheckIn;
