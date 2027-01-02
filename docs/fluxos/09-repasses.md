# 09. Repasses aos psicólogos

> **Status:** Pronto, com decisão pendente (SOS atendidos antes de 2026-10-04).
> **Última verificação:** 2026-12-04 (repasse mensal no 5º dia útil; pagamento pelo Stripe Connect para quem tem a conta de recebimento ativa, Pix para os demais). Antes: 2026-11-02 (SOS por mensagem: 5 min entre a 1ª resposta e o fim, com 3 respostas do psicólogo). Antes: 2026-10-28 (decisões de produto: SOS só com 5 minutos de chamada; repasses de psicólogo excluído arquivados por 5 anos; SOS antigos sem repasse apagados do livro). Antes: 2026-10-19 (varredura de funcionamento: cada item sabe se foi pago, pendente calculado a partir do livro, consulta interrompida sai do repasse enquanto não paga, confirmação numa operação só com E2E único, semana fechada no horário de Brasília). Antes: 2026-10-04 (só entram chamadas que conectaram; chave Pix sempre atual).
> **Quem usa:** admin (paga) e psicólogo (acompanha).

## Resumo

Cada atendimento realizado vira um item a pagar ao psicólogo:

| Atendimento | Valor | Quando entra |
|---|---|---|
| Consulta agendada | R$ 85,00 | Status `completed` **e** pelo menos 5 min de chamada com os dois conectados |
| SOS | R$ 40,00 | Status `completed` **e** a chamada conectou os dois lados |

Valores fixos, iguais para todos os planos (Essencial, Flex, Completo e empresa). Desde 2026-11-07 (migration `20261107120000_planos_essencial_flex_completo.sql`); antes eram R$ 90,00 e R$ 50,00. Cada item do livro guarda o valor de quando entrou: itens já registrados não mudam.

Atendimentos avulsos (ficha 08) entram no repasse do mesmo jeito e pelos mesmos valores.

**Quando paga:** os atendimentos de 1º ao último dia do mês (horário de Brasília) são pagos no **5º dia útil do mês seguinte**. O que acontece a partir do dia 1º, mesmo antes do 5º dia útil, já é do mês novo e vai para o repasse seguinte. Dia útil: segunda a sexta, fora feriados nacionais e dias sem expediente bancário (Carnaval, Sexta-feira Santa, Corpus Christi); feriados estaduais e municipais não contam.

**Como paga:**
- **Pelo Stripe** (psicólogo com a conta de recebimento ativa, ficha "Conta para recebimento" em Pagamentos): transferência automática no 5º dia útil; o Stripe deposita no banco dele em seguida.
- **Por Pix** (os demais): o admin paga fora do app e registra no painel com o **código E2E do PIX**, como antes.

O psicólogo vê o pendente, a prévia do mês em andamento, o pago e os comprovantes.

## Telas

| Rota | Quem | Tela |
|---|---|---|
| `/admin-dashboard` → Repasses | Admin | Lista de psicólogos com valor pendente, "Sincronizar", "Confirmar pagamento" |
| `/psychologist-payments` | Psicólogo | Pendente, pago e "Repasses recebidos" (com E2E e comprovante) |

## Como funciona

