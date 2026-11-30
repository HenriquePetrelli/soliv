import { Link } from "react-router-dom";
import { ArrowRight, HeartHandshake, Stethoscope, type LucideIcon } from "lucide-react";
import AuthLayout, { AuthHeading } from "@/components/auth/AuthLayout";
import { LOGIN_PATH } from "@/lib/authPaths";
import { cn } from "@/lib/utils";

const OPTIONS: {
  to: string;
  Icon: LucideIcon;
  title: string;
  text: string;
  points: string[];
  primary?: boolean;
}[] = [
  {
    to: "/patient-signup",
    Icon: HeartHandshake,
    title: "Sou paciente",
    text: "Quero cuidar da minha saúde emocional.",
    points: ["Comece grátis, sem cartão", "SOS, consultas e autocuidado"],
    primary: true,
  },
  {
    to: "/psychologist-signup",
    Icon: Stethoscope,
    title: "Sou psicólogo",
    text: "Quero atender pacientes pelo Soliv.",
    points: ["CRP ativo e análise da equipe", "Agenda sua e repasse semanal"],
  },
];

const SignupType = () => (
  <AuthLayout
    asideTitle="Cuidar da mente começa com um passo pequeno"
    asideText="Crie sua conta em poucos minutos. Você decide até onde ir."
    asidePoints={[
      "Plano grátis para sempre, sem cartão",
      "Psicólogos com CRP verificado",
      "Dados protegidos pela LGPD",
    ]}
    topLink={{ text: "Já tem conta?", label: "Entrar", to: LOGIN_PATH }}
    width="md"
  >
    <AuthHeading title="Como você quer usar o Soliv?" text="Escolha o tipo de conta para continuar." />
    <ul className="grid gap-4">
      {OPTIONS.map(({ to, Icon, title, text, points, primary }) => (
        <li key={to}>
          <Link
            to={to}
            className={cn(
              "group relative flex items-start gap-4 rounded-3xl border bg-card p-5 shadow-sm transition-[border-color,box-shadow,transform] duration-200 sm:p-6",
              "hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-lg",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
              primary ? "border-primary/30" : "border-border",
            )}
          >
            <span
              className={cn(
                "grid h-12 w-12 shrink-0 place-items-center rounded-2xl",
                primary ? "bg-gradient-primary text-primary-foreground shadow-primary" : "bg-accent text-primary",
              )}
            >
              <Icon className="h-6 w-6" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-semibold text-foreground">{title}</span>
              <span className="mt-0.5 block text-sm text-muted-foreground">{text}</span>
              <span className="mt-3 flex flex-wrap gap-2">
                {points.map((p) => (
                  <span key={p} className="rounded-full bg-accent/70 px-2.5 py-1 text-xs font-medium text-accent-foreground">
                    {p}
                  </span>
                ))}
              </span>
            </span>
            <ArrowRight
              className="mt-3 h-5 w-5 shrink-0 text-muted-foreground transition-[color,transform] group-hover:translate-x-0.5 group-hover:text-primary"
              aria-hidden="true"
            />
          </Link>
        </li>
      ))}
    </ul>
    <p className="mt-8 text-center text-sm text-muted-foreground">
      Já tem conta?{" "}
      <Link to={LOGIN_PATH} className="font-semibold text-primary hover:underline">
        Entrar
      </Link>
    </p>
  </AuthLayout>
);

export default SignupType;
