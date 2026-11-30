import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Eye, EyeOff } from "lucide-react";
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
    <Card className="w-full max-w-sm mx-auto shadow-calm border-0 animate-slide-up">
      <CardContent className="p-8">
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="text-center mb-8">
            <h2 className="text-2xl font-semibold text-primary mb-2">
              Login
            </h2>
            <p className="text-muted-foreground text-sm">
              Entre para continuar sua jornada de bem-estar
            </p>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email" className="text-foreground font-medium">
                Email
              </Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu@email.com"
                required
                className="h-12 rounded-xl border-border focus:ring-primary"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password" className="text-foreground font-medium">
                Senha
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite sua senha"
                  required
                  className="h-12 rounded-xl border-border focus:ring-primary pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                >
                  {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
            </div>
          </div>

          <Button
            type="submit"
            disabled={isLoading || lockedSeconds > 0}
            className="w-full h-12 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-medium shadow-calm-sm transition-all duration-300 hover:shadow-calm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? "Entrando..." : lockedSeconds > 0 ? `Tente de novo em ${formatCountdown(lockedSeconds)}` : "Entrar"}
          </Button>

          <div className="text-center space-y-3">
            <button
              type="button"
              onClick={onForgotPassword}
              className="text-sm text-primary hover:text-primary/80 transition-colors font-medium"
            >
              Esqueceu a senha?
            </button>
            
            <div className="pt-2">
              <button
                type="button"
                onClick={onSignUp}
                className="text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                Não tem uma conta? Cadastre-se
              </button>
            </div>
          </div>
        </form>
      </CardContent>
    </Card>
  );
};

export default LoginForm;