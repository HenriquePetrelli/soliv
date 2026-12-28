import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { Resend } from "https://esm.sh/resend@2.0.0";
import { adminMfaSatisfied } from "../_shared/adminMfa.ts";
import { errorMessage } from '../_shared/errors.ts';
import { monitored } from "../_shared/monitoring.ts";
import { canApproveWithCrp, canResubmitRejected, CRP_APPROVAL_MAX_AGE_DAYS, CRP_MANUAL_MIN_NOTES, CRP_MAX_CHANGE_REQUESTS_30D, CRP_RESUBMIT_WINDOW_DAYS, crpStatusFromRow, parseCrp, rowMatchesCrp, sameCrp, sanitizeCfpRow, type RejectionKind } from "../_shared/crp.ts";
import { EMAIL_FROM } from "../_shared/email.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const resendKey = Deno.env.get('RESEND_API_KEY')!;

const supabase = createClient(supabaseUrl, supabaseKey);
const resend = new Resend(resendKey);


interface ApprovalRequest {
  psychologist_id: string;
}

interface RejectionRequest extends ApprovalRequest {
  rejection_reason?: string;
  /** corrigivel (padrão): pode reenviar o CRP por 90 dias. fraude: CPF/CRP impedidos por 12 meses. */
  rejection_kind?: RejectionKind;
}

// Nome e motivo vêm de texto livre (do psicólogo e do admin): escapar antes de pôr no HTML do e-mail.
const escapeHtml = (value: unknown): string =>
  String(value ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!
  ));

const generateApprovalEmail = (name: string) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Cadastro Aprovado - Veliv</title>
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
  <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
    <h1 style="color: #4CAF50;">Parabéns! Seu cadastro foi aprovado!</h1>
    
    <p>Olá, ${escapeHtml(name)}!</p>
    
    <p>Temos o prazer de informar que seu cadastro como psicólogo na plataforma Veliv foi <strong>aprovado</strong>!</p>
    
    <p>Agora você pode:</p>
    <ul>
      <li>Acessar o painel do psicólogo</li>
      <li>Configurar sua disponibilidade</li>
      <li>Atender consultas de emergência</li>
      <li>Agendar consultas com pacientes</li>
    </ul>
    
    <p>Seja bem-vindo à nossa equipe!</p>
    
    <p>Atenciosamente,<br>Equipe Veliv</p>
  </div>
</body>
</html>
`;

const generateRejectionEmail = (name: string, reason: string | undefined, kind: RejectionKind) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Cadastro não aprovado - Veliv</title>
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
  <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
    <h1 style="color: #f44336;">Cadastro não aprovado</h1>
    
    <p>Olá, ${escapeHtml(name)}!</p>
    
    <p>Infelizmente, seu cadastro como psicólogo na plataforma Veliv não foi aprovado neste momento.</p>
    
    ${reason ? `<p><strong>Motivo:</strong> ${escapeHtml(reason)}</p>` : ''}
    
    ${kind === 'corrigivel'
      ? `<p>Se você regularizou o CRP (ou enviou o documento errado), entre no app com o seu e-mail e senha e use <strong>Reenviar CRP</strong> em até ${CRP_RESUBMIT_WINDOW_DAYS} dias. Depois desse prazo, os dados do cadastro são apagados.</p>`
      : '<p>Este cadastro não pode ser reenviado.</p>'}
    
    <p>Se tiver dúvidas, entre em contato conosco.</p>
    
    <p>Atenciosamente,<br>Equipe Veliv</p>
  </div>
</body>
</html>
`;

const generatePendingEmail = (name: string) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Cadastro recebido - Veliv</title>
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
  <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
    <h1 style="color: #2196F3;">Cadastro recebido com sucesso!</h1>
    
    <p>Olá, ${escapeHtml(name)}!</p>
    
    <p>Recebemos seu cadastro como psicólogo na plataforma Veliv.</p>
    
    <p>Seus dados estão sendo analisados por nossa equipe. Você receberá uma resposta em até 48 horas.</p>
    
    <p>Obrigado por seu interesse em fazer parte da nossa plataforma!</p>
    
    <p>Atenciosamente,<br>Equipe Veliv</p>
  </div>
