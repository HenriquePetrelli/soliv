import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useSubscription } from '@/contexts/SubscriptionContext';
import type { JoinResult } from '@/lib/organizations';
import { parsePlanTier, type PlanTier } from '@/lib/plans';

export interface CompanyBenefit {
  tier: PlanTier;
  organizationName: string;
  /** Último dia de acesso (inclui os 30 dias depois que o benefício termina). */
  endsOn: string | null;
  /**
   * A pessoa já saiu (ou foi desligada) e está nos 30 dias depois da saída:
   * ainda tem o plano, mas não há mais o que sair.
   */
  leaving: boolean;
}

/**
 * A pessoa digitou o código da empresa no cadastro? O banco usa esse código
 * (nos dados do usuário) para entrar na empresa ao criar a conta e de novo ao
 * confirmar o e-mail; não precisa pedir de novo.
 */
export const signupCompanyCode = (user: { user_metadata?: Record<string, unknown> } | null | undefined): string | null => {
  const code = user?.user_metadata?.organization_code;
  return typeof code === 'string' && code.trim() !== '' ? code.trim() : null;
};

/** Benefício da empresa (B2B) de quem está logado e as empresas que ele gerencia (RH). */
export const useCompanyBenefit = () => {
  const { user } = useAuth();
  const { checkSubscription } = useSubscription();
  const [benefit, setBenefit] = useState<CompanyBenefit | null>(null);
  const [managedOrganizationIds, setManagedOrganizationIds] = useState<string[]>([]);
  // Já foi colaborador de alguma empresa (mesmo que tenha saído ou sido desligado)?
  const [everMember, setEverMember] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user?.id) {
      setLoading(false);
      return;
    }
    const [entitlement, memberships] = await Promise.all([
      supabase.rpc('organization_entitlement', { p_user_id: user.id }),
      supabase.from('organization_members').select('organization_id, role, status').eq('user_id', user.id),
    ]);
    const row = entitlement.data?.[0];
    const activeMember = (memberships.data ?? []).some(
      (m) => m.role === 'member' && m.status === 'active' && (!row?.organization_id || m.organization_id === row.organization_id),
    );
    setBenefit(
      row && parsePlanTier(row.tier)
        ? {
            tier: parsePlanTier(row.tier) as PlanTier,
            organizationName: row.organization_name,
            endsOn: row.ends_on,
            leaving: !activeMember,
          }
        : null,
    );
    setManagedOrganizationIds(
      (memberships.data ?? []).filter((m) => m.role === 'manager' && m.status === 'active').map((m) => m.organization_id),
    );
    setEverMember((memberships.data ?? []).some((m) => m.role === 'member'));
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    load();
  }, [load]);

  const join = useCallback(
    async (code: string): Promise<JoinResult> => {
      const { data, error } = await supabase.rpc('join_organization', { p_code: code });
      if (error) return { ok: false };
      const result = data as unknown as JoinResult;
      if (result.ok) {
        await load();
        // O plano novo já está em `subscribers`; atualiza SOS, cotas e telas.
        void checkSubscription();
      }
      return result;
    },
    [load, checkSubscription],
  );

  const leave = useCallback(async () => {
    const { error } = await supabase.rpc('leave_organization');
    if (error) throw error;
    await load();
    void checkSubscription();
  }, [load, checkSubscription]);

  const signupCode = signupCompanyCode(user);

  return { benefit, managedOrganizationIds, signupCode,
    // Digitou o código no cadastro, mas não entrou na empresa (vagas, domínio
    // do e-mail, código inativo...): o app mostra o campo de novo, com aviso.
    signupCodeFailed: Boolean(signupCode) && !benefit && !everMember,
    loading, join, leave, reload: load };
};
