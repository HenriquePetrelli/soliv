import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import SignupDocumentField from '@/components/psychologist/SignupDocumentField';
import { SIGNUP_DOCUMENTS, useSignupDocuments } from '@/hooks/useSignupDocuments';
import Logo from '@/components/Logo';
import { supabase } from '@/integrations/supabase/client';
import { PsychologistService } from '@/services/psychologist.service';

/**
 * Conclusão do cadastro do psicólogo que confirmou o e-mail e entrou pela
 * primeira vez: faltam os documentos (CRP e identidade ou CNH). Depois de enviar, o cadastro vai
 * para análise e a pessoa sai da conta até ser aprovada.
 */
const PsychologistCompleteSignup = () => {
  const navigate = useNavigate();
  const { documents, documentErrors, handleDocumentChange, setDocumentError, checkDocuments } = useSignupDocuments();
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    document.title = 'Concluir cadastro | Veliv';
    void supabase.auth.getSession().then(({ data }) => {
      if (!data.session) navigate('/', { replace: true });
    });
  }, [navigate]);

  const handleSubmit = async () => {
    setError(null);
    if (!checkDocuments()) return;
    setSending(true);
    const result = await PsychologistService.completePendingRegistration(documents);
    setSending(false);
    if (result.success) {
      setDone(true);
      toast.success('Cadastro enviado para análise!');
    } else {
      const message = result.error || 'Não foi possível enviar agora. Tente de novo.';
      if (result.documentError) setDocumentError(result.documentError, message);
      else setError(message);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-8">
        <Logo className="mb-12" />
        <Card>
          <CardHeader>
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </div>
            <CardTitle>{done ? 'Cadastro enviado' : 'Falta pouco'}</CardTitle>
            <CardDescription>
              {done
                ? 'Seu cadastro foi enviado para análise. Você receberá um e-mail quando for aprovado.'
                : 'Envie o documento do CRP e a identidade (RG) ou CNH para o seu cadastro ir para análise. PDF, JPG ou PNG, até 5 MB cada.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {done ? (
              <Button className="w-full" onClick={() => navigate('/', { replace: true })}>
                Voltar ao início
              </Button>
            ) : (
              <>
                {SIGNUP_DOCUMENTS.map(({ kind, label }) => (
                  <SignupDocumentField
                    key={kind}
                    id={`${kind}-document`}
                    label={label}
                    file={documents[kind] ?? null}
                    error={documentErrors[kind] ?? null}
                    onChange={(file, fileError) => handleDocumentChange(kind, file, fileError)}
                  />
                ))}
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                <Button className="w-full" onClick={handleSubmit} disabled={sending}>
                  {sending ? 'Enviando...' : 'Enviar e concluir cadastro'}
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default PsychologistCompleteSignup;
