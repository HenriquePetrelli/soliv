import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import {
  ArrowLeft,
  Play,
  Pause,
  RotateCcw,
  Clock,
  Wind,
  Heart,
  Waves,
  Settings2,
  Square,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import SoundAnimation, { type AnimationType } from "@/components/sounds/SoundAnimation";
import AnimationSelector from "@/components/sounds/AnimationSelector";
import ContextualPhrases from "./ContextualPhrases";
import BreathingTimer from "./BreathingTimer";
import BreathingOrb from "./BreathingOrb";
import PatternSelector from "./PatternSelector";
import { BreathingPattern, getPatternByTechniqueId } from "./BreathingPatterns";
import { useBreathingPhase } from "@/hooks/useBreathingPhase";
import { cn } from "@/lib/utils";
import PageHeader from "@/components/PageHeader";

interface Technique {
  id: string;
  name: string;
  description: string;
  duration: string;
  difficulty: "basic" | "advanced" | "emergency";
  category: string;
  icon: LucideIcon;
  iconBg: string;
  instructions?: string;
}

interface PracticeScreenProps {
  technique: Technique;
  onBack: () => void;
  onComplete: (durationMinutes: number) => void;
}

const PracticeScreen = ({ technique, onBack, onComplete }: PracticeScreenProps) => {
  const [duration, setDuration] = useState([5]);
  const [selectedAnimation, setSelectedAnimation] = useState<AnimationType>("breathing");
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentPhase, setCurrentPhase] = useState<
    "setup" | "pattern-selection" | "preparation" | "exercise"
  >("setup");
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [cyclePhase, setCyclePhase] = useState<"inhale" | "hold" | "exhale" | "pause">("inhale");
  const [preparationTime, setPreparationTime] = useState(5);
  const [cycleCount, setCycleCount] = useState(0);
  const [breathingPattern, setBreathingPattern] = useState<BreathingPattern>(
    getPatternByTechniqueId(technique.id)
  );
  const [selectedPatternKey, setSelectedPatternKey] = useState<string>("");

  // Static levels ref (no real audio, just keeps SoundAnimation alive)
  const levelsRef = useRef({ volume: 0.5, bass: 0.4, mid: 0.4, treble: 0.4 });

  // Contagem da preparação (5 s, só com a tela aberta).
  useEffect(() => {
    if (currentPhase !== "preparation" || preparationTime <= 0) return;
    const interval = setInterval(() => {
      setPreparationTime((prev) => {
        if (prev <= 1) {
          setCurrentPhase("exercise");
          setTimeRemaining(duration[0] * 60);
          setIsPlaying(true);
          setCyclePhase("inhale");
          setCycleCount(0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [currentPhase, preparationTime, duration]);

  // Tempo da prática pelo relógio de verdade (horário de término), não por
  // "um segundo a cada tique": com a tela apagada ou o app em segundo plano o
  // navegador atrasa os tiques e a sessão de 5 min durava muito mais.
  const endAtRef = useRef<number | null>(null);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const finish = (minutes: number) => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current(minutes);
  };

  useEffect(() => {
    if (currentPhase !== "exercise") {
      endAtRef.current = null;
      return;
    }
    if (!isPlaying) {
      endAtRef.current = null;
      return;
    }
    if (endAtRef.current === null) endAtRef.current = Date.now() + timeRemaining * 1000;
    const tick = () => {
      if (endAtRef.current === null) return;
      const left = Math.max(0, Math.ceil((endAtRef.current - Date.now()) / 1000));
      setTimeRemaining(left);
      if (left <= 0) finish(duration[0]);
    };
    tick();
    const interval = setInterval(tick, 500);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
    // timeRemaining só serve para (re)começar depois de uma pausa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPhase, isPlaying, duration]);

  // Tela acesa durante a prática (o celular não apaga no meio da respiração).
  useEffect(() => {
    if (currentPhase !== "exercise" || !isPlaying) return;
    const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> } };
    if (!nav.wakeLock) return;
    let lock: { release: () => Promise<void> } | null = null;
    let cancelled = false;
    const acquire = () => {
      if (document.visibilityState !== "visible") return;
      nav.wakeLock!
        .request("screen")
        .then((l) => {
          if (cancelled) void l.release();
          else lock = l;
        })
        .catch(() => undefined);
    };
    acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", acquire);
      if (lock) void lock.release().catch(() => undefined);
    };
  }, [currentPhase, isPlaying]);

  /** Terminar antes: conta os minutos feitos (a partir de 1). */
  const finishNow = () => {
    const done = duration[0] * 60 - timeRemaining;
    finish(Math.floor(done / 60));
  };

  const handlePatternSelect = (pattern: BreathingPattern, patternKey: string) => {
    setBreathingPattern(pattern);
    setSelectedPatternKey(patternKey);
    setCurrentPhase("setup");
  };

  const handleStart = () => {
    setCurrentPhase("preparation");
    setPreparationTime(5);
  };

  const togglePlayPause = () => setIsPlaying((p) => !p);

  const handleReset = () => {
    endAtRef.current = null;
    completedRef.current = false;
    setIsPlaying(false);
    setCurrentPhase("setup");
    setTimeRemaining(duration[0] * 60);
    setCyclePhase("inhale");
    setPreparationTime(5);
    setCycleCount(0);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  // ===== Pattern selection screen =====
  if (currentPhase === "pattern-selection") {
    return (
      <div className="min-h-screen bg-background">
        <PageHeader title="Escolher Padrão" onBack={() => setCurrentPhase("setup")} />

        <div className="md:page-gutter px-4 sm:px-6 py-6">
          <PatternSelector onSelect={handlePatternSelect} currentPattern={selectedPatternKey} />
        </div>
      </div>
    );
  }

  // ===== Preparation screen =====
  if (currentPhase === "preparation") {
    const Icon = technique.icon;
    return (
      <div className="min-h-screen bg-brand flex items-center justify-center p-6">
        <div className="text-center space-y-6">
          <div
            className={cn(
              "w-20 h-20 mx-auto rounded-2xl flex items-center justify-center shadow-xl bg-white/15 backdrop-blur-sm"
            )}
          >
            <Icon className="w-10 h-10 text-white" />
          </div>
          <h2 className="text-2xl font-semibold text-white">Prepare-se...</h2>
          <div className="text-7xl font-bold tabular-nums animate-scale-in text-white" key={preparationTime}>
            {preparationTime}
          </div>
          <p className="text-white/80">Encontre uma posição confortável</p>
        </div>
      </div>
    );
  }

  // ===== Exercise screen =====
  if (currentPhase === "exercise") {
    return (
      <ExerciseView
        pattern={breathingPattern}
        isPlaying={isPlaying}
        cycleCount={cycleCount}
        cyclePhase={cyclePhase}
        timeRemaining={timeRemaining}
        totalSeconds={duration[0] * 60}
        onPhaseChange={setCyclePhase}
        onCycleComplete={() => setCycleCount((p) => p + 1)}
        onBack={onBack}
        onTogglePlay={togglePlayPause}
        onReset={handleReset}
        onFinishNow={finishNow}
        formatTime={formatTime}
        animationType={selectedAnimation}
        levelsRef={levelsRef}
      />
    );
  }

  // ===== Setup screen =====
  const Icon = technique.icon;
  return (
    <div className="min-h-screen bg-background pb-12">
      <PageHeader title={technique.name} onBack={onBack} />

      {/* Description */}
      <div className="bg-card border-b border-border">
        <div className="md:page-gutter px-4 sm:px-6 py-4">
          <p className="text-sm sm:text-base text-muted-foreground">
            {technique.description}
          </p>
        </div>
      </div>


      {/* Hero card */}
      <div className="bg-card border-b border-border">
        <div className="md:page-gutter px-4 sm:px-6 py-5 flex items-center gap-4">
          <div
            className={cn(
              "w-16 h-16 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-md",
              technique.iconBg
            )}
          >
            <Icon className="w-8 h-8" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs text-muted-foreground">{technique.category}</p>
            <h2 className="text-lg font-semibold text-foreground">{technique.name}</h2>
            <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
              <Clock className="w-3 h-3" />
              {technique.duration}
            </p>
          </div>
        </div>
      </div>

      <div className="md:page-gutter px-4 sm:px-6 py-6 space-y-6">
        {/* Instructions */}
        {technique.instructions && (
          <div className="rounded-2xl border border-border bg-card p-4">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
              Como praticar
            </p>
            <p className="text-sm text-foreground leading-relaxed">{technique.instructions}</p>
          </div>
        )}

        {/* Pattern */}
        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              Padrão de Respiração
            </p>
            <Button
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => setCurrentPhase("pattern-selection")}
            >
              <Settings2 className="w-3.5 h-3.5 mr-1.5" />
              Alterar
            </Button>
          </div>
          <h3 className="text-base font-semibold text-foreground">{breathingPattern.name}</h3>
          <p className="text-sm text-muted-foreground mb-3">{breathingPattern.description}</p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <PatternStep icon={<Wind className="w-3.5 h-3.5" />} label="Inspirar" value={breathingPattern.inhale} color="bg-primary" />
            {breathingPattern.hold > 0 && (
              <PatternStep icon={<Heart className="w-3.5 h-3.5" />} label="Segurar" value={breathingPattern.hold} color="bg-muted-foreground/60" />
            )}
            <PatternStep icon={<Waves className="w-3.5 h-3.5" />} label="Expirar" value={breathingPattern.exhale} color="bg-secondary" />
            {breathingPattern.pause > 0 && (
              <PatternStep icon={<Pause className="w-3.5 h-3.5" />} label="Pausar" value={breathingPattern.pause} color="bg-muted-foreground/60" />
            )}
          </div>
        </div>

        {/* Duration */}
        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              Duração
            </p>
            <span className="text-sm font-semibold text-foreground tabular-nums">
              {duration[0]} {duration[0] === 1 ? "minuto" : "minutos"}
            </span>
          </div>
          <Slider value={duration} onValueChange={setDuration} max={20} min={1} step={1} />
        </div>




        {/* Start */}
        <Button
          onClick={handleStart}
          className="w-full h-14 text-base font-semibold rounded-full bg-primary hover:bg-primary-hover text-primary-foreground shadow-lg"
        >
          <Play className="w-5 h-5 mr-2 fill-current" />
          Começar prática ({duration[0]} min)
        </Button>
      </div>
    </div>
  );
};

const PatternStep = ({
  icon,
  label,
  value,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  color: string;
}) => (
  <div className="flex items-center gap-2 p-2.5 rounded-xl bg-muted/50">
    <div className={cn("w-7 h-7 rounded-lg flex items-center justify-center text-white shrink-0", color)}>
      {icon}
    </div>
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground leading-none">{label}</p>
      <p className="text-sm font-semibold text-foreground tabular-nums">{value}s</p>
    </div>
  </div>
);

interface ExerciseViewProps {
  pattern: BreathingPattern;
  isPlaying: boolean;
  cycleCount: number;
  cyclePhase: "inhale" | "hold" | "exhale" | "pause";
  timeRemaining: number;
  totalSeconds: number;
  onPhaseChange: (p: "inhale" | "hold" | "exhale" | "pause") => void;
  onCycleComplete: () => void;
  onBack: () => void;
  onTogglePlay: () => void;
  onReset: () => void;
  onFinishNow: () => void;
  formatTime: (s: number) => string;
  animationType: AnimationType;
  levelsRef: React.MutableRefObject<{ volume: number; bass: number; mid: number; treble: number }>;
}

const ExerciseView = ({
  pattern,
  isPlaying,
  cycleCount,
  cyclePhase,
  timeRemaining,
  totalSeconds,
  onPhaseChange,
  onCycleComplete,
  onBack,
  onTogglePlay,
  onReset,
  onFinishNow,
  formatTime,
  animationType,
  levelsRef,
}: ExerciseViewProps) => {
  const state = useBreathingPhase(pattern, isPlaying, onPhaseChange, onCycleComplete);
  const sessionProgress = totalSeconds > 0 ? 1 - timeRemaining / totalSeconds : 0;

  // Refs para animação direta via rAF (evita repaints do React a cada frame)
  const stateRef = useRef(state);
  useEffect(() => { stateRef.current = state; }, [state]);
  const coreRef = useRef<HTMLDivElement | null>(null);
  const haloRef = useRef<HTMLDivElement | null>(null);
  const smoothScaleRef = useRef(0.6);

  useEffect(() => {
    // Easing suave (cubic in-out) — mais orgânico que sine nas bordas de fase
    const easeInOutCubic = (t: number) =>
      t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const minScale = 0.6;
    const maxScale = 1;

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const s = stateRef.current;
      let target = smoothScaleRef.current;
      if (s.phase === "inhale") {
        target = minScale + (maxScale - minScale) * easeInOutCubic(s.progress);
      } else if (s.phase === "hold") {
        target = maxScale;
      } else if (s.phase === "exhale") {
        target = maxScale - (maxScale - minScale) * easeInOutCubic(s.progress);
      } else {
        target = minScale;
      }

      // Smoothing critically-damped — remove qualquer "salto" nas trocas de fase
      const k = 1 - Math.exp(-dt * 6);
      smoothScaleRef.current += (target - smoothScaleRef.current) * k;

      const sc = smoothScaleRef.current;
      if (coreRef.current) coreRef.current.style.transform = `scale(${sc})`;
      if (haloRef.current) haloRef.current.style.transform = `scale(${0.9 + sc * 0.15})`;

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="h-screen flex flex-col overflow-hidden relative bg-background">
      <PageHeader title={pattern.name} onBack={onBack} />

      <div className="flex-1 min-h-0 flex flex-col items-center justify-between px-5 py-5 max-w-xl w-full mx-auto md:page-gutter">
        <div className="shrink-0 flex items-center gap-2 px-3 py-1 rounded-full bg-muted/60 border border-border/60">
          <span className="w-1.5 h-1.5 rounded-full bg-secondary animate-pulse" />
          <span className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Ciclo {cycleCount + 1}
          </span>
        </div>

        <div className="flex-1 min-h-0 flex items-center justify-center w-full py-3">
          <div className="relative aspect-square h-full max-h-[42vh] max-w-[42vh]">
            {(() => {
              // Mapa exato de cor por fase — sem sobreposição
              const phaseColor =
                state.phase === "inhale"
                  ? "var(--primary)"
                  : state.phase === "exhale"
                  ? "var(--secondary)"
                  : state.phase === "hold"
                  ? "var(--muted-foreground)"
                  : "var(--muted-foreground)"; // pause
              const isStatic = state.phase === "hold" || state.phase === "pause";
              return (
                <>
                  {/* Halo externo suave */}
                  <div
                    ref={haloRef}
                    aria-hidden
                    className="absolute inset-[-8%] rounded-full will-change-transform"
                    style={{
                      transform: "scale(1)",
                      backgroundColor: `hsl(${phaseColor} / 0.28)`,
                      filter: "blur(32px)",
                      transition: "background-color 600ms ease",
                    }}
                  />
                  {/* Núcleo — cor sólida por fase */}
                  <div
                    ref={coreRef}
                    aria-hidden
                    className="absolute inset-0 rounded-full will-change-transform"
                    style={{
                      transform: "scale(0.6)",
                      transformOrigin: "center",
                      backgroundColor: `hsl(${phaseColor} / 0.55)`,
                      border: `2px solid hsl(${phaseColor})`,
                      boxShadow: `0 8px 32px -8px hsl(${phaseColor} / 0.5)`,
                      transition:
                        "background-color 600ms ease, border-color 600ms ease, box-shadow 600ms ease",
                    }}
                  />
                  {/* Anel pontilhado quando está estático (segurar/pausa) — deixa claro que o círculo está pausado de propósito */}
                  {isStatic && (
                    <div
                      aria-hidden
                      className="absolute inset-[6%] rounded-full pointer-events-none animate-fade-in"
                      style={{
                        border: `1.5px dashed hsl(${phaseColor} / 0.7)`,
                      }}
                    />
                  )}
                </>
              );
            })()}




            <div className="absolute inset-0">
              <BreathingOrb state={state} isPlaying={isPlaying} />
            </div>
          </div>
        </div>





        <div className="shrink-0 min-h-[3rem] flex items-center">
          <ContextualPhrases
            currentPhase={cyclePhase}
            patternType={pattern.type}
            cycleCount={cycleCount}
          />
        </div>

        <div className="shrink-0 w-full mt-4">
          <BreathingTimer pattern={pattern} state={state} />
        </div>

        <div className="shrink-0 w-full mt-5 space-y-3">
          <div className="flex items-center justify-between text-xs uppercase tracking-[0.14em] text-muted-foreground font-medium">
            <span>Sessão</span>
            <span className="tabular-nums text-foreground/80">{formatTime(timeRemaining)}</span>
          </div>
          <div className="h-1 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full bg-primary transition-[width] duration-500 ease-linear"
              style={{ width: `${sessionProgress * 100}%` }}
            />
          </div>

          <div className="flex items-center justify-center gap-4 pt-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={onReset}
              className="w-11 h-11 rounded-full bg-muted/60 hover:bg-muted text-muted-foreground"
              aria-label="Reiniciar"
            >
              <RotateCcw className="w-4 h-4" />
            </Button>
            <Button
              size="icon"
              className="w-16 h-16 rounded-full bg-primary hover:bg-primary-hover text-primary-foreground shadow-lg transition-colors"
              onClick={onTogglePlay}
              aria-label={isPlaying ? "Pausar" : "Continuar"}
            >
              {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 ml-0.5 fill-current" />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={onFinishNow}
              className="w-11 h-11 rounded-full bg-muted/60 hover:bg-muted text-muted-foreground"
              aria-label="Terminar agora"
              title="Terminar agora (conta os minutos feitos)"
            >
              <Square className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PracticeScreen;
