import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/*
 * Respiração para experimentar na própria página, sem conta: a "Respiração
 * Profunda" do app (4s inspirando, 6s soltando), em 3 ciclos de 10 segundos.
 * O círculo cresce e diminui no tempo de cada fase (transição em CSS). Com
 * "menos movimento" no sistema o círculo não anima, mas o texto e a contagem
 * guiam do mesmo jeito.
 */

const PHASES = [
  { key: 'inhale', label: 'Inspire', hint: 'pelo nariz, devagar', seconds: 4 },
  { key: 'exhale', label: 'Solte', hint: 'pela boca, sem pressa', seconds: 6 },
] as const;
const CYCLES = 3;

type Status = 'idle' | 'running' | 'paused' | 'done';

const BreathingTry = () => {
  const [status, setStatus] = useState<Status>('idle');
  const [cycle, setCycle] = useState(0);
  const [phase, setPhase] = useState(0);
  const [left, setLeft] = useState<number>(PHASES[0].seconds);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (status !== 'running') return;
    timer.current = window.setTimeout(() => {
      if (left > 1) {
        setLeft(left - 1);
        return;
      }
      // Fim da fase: próxima fase, próximo ciclo ou fim.
      if (phase < PHASES.length - 1) {
        setPhase(phase + 1);
        setLeft(PHASES[phase + 1].seconds);
      } else if (cycle < CYCLES - 1) {
        setCycle(cycle + 1);
        setPhase(0);
        setLeft(PHASES[0].seconds);
      } else {
        setStatus('done');
      }
    }, 1000);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [status, left, phase, cycle]);

  const start = () => {
    setCycle(0);
    setPhase(0);
    setLeft(PHASES[0].seconds);
    setStatus('running');
  };

  const current = PHASES[phase];
  const active = status === 'running' || status === 'paused';
  // Inspirando o círculo cresce; soltando, volta. Parado, fica no meio.
  const expanded = active && current.key === 'inhale';
  const scale = !active ? 0.8 : expanded ? 1 : 0.68;
  const duration = status === 'running' ? `${current.seconds}s` : '0.6s';

  return (
    <div className="flex flex-col items-center">
      <div className="relative grid aspect-square w-full max-w-[19rem] place-items-center sm:max-w-[22rem]">
        <span aria-hidden="true" className="absolute inset-0 rounded-full border border-breathing-primary/20" />
        <span aria-hidden="true" className="absolute inset-[8%] rounded-full border border-breathing-primary/15" />
        <span
          aria-hidden="true"
          className="absolute inset-[12%] rounded-full bg-breathing-primary/10 blur-2xl"
        />
        <span
          aria-hidden="true"
          className={cn(
            'absolute inset-[12%] rounded-full bg-gradient-breathing shadow-breathing ease-in-out',
            'transition-transform',
          )}
          style={{
            transform: `scale(${scale})`,
            transitionDuration: duration,
          }}
        />
        <div className="relative text-center text-white [text-shadow:0_1px_8px_hsl(200_80%_20%/0.35)]">
          {status === 'idle' && (
            <>
              <span className="block text-xl font-semibold">30 segundos</span>
              <span className="block text-sm font-medium">só para você</span>
            </>
          )}
          {active && (
            <>
              <span className="block text-2xl font-semibold">{current.label}</span>
              <span className="block text-5xl font-bold tabular-nums leading-tight">{left}</span>
            </>
          )}
          {status === 'done' && (
            <>
              <span className="block text-2xl font-semibold">Pronto</span>
            </>
          )}
        </div>
      </div>

      {/* Leitores de tela ouvem só a troca de fase, não cada segundo. */}
      <p className="mt-5 min-h-[1.5rem] text-center text-base text-muted-foreground" aria-live="polite">
        {status === 'idle' && 'Siga o círculo: ele cresce quando é para puxar o ar.'}
        {active && `${current.label} ${current.hint}. Ciclo ${cycle + 1} de ${CYCLES}.`}
        {status === 'done' && 'Percebeu a diferença? No app são nove técnicas como esta.'}
      </p>

      <div className="mt-4 flex items-center gap-2" aria-hidden="true">
        {Array.from({ length: CYCLES }).map((_, i) => (
          <span
            key={i}
            aria-hidden="true"
            className={cn(
              'h-1.5 rounded-full transition-all duration-500',
              status === 'done' || i < cycle
                ? 'w-8 bg-breathing-primary'
                : i === cycle && active
                  ? 'w-8 bg-breathing-primary/50'
                  : 'w-4 bg-muted-foreground/25',
            )}
          />
        ))}
      </div>

      <div className="mt-6 flex items-center gap-2">
        {status === 'idle' && (
          <Button onClick={start} size="lg" className="h-12 rounded-full px-7 text-base shadow-primary">
            <Play className="mr-1 h-4 w-4" aria-hidden="true" /> Começar a respirar
          </Button>
        )}
        {status === 'running' && (
          <Button onClick={() => setStatus('paused')} size="lg" variant="outline" className="h-12 rounded-full px-7 text-base">
            <Pause className="mr-1 h-4 w-4" aria-hidden="true" /> Pausar
          </Button>
        )}
        {status === 'paused' && (
          <Button onClick={() => setStatus('running')} size="lg" className="h-12 rounded-full px-7 text-base">
            <Play className="mr-1 h-4 w-4" aria-hidden="true" /> Continuar
          </Button>
        )}
        {(status === 'paused' || status === 'done') && (
          <Button onClick={start} size="lg" variant="ghost" className="h-12 rounded-full px-5 text-base">
            <RotateCcw className="mr-1 h-4 w-4" aria-hidden="true" /> {status === 'done' ? 'De novo' : 'Recomeçar'}
          </Button>
        )}
      </div>
    </div>
  );
};

export default BreathingTry;
