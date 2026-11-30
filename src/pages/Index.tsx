import { useState } from "react";
import { useNavigate } from "react-router-dom";
import LoginForm from "@/components/LoginForm";
import PasswordResetModal from "@/components/PasswordResetModal";
import AuthLayout, { AuthHeading } from "@/components/auth/AuthLayout";

const Index = () => {
  const navigate = useNavigate();
  const [isPasswordResetOpen, setIsPasswordResetOpen] = useState(false);

  return (
    <AuthLayout
      asideTitle="Um espaço de cuidado, sempre com você"
      asideText="Entre para continuar de onde parou."
      asidePoints={[
        'SOS com psicólogo por vídeo ou mensagem',
        'Respiração, sons, diário e hábitos',
        'Suas conversas e seu diário só seus',
      ]}
    >
      <AuthHeading title="Que bom ter você de volta" text="Entre para continuar cuidando de você." />
      <LoginForm
        onForgotPassword={() => setIsPasswordResetOpen(true)}
        onSignUp={() => navigate('/signup-type')}
      />
      <PasswordResetModal open={isPasswordResetOpen} onOpenChange={setIsPasswordResetOpen} />
    </AuthLayout>
  );
};

export default Index;
