import AuthLayout from "@/components/auth/AuthLayout";
import SignUpForm from "@/components/SignUpForm";
import { LOGIN_PATH } from "@/lib/authPaths";

const PatientSignUp = () => (
  <AuthLayout
    asideTitle="Comece grátis. Cresça quando quiser."
    asideText="Leva poucos minutos. Seus dados ficam protegidos e você pode excluir a conta quando quiser."
    asidePoints={[
      "Respiração guiada e sons terapêuticos grátis",
      "SOS e consultas com psicólogo nos planos pagos",
      "Sem fidelidade: cancele quando quiser",
    ]}
    backTo="/signup-type"
    topLink={{ text: "Já tem conta?", label: "Entrar", to: LOGIN_PATH }}
    width="md"
  >
    <SignUpForm userType="patient" />
  </AuthLayout>
);

export default PatientSignUp;
