import { useState } from "react";
import { LOGIN_PATH } from '@/lib/authPaths';
import { useNavigate } from "react-router-dom";
import InputMask from 'react-input-mask';
import type { InputHTMLAttributes } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import AuthLayout, { AuthHeading, FormSection } from "@/components/auth/AuthLayout";
import { CheckCircle2, FileCheck2, Loader2, Upload } from "lucide-react";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { formatPhone, isValidPhone, phoneDigits } from "@/lib/phone";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LocationFields } from "@/components/psychologist/LocationFields";
import { PsychologistService } from "@/services/psychologist.service";
import { TRANSTORNOS } from "@/data/transtornos";
import MultiSelectModal from "@/components/ui/multi-select-modal";
import { validateCPF } from "@/utils/cpf";
import LegalConsents from "@/components/legal/LegalConsents";
import { EMPTY_CONSENTS, allConsentsGiven, consentKeysFor } from "@/components/legal/consents";
import { passwordProblem, PASSWORD_HINT } from '@/lib/password';
import SignupInviteCodeField from "@/components/SignupInviteCodeField";
import { checkSignupInviteCode, signupInviteErrorMessage, useSignupInviteRequired } from "@/lib/signupInvite";

const specializations = [
  // Áreas tradicionais
  'Psicologia Clínica',
  'Psicologia Escolar/Educacional',
  'Psicologia Organizacional e do Trabalho',
  'Psicologia Social',
  'Psicologia Hospitalar',
  'Psicologia Jurídica/Forense',
  'Psicologia do Esporte',
  'Psicologia Comunitária',
  'Psicologia da Saúde',
  'Neuropsicologia',

  // Abordagens psicoterapêuticas
  'Psicanálise',
  'Terapia Cognitivo-Comportamental (TCC)',
  'Gestalt-terapia',
  'Psicoterapia Humanista/Existencial',
  'Análise do Comportamento',
  'Psicoterapia Sistêmica/Familiar',
  'Psicodrama',
  'Mindfulness e Terapias de Terceira Geração',

  // Áreas específicas de aplicação
  'Psicologia Infantil',
  'Psicologia do Adolescente',
  'Psicologia do Envelhecimento (Gerontopsicologia)',
  'Psicotraumatologia',
  'Psicologia da Emergência e Desastres',
  'Psicologia da Reabilitação',
  'Psicologia da Dependência Química',

  // Categoria aberta
  'Outras'
];