1. **Fechamento** (`sync_psychologist_payments`): cada consulta ou SOS concluído, em que a chamada conectou (`webrtc_sessions.connected_at`), entra **uma única vez** num livro de itens (`payout_items`, chave única por origem). O valor pendente é **a soma dos itens ainda não pagos** (`recompute_psychologist_pending`), recalculada a cada fechamento e a cada ajuste. Rodar várias vezes não duplica. Entram só os **meses encerrados** (até o dia 1º do mês atual, 0h em Brasília); o mês em andamento aparece para o psicólogo como prévia (`get_my_current_month_payout_preview`).
2. **Quando roda**: dia 1º de cada mês, 0h10 em Brasília (rotina `monthly-payment-close`), quando o admin toca em "Sincronizar" e no começo do pagamento pelo Stripe.
2b. **Pagamento pelo Stripe** (`stripe-monthly-payout`, rotina `monthly-stripe-payout`, dias úteis às 9h17, só do 5º ao 8º dia útil — `is_payout_window`): para cada psicólogo com pendente e conta ativa, `reserve_stripe_payout` separa os itens num registro "em envio" (`stripe_transfer_processing`; saem do pendente, o admin não consegue pagá-los por Pix), cria a transferência no Stripe (`transfer_group` = id do registro) e `finalize_stripe_payout` marca como pago (`payment_confirmed`, com `stripe_transfer_id`). Recusa do Stripe (ex.: saldo insuficiente) → `revert_stripe_payout` devolve ao pendente e a rotina tenta de novo no dia útil seguinte. Erro de rede fica "em envio" e é conferido pelo `transfer_group` na próxima execução (nunca transfere duas vezes). Sem conta ativa: aviso ao psicólogo e fica para o Pix. Desligado enquanto o secret `STRIPE_AUTO_PAYOUTS` não for `on`.
3. **Pagar**: o admin faz o PIX e, no painel, toca em "Confirmar". Informa o **E2E** (32 caracteres, obrigatório) e, se quiser, o comprovante (imagem ou PDF até 5 MB).
4. **Confirmar** (`confirm-payment` → `confirm_psychologist_payout`, numa operação só no banco): só confirma se o valor pendente ainda for o que o admin viu. Marca cada item como pago (`paid_at`, `payment_log_id`), atualiza os totais e grava o registro com o E2E, tudo junto. Assim, dois cliques ou duas abas não pagam duas vezes, atendimentos novos no meio do caminho não entram sem ser vistos, e o repasse nunca fica pago sem o E2E registrado. E2E já usado é recusado (índice único).
5. **Psicólogo** vê em "Repasses recebidos" o E2E para conferir no extrato e o comprovante (link temporário).
6. **Consulta interrompida** (ficha 04) e **SOS interrompido** (ficha 02, mesma regra): enquanto o item não foi pago, marcar "Consulta interrompida" tira a consulta do repasse (mesmo depois da sincronização semanal) e o pendente é recalculado. Depois de paga, só pelo suporte. Antes, bastava a consulta ter sido sincronizada para o app recusar.

## Regras

- Só admin confirma pagamento. O psicólogo só lê os próprios dados.
- O CPF e a chave Pix do psicólogo não são visíveis para outros usuários (ficha 20).
- SOS que o paciente redirecionou para outro psicólogo (`psychologist_unavailable`) **não** entra no repasse.
- Psicólogo sozinho na sala não recebe: consulta ou SOS sem a chamada conectar os dois lados não entra, mesmo concluído.
- **Tempo mínimo**: consulta e SOS só entram com **5 minutos** de chamada com os dois conectados (`appointment_call_connected` e `sos_call_payable`). **SOS por mensagem**: 5 minutos entre a primeira resposta do psicólogo e o fim, com pelo menos 3 respostas dele e uma mensagem do paciente. Abaixo disso o SOS não é pago, mas a devolução do SOS do mês ao paciente segue a regra de sempre (só volta se a chamada nunca conectou ou terminou por falha).
- **Psicólogo excluído**: antes de apagar a conta, `admin-delete-psychologist` arquiva os repasses (resumo, histórico de pagamentos e itens) em `archived_psychologist_payouts`, com nome, CPF, CRP e Pix, sem ligação com a conta. Só o admin lê. Os comprovantes ficam no bucket `payment-receipts`, na pasta com o id antigo. A rotina `purge-archived-payouts` apaga depois de 5 anos. Se o arquivo falhar, nada é excluído.
- **Atendimento anulado pela auditoria** (ficha 19): não pago → sai do livro; já pago → item `audit_reversal` com valor negativo, abatido no próximo repasse. O pendente pode ficar **negativo** (desconto maior que o mês): nesse caso não há pagamento (nem Pix nem Stripe) e o desconto passa para o mês seguinte. O psicólogo vê "Desconto de R$ X será abatido" e o admin vê "desconto a abater".
- A chave Pix do repasse pendente acompanha a do cadastro: trocou a chave, o painel do admin mostra a nova na hora (gatilho `sync_payment_pix_key`).

## Onde está no código

