import { useState, useEffect, useRef } from "react";
import { LOGIN_PATH } from '@/lib/authPaths';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Eye, EyeOff, AlertCircle, Building2, Loader2, Lock } from "lucide-react";
import { AuthHeading, FormSection } from "@/components/auth/AuthLayout";
import MultiSelectModal from "./ui/multi-select-modal";
import { SINTOMAS, SINTOMA_GRUPOS } from "@/data/sintomas";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { validateCPF } from "@/utils/cpf";
import { formatCrpInput, isValidCrpFormat } from "@/lib/crpVerification";
import LegalConsents from "@/components/legal/LegalConsents";
import { EMPTY_CONSENTS, allConsentsGiven, consentKeysFor } from "@/components/legal/consents";
import { signupAcceptanceMetadata } from "@/lib/legal";
import { joinErrorMessage, normalizeInviteCode, type JoinErrorCode } from "@/lib/organizations";
import { passwordProblem, PASSWORD_HINT } from '@/lib/password';
import { formatPhone, isValidPhone, phoneDigits } from '@/lib/phone';
import { findCity, findStateAbbreviation } from '@/lib/placeMatch';
import AddressAutofillInputs from '@/components/AddressAutofillInputs';
import { getAuthErrorMessage } from '@/utils/errorMessage';
import SignupInviteCodeField from '@/components/SignupInviteCodeField';
import { checkSignupInviteCode, signupInviteErrorMessage, signupInviteMetadata, useSignupInviteRequired } from '@/lib/signupInvite';

interface SignUpFormProps {
  userType: "patient" | "psychologist";
}

interface State {
  abbreviation: string;
  name: string;
}

interface City {
  name: string;
}

