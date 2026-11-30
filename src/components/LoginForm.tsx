import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowRight, Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { blockedLoginMessage, isCurrentlyBlocked, notifyBlockedAccess } from "@/utils/psychologistBlock";
import { fetchLoginState } from '@/lib/loginState';
import { prefetchPatientHome } from '@/lib/patientHomeRow';
import { preloadRoute } from '@/lib/routePreload';
import type { BlockInfo } from "@/utils/psychologistBlock";
import { getAuthErrorMessage } from '@/utils/errorMessage';
import {
  LAST_ATTEMPT_MESSAGE,
  clearLoginFailures,
  formatCountdown,
  getLoginLock,
  loginLockedMessage,
  registerLoginFailure,
} from '@/lib/loginThrottle';

/** Senha errada (não conta erro de rede, conta bloqueada pelo admin etc.). */
const isWrongPassword = (error: { message?: string; code?: string }) =>
  error.code === 'invalid_credentials' || /invalid login credentials/i.test(error.message ?? '');

/** Motivo e prazo do bloqueio de quem não consegue entrar (confere a senha no servidor). */
const fetchBlockForLogin = async (email: string, password: string): Promise<BlockInfo | null> => {
  try {
    const { data, error } = await supabase.functions.invoke('account-block-status', { body: { email, password } });
    if (error) return null;
    const block = (data as { block?: BlockInfo | null } | null)?.block;
    return block?.is_blocked ? block : null;
  } catch {
    return null;
  }
};


interface LoginFormProps {
  onForgotPassword: () => void;
  onSignUp: () => void;
}