- **Telas e componentes**: `src/pages/PsychologistPayments.tsx`; em `src/components/payments/`: `PaymentsPanel`, `ConfirmPayoutDialog`, `PaymentDetailsModal`, `PayoutHistory`.
- **Hooks**: `usePayments`.
- **Edge functions**: `payment-sync` (admin), `confirm-payment`, `stripe-monthly-payout` (rotina ou admin), `psychologist-stripe-connect` (cadastro da conta).
- **Calendário**: `src/lib/payoutCalendar.ts` (tela) e, no banco, `fifth_business_day`, `is_business_day`, `is_bank_holiday`, `is_payout_window` (migração `20261204130000_repasse_mensal_quinto_dia_util.sql`).
- **Banco**: `payout_items` (com `paid_at` e `payment_log_id`), `psychologist_payments`, `payment_logs` (E2E único); bucket `payment-receipts`. Funções: `sync_psychologist_payments`, `recompute_psychologist_pending`, `confirm_psychologist_payout`, `report_consultation_problem`, `appointment_call_connected`, `sos_call_connected`; gatilho `sync_payment_pix_key`. Migração mais recente: `20261010211027_982927ac-d7c2-4159-82ba-63c00c401de7.sql`.

## Como validar

### Teste manual
1. Concluir uma consulta (com chamada conectada) e um SOS com o mesmo psicólogo.
2. Admin → Repasses → "Sincronizar" → o psicólogo aparece com R$ 125,00 pendentes.
3. "Sincronizar" de novo → continua R$ 125,00 (não duplica).
4. "Confirmar" com E2E de 32 caracteres → o pendente zera; o psicólogo vê em "Repasses recebidos".
5. Tentar confirmar de novo com o mesmo E2E → recusado.
6. Psicólogo entra sozinho numa consulta e sai → ela não entra no repasse (fica "não realizada").
7. Chamada que conecta e cai antes de 5 min sem voltar → "Interrompida", fora do repasse.
7. Psicólogo troca a chave Pix no perfil → o admin vê a chave nova em Repasses.

### Testes automáticos
`confirmPayoutDialog`.

### Conferência no banco
```sql
-- Itens de um psicólogo (paid_at vazio = ainda a pagar)
select source_type, amount, occurred_at, counted_at, paid_at, backfilled
from payout_items where psychologist_user_id = '<id>' order by occurred_at desc;

-- Totais
select name, total_pending_amount, total_paid_amount, scheduled_pending_count, emergency_pending_count
from psychologist_payments order by total_pending_amount desc;

-- Pagamentos registrados
select created_at, amount_paid, scheduled_count, emergency_count, details from payment_logs
where psychologist_id = '<id>' order by created_at desc;
```

## Pendências

- Nenhuma. Os SOS de antes de 2026-10-04 não serão pagos (decisão de 2026-10-28; o app ainda não estava em produção) e foram apagados do livro.

## Problemas comuns

| Sintoma | Causa provável | O que olhar |
|---|---|---|
| Consulta feita não aparece no repasse | Chamada não conectou (virou `no_show`) ou a sincronização ainda não rodou | Status da consulta; "Sincronizar" |
| SOS ou consulta concluída não entrou | A chamada não chegou a conectar os dois lados | `connected_at` da sessão em `webrtc_sessions` |
| Valor dobrado | Não deve acontecer (chave única no livro) | `payout_items` com o mesmo `source_id` |
| "O valor pendente mudou" ao confirmar | Entrou atendimento novo depois que o admin abriu a tela | Esperado; reabrir e conferir |
| Atendimento do mês atual não aparece em "A receber" | Esperado: só entra no fechamento do dia 1º | "Mês em andamento" na tela do psicólogo |
| Repasse pelo Stripe não saiu | `STRIPE_AUTO_PAYOUTS` desligado, conta sem `payouts_enabled` ou saldo do Stripe insuficiente | Logs da função `stripe-monthly-payout`; `payment_logs` com `stripe_transfer_failed` |
| Rotina mensal não roda | Rotina sem o cabeçalho do segredo | `cron.job_run_details` de `monthly-payment-close` e `monthly-stripe-payout` (ficha 21) |
