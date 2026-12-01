import { useState, type ComponentType } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Headphones, Phone, TrendingUp, Wind } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { forgetPatientHomeRow } from '@/lib/patientHomeRow';
import { getSessionUser } from '@/lib/currentUser';
import { useToast } from '@/hooks/use-toast';
import { useMoodLog } from '@/hooks/useMoodLog';
import { cn } from '@/lib/utils';
import { MOOD_OPTIONS, getMoodOptionByValue, type MoodOption } from '@/components/moodOptions';

/*
 * Humor do dia na tela inicial. As cinco opções ficam à vista (antes ficavam
 * dentro de um bloco fechado, e registrar pedia um toque a mais). Depois da
 * escolha, uma sugestão curta para aquele momento: num dia pesado, respirar
 * ou escrever, com o SOS e o CVV lembrados; num dia neutro, uma pausa; num
 * dia bom, guardar o que fez bem. Dá para trocar a escolha no mesmo dia.
 */

interface Suggestion {
  text: string;
  actions: { to: string; label: string; Icon: ComponentType<{ className?: string }> }[];
  crisisHint?: boolean;
}

const suggestionFor = (value: number): Suggestion => {
  if (value <= 2) {
    return {
      text: 'Sinto muito que o dia esteja pesado. Um passo pequeno pode ajudar agora.',
      actions: [
        { to: '/breathing', label: 'Respirar 1 minuto', Icon: Wind },
        { to: '/journal', label: 'Escrever o que sente', Icon: BookOpen },
      ],
      crisisHint: true,
    };
  }
  if (value === 3) {
    return {
      text: 'Que tal uma pausa curta para você?',
      actions: [
        { to: '/sounds', label: 'Ouvir um som calmo', Icon: Headphones },
        { to: '/breathing', label: 'Respirar', Icon: Wind },
      ],
    };
  }
  return {
    text: 'Que bom! Vale guardar o que fez o dia ser bom.',
    actions: [
      { to: '/journal', label: 'Anotar no diário', Icon: BookOpen },
      { to: '/statistics', label: 'Ver meu progresso', Icon: TrendingUp },
    ],
  };
};

interface MoodCheckinProps {
  currentValue: number | null;
  onMoodSelected: (value: number) => void;
}

const MoodCheckin = ({ currentValue, onMoodSelected }: MoodCheckinProps) => {
  const { toast } = useToast();
  const { logMood, saving } = useMoodLog();
  const [pending, setPending] = useState<number | null>(null);
  const [isHiding, setIsHiding] = useState(false);
  const selected = getMoodOptionByValue(currentValue);
  const suggestion = selected ? suggestionFor(selected.value) : null;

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
    <section aria-labelledby="humor-titulo" className="rounded-3xl border border-border bg-card p-4 shadow-sm sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="humor-titulo" className="text-base font-semibold text-foreground sm:text-lg">
            {selected ? 'Seu humor de hoje' : 'Como você está agora?'}
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {selected ? 'Mudou? Toque em outra opção.' : 'Um toque registra o seu dia.'}
          </p>
        </div>
        <button
          type="button"
          onClick={handleHide}
          disabled={isHiding}
          className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
        >
          {isHiding ? 'Ocultando...' : 'Ocultar'}
        </button>
      </div>

      <div role="radiogroup" aria-label="Como você está agora?" className="mt-4 grid grid-cols-5 gap-1.5 sm:gap-3">
        {MOOD_OPTIONS.map((mood) => {
          const Icon = mood.Icon;
          const isSelected = currentValue === mood.value;
          const isPending = pending === mood.value;
          return (
            <button
              key={mood.value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => handleSelect(mood)}
              disabled={saving && !isPending}
              className={cn(
                'flex min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl border-2 px-1 py-3 transition-[background-color,border-color,transform] duration-200 sm:gap-2 sm:py-4',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card',
                'active:scale-95 disabled:cursor-not-allowed disabled:opacity-60',
                isSelected
                  ? `${mood.borderClass} ${mood.bgClass}`
                  : 'border-transparent bg-muted/50 hover:border-border hover:bg-muted',
                isPending && 'animate-pulse',
              )}
            >
              <Icon className={cn('h-6 w-6 sm:h-7 sm:w-7', isSelected ? mood.colorClass : 'text-muted-foreground')} />
              <span
                className={cn(
                  'flex min-h-[2em] w-full items-center justify-center text-center text-[0.7rem] font-medium leading-tight sm:min-h-0 sm:text-sm',
                  isSelected ? mood.colorClass : 'text-muted-foreground',
                )}
              >
                {mood.label}
              </span>
            </button>
          );
        })}
      </div>

      {suggestion && (
        <div key={currentValue} className="mt-4 animate-fade-in rounded-2xl bg-muted/50 p-4" aria-live="polite">
          <p className="text-sm text-foreground">{suggestion.text}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {suggestion.actions.map(({ to, label, Icon }) => (
              <Link
                key={to + label}
                to={to}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary"
              >
                <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
                {label}
              </Link>
            ))}
          </div>
          {suggestion.crisisHint && (
            <p className="mt-3 flex items-start gap-1.5 text-xs text-muted-foreground">
              <Phone className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Se precisar de alguém agora, toque no SOS. Em risco, ligue{' '}
                <a href="tel:188" className="font-semibold text-primary hover:underline">188</a> (CVV, 24 horas).
              </span>
            </p>
          )}
        </div>
      )}
    </section>
  );
};

export default MoodCheckin;