const LoginForm = ({ onForgotPassword, onSignUp }: LoginFormProps) => {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  // Login pausado depois de senhas erradas seguidas: para qual e-mail e até quando.
  const [lock, setLock] = useState<{ email: string; until: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!lock) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= lock.until) setLock(null);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lock]);

  const lockedSeconds =
    lock && lock.email === email.trim().toLowerCase() ? Math.max(0, (lock.until - now) / 1000) : 0;

  const startLock = (lockedEmail: string, seconds: number) => {
    const current = Date.now();
    setNow(current);
    setLock({ email: lockedEmail, until: current + seconds * 1000 });
    toast.error(loginLockedMessage(seconds), { duration: 8000 });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      // Validação básica
      if (!email || !password) {
        toast.error("Preencha todos os campos");
        return;
      }

      if (password.length < 6) {
        toast.error("A senha deve ter pelo menos 6 caracteres");
        return;
      }

      // Autenticação com Supabase (e-mail sem espaços e em minúsculas: colado
      // ou com o teclado do celular pondo maiúscula, o login falhava).
      const normalizedEmail = email.trim().toLowerCase();

      // Conta com o login pausado por senhas erradas: nem confere a senha.
      const currentLock = await getLoginLock(normalizedEmail);
      if (currentLock.locked) {
        startLock(normalizedEmail, currentLock.retryAfterSeconds);
        return;
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (error) {
        if (/banned/i.test(error.message) || (error as { code?: string }).code === 'user_banned') {
          // Conta bloqueada pelo admin (o bloqueio também vale no login do
          // Supabase): busca o motivo e até quando, para a mensagem de erro e o aviso.
          const block = await fetchBlockForLogin(normalizedEmail, password);
          toast.error(blockedLoginMessage(block), { duration: 10000 });
          if (block) await notifyBlockedAccess(block);
        } else if (isWrongPassword(error as { message?: string; code?: string })) {
          const attempt = await registerLoginFailure(normalizedEmail);
          if (attempt.locked) {
            startLock(normalizedEmail, attempt.retryAfterSeconds);
          } else if (attempt.remaining === 1) {
            toast.error(LAST_ATTEMPT_MESSAGE, { duration: 8000 });
          } else {
            toast.error(getAuthErrorMessage(error));
          }
        } else {
          // Conta pausada por senhas erradas: quem recusa é o servidor (hook de
          // senha do Supabase Auth), com um erro que não é "senha incorreta".
          const lock = await getLoginLock(normalizedEmail);
          if (lock.locked) {
            startLock(normalizedEmail, lock.retryAfterSeconds);
          } else {
            toast.error(getAuthErrorMessage(error, "Não foi possível entrar agora. Tente novamente em alguns instantes."));
          }
        }
        console.error("Login error:", error);
        return;
      }

      if (!data.user) {
        toast.error("Erro ao fazer login. Tente novamente.");
        return;
      }

      // Acertou a senha: zera o contador de tentativas erradas da conta.
      void clearLoginFailures();

      // Paciente (pelo cadastro): o código e os dados da tela inicial começam a
      // baixar já, junto com a consulta abaixo. Antes só começavam depois dela
      // e da troca de tela, uma etapa esperando a outra. Se o tipo for outro, a
      // consulta abaixo manda para a tela certa e isto só foi um download a mais.
      const meta = data.user.user_metadata ?? {};
      if (meta.user_type === 'patient' && meta.is_super_admin !== true) {
        preloadRoute('/home');
        prefetchPatientHome(data.user.id);
      } else if (meta.user_type === 'psychologist') {
        // Psicólogo (pelo cadastro): o código do painel baixa junto com a
        // consulta abaixo, como a tela inicial do paciente. Quem ainda não foi
        // aprovado vai para outra tela e isto só foi um download a mais.
        preloadRoute('/psychologist-dashboard');
      }

      // Tudo o que o login precisa saber numa consulta só (antes eram de 3 a 5
      // em sequência). O controle de acesso do app reaproveita o resultado.
      const state = await fetchLoginState(data.user.id);

      // Admin não tem linha em `profiles` (fica em admin_users): resolve antes.
      // Só pelo banco: user_metadata é editável pelo próprio usuário.
      if (state.is_admin) {
        // Depois da senha, o código da verificação em duas etapas (só com o
        // cadastro aberto: enquanto ele pede o código de convite, o banco já
        // libera o admin com a senha).
        navigate(state.admin_verified ? '/admin-dashboard' : '/admin/verificacao');
        setEmail("");
        setPassword("");
        return;
      }

      const profile = state.profile;
      if (!profile?.user_type) {
        toast.error("Erro ao carregar perfil do usuário. Fale com o suporte.");
        // Sem perfil não há para onde ir: não deixa a sessão aberta pela metade.
        await supabase.auth.signOut();
        return;
      }

      // Pacientes: verificar bloqueio administrativo
      if (profile.user_type === 'patient' && state.patient && isCurrentlyBlocked(state.patient)) {
        toast.error(blockedLoginMessage(state.patient), { duration: 10000 });
        await notifyBlockedAccess(state.patient);
        await supabase.auth.signOut();
        return;
      }

      // Para psicólogos, verificar bloqueio e se o cadastro foi aprovado ou rejeitado
      if (profile.user_type === 'psychologist') {
        if (state.psychologist && isCurrentlyBlocked(state.psychologist)) {
          toast.error(blockedLoginMessage(state.psychologist), { duration: 10000 });
          await notifyBlockedAccess(state.psychologist);
          await supabase.auth.signOut();
          return;
        }

        const approved =
          state.registration?.status === 'approved' ||
          (state.psychologist?.approved === true && state.psychologist.approval_status === 'approved');
        if (!approved) {
          const registrationData = state.registration;

          if (!registrationData) {
            // Confirmou o e-mail e entrou pela primeira vez: falta enviar o
            // documento do CRP para o cadastro ir para análise.
            navigate('/psicologo/concluir-cadastro');
            setPassword("");
            return;
          }

          if (registrationData.status === 'rejected') {
            // Check if rejection is within 3 days
            if (registrationData.rejected_at) {
              const rejectedDate = new Date(registrationData.rejected_at);
              const daysSinceRejection = Math.floor((Date.now() - rejectedDate.getTime()) / (1000 * 60 * 60 * 24));

              if (daysSinceRejection <= 3) {
                toast.error("Seu cadastro foi recusado. O motivo foi enviado para o seu e-mail.", {
                  duration: 5000,
                });
                await supabase.auth.signOut();
                return;
              }
            }

            // After 3 days - show generic message (data should be cleaned up)
            toast.error("Login ou senha incorretos.");
            await supabase.auth.signOut();
            return;
          }

          if (registrationData.status !== 'approved') {
            toast.error("Seu cadastro ainda está sendo analisado. Aguarde a aprovação.");
            await supabase.auth.signOut();
            return;
          }
        }
      }

      // Redirecionar para a página apropriada baseado no userType
      if (profile.user_type === 'psychologist') {
        navigate('/psychologist-dashboard');
      } else if (profile.user_type === 'patient') {
        navigate('/home');
      } else {
        navigate('/home');
      }
      
      // Limpar formulário
      setEmail("");
      setPassword("");
      
    } catch (error) {
      toast.error("Erro ao fazer login. Tente novamente.");
      console.error("Login error:", error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="email" className="font-medium text-foreground">
          E-mail
        </Label>
        <div className="relative">
          <Mail className="pointer-events-none absolute left-4 top-1/2 h-[1.125rem] w-[1.125rem] -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="seu@email.com"
            required
            className="h-12 rounded-xl border-border bg-card pl-11 text-base"
          />
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="password" className="font-medium text-foreground">
            Senha
          </Label>
          <button
            type="button"
            onClick={onForgotPassword}
            className="rounded text-sm font-medium text-primary transition-colors hover:text-primary/80 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Esqueceu a senha?
          </button>
        </div>
        <div className="relative">
          <Lock className="pointer-events-none absolute left-4 top-1/2 h-[1.125rem] w-[1.125rem] -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Digite sua senha"
            required
            className="h-12 rounded-xl border-border bg-card pl-11 pr-12 text-base"
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? "Esconder a senha" : "Mostrar a senha"}
            aria-pressed={showPassword}
            className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {showPassword ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {lockedSeconds > 0 && (
        <p role="status" className="rounded-xl border border-border bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
          Por segurança, o login desta conta está pausado. Você pode tentar de novo em{' '}
          <strong className="font-semibold tabular-nums text-foreground">{formatCountdown(lockedSeconds)}</strong>, ou trocar a senha em
          “Esqueceu a senha?”.
        </p>
      )}

      <Button
        type="submit"
        disabled={isLoading || lockedSeconds > 0}
        className="h-12 w-full rounded-xl text-base font-semibold shadow-primary disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isLoading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> Entrando...
          </>
        ) : lockedSeconds > 0 ? (
          `Tente de novo em ${formatCountdown(lockedSeconds)}`
        ) : (
          <>
            Entrar <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
          </>
        )}
      </Button>

      <div className="relative py-2">
        <div aria-hidden="true" className="absolute inset-x-0 top-1/2 h-px bg-border" />
        <p className="relative mx-auto w-fit bg-background px-3 text-sm text-muted-foreground">Ainda não tem conta?</p>
      </div>

      <Button
        type="button"
        variant="outline"
        onClick={onSignUp}
        className="h-12 w-full rounded-xl bg-card text-base font-semibold"
      >
        Criar conta grátis
      </Button>
    </form>
  );
};

export default LoginForm;