const formSchema = z.object({
  email: z.string().email("Email inválido"),
  password: z.string().refine((v) => passwordProblem(v) === null, { message: PASSWORD_HINT }),
  confirmPassword: z.string(),
  fullName: z.string().min(2, "Nome completo é obrigatório"),
  cpf: z.string().min(1, "CPF é obrigatório"),
  crp: z.string().min(5, "CRP é obrigatório"),
  
  specialty: z.string().min(1, "Especialidade é obrigatória"),
  areaAtendimento: z.array(z.string()).min(1, "Selecione pelo menos uma área de atendimento"),
  bio: z.string().min(50, "A biografia deve ter pelo menos 50 caracteres"),
  state: z.string().min(1, "Estado é obrigatório"),
  city: z.string().min(1, "Cidade é obrigatória"),
  phone: z.string().refine((v) => isValidPhone(v), { message: "Digite um telefone válido com DDD" }),
  
  address: z.string().optional(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "As senhas não coincidem",
  path: ["confirmPassword"],
}).refine((data) => validateCPF(data.cpf), {
  message: "CPF inválido. Verifique os números digitados.",
  path: ["cpf"],
})

type FormData = z.infer<typeof formSchema>;

const PsychologistSignUpPublic = () => {
  const navigate = useNavigate();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  // Confirmação de e-mail ligada: falta confirmar e entrar para enviar o documento.
  const [needsEmailConfirmation, setNeedsEmailConfirmation] = useState(false);
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  // Erro do arquivo (inválido ou envio recusado): o campo fica vermelho.
  const [documentError, setDocumentError] = useState<string | null>(null);
  const [isAreasModalOpen, setIsAreasModalOpen] = useState(false);
  const [consents, setConsents] = useState(EMPTY_CONSENTS);
  const [showConsentErrors, setShowConsentErrors] = useState(false);
  // Cadastro só com convite enquanto o app está em teste (o banco confere).
  const inviteRequired = useSignupInviteRequired();
  const [inviteCode, setInviteCode] = useState("");
  const [inviteError, setInviteError] = useState<string | null>(null);

  const checkInviteCode = async (): Promise<boolean> => {
    if (!inviteRequired) return true;
    if (!inviteCode.trim()) {
      setInviteError("Digite o código de convite.");
      return false;
    }
    const result = await checkSignupInviteCode(inviteCode);
    setInviteError(result.valid ? null : signupInviteErrorMessage(result.error ?? 'invalid'));
    return result.valid;
  };

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: "",
      password: "",
      confirmPassword: "",
      fullName: "",
      cpf: "",
      crp: "",
      specialty: "",
      areaAtendimento: [],
      bio: "",
      state: "",
      city: "",
      phone: "",
      address: "",
    },
  });

  const onSubmit = async (data: FormData) => {
    if (!(await checkInviteCode())) {
      toast.error("Confira o código de convite para se cadastrar.");
      return;
    }

    if (!allConsentsGiven(consents, consentKeysFor("psychologist"))) {
      setShowConsentErrors(true);
      toast.error("Marque as confirmações de idade e de aceite para se cadastrar.");
      return;
    }

    if (!documentFile) {
      toast.error("Envie um documento comprovante.");
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await PsychologistService.signUpPsychologist(
        {
          email: data.email,
          password: data.password,
          fullName: data.fullName,
          cpf: data.cpf.replace(/\D/g, ''),
          crp: data.crp,
          specialty: data.specialty,
          areaAtendimento: data.areaAtendimento,
          bio: data.bio,
          state: data.state,
          city: data.city,
          phone: phoneDigits(data.phone),
          address: data.address,
          inviteCode: inviteRequired ? inviteCode : undefined,
        },
        documentFile
      );

      if (result.success) {
        setDocumentError(null);
        setNeedsEmailConfirmation(Boolean(result.needsEmailConfirmation));
        setIsSuccess(true);
        toast.success(
          result.needsEmailConfirmation
            ? "Conta criada! Confirme o seu e-mail e entre para concluir o cadastro."
            : "Cadastro enviado para análise!",
        );
      } else {
        if (result.documentError) setDocumentError(result.error || "Não foi possível enviar o documento.");
        toast.error(result.error || "Erro ao criar conta. Tente novamente.");
      }
    } catch (error) {
      console.error('Erro no submit:', error);
      toast.error("Erro inesperado. Tente novamente.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      
      // Validar arquivo
      const validation = PsychologistService.validateFile(file);
      if (!validation.valid) {
        setDocumentFile(null);
        setDocumentError(validation.error || "Arquivo inválido");
        e.target.value = "";
        toast.error(validation.error || "Arquivo inválido");
        return;
      }

      setDocumentFile(file);
      setDocumentError(null);
    }
  };

  const inputClass = "h-12 rounded-xl bg-card text-base";

  if (isSuccess) {
    return (
      <AuthLayout
        asideTitle="Bem-vindo à rede de psicólogos do Soliv"
        asideText="Nossa equipe confere cada cadastro antes do primeiro atendimento."
        width="sm"
      >
        <div className="text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-success/10">
            <CheckCircle2 className="h-8 w-8 text-success" aria-hidden="true" />
          </span>
          <h1 className="mt-6 text-[1.75rem] font-semibold leading-tight tracking-tight text-foreground">
            {needsEmailConfirmation ? 'Conta criada!' : 'Cadastro enviado!'}
          </h1>
          <p className="mt-3 text-base text-muted-foreground text-pretty">
            {needsEmailConfirmation
              ? 'Enviamos um link para o seu e-mail. Confirme, entre com sua senha e envie o documento do CRP para concluir o cadastro.'
              : 'Seu cadastro foi enviado para análise. Você receberá um email quando for aprovado.'}
          </p>
          <div className="mt-8 grid gap-3">
            <Button onClick={() => navigate(LOGIN_PATH)} className="h-12 w-full rounded-xl text-base font-semibold shadow-primary">
              Fazer Login
            </Button>
            <Button onClick={() => navigate('/')} variant="outline" className="h-12 w-full rounded-xl bg-card text-base">
              Voltar ao Início
            </Button>
          </div>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      asideTitle="Atenda online com uma agenda que é sua"
      asideText="Você define os dias e horários e entra no SOS quando quiser ficar online."
      asidePoints={[
        'Consultas e SOS por vídeo, direto no navegador',
        'Valor fixo por atendimento e repasse semanal',
        'Cadastro analisado pela nossa equipe, com o CRP conferido',
      ]}
      backTo="/signup-type"
      topLink={{ text: 'Já tem conta?', label: 'Entrar', to: LOGIN_PATH }}
      width="lg"
    >
      <AuthHeading
        title="Cadastro de psicólogo"
        text="Preencha seus dados profissionais. Depois do envio, a equipe analisa o cadastro e avisa você por e-mail."
        className="mb-6"
      />
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          {inviteRequired && (
            <div className="rounded-2xl border border-primary/20 bg-accent/40 p-4 sm:p-5">
              <SignupInviteCodeField
                value={inviteCode}
                onChange={(value) => {
                  setInviteCode(value);
                  setInviteError(null);
                }}
                onBlur={() => {
                  if (inviteCode.trim()) void checkInviteCode();
                }}
                error={inviteError}
              />
            </div>
          )}

          <div className="space-y-8 sm:rounded-3xl sm:border sm:border-border sm:bg-card/70 sm:p-7 sm:shadow-sm [&_[role=combobox]]:h-12 [&_[role=combobox]]:rounded-xl [&_[role=combobox]]:bg-card">
            <FormSection step={1} title="Seus dados">
              <FormField
                control={form.control}
                name="fullName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nome Completo *</FormLabel>
                    <FormControl>
                      <Input {...field} autoComplete="name" placeholder="Como está no seu documento" className={inputClass} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="cpf"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>CPF *</FormLabel>
                      <FormControl>
                        <InputMask
                          mask="999.999.999-99"
                          value={field.value}
                          onChange={field.onChange}
                        >
                          {(inputProps: InputHTMLAttributes<HTMLInputElement>) => (
                            <Input placeholder="000.000.000-00" inputMode="numeric" className={inputClass} {...inputProps} />
                          )}
                        </InputMask>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Telefone *</FormLabel>
                      <FormControl>
                        <Input
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel-national"
                          placeholder="(11) 99999-9999"
                          value={field.value}
                          onChange={(e) => field.onChange(formatPhone(e.target.value))}
                          onBlur={field.onBlur}
                          name={field.name}
                          ref={field.ref}
                          className={inputClass}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email *</FormLabel>
                    <FormControl>
                      <Input
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        autoCapitalize="none"
                        spellCheck={false}
                        placeholder="profissional@email.com"
                        className={inputClass}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Senha *</FormLabel>
                      <FormControl>
                        <Input type="password" autoComplete="new-password" placeholder="Sua senha" className={inputClass} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="confirmPassword"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Confirmar Senha *</FormLabel>
                      <FormControl>
                        <Input type="password" autoComplete="new-password" placeholder="Repita a senha" className={inputClass} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <p className="-mt-1 text-sm text-muted-foreground">{PASSWORD_HINT}</p>
            </FormSection>

            <FormSection step={2} title="Atuação profissional">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="crp"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>CRP *</FormLabel>
                      <FormControl>
                        <InputMask
                          mask="99/999999"
                          value={field.value}
                          onChange={field.onChange}
                        >
                          {(inputProps: InputHTMLAttributes<HTMLInputElement>) => (
                            <Input placeholder="XX/XXXXXX" inputMode="numeric" className={inputClass} {...inputProps} />
                          )}
                        </InputMask>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="specialty"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Especialidade *</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {specializations.map((spec) => (
                            <SelectItem key={spec} value={spec}>
                              {spec}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="areaAtendimento"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Áreas de Atendimento *</FormLabel>
                    <FormControl>
                      <MultiSelectModal
                        options={[...TRANSTORNOS]}
                        selectedValues={field.value || []}
                        onSelectionChange={field.onChange}
                        placeholder="Selecione as áreas de atendimento"
                        title="Selecionar áreas de atendimento"
                        noun={["área", "áreas"]}
                        isOpen={isAreasModalOpen}
                        onOpenChange={setIsAreasModalOpen}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="bio"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Biografia Profissional *</FormLabel>
                    <FormControl>
                      <Textarea
                        {...field}
                        rows={4}
                        placeholder="Descreva sua experiência, formação e abordagem terapêutica..."
                        className="rounded-xl bg-card text-base"
                      />
                    </FormControl>
                    <FormDescription className="flex justify-between gap-3">
                      <span>Entre 50 e 500 caracteres. Esta informação será exibida em seu perfil.</span>
                      <span className="shrink-0 tabular-nums">{(field.value ?? '').length}/500</span>
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </FormSection>

            <FormSection step={3} title="Onde você atende">
              <div className="grid gap-4 sm:grid-cols-2">
                <LocationFields form={form} />
              </div>
            </FormSection>

            <FormSection step={4} title="Documento" hint="Documento de identidade, CNH ou CRP, em PDF, JPG ou PNG, até 5 MB.">
              <div className="space-y-2">
                <label
                  htmlFor="psychologist-document"
                  className={`flex cursor-pointer items-center gap-4 rounded-2xl border-2 border-dashed bg-card p-4 transition-colors hover:border-primary/60 hover:bg-accent/30 focus-within:ring-2 focus-within:ring-ring sm:p-5 ${
                    documentError ? "border-destructive" : documentFile ? "border-success/50" : "border-border"
                  }`}
                >
                  <span
                    className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${
                      documentFile && !documentError ? "bg-success/10 text-success" : "bg-accent text-primary"
                    }`}
                  >
                    {documentFile && !documentError ? (
                      <FileCheck2 className="h-6 w-6" aria-hidden="true" />
                    ) : (
                      <Upload className="h-6 w-6" aria-hidden="true" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-foreground">
                      {documentFile ? documentFile.name : "Documento de Identificação *"}
                    </span>
                    <span className="block text-sm text-muted-foreground">
                      {documentFile ? "Toque para trocar o arquivo" : "Toque para escolher o arquivo"}
                    </span>
                  </span>
                  <input
                    id="psychologist-document"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={handleFileChange}
                    required
                    aria-invalid={Boolean(documentError)}
                    className="sr-only"
                  />
                </label>
                {documentError ? (
                  <p role="alert" className="text-sm text-destructive">
                    {documentFile ? `${documentFile.name}: ` : ""}{documentError}
                  </p>
                ) : documentFile ? (
                  <p className="text-sm text-muted-foreground">
                    Ele é enviado ao tocar em Enviar cadastro.
                  </p>
                ) : null}
              </div>
            </FormSection>
          </div>

          <LegalConsents
            userType="psychologist"
            value={consents}
            onChange={setConsents}
            showErrors={showConsentErrors}
          />

          <Button
            type="submit"
            disabled={isSubmitting}
            className="h-12 w-full rounded-xl text-base font-semibold shadow-primary"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> Cadastrando...
              </>
            ) : (
              "Enviar cadastro"
            )}
          </Button>

          <p className="text-center text-sm text-muted-foreground">
            Já tem uma conta?{" "}
            <button
              type="button"
              onClick={() => navigate(LOGIN_PATH)}
              className="rounded font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Entrar
            </button>
          </p>
        </form>
      </Form>
    </AuthLayout>
  );
};

export default PsychologistSignUpPublic;
