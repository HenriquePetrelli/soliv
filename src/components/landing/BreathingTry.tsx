import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/*
 * Respiração para experimentar na própria página, sem conta: a "Respiração
 * Profunda" do app (4s inspirando, 6s soltando), em 3 ciclos.
 *
 * O círculo é movido quadro a quadro (requestAnimationFrame) a partir do
 * tempo que passou, e não por transição de CSS: assim "Pausar" congela o
 * círculo onde ele está e "Continuar" segue do mesmo ponto. O texto só muda
 * quando muda a fase ou o segundo. Com "menos movimento" no sistema o
 * círculo fica parado e o texto e a contagem guiam do mesmo jeito.
 */

const INHALE = 4000;
const EXHALE = 6000;
const CYCLE = INHALE + EXHALE;
const CYCLES = 3;
const TOTAL = CYCLE * CYCLES;
const MIN = 0.7;
const MAX = 1;

type Status = 'idle' | 'running' | 'paused' | 'done';

interface Frame {
  phase: 'inhale' | 'exhale';
  left: number;
  cycle: number;
}

const ease = (p: number) => 0.5 - 0.5 * Math.cos(Math.PI * p);

const frameAt = (t: number): Frame & { scale: number } => {
  const cycle = Math.min(CYCLES - 1, Math.floor(t / CYCLE));
  const within = t - cycle * CYCLE;
  if (within < INHALE) {
    return { phase: 'inhale', left: Math.ceil((INHALE - within) / 1000), cycle, scale: MIN + (MAX - MIN) * ease(within / INHALE) };
  }
  const p = Math.min(1, (within - INHALE) / EXHALE);
  return { phase: 'exhale', left: Math.max(1, Math.ceil((EXHALE - (within - INHALE)) / 1000)), cycle, scale: MAX - (MAX - MIN) * ease(p) };
};

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const BreathingTry = () => {
  const [status, setStatus] = useState<Status>('idle');
  const [frame, setFrame] = useState<Frame>({ phase: 'inhale', left: 4, cycle: 0 });
  const orb = useRef<HTMLSpanElement>(null);
  const elapsed = useRef(0);
  const raf = useRef<number | null>(null);
  const last = useRef<number | null>(null);

  const paint = useCallback((scale: number) => {
    if (orb.current && !prefersReducedMotion()) orb.current.style.transform = `scale(${scale})`;
  }, []);

  useEffect(() => {
    if (status !== 'running') return;
    last.current = null;
    const step = (ts: number) => {
      if (last.current !== null) elapsed.current += ts - last.current;
      last.current = ts;
      if (elapsed.current >= TOTAL) {
        paint(MIN);
        setStatus('done');
        return;
      }
      const f = frameAt(elapsed.current);
      paint(f.scale);
      setFrame((prev) =>
        prev.phase === f.phase && prev.left === f.left && prev.cycle === f.cycle
          ? prev
          : { phase: f.phase, left: f.left, cycle: f.cycle },
      );
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [status, paint]);

  // Saiu da aba: pausa, para não "respirar sozinho" escondido.
  useEffect(() => {
    const onHide = () => document.hidden && setStatus((s) => (s === 'running' ? 'paused' : s));
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);

  const start = () => {
    elapsed.current = 0;
    setFrame({ phase: 'inhale', left: 4, cycle: 0 });
    paint(MIN);
    setStatus('running');
  };

  const active = status === 'running' || status === 'paused';
  const label = frame.phase === 'inhale' ? 'Inspire' : 'Solte';
  const hint = frame.phase === 'inhale' ? 'pelo nariz, devagar' : 'pela boca, sem pressa';

  return (
    <div className="flex flex-col items-center">
      <div className="relative grid aspect-square w-full max-w-[18rem] place-items-center sm:max-w-[21rem]">
        <span aria-hidden="true" className="absolute inset-0 rounded-full border border-breathing-primary/20" />
        <span aria-hidden="true" className="absolute inset-[8%] rounded-full border border-breathing-primary/15" />
        <span aria-hidden="true" className="absolute inset-[12%] rounded-full bg-breathing-primary/10 blur-2xl" />
        <span
          ref={orb}
          aria-hidden="true"
          className="absolute inset-[12%] rounded-full bg-gradient-breathing shadow-breathing will-change-transform"
          style={{ transform: `scale(${MIN + 0.06})` }}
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
              <span className="block text-2xl font-semibold">{label}</span>
              <span className="block text-5xl font-bold tabular-nums leading-tight">{frame.left}</span>
            </>
          )}
          {status === 'done' && <span className="block text-2xl font-semibold">Pronto</span>}
        </div>
      </div>

      {/* Leitores de tela ouvem só a troca de fase, não cada segundo. */}
      <p className="mt-5 min-h-[3rem] max-w-xs text-center text-base text-muted-foreground sm:min-h-[1.5rem] sm:max-w-none" aria-live="polite">
        {status === 'idle' && 'Siga o círculo: ele cresce quando é para puxar o ar.'}
        {active && `${label} ${hint}.`}
        {status === 'done' && 'Percebeu a diferença? No app são nove técnicas como esta.'}
      </p>

      <div className="mt-4 flex items-center gap-2" aria-hidden="true">
        {Array.from({ length: CYCLES }).map((_, i) => (
          <span
            key={i}
            className={cn(
              'h-1.5 rounded-full transition-all duration-500',
              status === 'done' || i < frame.cycle
                ? 'w-8 bg-breathing-primary'
                : i === frame.cycle && active
                  ? 'w-8 bg-breathing-primary/50'
                  : 'w-4 bg-muted-foreground/25',
            )}
          />
        ))}
      </div>

      <div className="mt-6 flex h-12 items-center gap-2">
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
