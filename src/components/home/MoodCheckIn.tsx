import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { forgetPatientHomeRow } from '@/lib/patientHomeRow';
import { getSessionUser } from '@/lib/currentUser';
import { useToast } from '@/hooks/use-toast';
import { useMoodLog } from '@/hooks/useMoodLog';
import { cn } from '@/lib/utils';
import { HOME_STRIP_HEIGHT } from '@/components/home/homeStrip';
import { MOOD_OPTIONS, getMoodOptionByValue, type MoodOption } from '@/components/moodOptions';

/*
 * Humor do dia na tela inicial:
 * - sem registro hoje: título, "Ocultar" e as cinco opções numa faixa só; um
 *   toque registra. Os ícones ficam neutros: só o humor escolhido ganha cor;
 * - já registrado: encolhe para uma linha, "Hoje você está" e o humor numa
 *   etiqueta colorida, com "Alterar". Alterar reabre as opções e o botão volta a ser "Ocultar";
 *   escolher uma opção, ou 5 segundos sem escolher, encolhe de novo.
 * Com 640px ou mais de cartão, ícone e nome lado a lado; mais estreito
 * (celular, ou com "Meus hábitos" aberto ao lado), o nome vai embaixo. Conta a
 * largura do cartão (variante card-wide), não a da janela.
 */

/** Sem escolher nada depois de "Alterar", as opções fecham sozinhas. */
const AUTO_CLOSE_MS = 5_000;
/** "Ocultar" aparece no lugar de "Alterar": ignora o segundo de um toque duplo. */
const DOUBLE_TAP_MS = 500;

interface MoodCheckInProps {
  currentValue: number | null;
  onMoodSelected: (value: number) => void;
}

const MoodCheckIn = ({ currentValue, onMoodSelected }: MoodCheckInProps) => {
  const { toast } = useToast();
  const { logMood, saving } = useMoodLog();
  const [pending, setPending] = useState<number | null>(null);
  const [isHiding, setIsHiding] = useState(false);
  const [editing, setEditing] = useState(false);
  // Quem navega pelo teclado recomeça a contagem a cada tecla.
  const [keyPresses, setKeyPresses] = useState(0);
  const openedAt = useRef(0);
  const actionRef = useRef<HTMLButtonElement>(null);
  const optionsRef = useRef<HTMLDivElement>(null);

  const selected = getMoodOptionByValue(currentValue);
  const showOptions = !selected || editing;
  const SelectedIcon = selected?.Icon;

  const closeOptions = () => {
    // As opções somem: o foco não pode ficar preso nelas.
    if (optionsRef.current?.contains(document.activeElement)) actionRef.current?.focus({ preventScroll: true });
    setEditing(false);
  };

  useEffect(() => {
    if (!editing || pending !== null) return;
    const timer = window.setTimeout(closeOptions, AUTO_CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [editing, pending, keyPresses]);

  const handleSelect = async (mood: MoodOption) => {
    if (saving) return;
    if (mood.value === currentValue) {
      closeOptions();
      return;
    }
    setPending(mood.value);
    const ok = await logMood(mood.value);
    setPending(null);
    if (!ok) return;
    onMoodSelected(mood.value);
    closeOptions();
  };

  const handleAction = () => {
    if (!showOptions) {
      openedAt.current = Date.now();
      setEditing(true);
      return;
    }
    if (editing && Date.now() - openedAt.current < DOUBLE_TAP_MS) return;
    void handleHide();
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
        onKeyDown={() => editing && setKeyPresses((n) => n + 1)}
        className={cn('flex flex-col justify-center rounded-2xl border border-border bg-card px-4 py-2.5 shadow-sm', HOME_STRIP_HEIGHT)}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="humor-titulo" aria-live="polite" className="flex min-h-8 min-w-0 items-center gap-2.5 text-sm font-semibold text-foreground sm:text-base">
            {selected && SelectedIcon ? (
              <>
                Hoje você está{' '}
                <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full py-1.5 pl-2 pr-3 text-sm', selected.tagClass, selected.colorClass)}>
                  <SelectedIcon className="h-[1.125rem] w-[1.125rem] shrink-0" />
                  {selected.label}
                </span>
              </>
            ) : (
              'Como você está hoje?'
            )}
          </h2>
          {/* A área de toque passa do texto (after:-inset-3). */}
          <button
            ref={actionRef}
            type="button"
            onClick={handleAction}
            disabled={isHiding}
            className={cn(
              'relative shrink-0 rounded-md text-sm font-medium transition-colors after:absolute after:-inset-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50',
              showOptions ? 'text-muted-foreground hover:text-foreground' : 'text-primary hover:text-primary-hover',
            )}
          >
            {isHiding ? 'Ocultando...' : showOptions ? 'Ocultar' : 'Alterar'}
          </button>
        </div>

        {/* Abre e fecha pela altura (grid-rows 0fr → 1fr), sem pular. */}
        <div
          ref={optionsRef}
          aria-hidden={!showOptions}
          className={cn(
            'grid transition-[grid-template-rows,opacity,visibility] duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none',
            showOptions ? 'visible grid-rows-[1fr] opacity-100' : 'invisible grid-rows-[0fr] opacity-0',
          )}
        >
          <div className="overflow-hidden">
            <div className="pb-1 pt-2">
              <div
                role="group"
                aria-label="Humor de hoje"
                className="grid grid-cols-5 divide-x divide-border overflow-hidden rounded-xl border border-border card-wide:grid-cols-[1.25fr_1fr_1fr_1fr_1.25fr]"
              >
                {MOOD_OPTIONS.map((mood) => {
                  const Icon = mood.Icon;
                  const isSelected = currentValue === mood.value;
                  // Ao trocar, a cor já passa para o humor tocado enquanto salva.
                  const isColored = pending === null ? isSelected : pending === mood.value;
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
                        isColored ? mood.bgClass : 'hover:bg-muted/60',
                        pending === mood.value && 'animate-pulse',
                      )}
                    >
                      <Icon className={cn('h-5 w-5 shrink-0 transition-colors', isColored ? mood.colorClass : 'text-[hsl(var(--icon-neutral))]')} />
                      {/* Estreito, "Muito Bem" vai em duas linhas (w-min). */}
                      <span
                        className={cn(
                          'w-min text-center text-[0.6875rem] leading-tight card-wide:w-auto card-wide:whitespace-nowrap card-wide:text-sm',
                          isColored ? `font-semibold ${mood.colorClass}` : 'font-medium text-foreground',
                        )}
                      >
                        {mood.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default MoodCheckIn;