</body>
</html>
`;

const validateInput = (data: Record<string, unknown>, requiredFields: string[]) => {
  for (const field of requiredFields) {
    if (!data[field]) {
      throw new Error(`Campo obrigatório ausente: ${field}`);
    }
  }
};

const checkSuperAdminPermission = async (userId: string) => {
  const { data, error } = await supabase.rpc('is_super_admin', { user_id_param: userId });
  if (error) throw new Error('Erro ao verificar permissões');
  return data === true;
};

const handler = async (req: Request): Promise<Response> => {
  console.log('Recebida requisição:', req.method, new URL(req.url).pathname);
  
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      throw new Error('Token de autorização ausente');
    }

    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      throw new Error('Token inválido');
    }

    const url = new URL(req.url);
    const action = url.searchParams.get('action');

    // Registrar novo psicólogo
    //
    // Esta função grava com a service role, que pula o gatilho
    // a_guard_psychologist_client_write. Antes o corpo da requisição ia
    // inteiro para o insert: qualquer conta logada podia mandar
    // `approved: true` / `approval_status: 'approved'` e virar psicólogo
    // aprovado (com acesso à fila do SOS), ou cadastrar outro `user_id`, e o
    // e-mail de confirmação ia para qualquer endereço, com HTML do atacante.
    // Agora: só a própria conta, só os campos do formulário, sempre pendente.
    if (req.method === 'POST' && action === 'register') {
      const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
      if (!body || typeof body !== 'object') throw new Error('Corpo da requisição inválido');

      if (body.user_id !== undefined && body.user_id !== user.id) {
        throw new Error('Você só pode cadastrar a sua própria conta');
      }
      if (!user.email) throw new Error('Conta sem e-mail');

      const text = (key: string, max: number, required = false): string | null => {
        const value = body[key];
        if (value === undefined || value === null || value === '') {
          if (required) throw new Error(`Campo obrigatório ausente: ${key}`);
          return null;
        }
        if (typeof value !== 'string' || value.trim().length === 0 || value.length > max) {
          throw new Error(`Campo inválido: ${key}`);
        }
        return value.trim();
      };

      // Os dois anexos são obrigatórios: documento do CRP e identidade ou CNH.
      const documentLink = (key: string): string => {
        const link = text(key, 2048, true)!;
        if (/^[a-z][a-z0-9+.-]*:/i.test(link) && !/^https:\/\//i.test(link)) {
          throw new Error(`Campo inválido: ${key}`);
        }
        return link;
      };
      const documentUrl = documentLink('document_url');
      const identityDocumentUrl = documentLink('identity_document_url');

      const insertData = {
        user_id: user.id,
        email: user.email,
        full_name: text('full_name', 200, true),
        crp_number: text('crp_number', 30, true),
        cpf: text('cpf', 20),
        specialization: text('specialization', 200),
        bio: text('bio', 5000),
        state: text('state', 50),
        city: text('city', 100),
        address: text('address', 300),
        document_url: documentUrl,
        identity_document_url: identityDocumentUrl,
        approved: false,
        approval_status: 'pending',
        is_blocked: false,
        submitted_at: new Date().toISOString(),
      };

      const { data: existingProfile } = await supabase
        .from('profiles')
        .select('user_type')
        .eq('user_id', user.id)
        .maybeSingle();

      if (existingProfile?.user_type === 'patient') {
        throw new Error('Usuários já cadastrados como pacientes não podem se registrar como psicólogos');
      }

      const { data: existingOwn } = await supabase
        .from('psychologists')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle();
      if (existingOwn) {
        throw new Error('Esta conta já tem um cadastro de psicólogo');
      }

      // Mensagem única para CRP/CPF repetidos: não revela qual dado já existe.
      const duplicateChecks = [
        supabase.from('psychologists').select('id').eq('crp_number', insertData.crp_number).limit(1),
        supabase.from('psychologists').select('id').eq('email', insertData.email).limit(1),
        ...(insertData.cpf ? [supabase.from('psychologists').select('id').eq('cpf', insertData.cpf).limit(1)] : []),
      ];
      const duplicates = await Promise.all(duplicateChecks);
      // Recusa por fraude nos últimos 12 meses: mesma mensagem (não revela o motivo).
      const { data: signupBlocked } = await supabase.rpc('psychologist_signup_blocked', {
        p_cpf: insertData.cpf,
        p_crp: insertData.crp_number,
      });
      if (signupBlocked === true) {
        throw new Error('Já existe um cadastro com estes dados (CRP, CPF ou e-mail).');
      }
      if (duplicates.some((r) => (r.data ?? []).length > 0)) {
        throw new Error('Já existe um cadastro com estes dados (CRP, CPF ou e-mail).');
      }

      const { data, error } = await supabase
        .from('psychologists')
        .insert([insertData])
        .select('id, full_name, approval_status')
        .single();

      if (error) throw error;

      const { error: regError } = await supabase
        .from('psychologist_registrations')
        .insert({
          user_id: user.id,
          status: 'pending',
          submitted_at: new Date().toISOString()
        });

      if (regError) {
        console.error('Erro ao criar registro de aprovação:', regError);
      }

      await resend.emails.send({
        from: EMAIL_FROM,
        to: [user.email],
        subject: 'Cadastro recebido - Veliv',
        html: generatePendingEmail(insertData.full_name ?? ''),
      });

      console.log('Psicólogo registrado com sucesso:', data.id);

      return new Response(JSON.stringify({
        success: true,
        data: data,
        message: 'Cadastro realizado com sucesso! Você receberá um email com atualizações.'
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 201,
      });
    }

    // Reenviar ou trocar o CRP (o próprio psicólogo)
    //
    // - cadastro recusado como corrigível: volta para análise (até 90 dias da
    //   recusa e no máximo 3 reenvios);
    // - cadastro aprovado: com número novo é troca (mudança de região): sem
    //   SOS e sem pedidos novos até o admin conferir; as consultas já marcadas
    //   seguem por 3 dias úteis (o banco calcula). Com o mesmo número é
    //   reenvio (ex.: regularizou a anuidade): fica pendente para o admin
    //   conferir de novo no CFP;
    // - cadastro ainda em análise: atualiza o CRP e o documento.
    // O documento já foi enviado pelo app para a pasta da própria conta.
    if (req.method === 'POST' && action === 'crp-resubmit') {
      const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
      const crpNumber = typeof body?.crp_number === 'string' ? body.crp_number.trim() : '';
      const documentUrl = typeof body?.document_url === 'string' ? body.document_url.trim() : '';
      if (!crpNumber || crpNumber.length > 30 || !parseCrp(crpNumber)?.region) {
        throw new Error('Informe o CRP com a região, no formato 08/09958.');
      }
      // Só um documento da pasta da própria conta no bucket "documents".
      const escapedBase = supabaseUrl.replace(/[.*+?^$|()[\]{}\\]/g, '\\$&');
      const ownDocument = new RegExp(`^${escapedBase}/storage/v1/object/public/documents/${user.id}/[A-Za-z0-9._-]+$`);
      if (!documentUrl || documentUrl.length > 2048 || !ownDocument.test(documentUrl)) {
        throw new Error('Envie o documento do CRP (PDF, JPG ou PNG).');
      }

      const { data: psych, error: psychError } = await supabase
        .from('psychologists')
        .select('id, user_id, full_name, email, cpf, crp_number, approval_status, rejection_kind, rejected_at, reviewed_at, crp_resubmissions')
        .eq('user_id', user.id)
        .maybeSingle();
      if (psychError) throw psychError;
      if (!psych) throw new Error('Cadastro de psicólogo não encontrado.');

      // CRP de outra conta ou impedido por fraude: mesma mensagem.
      const [{ data: others }, { data: blocked }] = await Promise.all([
        supabase.from('psychologists').select('id, crp_number').neq('id', psych.id).ilike('crp_number', `%${parseCrp(crpNumber)!.registration}%`),
        supabase.rpc('psychologist_signup_blocked', { p_cpf: psych.cpf, p_crp: crpNumber }),
      ]);
      if (blocked === true || (others ?? []).some((o: { crp_number: string }) => sameCrp(o.crp_number, crpNumber))) {
        throw new Error('Este CRP não pode ser usado. Fale com o suporte.');
      }

      const now = new Date().toISOString();
      const sameNumber = sameCrp(psych.crp_number, crpNumber);
      let kind: 'reenvio_cadastro' | 'troca' | 'reenvio';
      let updates: Record<string, unknown>;

      if (psych.approval_status === 'rejected') {
        const check = canResubmitRejected({
          rejection_kind: psych.rejection_kind,
          rejected_at: psych.rejected_at ?? psych.reviewed_at,
          crp_resubmissions: psych.crp_resubmissions,
        });
        if (!check.ok) throw new Error(check.reason);
        kind = 'reenvio_cadastro';
        updates = {
          approval_status: 'pending',
          approved: false,
          crp_number: crpNumber,
          document_url: documentUrl,
          submitted_at: now,
          rejection_reason: null,
          rejection_kind: null,
          rejected_at: null,
          reviewed_at: null,
          reviewed_by: null,
          crp_resubmissions: (psych.crp_resubmissions ?? 0) + 1,
          crp_change_requested_at: now,
        };
      } else if (psych.approval_status === 'approved') {
        const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
        const { count } = await supabase
          .from('crp_change_requests')
          .select('id', { count: 'exact', head: true })
          .eq('psychologist_id', psych.id)
          .gte('created_at', since);
        if ((count ?? 0) >= CRP_MAX_CHANGE_REQUESTS_30D) {
          throw new Error('Você já enviou o CRP várias vezes neste mês. Aguarde a conferência ou fale com o suporte.');
        }
        kind = sameNumber ? 'reenvio' : 'troca';
        updates = {
          document_url: documentUrl,
          crp_change_requested_at: now,
          crp_pending_reason: kind,
          ...(sameNumber ? {} : { crp_number: crpNumber, crp_previous_number: psych.crp_number }),
        };
      } else {
        kind = 'reenvio_cadastro';
        updates = { crp_number: crpNumber, document_url: documentUrl, submitted_at: now, crp_change_requested_at: now };
      }

      // Pedido anterior ainda aberto fica substituído por este.
      await supabase
        .from('crp_change_requests')
        .update({ resolved_at: now, resolution: 'substituido' })
        .eq('psychologist_id', psych.id)
        .is('resolved_at', null);

      const { data: updated, error: updateError } = await supabase
        .from('psychologists')
        .update(updates)
        .eq('id', psych.id)
        .select('id, approval_status, crp_number, crp_access, crp_scheduled_grace_until, crp_pending_reason')
        .single();
      if (updateError) throw updateError;

      const { error: requestError } = await supabase.from('crp_change_requests').insert({
        psychologist_id: psych.id,
        user_id: user.id,
        kind,
        previous_crp: psych.crp_number,
        new_crp: crpNumber,
        document_url: documentUrl,
      });
      if (requestError) console.error('Erro ao registrar o pedido de CRP:', requestError);

      if (kind === 'reenvio_cadastro' && psych.approval_status === 'rejected') {
        await supabase
          .from('psychologist_registrations')
          .update({ status: 'pending', submitted_at: now, rejected_at: null, rejection_reason: null, reviewed_at: null, reviewed_by: null })
          .eq('user_id', user.id);
      }
      if (!sameNumber) {
        await supabase.from('profiles').update({ crp: crpNumber }).eq('user_id', user.id);
      }

      try {
        await resend.emails.send({
          from: EMAIL_FROM,
          to: [psych.email],
          subject: 'CRP recebido - Veliv',
          html: generatePendingEmail(psych.full_name ?? ''),
        });
      } catch (emailError) {
        console.error('Falha ao enviar e-mail do reenvio:', emailError);
      }

      return new Response(JSON.stringify({ success: true, kind, data: updated }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Verificar permissões de admin para outras operações
    // Também exige a verificação em duas etapas (token aal2).
    const isAdmin = (await checkSuperAdminPermission(user.id)) && (await adminMfaSatisfied(authHeader));
    if (!isAdmin) {
      throw new Error('Acesso negado. Apenas administradores podem realizar esta operação.');
    }

    // Buscar psicólogos pendentes
    if (req.method === 'GET' && action === 'pending') {
      const { data, error } = await supabase
        .from('psychologists')
        .select(`
          id,
          full_name,
          email,
          crp_number,
          specialization,
          bio,
          submitted_at,
          documents,
          approval_status,
          pix_key,
          pix_type,
          is_blocked,
          blocked_until,
          blocked_reason,
          blocked_at
        `)
        .eq('approval_status', 'pending')
        .order('submitted_at', { ascending: true });
      
      if (error) throw error;
      
      return new Response(JSON.stringify({ success: true, data }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Buscar todos os psicólogos
    if (req.method === 'GET' && action === 'all') {
      const { data, error } = await supabase
        .from('psychologists')
        .select(`
          id,
          full_name,
          email,
          cpf,
          crp_number,
          specialization,
          bio,
          state,
          document_url,
          identity_document_url,
          submitted_at,
          documents,
          approval_status,
          pix_key,
          pix_type,
          is_blocked,
          blocked_until,
          blocked_reason,
          blocked_at,
          crp_status,
          crp_situacao,
          crp_verified_at,
          crp_access,
          crp_grace_until,
          crp_scheduled_grace_until,
          crp_pending_reason,
          crp_previous_number,
          crp_change_requested_at,
          crp_resubmissions,
          rejection_kind,
          rejection_reason,
          rejected_at
        `)
        .order('submitted_at', { ascending: false });
      
      if (error) throw error;
      
      return new Response(JSON.stringify({ success: true, data }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Buscar psicólogo específico
    if (req.method === 'GET' && url.searchParams.get('id')) {
      const psychologistId = url.searchParams.get('id');
      
      const { data, error } = await supabase
        .from('psychologists')
        .select('*')
        .eq('id', psychologistId)
        .single();
      
      if (error) throw error;
      
      return new Response(JSON.stringify({ success: true, data }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Aprovar psicólogo
    if (req.method === 'POST' && action === 'approve') {
      const { psychologist_id }: ApprovalRequest = await req.json();

      validateInput({ psychologist_id }, ['psychologist_id']);

      // Buscar dados do psicólogo antes da aprovação
      const { data: psychologist, error: fetchError } = await supabase
        .from('psychologists')
        .select('*')
        .eq('id', psychologist_id)
        .single();

      if (fetchError || !psychologist) {
        throw new Error('Psicólogo não encontrado');
      }

      // Só aprova com o CRP ATIVO no CFP numa consulta recente.
      if (!canApproveWithCrp(psychologist)) {
        throw new Error(
          `Confira o CRP no site do CFP antes de aprovar: ele precisa estar ATIVO numa consulta dos últimos ${CRP_APPROVAL_MAX_AGE_DAYS} dias.`,
        );
      }

      // Usar função RPC para aprovação. admin_id vem do usuário já
      // verificado (user.id), nunca do corpo da requisição — do contrário
      // qualquer admin poderia atribuir a aprovação a outro admin no
      // registro permanente de auditoria (reviewed_by).
      const { error: approvalError } = await supabase.rpc('handle_psychologist_approval', {
        psychologist_id: psychologist_id,
        admin_id: user.id
      });
      
      if (approvalError) throw approvalError;

      // Registro na Auditoria do painel (antes aprovar e recusar não apareciam).
      await supabase.from('admin_audit_log').insert({
        admin_id: user.id,
        action: 'approve_psychologist',
        target_type: 'psychologist',
        target_id: psychologist.user_id ?? null,
        target_name: psychologist.full_name ?? null,
        details: {},
      });

      // Enviar email de aprovação. A aprovação já valeu: falha no e-mail não
      // vira erro para o admin (antes ele via "erro" e tentava de novo).
      try {
        await resend.emails.send({
          from: EMAIL_FROM,
          to: [psychologist.email],
          subject: 'Cadastro aprovado - Veliv',
          html: generateApprovalEmail(psychologist.full_name),
        });
      } catch (emailError) {
        console.error('Falha ao enviar e-mail de aprovação:', emailError);
      }
      
      console.log('Psicólogo aprovado com sucesso:', psychologist_id);
      
      return new Response(JSON.stringify({ 
        success: true, 
        message: 'Psicólogo aprovado com sucesso!' 
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Guardar a consulta do CRP no CFP (antes da aprovação ou de rotina).
    // Corpo: { psychologist_id, row: linha da tabela do CFP ou null quando o
    // CRP não aparece na busca, notes? }. O status sai da linha (ATIVO ou
    // não), nunca do corpo, e a linha tem de ser do CRP cadastrado.
    if (req.method === 'POST' && action === 'crp-verify') {
      const body = await req.json() as { psychologist_id?: unknown; row?: unknown; notes?: unknown };
      const psychologistId = typeof body.psychologist_id === 'string' ? body.psychologist_id : '';
      validateInput({ psychologist_id: psychologistId }, ['psychologist_id']);

      const row = body.row == null ? null : sanitizeCfpRow(body.row);
      if (body.row != null && !row) throw new Error('Linha do CFP inválida');
      const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 1000) || null : null;

      const { data: psychologist, error: fetchError } = await supabase
        .from('psychologists')
        .select('id, user_id, full_name, crp_number, approval_status')
        .eq('id', psychologistId)
        .single();
      if (fetchError || !psychologist) throw new Error('Psicólogo não encontrado');

      if (row && !rowMatchesCrp(row, psychologist.crp_number)) {
        throw new Error(`O registro do CFP (${row.regiao} ${row.registro}) não é o CRP cadastrado (${psychologist.crp_number}).`);
      }

      const status = crpStatusFromRow(row);
      const context = psychologist.approval_status === 'pending' ? 'aprovacao' : 'rotina';
      const verifiedAt = new Date().toISOString();

      const { error: historyError } = await supabase.from('crp_verifications').insert({
        psychologist_id: psychologist.id,
        crp_number: psychologist.crp_number,
        status,
        context,
        cfp_situacao: row?.situacao || null,
        cfp_nome: row?.nome || null,
        cfp_regiao: row?.regiao || null,
        cfp_registro: row?.registro || null,
        cfp_inscricao: row?.inscricao || null,
        notes,
        verified_by: user.id,
        verified_at: verifiedAt,
      });
      if (historyError) throw historyError;

      const { data: updated, error: updateError } = await supabase
        .from('psychologists')
        .update({
          crp_status: status,
          crp_situacao: row?.situacao || null,
          crp_verified_at: verifiedAt,
          crp_verified_by: user.id,
        })
        .eq('id', psychologist.id)
        .select('*')
        .single();
      if (updateError) throw updateError;

      await supabase.from('admin_audit_log').insert({
        admin_id: user.id,
        action: 'verify_psychologist_crp',
        target_type: 'psychologist',
        target_id: psychologist.user_id ?? null,
        target_name: psychologist.full_name ?? null,
        details: { status, context, cfp_situacao: row?.situacao ?? null },
      });

      return new Response(JSON.stringify({ success: true, data: updated }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Confirmação manual do CRP como ATIVO: o admin conferiu no site do CFP
    // sem o atalho do navegador (atalho não instalado, CFP mudou a página,
    // consulta feita por telefone/e-mail ao CRP regional etc.).
    // Corpo: { psychologist_id, notes } — a justificativa é obrigatória e fica
    // no histórico e na Auditoria, marcada como "manual".
    if (req.method === 'POST' && action === 'crp-manual') {
      const body = await req.json() as { psychologist_id?: unknown; notes?: unknown };
      const psychologistId = typeof body.psychologist_id === 'string' ? body.psychologist_id : '';
      validateInput({ psychologist_id: psychologistId }, ['psychologist_id']);

      const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 1000) : '';
      if (notes.length < CRP_MANUAL_MIN_NOTES) {
        throw new Error(`Descreva como o CRP foi conferido (mínimo de ${CRP_MANUAL_MIN_NOTES} caracteres).`);
      }

      const { data: psychologist, error: fetchError } = await supabase
        .from('psychologists')
        .select('id, user_id, full_name, crp_number, approval_status')
        .eq('id', psychologistId)
        .single();
      if (fetchError || !psychologist) throw new Error('Psicólogo não encontrado');
      if (!parseCrp(psychologist.crp_number)) {
        throw new Error('O CRP cadastrado não tem número legível. Corrija o cadastro antes de confirmar.');
      }

      const context = psychologist.approval_status === 'pending' ? 'aprovacao' : 'rotina';
      const verifiedAt = new Date().toISOString();

      const { error: historyError } = await supabase.from('crp_verifications').insert({
        psychologist_id: psychologist.id,
        crp_number: psychologist.crp_number,
        status: 'ativo',
        context,
        method: 'manual',
        cfp_situacao: 'ATIVO',
        notes,
        verified_by: user.id,
        verified_at: verifiedAt,
      });
      if (historyError) throw historyError;

      const { data: updated, error: updateError } = await supabase
        .from('psychologists')
        .update({
          crp_status: 'ativo',
          crp_situacao: 'ATIVO',
          crp_verified_at: verifiedAt,
          crp_verified_by: user.id,
        })
        .eq('id', psychologist.id)
        .select('*')
        .single();
      if (updateError) throw updateError;

      await supabase.from('admin_audit_log').insert({
        admin_id: user.id,
        action: 'verify_psychologist_crp',
        target_type: 'psychologist',
        target_id: psychologist.user_id ?? null,
        target_name: psychologist.full_name ?? null,
        details: { status: 'ativo', context, method: 'manual', notes },
      });

      return new Response(JSON.stringify({ success: true, data: updated }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Rejeitar psicólogo
    if (req.method === 'POST' && action === 'reject') {
      const { psychologist_id, rejection_reason, rejection_kind: rawKind }: RejectionRequest = await req.json();

      validateInput({ psychologist_id }, ['psychologist_id']);
      const rejectionKind: RejectionKind = rawKind === 'fraude' ? 'fraude' : 'corrigivel';
      if (rejectionKind === 'fraude' && String(rejection_reason ?? '').trim().length < 10) {
        throw new Error('Recusa por fraude exige o motivo (pelo menos 10 caracteres).');
      }

      // Buscar dados do psicólogo antes da rejeição
      const { data: psychologist, error: fetchError } = await supabase
        .from('psychologists')
        .select('*')
        .eq('id', psychologist_id)
        .single();

      if (fetchError || !psychologist) {
        throw new Error('Psicólogo não encontrado');
      }

      // Usar função RPC para rejeição. admin_id vem do usuário já
      // verificado (user.id), nunca do corpo da requisição — mesmo motivo
      // da correção em "approve" acima.
      const { error: rejectionError } = await supabase.rpc('handle_psychologist_rejection', {
        psychologist_id: psychologist_id,
        admin_id: user.id,
        rejection_reason: rejection_reason || null,
        rejection_kind: rejectionKind,
      });
      
      if (rejectionError) throw rejectionError;

      await supabase.from('admin_audit_log').insert({
        admin_id: user.id,
        action: 'reject_psychologist',
        target_type: 'psychologist',
        target_id: psychologist.user_id ?? null,
        target_name: psychologist.full_name ?? null,
        details: { kind: rejectionKind, ...(rejection_reason ? { reason: String(rejection_reason).slice(0, 1000) } : {}) },
      });

      // Enviar email de rejeição (a recusa já valeu; falha no e-mail não vira erro).
      try {
        await resend.emails.send({
          from: EMAIL_FROM,
          to: [psychologist.email],
          subject: 'Cadastro não aprovado - Veliv',
          html: generateRejectionEmail(psychologist.full_name, rejection_reason, rejectionKind),
        });
      } catch (emailError) {
        console.error('Falha ao enviar e-mail de recusa:', emailError);
      }
      
      console.log('Psicólogo rejeitado:', psychologist_id);
      
      return new Response(JSON.stringify({ 
        success: true, 
        message: 'Psicólogo rejeitado com sucesso!' 
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ 
      error: 'Ação não encontrada' 
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 400,
    });

  } catch (error: unknown) {
    console.error('Erro na função:', error);
    return new Response(JSON.stringify({ 
      error: errorMessage(error) || 'Erro interno do servidor' 
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
};

serve(monitored("psychologist-management", handler));