const SignUpForm = ({ userType }: SignUpFormProps) => {
const [formData, setFormData] = useState({
  name: "",
  email: "",
  cpf: "",
  state: "",
  city: "",
  phone: "",
  sintomas: [] as string[],
  password: "",
  confirmPassword: "",
  // Psychologist fields
  crp: "",
  specialty: "",
});

  const [states, setStates] = useState<State[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<{ [key: string]: boolean }>({});
  const [showErrorAlert, setShowErrorAlert] = useState(false);
  const [isSintomasModalOpen, setIsSintomasModalOpen] = useState(false);
  const [consents, setConsents] = useState(EMPTY_CONSENTS);
  const [showConsentErrors, setShowConsentErrors] = useState(false);
  // B2B: código da empresa (opcional). O banco aplica no momento do cadastro.
  const [showCompanyCode, setShowCompanyCode] = useState(false);
  const [companyCode, setCompanyCode] = useState("");
  const [companyCheck, setCompanyCheck] = useState<{ valid: boolean; message: string } | null>(null);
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

  const checkCompanyCode = async (): Promise<boolean> => {
    const code = normalizeInviteCode(companyCode);
    if (!code) {
      setCompanyCheck(null);
      return true;
    }
    const { data, error } = await supabase.rpc('check_organization_code', { p_code: code });
    const result = data as unknown as { valid: boolean; error?: JoinErrorCode; organization?: string; tier?: string; domain?: string | null } | null;
    if (error || !result) {
      setCompanyCheck({ valid: false, message: 'Não foi possível conferir o código agora.' });
      return false;
    }
    if (!result.valid) {
      setCompanyCheck({ valid: false, message: joinErrorMessage({ error: result.error }) });
      return false;
    }
    if (result.domain && !formData.email.toLowerCase().endsWith(`@${result.domain}`)) {
      setCompanyCheck({ valid: false, message: joinErrorMessage({ error: 'domain_mismatch', domain: result.domain }) });
      return false;
    }
    setCompanyCheck({ valid: true, message: `Plano ${result.tier} pela ${result.organization}` });
    return true;
  };
  const navigate = useNavigate();

  const isPatient = userType === "patient";
  const title = isPatient ? "Cadastro do Paciente" : "Cadastro do Psicólogo";

  // Fetch Brazilian states on component mount
  useEffect(() => {
    const fetchStates = async () => {
      try {
        const { data, error } = await supabase
          .from('brazilian_states')
          .select('abbreviation, name')
          .order('name');
        
        if (error) throw error;
        setStates(data || []);
        // Estado vindo do preenchimento automático antes da lista chegar.
        const autofilled = findStateAbbreviation(data || [], pendingState.current);
        if (autofilled) {
          pendingState.current = null;
          setFormData(prev => (prev.state ? prev : { ...prev, state: autofilled }));
        }
      } catch (error) {
        console.error('Error fetching states:', error);
        toast.error('Erro ao carregar estados');
      }
    };

    if (isPatient) {
      fetchStates();
    }
  }, [isPatient]);

  // Fetch cities when state changes
  useEffect(() => {
    let cancelled = false;
    const fetchCities = async () => {
      if (!formData.state) {
        setCities([]);
        return;
      }

      try {
        const { data, error } = await supabase
          .from('brazilian_cities')
          .select('name')
          .eq('state', formData.state)
          .order('name');
        
        if (error) throw error;
        if (cancelled) return; // o estado mudou enquanto a lista baixava
        const list = data || [];
        setCities(list);
        // Mantém a cidade se ela existe no estado; senão usa a do
        // preenchimento automático (que chega antes da lista); senão limpa.
        const autofilled = findCity(list, pendingCity.current);
        pendingCity.current = null;
        setFormData(prev => {
          const city = findCity(list, prev.city) ?? autofilled ?? '';
          return city === prev.city ? prev : { ...prev, city };
        });
      } catch (error) {
        console.error('Error fetching cities:', error);
        toast.error('Erro ao carregar cidades');
      }
    };

    if (isPatient && formData.state) {
      fetchCities();
    }
    return () => {
      cancelled = true;
    };
  }, [formData.state, isPatient]);

  // Preenchimento automático do navegador (endereço salvo).
  const pendingState = useRef<string | null>(null);
  const pendingCity = useRef<string | null>(null);
  const handleAutofillState = (value: string) => {
    const abbreviation = findStateAbbreviation(states, value);
    if (abbreviation) handleInputChange('state', abbreviation);
    else pendingState.current = value;
  };
  const handleAutofillCity = (value: string) => {
    const city = findCity(cities, value);
    if (city) handleInputChange('city', city);
    else pendingCity.current = value;
  };

  // Função para aplicar máscara no CPF
  const formatCPF = (value: string) => {
    const cpf = value.replace(/\D/g, '');
    return cpf
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d{1,2})/, '$1-$2')
      .replace(/(-\d{2})\d+?$/, '$1');
  };

  const handleInputChange = (field: string, value: string | string[]) => {
    // Aplicar máscaras para strings
    if (typeof value === 'string') {
      if (field === 'cpf') {
        value = formatCPF(value);
      } else if (field === 'phone') {
        value = formatPhone(value);
      } else if (field === 'crp') {
        value = formatCrpInput(value);
      }
    }
    
    setFormData(prev => ({ ...prev, [field]: value }));
    // Trocar o estado não apaga a cidade na hora: quando a lista do novo
    // estado chega, a cidade some só se não existir nele (ver fetchCities).
    
    // Limpar erro do campo quando o usuário começar a digitar
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: false }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setShowErrorAlert(false);
    
    try {
      const newErrors: { [key: string]: boolean } = {};
      
      // Validar campos obrigatórios
      if (!formData.name) newErrors.name = true;
      if (!formData.email) newErrors.email = true;
      if (!formData.password) newErrors.password = true;
      if (!formData.confirmPassword) newErrors.confirmPassword = true;
      
      if (isPatient) {
        if (!formData.cpf) newErrors.cpf = true;
        if (!formData.state) newErrors.state = true;
        if (!formData.city) newErrors.city = true;
        if (!isValidPhone(formData.phone)) newErrors.phone = true;
        if (!formData.sintomas || formData.sintomas.length === 0) newErrors.sintomas = true;
        
        // Validar CPF se preenchido
        if (formData.cpf && !validateCPF(formData.cpf)) {
          newErrors.cpf = true;
          toast.error("CPF inválido");
          setErrors(newErrors);
          setShowErrorAlert(true);
          return;
        }

        if (formData.phone && !isValidPhone(formData.phone)) {
          toast.error("Digite um telefone válido com DDD.");
          setErrors(newErrors);
          setShowErrorAlert(true);
          return;
        }
      } else {
        if (!formData.cpf) newErrors.cpf = true;
        if (!isValidCrpFormat(formData.crp)) newErrors.crp = true;
        if (!formData.specialty) newErrors.specialty = true;
      }

      // Se há erros, mostrar alert e marcar campos
      if (Object.keys(newErrors).length > 0) {
        setErrors(newErrors);
        setShowErrorAlert(true);
        return;
      }

      if (!(await checkInviteCode())) {
        toast.error("Confira o código de convite para criar a conta.");
        return;
      }

      if (isPatient && companyCode.trim() && !(await checkCompanyCode())) {
        toast.error("Confira o código da empresa ou apague o campo para continuar.");
        return;
      }

      if (!allConsentsGiven(consents, consentKeysFor(userType))) {
        setShowConsentErrors(true);
        toast.error("Marque as confirmações de idade e de aceite para criar a conta.");
        return;
      }

      if (formData.password !== formData.confirmPassword) {
        toast.error("As senhas não coincidem");
        setErrors({ password: true, confirmPassword: true });
        return;
      }

      const weakPassword = passwordProblem(formData.password);
      if (weakPassword) {
        toast.error(weakPassword);
        setErrors({ password: true });
        return;
      }

      // Registro com Supabase Auth
      const redirectUrl = `${window.location.origin}${LOGIN_PATH}`;
      
      // Os dados do paciente vão junto com o cadastro e o banco cria tudo numa
      // operação só (antes era uma segunda chamada depois do login, que falhava
      // com a confirmação de e-mail ligada e deixava a conta pela metade).
      // O banco tira CPF, telefone e endereço dos dados do login depois de copiar.
      const { data, error } = await supabase.auth.signUp({
        email: formData.email.trim().toLowerCase(),
        password: formData.password,
        options: {
          emailRedirectTo: redirectUrl,
          data: {
            user_type: userType,
            full_name: formData.name,
            ...signupAcceptanceMetadata(userType),
            ...(inviteRequired ? signupInviteMetadata(inviteCode) : {}),
            ...(isPatient && normalizeInviteCode(companyCode) ? { organization_code: normalizeInviteCode(companyCode) } : {}),
            ...(isPatient
              ? {
                  cpf: formData.cpf.replace(/\D/g, ''),
                  state: formData.state,
                  city: formData.city,
                  phone: phoneDigits(formData.phone),
                  sintomas: formData.sintomas,
                }
              : {}),
          }
        }
      });

      if (error) {
        if (/database error saving new user/i.test(error.message)) {
          // Pode ser a última vaga da empresa ocupada entre a conferência e o envio.
          if (isPatient && normalizeInviteCode(companyCode) && !(await checkCompanyCode())) {
            toast.error("Confira o código da empresa ou apague o campo para continuar.");
            return;
          }
          toast.error(inviteRequired
            ? "Não foi possível criar a conta. Confira o código de convite; se este CPF já tem cadastro, entre com o e-mail dele ou recupere a senha."
            : "Não foi possível criar a conta. Se este CPF já tem cadastro, entre com o e-mail dele ou recupere a senha.");
        } else {
          toast.error(getAuthErrorMessage(error, "Não foi possível criar sua conta agora. Tente novamente em alguns instantes."));
        }
        console.error("SignUp error:", error);
        return;
      }

      if (!data.user) {
        toast.error("Erro ao criar conta. Tente novamente.");
        return;
      }

      // Com a confirmação de e-mail ligada, o Supabase não diz que o e-mail já
      // existe: devolve um usuário sem identidades e não cria nada. Antes a
      // tela mostrava "Conta criada!" e a pessoa esperava um e-mail que não vinha.
      if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        toast.error("Este e-mail já está cadastrado. Entre com ele ou recupere a senha.");
        setErrors({ email: true });
        return;
      }

      // O perfil e os dados do paciente são criados pelo banco junto com a
      // conta (gatilho handle_new_user).
      if (!isPatient) {
        // For psychologists, create a registration record
        try {
          const { error: registrationError } = await supabase
            .from('psychologist_registrations')
            .insert({
              user_id: data.user.id,
              status: 'pending',
            });

          if (registrationError) {
            console.error('Error creating psychologist registration:', registrationError);
          }

// Create profile for psychologist
const { error: profileError } = await supabase
  .from('profiles')
  .insert({
    user_id: data.user.id,
    user_type: 'psychologist',
    full_name: formData.name,
    cpf: formData.cpf.replace(/\D/g, ''),
    crp: formData.crp,
    specialty: formData.specialty,
  });

          if (profileError) {
            console.error('Error creating psychologist profile:', profileError);
          }
        } catch (regError) {
          console.error('Error creating psychologist registration:', regError);
        }
      }

      if (isPatient && !data.session) {
        // Confirmação de e-mail ligada: a conta está criada, falta confirmar.
        toast.success("Conta criada! Enviamos um link para o seu e-mail: confirme e depois entre com sua senha.", { duration: 8000 });
      } else if (isPatient) {
        toast.success(`Bem-vindo, ${formData.name}!`);
      } else {
        toast.success(`Cadastro enviado para análise, Dr.(a) ${formData.name}. Você receberá um email quando for aprovado.`);
      }

      // Com a conta já logada, vai direto para o app (antes esperava 2 s e
      // voltava para a tela de login). Sem sessão (confirmação de e-mail
      // ligada), volta para a tela de entrada.
      navigate(isPatient && data.session ? "/home" : "/", { replace: true });

    } catch (error) {
      toast.error("Erro ao criar conta. Tente novamente.");
      console.error("SignUp error:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const fieldClass = (invalid?: unknown) => `h-12 rounded-xl border-border bg-card text-base ${invalid ? 'border-destructive' : ''}`;

  const passwordToggle = (shown: boolean, toggle: () => void) => (
    <button
      type="button"
      onClick={toggle}
      aria-label={shown ? "Esconder a senha" : "Mostrar a senha"}
      aria-pressed={shown}
      className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {shown ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
    </button>
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <AuthHeading
        title={isPatient ? "Crie sua conta" : title}
        text={isPatient ? "Leva poucos minutos. Comece pelo plano grátis, sem cartão." : "Crie sua conta e comece sua jornada de bem-estar"}
        className="mb-2"
      />

      {showErrorAlert && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Preencha todos os campos obrigatórios corretamente.
          </AlertDescription>
        </Alert>
      )}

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

      <div className="space-y-8 sm:rounded-3xl sm:border sm:border-border sm:bg-card/70 sm:p-7 sm:shadow-sm">
        <FormSection step={1} title="Seus dados">
          <div className="space-y-2">
            <Label htmlFor="name" className="font-medium text-foreground">
              Nome completo
            </Label>
            <Input
              id="name"
              type="text"
              autoComplete="name"
              value={formData.name}
              onChange={(e) => handleInputChange("name", e.target.value)}
              placeholder="Como está no seu documento"
              required
              className={fieldClass(errors.name)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="email" className="font-medium text-foreground">
              {isPatient ? "E-mail" : "Email principal"}
            </Label>
            <Input
              id="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              value={formData.email}
              onChange={(e) => handleInputChange("email", e.target.value)}
              placeholder={isPatient ? "seu@email.com" : "profissional@email.com"}
              required
              className={fieldClass(errors.email)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="cpf" className="font-medium text-foreground">
                CPF
              </Label>
              <Input
                id="cpf"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={formData.cpf}
                onChange={(e) => handleInputChange("cpf", e.target.value)}
                placeholder="000.000.000-00"
                required
                className={fieldClass(errors.cpf)}
              />
            </div>

            {isPatient && (
              <div className="space-y-2">
                <Label htmlFor="phone" className="font-medium text-foreground">
                  Telefone
                </Label>
                <Input
                  id="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  value={formData.phone}
                  onChange={(e) => handleInputChange("phone", e.target.value)}
                  placeholder="(11) 99999-9999"
                  required
                  className={fieldClass(errors.phone)}
                />
              </div>
            )}
          </div>
        </FormSection>

        {isPatient && (
          <FormSection step={2} title="Onde você mora">
            <AddressAutofillInputs onState={handleAutofillState} onCity={handleAutofillCity} />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="state" className="font-medium text-foreground">
                  Estado
                </Label>
                <Select value={formData.state} onValueChange={(value) => handleInputChange("state", value)}>
                  <SelectTrigger id="state" className={fieldClass(errors.state)}>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {states.map((state) => (
                      <SelectItem key={state.abbreviation} value={state.abbreviation}>
                        {state.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="city" className="font-medium text-foreground">
                  Cidade
                </Label>
                <Select
                  value={formData.city}
                  onValueChange={(value) => handleInputChange("city", value)}
                  disabled={!formData.state}
                >
                  <SelectTrigger id="city" className={fieldClass(errors.city)}>
                    <SelectValue placeholder={formData.state ? "Selecione" : "Escolha o estado antes"} />
                  </SelectTrigger>
                  <SelectContent>
                    {cities.map((city, index) => (
                      <SelectItem key={index} value={city.name}>
                        {city.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </FormSection>
        )}

        {isPatient && (
          <FormSection
            step={3}
            title="O que você tem sentido?"
            hint="Escolha um ou mais. Isso ajuda o psicólogo a te atender melhor, e você pode mudar depois no Perfil."
          >
            <MultiSelectModal
              id="sintomas"
              options={[...SINTOMAS]}
              groups={SINTOMA_GRUPOS}
              selectedValues={formData.sintomas}
              onSelectionChange={(sintomas) => handleInputChange("sintomas", sintomas)}
              placeholder="Escolher sintomas"
              title="O que você tem sentido?"
              description="Marque tudo o que tem acontecido com você nas últimas semanas."
              noun={["sintoma", "sintomas"]}
              invalid={Boolean(errors.sintomas)}
              isOpen={isSintomasModalOpen}
              onOpenChange={setIsSintomasModalOpen}
            />
            {errors.sintomas && (
              <p className="text-sm text-destructive">
                Selecione pelo menos um sintoma
              </p>
            )}
          </FormSection>
        )}

        {!isPatient && (
          <FormSection title="Dados profissionais">
            <div className="space-y-2">
              <Label htmlFor="crp" className="font-medium text-foreground">
                Número do CRP
              </Label>
              <Input
                id="crp"
                type="text"
                value={formData.crp}
                inputMode="numeric"
                maxLength={9}
                onChange={(e) => handleInputChange("crp", e.target.value)}
                placeholder="Ex: 06/123456"
                required
                aria-invalid={Boolean(errors.crp)}
                aria-describedby="crp-hint"
                className={fieldClass(errors.crp)}
              />
              <p id="crp-hint" className={`text-xs ${errors.crp ? "text-destructive" : "text-muted-foreground"}`}>
                Região (01 a 24) e número de inscrição, como no seu documento do CRP.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="specialty" className="font-medium text-foreground">
                Especialidade(s)
              </Label>
              <Input
                id="specialty"
                type="text"
                value={formData.specialty}
                onChange={(e) => handleInputChange("specialty", e.target.value)}
                placeholder="Ex: Psicologia Clínica, Neuropsicologia"
                required
                className={fieldClass(errors.specialty)}
              />
            </div>
          </FormSection>
        )}

        <FormSection step={isPatient ? 4 : undefined} title="Crie uma senha" hint={PASSWORD_HINT}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="password" className="font-medium text-foreground">
                Senha
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={formData.password}
                  onChange={(e) => handleInputChange("password", e.target.value)}
                  placeholder="Sua senha"
                  required
                  className={`${fieldClass(errors.password)} pr-12`}
                />
                {passwordToggle(showPassword, () => setShowPassword(!showPassword))}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword" className="font-medium text-foreground">
                Confirmar senha
              </Label>
              <div className="relative">
                <Input
                  id="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={formData.confirmPassword}
                  onChange={(e) => handleInputChange("confirmPassword", e.target.value)}
                  placeholder="Repita a senha"
                  required
                  className={`${fieldClass(errors.confirmPassword)} pr-12`}
                />
                {passwordToggle(showConfirmPassword, () => setShowConfirmPassword(!showConfirmPassword))}
              </div>
            </div>
          </div>
        </FormSection>

        {isPatient && (
          <div className="space-y-2 border-t border-border/70 pt-6">
            {!showCompanyCode ? (
              <button
                type="button"
                onClick={() => setShowCompanyCode(true)}
                className="inline-flex items-center gap-2 rounded text-sm font-medium text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Building2 className="h-4 w-4" aria-hidden="true" />
                Tenho um código da empresa
              </button>
            ) : (
              <>
                <Label htmlFor="company-code" className="font-medium text-foreground">
                  Código da empresa (opcional)
                </Label>
                <Input
                  id="company-code"
                  value={companyCode}
                  onChange={(e) => {
                    setCompanyCode(e.target.value.toUpperCase());
                    setCompanyCheck(null);
                  }}
                  onBlur={() => void checkCompanyCode()}
                  autoComplete="off"
                  maxLength={20}
                  placeholder="Código enviado pelo RH"
                  className="h-12 rounded-xl border-border bg-card font-mono tracking-widest"
                />
                {companyCheck && (
                  <p role={companyCheck.valid ? undefined : 'alert'} className={`text-sm ${companyCheck.valid ? 'text-success' : 'text-destructive'}`}>
                    {companyCheck.message}
                  </p>
                )}
              </>
            )}
          </div>
        )}
      </div>

      <LegalConsents
        userType={userType}
        value={consents}
        onChange={setConsents}
        showErrors={showConsentErrors}
      />

      <Button
        type="submit"
        disabled={isLoading}
        className="h-12 w-full rounded-xl text-base font-semibold shadow-primary disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isLoading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> Criando conta...
          </>
        ) : (
          "Criar conta"
        )}
      </Button>

      <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
        <Lock className="h-3.5 w-3.5" aria-hidden="true" /> Seus dados são protegidos pela LGPD e você pode excluir a conta quando quiser.
      </p>

      <p className="text-center text-sm text-muted-foreground">
        Já tem uma conta?{" "}
        <button
          type="button"
          onClick={() => navigate(LOGIN_PATH)}
          className="rounded font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Entrar
        </button>
      </p>
    </form>
  );
};

export default SignUpForm;
