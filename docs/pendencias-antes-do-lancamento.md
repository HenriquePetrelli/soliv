# Pendências antes do lançamento

O que falta para o app ficar pronto, em duas listas:

- **Lista A — Agora, no ambiente de teste:** o que dá para fazer já, sem afetar ninguém. Os testes ficam em `docs/roteiro-de-testes.md`, não aqui.
- **Lista B — No lançamento (virar produção):** o que só se liga no dia de abrir o app ao público: Stripe real, Supabase em produção, lojas etc.

Ao resolver um item, marque o quadradinho, atualize o detalhe da pendência e, quando ela acabar inteira, mova-a para "Resolvidas" com a data e o que foi feito.

> **Atenção: teste e produção são o mesmo projeto.** Há um único Supabase (`ihrrgmmsfuvlasmzdmwf`), um único site (`solivsaude.com.br`) e um único projeto do Firebase. "Ir para produção" é trocar chaves e configurações deste mesmo ambiente (lista B), não publicar em outro lugar. Por isso a lista B inclui limpar os dados de teste.

> **Passo a passo das configurações externas:** `docs/guia-configuracoes-externas.md`.

> **Esperando o cartão ou a conta da empresa** (TURN, lojas, Stripe real, trocar o cartão dos serviços pagos): `docs/pendencias-cartao-da-empresa.md`.

> **Conferido em 2026-12-28** (site no ar, Supabase, Stripe e Registro.br): sem erros nas funções nas últimas 24 h e rotinas automáticas sem falha em 3 dias. O site publicado já tem as mudanças até o PR #102. Todos os dados do app ainda são fictícios: cadastro pendente, CRP não conferido ou documento faltando nessas contas não é pendência.

## Lista A — Agora, no ambiente de teste

### Novas em 2026-12-28

- [x] **Código de convite do cadastro trocado (2026-12-28):** o novo foi aceito e o antigo recusado. Este repositório é público: nunca escrever o código aqui.
- [x] **Nome do remetente dos e-mails de login (2026-12-28):** trocado para "Veliv" no Supabase (conferido pela API).
- [x] **SOS completo por vídeo no site publicado (2026-12-28):** dois navegadores com câmera e microfone simulados e contas criadas só para o teste (já apagadas). Passou: cadastro com o código novo, psicóloga online, pedido, aceite, vídeo nos dois lados, transcrição, encerramento e avaliação do paciente. Não coberto: dois aparelhos reais, 4G, push e chamada de mais de 5 min.
- [ ] **Selo "Edit with Lovable" no site:** no celular ele cobre parte do botão de encerrar a chamada e os itens Chat e Progresso do menu. Desligar na Lovable, num plano pago: nome do projeto → Settings → "Hide Lovable badge" (vale na hora, sem publicar).
- [x] **"1 SOS disponível este mês" logo depois de usar o SOS (2026-12-28):** ao sair da sala, o app confere a cota de novo (`src/pages/EmergencyCall.tsx`). Vale depois do próximo Publish na Lovable.

### Monitoramento

- [x] **Site no Grafana (pendência 28):** feito em 2026-11-23: `https://solivsaude.com.br` em Allowed origins do Frontend → Soliv e checagem `soliv-site` (2 min, São Paulo) em 100%.
- [x] **Memória do banco (pendência 30):** medido em 2026-11-23 com o Micro: swap em 14% (antes ~98%), 62% da RAM livre, CPU ~97% ociosa. Medir de novo antes do lançamento (lista B).
- [x] **Checagens do Grafana (pendência 30):** feito em 2026-11-23: `soliv-backend` (2 min; estava DOWN por falta do Invert na regra de corpo, corrigido), `soliv-login` (5 min, cabeçalho `apikey` com a publishable key) e `soliv-site` (2 min), todas só em São Paulo: ~53.600 execuções/mês de 100 mil grátis.
- [ ] **Cotas do Grafana (pendência 30):** em 2026-11-24, Cost management → Usage: *Metrics active series* abaixo de 5 mil e logs/sessões dentro do grátis; `soliv-backend` subindo para perto de 100%.
- [ ] **Alertas (pendência 29):** criar um e-mail da equipe no domínio (ex.: `contato@solivsaude.com.br`) e ligar os alertas do Grafana nele.

### Preparar o que demora (para não travar o lançamento)

- [x] **Publicar a varredura de escala (2026-11-27), nesta ordem:** **migration aplicada e registrada no histórico, e as 6 edge functions publicadas em 2026-11-27 (verify_jwt conferido igual ao de antes); e o site foi publicado depois (conferido em 2026-12-28).** (1) migration `20261127180000_escala_muitas_conexoes.sql` no Supabase (testada no Supabase local, com o tempo real: canais privados, avisos do banco, push com 1.500 psicólogos); (2) edge functions `emergency-sos`, `notification-push`, `habit-reminders`, `firebase-notifications`, `admin-block-patient` e `admin-block-psychologist`; (3) Publish na Lovable. Publicar o app antes da migration deixaria a fila do SOS só com a conferência a cada 20 s e a lista de conversas sem atualizar a cada mensagem. Fichas 02, 03, 06 e 21.
- [ ] **Capacidade antes de abrir para o público:** testes de carga em 2026-11-27 e 2026-11-28 (`docs/teste-de-carga.md`). Com as correções do tempo real (migration `20261128120000`, aplicada em 2026-11-28), ~1.150 pessoas no banco com 400 conexões de tempo real deixam o Micro a ~60% de CPU (antes 75–79%), sem lentidão e sem falhas. **Falta:** (1) ~~Publish na Lovable~~ feito (conferido em 2026-12-28); (2) aumentar o "Database connection pool size" do Realtime (decisão da equipe; a mudança pela API foi bloqueada); (3) tirar `psychologist_presence` do tempo real e trocar as escutas de notificações e da sala por avisos do banco; (4) Small antes de ~1.000 pessoas; (5) plano Pro inclui ~500 conexões de tempo real ao mesmo tempo (uma por pessoa com o app aberto): acima disso, tirar o limite de gastos. Testes de carga daqui para frente: Supabase local ou, na produção, abaixo de 500 conexões.
- [ ] **Advogado (pendências 16 e 26):** revisão da Política de Privacidade, dos Termos (paciente e psicólogo) e do registro de tratamento, com os pontos listados na pendência 16; confirmar a venda do avulso dentro do app (pendência 26).
- [ ] **CNPJ e conta do Stripe (pendência 17):** abrir a empresa (MEI ou outra) e ativar a conta do Stripe para o modo real (Configurações → Ativar pagamentos). Só a ativação; os planos reais ficam para a lista B.
- [ ] **Contas das lojas (pendência 25):** conta Apple Developer (o D-U-N-S pode levar semanas) e Play Console; gerar os apps e testar no aparelho pelo **teste interno** do Play e pelo **TestFlight** (seção 4 de `docs/publicacao-lojas.md`).
- [ ] **TURN das chamadas (pendência 5):** criar a chave do TURN na Cloudflare e cadastrar os 2 secrets. **Esperando o cartão de crédito da empresa (Nubank PJ)** em 2026-11-23: a ativação do Cloudflare Realtime pede cartão (cobra $0/mês; 1.000 GB grátis, depois US$ 0,05/GB). Dá para deixar para a lista B, mas testar antes evita surpresa com usuários no 4G.
- [x] **Site fora do Google até o lançamento (2026-11-23):** todas as páginas com `noindex` e o sitemap fora do `robots.txt` (`SEARCH_INDEXING_ENABLED = false` em `src/lib/seo.ts`), para o público não chegar ao cadastro antes da hora. Vale depois do próximo Publish na Lovable. Quem tiver o link ainda consegue abrir o site e se cadastrar.
- [x] **Cadastro só com convite (2026-11-23):** migrations `20261123120000` e `20261123130000` aplicadas no Supabase (registradas no histórico; testadas numa transação desfeita), campo "Código de convite" nos dois cadastros e **código definido** em `app_settings.signup_invite_code` (o código não fica no repositório; quem administra sabe). Conferido pela API: código certo aceito, errado recusado, cadastro sem código recusado com "Código de convite inválido" e nenhuma conta criada. O campo aparece no site depois do próximo Publish na Lovable. Ficha 01.
- [x] **Confirmação de e-mail só em produção (2026-11-28):** "Confirm email" desligado no Supabase (`mailer_autoconfirm = true`, conferido pela API). No teste o cadastro entra direto e não sai e-mail de confirmação; o "Esqueci minha senha" continua mandando e-mail pelo Resend. O app já funciona dos dois jeitos (o psicólogo envia o documento no próprio cadastro). Religar no lançamento (lista B, passo 4).
- [x] **Página de apresentação (`roadmap.md`):** feita em 2026-11-25; `/` mostra a apresentação e o login fica em `/entrar`.

## Lista B — No lançamento (virar produção)

Na ordem. Fazer num horário calmo e com a lista A concluída.

### 1. Antes do dia

- [ ] Lista A concluída, principalmente o advogado (16 e 26) e a conta do Stripe ativada (17).
- [ ] **Documentos legais finais (pendência 16):** pedir ao Claude para aplicar as correções do advogado e subir a versão dos documentos (o app pede o aceite de novo).
- [ ] **Resend:** conferir o plano. O gratuito manda poucos e-mails por dia; com cadastros abertos, os e-mails de confirmação e senha podem esgotar a cota.
- [ ] **Supabase:** conferir o swap no Grafana (pendência 30); se estiver acima de 80%, passar o banco para o Small antes de abrir.

### 2. Stripe em modo real (pendência 17)

- [ ] Criar os 3 planos (Essencial R$ 69,90, Flex R$ 120,00, Completo R$ 159,90) e os 4 avulsos (R$ 79,90, R$ 54,90, R$ 149,90, R$ 109,90) em BRL no modo real.
- [ ] Supabase → Edge Functions → Secrets: trocar `STRIPE_SECRET_KEY` (chave `sk_live_`) e os 7 `STRIPE_PRICE_*` pelos IDs reais.
- [ ] Criar o webhook no modo real (mesmo destino e os 8 eventos) e trocar `STRIPE_WEBHOOK_SECRET`.
- [ ] Portal do cliente no modo real (troca de plano desligada, cancelamento no fim do período).
- [ ] Repasse automático aos psicólogos pelo Stripe: desligado por decisão do Henrique. Para ligar, testar antes e cadastrar o secret `STRIPE_AUTO_PAYOUTS` = `on` (`docs/guia-configuracoes-externas.md`). Sem ele, o repasse segue por Pix.
- [ ] Se ligar Pix ou boleto: antes, pedir ao Claude para tratar os eventos de pagamento assíncrono.

### 3. Limpar os dados de teste

Em 2026-11-22 o banco tinha 20 contas (13 pacientes, 6 psicólogos), 27 consultas e **3 assinaturas ativas do Stripe de teste**. Os clientes e assinaturas do modo de teste não existem no modo real: essas contas dariam erro ao abrir o portal ou sincronizar o pagamento.

Em 2026-12-28: 30 pacientes, 11 psicólogos, 31 consultas, 56 pedidos de SOS e **5 assinaturas ativas do Stripe de teste**, tudo fictício.

- [ ] Decidir quais contas da equipe ficam (admin, psicólogos reais já aprovados) e quais saem.
- [ ] Pedir ao Claude para limpar as assinaturas de teste (`subscribers`) e apagar as contas e atendimentos de teste, com backup antes.

### 4. Supabase em produção

- [ ] **Código do admin (pendência 24):** mudar para produção com `UPDATE public.app_settings SET environment = 'production', updated_at = now();` e conferir que o painel pede o código do autenticador. Em `test`, o admin entra só com a senha (decisão de 2026-11-27: o código vale só em produção).
- [ ] **TURN (pendência 5),** se não foi feito na lista A.
- [ ] **Religar a confirmação de e-mail:** Authentication → Providers → Email → **"Confirm email" ligado** (`mailer_autoconfirm = false`). Desligada no ambiente de teste desde 2026-11-28 (o cadastro entra direto, sem e-mail de confirmação). Depois, cadastrar uma conta de teste e conferir que o e-mail de confirmação chega.
- [ ] Conferir Authentication: SMTP do Resend, limite de e-mails (100/h) e Site URL `https://solivsaude.com.br` (já estão assim desde 2026-11-22).

### 5. Abrir o cadastro e o site

- [ ] **Abrir o cadastro para todos:** `UPDATE public.app_settings SET signup_invite_code = NULL, updated_at = now();` (o campo do código some sozinho).

- [ ] Em `src/lib/seo.ts`, `SEARCH_INDEXING_ENABLED = true`; no `index.html`, `<meta name="robots" content="index, follow" />`; no `public/robots.txt`, tirar o `#` da linha `Sitemap:` (o teste `src/test/seo.test.ts` confere os três juntos). Publicar na Lovable.
- [ ] Google Search Console: propriedade de domínio `solivsaude.com.br` (registro TXT no Registro.br, nome vazio) e enviar `sitemap.xml`. Opcional: Bing Webmaster Tools (importa do Search Console).

### 6. Lojas (pendência 25)

- [ ] Enviar Android (produção no Play) e iOS (App Store) para revisão, com a ficha da loja (descrição, capturas, política de privacidade em `https://solivsaude.com.br/privacidade`).

## Detalhes das pendências

### Do ambiente de teste (lista A)

#### 34. Reforços da varredura de segurança de 2026-11-27

- **Situação:** a migration `20261127120000_varredura_seguranca_consentimento_e_reforcos.sql` e as edge functions com a versão do `supabase-js` fixada estão na produção desde 2026-11-27 (item 1 abaixo). Testada na produção numa transação desfeita (nada ficou gravado): antes da correção, o psicólogo gravou o consentimento da transcrição numa consulta; depois, a consulta e o SOS recusam, o update normal da consulta continua passando, o aviso de troca do Pix é criado, `blocked_reason` fica oculto e `get_login_state` segue funcionando. Ficha 20.
- **O que fazer:**
  1. ~~Aplicar a migration e publicar as edge functions~~ **feito em 2026-11-27:** migration aplicada no Supabase numa transação só (registrada no histórico como `20261127120000`) e conferida no banco; 21 edge functions publicadas pela CLI com `--use-api`, mesmo `verify_jwt` de antes: `account-block-status`, `admin-block-patient`, `admin-block-psychologist`, `admin-delete-psychologist`, `admin-psychologist-management`, `admin-update-patient`, `admin-update-psychologist`, `buy-extra`, `confirm-payment`, `create-checkout`, `customer-portal`, `firebase-notifications`, `gerenciar-conversas`, `habit-reminders`, `initiate-webrtc`, `notification-push`, `payment-sync`, `psychologist-availability`, `reset-weekly-goals`, `send-psychologist-support-request` e `send-support-request`. PR mergeado na main (HenriquePetrelli/soliv#50).
  - [x] **Site publicado na Lovable** (conferido em 2026-12-28): CSP, link do push, iframe e leitura do motivo do bloqueio por `get_login_state` já valem.
  2. ~~**Authentication → Providers → Email → "Secure password change"**~~ **ligado em 2026-11-27** (`security_update_password_require_reauthentication = true`, conferido na configuração do Auth; o resto segue igual: confirmação de e-mail, senhas vazadas, mínimo 8). O app já pede a senha atual e entra de novo antes de trocar, então a troca pelo app continua funcionando; o que muda é que um token roubado com mais de 24 h não troca a senha sozinho.
  3. **CAPTCHA no login, cadastro e "esqueci a senha":** o app já sabe mandar a verificação (Cloudflare Turnstile, `src/lib/captcha.ts`, 2026-12-28). **Falta, nesta ordem:** criar o site no Turnstile, pôr a chave pública em `DEFAULT_SITE_KEY`, publicar na Lovable e só então ligar em Authentication → Attack Protection com a chave secreta (ficha 01, "Proteção contra robôs").
  4. **Canais do Realtime privados:** a presença da chamada (`call-presence:<sala>`), o "digitando" do SOS (`sos-typing-<id>`), o aviso de bloqueio (`account-status:<conta>`) e a fila (`sos-queue`) são canais públicos: quem souber o nome entra. Os nomes usam IDs aleatórios, então o risco é baixo. Para fechar: regras em `realtime.messages`, `private: true` nos canais do app e no broadcast do servidor, e "Allow public access" desligado no Realtime. Fica para uma rodada própria, testada com chamadas de verdade (um erro aqui derruba o SOS).
  5. **Dependências com troca de versão maior:** `react-router-dom` 7 (redirecionamento com `\`; o app não navega para endereço vindo de fora), `zod` 4 (consumo de memória só no próprio aparelho), `firebase` (o aviso é do gRPC do Firestore, que o app não usa), `vite`/`vitest` (só no computador de quem desenvolve). Nenhuma é explorável hoje; atualizar com calma, testando as telas.
- **Registrado em:** 2026-11-27.

#### 2. Domínio do Veliv e envio de e-mails

- **Situação:** o Veliv ainda não tem domínio próprio. Sem ele, não dá para enviar e-mail com remetente do Veliv para os usuários.
- **Em espera (2026-10-13):** `soliv.com.br` está registrado por uma pessoa física, sem site, e vence em **03/12/2026** (foi renovado em 12/2025). `soliv.com` e `soliv.app` também estão ocupados. Decisão: aguardar o vencimento antes de escolher outro domínio. Lembretes agendados para 26/11/2026 (uma semana antes) e 10/12/2026 (para ver se foi renovado ou entrou no processo de liberação do Registro.br).
- **2026-12-10:** o domínio venceu em 03/12/2026. Falta conferir no whois do Registro.br (https://registro.br/tecnologia/ferramentas/whois/) se foi renovado ("Expiração" em 2027) ou se está congelado / em processo de liberação. A consulta não pôde ser feita pelo Claude (o site do Registro.br não está liberado na rede da sessão).
- **2026-12-28, encerrado:** `soliv.com.br` foi renovado e vence em 04/12/2027 (Registro.br), então não ficou livre. O domínio do app é `solivsaude.com.br`, válido até 20/11/2027.
- **Domínio escolhido (2026-11-22): `solivsaude.com.br`.**
  - Feito: domínio **Verified no Resend** em 2026-11-22 (região São Paulo; DKIM `resend._domainkey`, CNAMEs `send` e `rsend`, DMARC `_dmarc` no DNS do Registro.br).
  - Feito: as 5 edge functions enviam de `Veliv <nao-responda@solivsaude.com.br>` (constante única em `supabase/functions/_shared/email.ts`), publicadas em 2026-11-22 pela CLI com `--use-api`, mesmo `verify_jwt`: `psychologist-management` (v244), `admin-psychologist-management` (v214), `send-support-request` (v105), `send-psychologist-support-request` (v104), `send-appointment-notification` (v145). Sem login respondem 401/403.
  - Feito: `https://solivsaude.com.br/**` e `https://www.solivsaude.com.br/**` adicionados às Redirect URLs do Supabase (Authentication → URL Configuration). Os links dos e-mails de login podem voltar para o domínio.
  - Feito (conferido pela API em 2026-11-22): SMTP do Resend no Supabase (`smtp.resend.com:465`, usuário `resend`, remetente `Veliv <nao-responda@solivsaude.com.br>`), limite de e-mails de login subido de 2 para **100 por hora** e Site URL trocado para `https://solivsaude.com.br`.
  - Feito (2026-11-22): domínio ligado ao app publicado na Lovable; `https://solivsaude.com.br/home` abre o app logado.
  - Feito (2026-11-22): "Confirm email" ligado (`mailer_autoconfirm = false`, conferido pela API; pendência 6). Desligado de novo em 2026-11-28 para o ambiente de teste; religar no lançamento (lista B, passo 4).
  - Falta: fazer o teste do "Como conferir" com um e-mail de fora da equipe (logo do e-mail vindo de `solivsaude.com.br/email/veliv-logo.png`). Com o site no domínio, a pendência 28 (monitoramento do site) já pode ser feita.
- **O que depende do domínio:**

  | E-mail | Onde é enviado | Remetente hoje | O que acontece sem domínio |
  |---|---|---|---|
  | Redefinir senha, confirmar cadastro, trocar e-mail, convite, link e código | Supabase (Authentication) | "Supabase Auth" | Só chega para os e-mails da equipe do projeto (no máximo 30 por hora), em inglês e com "powered by Supabase". **Paciente que esquece a senha não consegue entrar.** |
  | Pedido de suporte (paciente e psicólogo) | `send-support-request`, `send-psychologist-support-request` | `noreply@soliv.app` | O Resend recusa remetente de domínio não verificado: o e-mail não sai |
  | Aviso de consulta por e-mail | `send-appointment-notification` | `notifications@soliv.app` | Idem (o aviso no app e o push continuam funcionando) |
  | Aprovação, recusa e bloqueio de psicólogo | `psychologist-management`, `admin-psychologist-management` | `onboarding@resend.dev` | O endereço de teste do Resend só entrega para o dono da conta do Resend |

- **Já pronto no código:** 6 modelos de e-mail de login em português, com a logo do Veliv (`supabase/templates/`), e o passo a passo em `docs/emails-de-autenticacao.md`.
- **O que fazer quando houver domínio:**
  1. Registrar o domínio (ex.: `soliv.com.br` ou `soliv.app`).
  2. No [Resend](https://resend.com/domains), adicionar o domínio e criar os registros DNS que ele pedir (SPF e DKIM) até aparecer "Verified".
  3. Supabase → Authentication → SMTP Settings: SMTP do Resend com remetente do domínio (passo a passo em `docs/emails-de-autenticacao.md`).
  4. Trocar os remetentes das 5 edge functions da tabela pelo domínio novo (pedir ao Claude; é uma troca de texto) e publicar as funções.
  5. Ligar o domínio ao app publicado na Lovable e usar esse endereço como Site URL no Supabase (a logo do e-mail e os links vêm dele). Depois, as pendências 28 (monitoramento do site) e 29 (alertas no e-mail oficial).
- **Enquanto isso:** dá para colar os modelos em português no Supabase (Authentication → Email Templates) para testar com os e-mails da equipe; para usuários de fora, nenhum e-mail chega. **Feito em 2026-11-08:** os 6 modelos em português (`supabase/templates/`) e os assuntos foram colados no Supabase pela API e conferidos iguais ao repositório (teste `s01-32`). Já valem para os e-mails da equipe; a logo vem do Site URL atual (`calmconnect-auth-flow.lovable.app/email/veliv-logo.png`).
- **Limite atual:** **100 e-mails de login por hora** (`rate_limit_email_sent = 100`, conferido em 2026-11-22, com o SMTP do Resend). Antes eram 2.
- **Como conferir:** pedir "Esqueci minha senha" com um e-mail que não é da equipe; o e-mail chega em português, com a logo e remetente "Veliv". Enviar um pedido de suporte e conferir que ele chega na caixa da equipe.
- **Registrado em:** 2026-10-05.

#### 6. Ajustes de segurança no painel do Supabase (Authentication)

- **Onde:** Supabase → Authentication → Policies/Settings (não dá para configurar pelo código).
- **O que fazer:**
  1. ~~Tamanho mínimo de senha: 8, com letras e números ("Letters and digits"), e validade do link/código de e-mail em 1 hora (`3600`).~~ **Feito em 2026-10-13.**
  2. ~~Ativar "Prevent use of leaked passwords" (recusa senhas que já vazaram na internet). Só existe no plano Pro do Supabase.~~ **Ligado (conferido pela API em 2026-11-22, com o plano Pro).** Falta testar no cadastro com uma senha comum de letras e números (ex.: `senha123`): tem que ser recusada.
  3. ~~"Confirm email": ligar depois do domínio (pendência 2), para o e-mail de confirmação chegar.~~ **Ligado em 2026-11-22 (conferido pela API).** O app já estava pronto (desde 2026-10-21 o paciente é criado pelo banco e o psicólogo conclui o cadastro no primeiro acesso). Falta testar: cadastrar um paciente e um psicólogo com e-mails de fora da equipe, receber o link em português, confirmar e entrar.
- **Registrado em:** 2026-10-04.

#### 32. Transcrição das chamadas do SOS e da consulta (registrada em 2026-11-20)

- **Aplicado em 2026-11-20:** migration `20261120120000_transcricao_das_chamadas.sql` no Supabase (registrada no histórico) e edge functions `transcribe-call-chunk` (nova, versão 1) e `emergency-sos` (versão 261) publicadas pela CLI v3 com `--use-api`, `verify_jwt` mantido (sem login respondem 401).
- **Situação:** Antes de entrar, o paciente marca o consentimento ("Concordo que o áudio da chamada seja gravado e transcrito em texto"): no SOS por vídeo, na tela de confirmação; na consulta, numa tela antes da sala. O SOS por mensagem não pede (já é texto). Durante a chamada, cada lado envia o próprio microfone em trechos de 30 s; a função `transcribe-call-chunk` só aceita com o consentimento gravado no atendimento e guarda só o texto (`call_transcript_segments`). O psicólogo vê a transcrição no Histórico de consultas.
- **Falta:**
  1. Transcrição: sem nada novo, usa a `LOVABLE_API_KEY` que já existe (modelo `google/gemini-2.5-flash`, com áudio WAV). **Funcionou numa chamada de 2026-12-14** (há trechos transcritos no banco). Se voltar a falhar, conferir em Edge Functions → `transcribe-call-chunk` → Logs se não há erro do gateway. Se o gateway não aceitar áudio, criar o secret `OPENAI_API_KEY` (a função passa a usar a transcrição da OpenAI, `gpt-4o-mini-transcribe`).
- **Revisão jurídica (pendência 16):** a Política de Privacidade passou a descrever a transcrição em 2026-11-20 (itens 3.1, 3.2, 3.4, 4, 5, 6, 7 e 8), assim como o registro de tratamento, e continua na versão 1.0 porque ainda não foi publicada. Os Termos do paciente (itens 6, 7, 7A e 9) e do psicólogo (itens 4 e 4A) também passaram a citar a transcrição, na versão 1.0.
- **Publicado em 2026-11-20:** `transcribe-call-chunk` versão 2 (regras em `_shared/transcription.ts`, mesmo comportamento), `verify_jwt` mantido (sem login responde 401). O corte dos trechos numa pausa da fala vale quando o app da `main` for publicado.
- **Validado em 2026-11-20 (local, sem tocar na produção):** `e2e/transcricao/rodar.sh` sobe o Supabase local com todas as migrations (esquema igual ao da produção), as edge functions do repositório e um serviço de transcrição falso, e roda 7 testes de ponta a ponta, 4 no servidor e 3 com dois navegadores numa chamada de vídeo real, cada um com uma fala sintetizada como microfone. Passam: consentimento (consulta e SOS), recusas, a voz certa chegando em WAV 16 kHz com a frase inteira, texto gravado com o papel certo, microfone desligado fora da transcrição e a transcrição no histórico da psicóloga. Além disso, 65 testes de unidade (função, captura do áudio, sala e histórico). Falta só o **serviço de transcrição real**, que não dá para testar fora da produção (roteiro s03-70 a s03-75).
- **Publicado em 2026-11-22:** `transcribe-call-chunk` versão 4, com `reasoning_effort: "none"` na chamada da Lovable (o Gemini não cobra tokens de raciocínio). Se o gateway recusar o parâmetro (400 citando "reasoning"), a função repete sem ele e registra o aviso "recusou reasoning_effort" no log. `verify_jwt` mantido (sem login responde 401). Na primeira chamada de teste: conferir em More → AI da Lovable o custo por requisição e, nos Logs da função, se não aparece esse aviso.
- **Como conferir:** consulta de teste com paciente e psicólogo conversando 1 minuto; o aviso "Chamada sendo transcrita" aparece nos dois lados e, depois, a transcrição aparece no Histórico de consultas do psicólogo.

#### 33. Atendimentos no painel do admin (registrada em 2026-11-22)

- **Situação:** Admin → Atendimento → **Consultas agendadas** (nova, parecida com a de SOS) e **SOS** listam os atendimentos com paciente, psicólogo, duração e as avaliações; clicando, abrem os detalhes (pessoas, horários, duração, avaliação do paciente e do psicólogo, plano de segurança se houver e o botão da transcrição do paciente e do psicólogo). Em Pessoas, **Psicólogos** e **Pacientes** ganharam os subitens **Consultas agendadas** e **SOS**: a lista das pessoas com quantos atendimentos têm; clicando numa pessoa, todos os atendimentos dela, com os mesmos detalhes.
- **Decisão de 2026-11-22:** o admin passa a ler o plano de segurança e a transcrição (antes nunca lia). Cada abertura do detalhe, do plano e da transcrição fica na **Auditoria** (`view_care_detail`, `view_safety_plan`, `view_call_transcript`). Política de Privacidade (item 5), Termos do paciente (item 7A), Termos do psicólogo (item 4A) e registro de tratamento atualizados, ainda na versão 1.0 (não publicados). Entra na revisão jurídica (pendência 16).
- **Aplicado em 2026-11-22:** migration `20261122120000_admin_atendimentos.sql` no Supabase (registrada no histórico), numa transação só. Conferido na produção, numa transação desfeita (nada ficou gravado): as 7 funções existem; o admin lista 27 consultas e 41 SOS, abre detalhe, plano e transcrição, e cada leitura entra na Auditoria; psicólogo é recusado; a função auxiliar não é chamável pelo app. Com `app_settings.environment = 'test'`, o admin sem o código (aal1) também entra, como no resto do painel (pendência do lançamento: mudar para `production`).
- **Validado em 2026-11-22 (local):** migration aplicada no Supabase local (`e2e/transcricao/rodar.sh`): listas, filtros por psicólogo e paciente, busca, números, detalhe, plano e transcrição respondem para o admin e gravam a Auditoria; as 7 funções recusam quem não é admin; as auxiliares não são chamáveis pelo app. 9 testes de unidade das telas (`src/test/adminCare.test.tsx`).
- **Como conferir:** roteiro `s17-35` a `s17-39`.

#### 31. Verificação do CRP no CFP (registrada em 2026-11-14)

- **Situação:** o painel do admin confere o CRP no Cadastro Nacional do CFP antes de aprovar (precisa estar ATIVO numa consulta dos últimos 30 dias) e de rotina a cada 6 meses (aba **Verificar CRP** e botão **Verificação de rotina do CRP**, que passa por todos os pendentes um a um). O site do CFP tem reCAPTCHA: a busca é feita pelo admin e o atalho do navegador "Veliv: ler CFP" lê a tabela de resultados.
- **Aplicado em 2026-11-14:** migration `20261113120000_verificacao_crp_cfp.sql` no Supabase (registrada no histórico). Conferido no banco, em transação desfeita: psicólogo não marca o próprio CRP como verificado e trocar o número do CRP apaga a verificação.
- **Publicado em 2026-11-14:** edge function `psychologist-management` (ação `crp-verify` e trava na aprovação) pela CLI v3 com `--use-api`, `verify_jwt` mantido (versão 242; sem login responde 401).
- **Falta:** testar o atalho no site real do CFP; com psicólogos reais, conferir todos antes do lançamento (hoje as contas são fictícias).
- **Desde então (PRs #90, #94, #95 e #96):** sem CRP ativo conferido o psicólogo fica suspenso (sem SOS e sem consultas), com aviso antes; dá para reenviar ou trocar o CRP e verificar todos em lote.

#### 28. Monitorar o site no dia da publicação

- **Desbloqueada em 2026-11-22:** o site está publicado em `https://solivsaude.com.br` (pendência 2); usar esse endereço nos passos abaixo.
- **Situação (2026-11-12):** o site ainda não foi publicado em produção, então não dá para criar a checagem de "site no ar" nem liberar o endereço dele no coletor de erros. Os apps Android e iOS e o backend já estão cobertos (pendência 27).
- **O que fazer, logo depois de publicar o site (ou ligar o domínio próprio, pendência 2):**
  1. Grafana → **Observability → Frontend → Soliv → Settings** → em **CORS allowed origins**, adicionar o endereço publicado (ex.: `https://soliv.lovable.app` ou `https://app.SEU-DOMINIO`). Sem isso o navegador bloqueia o envio dos erros do site.
  2. Grafana → **Testing & synthetics → Synthetics → Add new check → API Endpoint**: job name `soliv-site`, `GET` no endereço publicado, status válido `2xx`, **um local só** (o mesmo das outras checagens), frequência **2 min**, alerta de falha ligado.
- **Como conferir:** a checagem `soliv-site` verde em Synthetics → Checks; abrir o site publicado e ver a sessão aparecer em Frontend → Soliv em alguns minutos.
- **Feito em 2026-11-23:** passos 1 e 2 (Allowed origins com `https://solivsaude.com.br`; checagem `soliv-site`, GET, 2xx, 2 min, São Paulo, em 100%). Falta só ver a primeira sessão do site em Frontend → Soliv depois do próximo Publish na Lovable.
- **Registrado em:** 2026-11-12.

#### 30. Memória do banco e conferências do monitoramento

- **Situação (2026-11-12):** na primeira leitura do Grafana, o banco do Supabase tem cerca de **768 MiB de RAM** e o **swap está em ~98%**. É sinal de falta de memória: com vários usuários ao mesmo tempo, as consultas ficam lentas. A CPU em 100% na mesma leitura pode ser falsa (a primeira medida não tem com o que comparar).
- **O que fazer:**
  1. **Algumas horas depois (ou no dia seguinte):** Grafana → Dashboards → *Integration - Supabase → Supabase Project*, últimas 6 h. Olhar *Memory Basic* (swap) e *CPU Basic*.
  2. **Se o swap seguir acima de 80% ou a CPU ficar perto de 100%:** aumentar a instância antes do lançamento em Supabase → Project Settings → **Compute and Disk** (tem custo; conferir o valor antes).
  3. **Synthetics → Checks:** `soliv-backend` e `soliv-login` verdes, cada uma rodando de **um local só** (não Calgary nem vários).
  4. **Cost management → Usage** depois de 1 dia: *Metrics active series* abaixo de 5 mil (o Free tem 10 mil); sessões, logs e execuções das checagens dentro das cotas grátis (`docs/monitoramento-grafana.md`, seção 7).
- **Feito em 2026-11-22 (plano Pro do Supabase):** banco passou de **Nano (0,5 GB)** para **Micro (1 GB de RAM, 2 CPUs compartilhadas)**, pago pelo crédito de compute do Pro, sem custo a mais; Postgres atualizado de 17.11 para **17.12**. Conferido pela API: projeto `ACTIVE_HEALTHY`, `shared_buffers` 256 MB, 60 conexões diretas (200 pelo pooler). Falta olhar o swap no Grafana com o Micro (passo 1); se seguir acima de 80%, o próximo é o Small (~US$ 15/mês, cobrado à parte).
- **Medido em 2026-11-23 (métricas do Supabase, ~4 h depois da troca para o Micro):** RAM 904 MiB, 557 MiB disponíveis; swap 143 MiB de 1 GiB (**14%**); CPU ~97% ociosa nas 2 CPUs. Resolvido o problema de memória; falta só medir de novo perto do lançamento, já com uso, e os passos 3 e 4 (checagens e cotas do Grafana).
- **Como conferir:** swap abaixo de 80% e CPU folgada no painel; as duas checagens verdes; uso dentro do plano gratuito.
- **Registrado em:** 2026-11-12.

#### 29. Alertas do monitoramento (esperando o e-mail oficial)

- **Situação (2026-11-12):** as checagens e o Loki já coletam, mas nenhum aviso sai do Grafana: falta para onde mandar. O Veliv ainda não tem e-mail oficial, que depende do domínio (pendência 2).
- **O que fazer quando houver o e-mail:** passo a passo em `docs/monitoramento-grafana.md`, seção 6:
  1. Contact point `soliv-equipe` com o e-mail oficial (opcional: Telegram) e torná-lo o padrão da Default policy.
  2. Regras do Loki `Soliv - erros nas edge functions` (mais de 5 em 10 min) e `Soliv - ERRO NO SOS` (qualquer erro em 5 min), com **"no data" = Normal**.
  3. Ligar o alerta de falha nas checagens `soliv-backend` e `soliv-login` (e `soliv-site`, pendência 28).
- **Como conferir:** **Send test notification** chega no e-mail oficial; as regras aparecem como *Normal* em Alert rules.
- **Registrado em:** 2026-11-12.

#### 27. Ligar o monitoramento (Grafana Cloud, plano gratuito)

- **Situação (2026-11-09):** o código está pronto e fica desligado até receber as configurações. O app envia erros (site, Android e iOS) pelo SDK Faro, limpos de dados pessoais (`src/lib/monitoring/`). As 41 edge functions enviam ao Loki os erros 5xx (`supabase/functions/_shared/monitoring.ts`). A nova função `health` responde se o backend e o banco estão de pé.
- **Feito em 2026-11-12:** conta Free criada e app **Veliv** no Frontend Observability (região São Paulo); o endereço do coletor já está no código e liga na próxima publicação do site e dos apps.
- **Feito em 2026-11-12 (Loki):** os 3 secrets `GRAFANA_LOKI_*` estão no Supabase (token só com `logs:write`) e todas as edge functions foram publicadas de novo. A `health` responde `{"status":"ok","db":"ok"}`.
- **Feito em 2026-11-12 (banco):** integração Supabase → Grafana ligada (job `soliv-supabase`, painel *Supabase Project*). **Atenção:** a primeira leitura mostrou a instância com ~768 MiB de RAM e swap ~98% (pendência 30).
- **O que falta:** as conferências da pendência 30 (memória do banco, checagens e cotas), o site (pendência 28) e os alertas (pendência 29). O que depende do site publicado está na pendência 28. Os alertas estão na pendência 29.
- **Como conferir:** derrubar uma tela de propósito no app publicado e ver o erro em Frontend → Errors; a checagem da `health` verde; a consulta `{app="soliv", source="edge-function"}` no Explore sem erro de autenticação.
- **Registrado em:** 2026-11-09.

#### 16. Revisão jurídica dos documentos

- **Situação:** política de privacidade, termos de uso (paciente e psicólogo) e registro de tratamento (`docs/lgpd/`) estão em versão para revisão. Os registros de acesso do Marco Civil já são guardados por 7 meses na tabela `access_logs` (migration `20261109210000_registros_de_acesso_marco_civil.sql`, aba **Registros de acesso** do admin; aplicada no Supabase em 2026-11-09 e registrada no histórico, com o gatilho de login em `auth.sessions` e a rotina `purge-access-logs` criados. Conferido no banco, numa transação desfeita: login e uso do app gravados com o IP certo, repetição ignorada, paciente sem leitura da tabela nem da consulta do admin, admin busca e exporta e as duas ações entram na Auditoria); falta o advogado avaliar a ausência da porta de origem (LEIA-ME, item 10). O registro ainda tem itens **[DECIDIR]** (prazo dos demais logs de segurança e auditoria) e **[CONFIRMAR]** (hospedagem do front-end pela Lovable, regiões e cláusulas da transferência internacional de dados).
- **Atualizado em 2026-11-22:** o admin passou a ler, a partir do detalhe de uma consulta ou SOS, o plano de segurança e a transcrição, com registro de cada leitura na Auditoria (pendência 33). Política (item 5), Termos do paciente (7A) e do psicólogo (4A) e registro de tratamento atualizados, ainda na versão 1.0. Pontos para o advogado: base legal para a equipe ler dado de saúde (qualidade, segurança e apuração de reclamações; art. 11, II, "f"?); se o consentimento da transcrição precisa citar a leitura pela equipe; quem da equipe pode ler (hoje, qualquer admin).
- **Atualizado em 2026-11-20:** a Política de Privacidade e os Termos do paciente e do psicólogo descrevem a transcrição das chamadas (consentimento, fornecedor, quem lê, guarda) e continuam na versão 1.0; incluir na revisão. Pontos para o advogado: base legal do consentimento por atendimento; consentimento obrigatório para o SOS por vídeo e para a consulta (o SOS por mensagem é a alternativa); concordância do psicólogo pela aceitação dos Termos; transferência internacional do áudio para o fornecedor.
- **Atualizado em 2026-11-07:** os Termos do paciente (planos Grátis, Essencial, Flex e Completo) e do psicólogo (repasse R$ 85,00 e R$ 40,00) mudaram e continuam na versão 1.0, porque ainda não foram publicados; incluir na revisão.
- **O que fazer:** revisão por um advogado de proteção de dados antes do lançamento; depois, pedir ao Claude para atualizar os textos e a versão dos documentos (o app pede o aceite de novo quando a versão muda).
- **Registrado em:** 2026-10-13 (estava só na ficha 18).

#### 26. Pagamento dentro dos apps das lojas

- **Situação:** a assinatura é vendida pelo checkout do Stripe também dentro do app instalado. Apple e Google exigem o sistema de pagamento deles para bens e serviços digitais. A exceção da Apple (diretriz 3.1.3(d)) cobre serviço ao vivo entre duas pessoas, como consulta; grupos e recursos do app não entram. No Brasil, desde junho de 2026 (acordo com o CADE), a Apple aceita pagamento alternativo ou link para o site ao lado da compra pela Apple, com comissão menor.
- **Decidido em 2026-11-09 (opção A):** nos apps Android e iOS a assinatura não é vendida nem trocada (`src/lib/storePolicy.ts`). A tela de planos mostra o que cada plano inclui, sem preço e sem botão de pagar, com o aviso "A contratação e a troca de planos não estão disponíveis neste app"; quem já assina (pelo site) usa normalmente e pode cancelar. Nenhum texto do app aponta para comprar fora (regra das lojas). O site continua vendendo como antes. O atendimento avulso (SOS ou consulta com psicólogo) segue à venda no app, pela exceção de serviço ao vivo entre duas pessoas (Apple 3.1.3(d)).
- **Falta:** confirmar com o advogado a venda do avulso dentro do app. Risco que sobra: a Apple pode questionar um app de assinatura que libera recursos comprados fora (regra 3.1.3(b)); a resposta na revisão é que o plano é principalmente atendimento com psicólogo. Se as vendas pelo app fizerem falta, evoluir para a compra pela loja (opção B).
- **Registrado em:** 2026-11-09.

#### 25. Publicar o app Android e iOS nas lojas

- **Situação (2026-11-09):** o projeto está pronto para gerar os dois apps pelo GitHub Actions, sem Android Studio nem Mac. **Android:** assinatura de release lida de fora do repositório, `versionCode` automático, `targetSdkVersion 36` (exigido pelo Play desde 31/08/2026), workflow `Android (AAB)`. **iOS:** plataforma adicionada ao Capacitor (`ios/`, Swift Package Manager, iOS 15+, só iPhone), textos de câmera, microfone e fotos, push pelo Firebase (o `AppDelegate` troca o token da Apple pelo do FCM), workflow `iOS (TestFlight)`.
- **Sons fora do app (2026-11-09):** o primeiro AAB saiu com 432 MB por causa dos sons (limite do Play: 200 MB). Os 16 sons foram enviados ao bucket público `sounds` do Supabase Storage e os apps tocam de lá; o build dos apps caiu para ~4,5 MB. Cada vez que alguém ouve um som no app conta no tráfego mensal do Supabase (o player baixa aos poucos, só o que toca).
- **Ícones do Android e som do push no iPhone (2026-11-12):** o app Android ainda saía com o ícone e a tela de abertura padrão do Capacitor (um "X" azul). Agora usa o logo do Veliv: ícone normal, redondo, adaptativo e monocromático (Android 13+), ícone da barra de avisos e abertura, gerados por `scripts/gerar-icones-android.py`. No iPhone o push chegava sem som; o servidor passou a pedir o som padrão (`_shared/fcm.ts`). ~~Falta publicar as edge functions `notification-push`, `firebase-notifications` e `habit-reminders` para o som valer.~~ **Publicadas** (conferido em 2026-11-22: as versões no ar, de 2026-11-20 — `notification-push` v63, `firebase-notifications` v253, `habit-reminders` v70 — já mandam `aps.sound = 'default'`).
- **O que falta (só o dono da conta faz):** passo a passo em `docs/publicacao-lojas.md`.
  1. Android: gerar a chave de upload, cadastrar os 4 secrets `ANDROID_*`, criar o app no Play Console (Play App Signing), enviar o primeiro AAB para o teste interno.
  2. iOS: conta Apple Developer (com D-U-N-S, pode levar semanas: começar já), App ID com push, chave APNs enviada ao Firebase, app iOS no Firebase (`GoogleService-Info.plist`), app e chave de API na App Store Connect, 5 secrets, enviar ao TestFlight.
  3. Fazer o roteiro de testes no aparelho (seção 4 do guia) nos dois.
- **Bloqueado pela pendência 26** (pagamento dentro dos apps) para a revisão das lojas.
- **Registrado em:** 2026-11-09.

#### 5. Configurar o TURN das chamadas de vídeo

- **Adiado para perto do lançamento (2026-10-13):** a Cloudflare pede cartão para liberar o TURN, mesmo dentro dos 1.000 GB grátis por mês (depois, US$ 0,05 por GB). Sem TURN o app funciona; a diferença aparece com usuários reais em 4G e redes de empresa. Ao configurar, ligar o aviso de cobrança em Manage Account → Billing → Notifications.

- **Onde:** secrets das edge functions (função `ice-servers`).
- **Por quê:** sem TURN, a chamada de vídeo (SOS e consulta) não conecta quando um dos lados está em rede que bloqueia conexão direta: muitas redes 4G/5G (NAT da operadora) e redes corporativas. Estimativa comum: 10% a 20% das chamadas. O app já está pronto; falta a conta.
- **O que fazer:** uma das opções:
  1. Cloudflare Realtime TURN (recomendado, tem cota gratuita): criar uma chave TURN no painel da Cloudflare e cadastrar `CLOUDFLARE_TURN_KEY_ID` e `CLOUDFLARE_TURN_API_TOKEN`.
  2. Outro provedor (Twilio, Metered, coturn próprio): cadastrar `TURN_URLS` (separadas por vírgula), `TURN_USERNAME` e `TURN_CREDENTIAL`.
- **Como testar:** fazer uma chamada com um lado no 4G e o outro numa rede corporativa ou de outra operadora e confirmar que o vídeo conecta.
- **Registrado em:** 2026-10-04.

### Do lançamento (lista B)

#### 17. Planos e preços no Stripe em modo real

- **Situação:** os planos Essencial (R$ 69,90), Flex (R$ 120,00) e Completo (R$ 159,90) estão configurados só no **modo de teste** do Stripe (produtos, preços e secrets `STRIPE_PRICE_*` conferidos em 2026-11-07). Produtos e preços do modo de teste não passam para o modo real.
- **Antes de tudo (bloqueia o resto):** ativar a conta do Stripe para o modo real (Configurações → Ativar pagamentos): CNPJ (MEI ou empresa), dados do responsável, endereço, descrição do negócio e conta bancária para receber. Sem isso o Stripe não libera o modo real. Situação em 2026-11-07: ainda sem empresa aberta; o app segue no modo de teste.
- **O que fazer no lançamento:**
  1. No Stripe em **modo real**, criar os 3 produtos com preço recorrente mensal em **BRL**: Essencial R$ 69,90, Flex R$ 120,00 e Completo R$ 159,90 (o Claude cria pela API se a chave `sk_live_` for salva no formulário seguro do ambiente).
  2. Supabase → Edge Functions → Secrets: trocar `STRIPE_SECRET_KEY` pela chave real e `STRIPE_PRICE_ESSENCIAL`, `STRIPE_PRICE_FLEX` e `STRIPE_PRICE_COMPLETO` pelos IDs dos preços reais (`price_...`).
  3. Criar o webhook no modo real (mesmo destino e eventos do teste) e trocar `STRIPE_WEBHOOK_SECRET` (ficha 08).
  4. Avulsos no modo real: criar os 4 produtos de cobrança única em BRL (SOS avulso R$ 79,90 e R$ 54,90; consulta avulsa R$ 149,90 e R$ 109,90) e cadastrar `STRIPE_PRICE_GRATIS_SOS_AVULSO`, `STRIPE_PRICE_GRATIS_AGENDADA_AVULSO`, `STRIPE_PRICE_ASSINATURA_SOS_AVULSO` e `STRIPE_PRICE_ASSINATURA_AGENDADA_AVULSO`. Sem eles o app cobra o valor de tabela com um nome genérico.
  5. Portal do cliente (Configurações → Billing → Customer portal) no modo real: se a troca de plano estiver ligada, listar só os 3 planos novos, ou deixar desligada (o app já faz a troca). No modo de teste está desligada e o cancelamento é no fim do período (conferido em 2026-11-08).
  6. Métodos de pagamento: hoje só cartão e Apple Pay. Se ligar **Pix ou boleto** no modo real, antes inscrever `checkout.session.async_payment_succeeded` e `checkout.session.async_payment_failed` no webhook e pedir ao Claude para tratar esses eventos (o pagamento confirma depois; hoje o avulso só é liberado com o pagamento já aprovado).
- **Conferido em 2026-11-08 (modo de teste):** os 7 preços ativos (3 planos e 4 avulsos, em BRL) batem um a um com os secrets `STRIPE_PRICE_*` do Supabase; o webhook "soliv" está ativo com os 8 eventos e nenhuma entrega falhando.
- **Como conferir:** assinar um plano com cartão real de baixo valor (ou cupom de 100%), ver o plano no Perfil e cancelar dentro dos 7 dias (o reembolso sai automático).
- **Registrado em:** 2026-11-07.

#### 24. Voltar a exigir o código de verificação do admin

- **Situação:** desde 2026-11-25 (migration `20261125160000_mfa_do_admin_so_em_producao.sql`) a regra segue `app_settings.environment`: em `test` o admin entra só com a senha; em `production` (ou valor vazio) o código do app autenticador é exigido. Decisão confirmada em 2026-11-27: o código vale só em produção. Em 2026-11-27 o valor está `test`. O banco (`is_super_admin`), as edge functions de admin (`adminMfaSatisfied`) e o painel leem a mesma função, `admin_mfa_required()`. A conta de admin já tem o autenticador cadastrado e verificado, então a troca não trava ninguém.
- **O que fazer no lançamento:** `UPDATE public.app_settings SET environment = 'production', updated_at = now();`. O painel e as funções passam a exigir o código na hora.
- **Histórico:** de 2026-11-23 a 2026-11-25 a regra seguiu o código de convite (`20261123140000_mfa_do_admin_segue_codigo_de_convite.sql`).
- **Como conferir:** entrar com a conta de admin; depois da senha, a tela do código precisa aparecer e o painel não abre sem ele.
- **Aplicado em 2026-11-23:** migration `20261123140000_mfa_do_admin_segue_codigo_de_convite.sql` no Supabase (registrada no histórico). Conferido antes numa transação desfeita: com o código de convite, `admin_mfa_required()` = false; com `signup_invite_code = NULL`, true. Depois de aplicar, o código de convite continua o mesmo e o admin entra só com a senha.
- **Aplicado em 2026-11-09:** migration no Supabase (registrada no histórico) e 11 edge functions publicadas pela CLI com `--use-api`, mesmo `verify_jwt` de antes: `account-block-status` (nova), `admin-block-*`, `admin-update-*`, `admin-delete-*`, `admin-psychologist-management`, `psychologist-management`, `confirm-payment` e `payment-sync`. Conferido no banco, numa transação desfeita: aviso de bloqueio só com a senha certa (com prazo e por tempo indeterminado), sessões encerradas ao bloquear, admin com token aal1 aceito em `test` e recusado em `production`.
- **Registrado em:** 2026-11-09.

## Resolvidas

### 19. Teste de ponta a ponta dos planos novos (registrada em 2026-11-07, feito em 2026-11-09)

- **Resultado: 51 checagens, 50 passaram;** a outra era critério errado do teste (o SOS recusado no Flex volta com 200 e `SOS_NOT_ALLOWED`, que o app trata como "SOS indisponível"; conferido no banco que nenhum pedido foi criado). Modo de teste do Stripe, cartão 4242, chamando as mesmas edge functions e regras do banco que o app, com o login de cada conta.
  1. **Assinar o Flex:** o checkout que o app abre sai em R$ 120,00/mês; com o pagamento, o webhook grava "Flex" e o Perfil mostra o plano (2 contas).
  2. **Flex divide o atendimento:** depois do SOS, Agendar fica bloqueado e o servidor recusa a consulta ("Limite mensal de atendimento já utilizado em um SOS"); na outra conta, com consulta pedida, o SOS fica indisponível; com a consulta recusada pela psicóloga, a cota volta e o SOS é liberado de novo.
  3. **Subir para o Completo:** prévia de R$ 39,89 (diferença proporcional), troca na hora; quem usou o SOS pode agendar e quem pediu consulta pode usar o SOS no mesmo mês.
  4. **Plano Grátis:** diário só leitura, 3 hábitos e o 4º recusado, 1 plano de segurança e o 2º recusado, chat só leitura, grupos sem publicar nem reagir (11 de 11, com as mensagens certas).
  5. **Repasse:** SOS e consulta com chamada real de mais de 5 min com os dois conectados (311 s e 338 s); concluir a consulta com 1 min foi recusado; sincronizar deu **R$ 125,00** pendentes (R$ 85 + R$ 40) e sincronizar de novo não duplicou.
  - **Telas** (app rodando localmente, mesmo Supabase): Perfil com "Plano Grátis" e "Plano Completo", SOS sem plano com "Comprar um SOS avulso (R$ 79,90)", Planos com "Plano Atual: Completo — Renova em 09/12/2026".
- **O que foi simulado, e por quê:** a página de pagamento do Stripe não abre na sessão do Claude, então o pagamento foi feito pela API do Stripe com o mesmo cliente, preço e dados do checkout aberto pelo app; a consulta (marcada para o dia seguinte) foi trazida para a hora do teste; os dois atendimentos foram movidos para a semana anterior antes de sincronizar, porque o repasse só fecha semanas encerradas; a sincronização rodou direto no banco (o botão do admin pede a verificação em 2 etapas); a psicóloga de teste foi aprovada direto no banco.
- **Falta testar pelo celular/navegador de verdade:** a página de pagamento do Stripe (cartão, 3-D Secure, volta ao app) e o vídeo das chamadas (o teste mediu a conexão pelos avisos de mídia que o app manda, sem câmera). Itens do roteiro: `s06-21` a `s06-24` e `s03-42`.
- **Contas de teste** (senha passada na conversa de 2026-11-09; começam com `e2emw8j6r5f.` e terminam com `@example.com`): `flex1` e `flex2` (hoje no Completo, com assinatura de teste ativa no Stripe), `gratis` e `psico` (psicóloga aprovada, com R$ 125,00 de repasse pendente de teste). Apagar antes do lançamento (ou pedir ao Claude), junto com as assinaturas de teste.
- **Observação para deploys:** desde 2026-11-08 o `supabase/config.toml` é aceito pela CLI (v3) e lista o `verify_jwt` de **todas** as 45 funções igual ao Supabase (14 que faltavam foram incluídas; chaves antigas trocadas e `[inbucket]` virou `[local_smtp]`). Mesmo assim, depois de publicar pela CLI, conferir em Edge Functions que nenhuma mudou (teste `s19-08`). O histórico de migrations do Supabase também não bate com os nomes dos arquivos (o Lovable registra com outros números): não usar `supabase db push`; aplicar só a migration nova.

### 18. Avisar os psicólogos do novo valor do repasse (registrada em 2026-11-07, encerrada em 2026-11-09)

- O repasse mudou para R$ 85,00 (consulta) e R$ 40,00 (SOS) em 2026-11-07. Não há o que avisar: o app ainda não está em produção e não há psicólogos atendendo de verdade (só contas de teste). Os psicólogos que se cadastrarem já entram com os Termos e os valores novos.

### 23. Avisos do lint (registrada e resolvida em 2026-11-08)

- O `npx eslint .` não rodava (`typescript-eslint` 8.11 com ESLint 9.39); subiu para 8.46 e passou a mostrar 397 avisos. Todos tratados: **0 erros e 0 avisos**, sem mudar o que o app faz (tipos, 690 testes, build e as telas públicas no navegador conferidos depois).
- `any` (324): trocados por tipos de verdade no app e nas edge functions (`catch (error: unknown)` com `errorText`/`errorName` em `src/utils/errorMessage.ts` e `_shared/errors.ts` nas funções, que devolvem o mesmo texto de antes). Nos testes, o `any` continua liberado na configuração (os falsos do Supabase e do navegador precisam dele). Nenhum `any` implícito novo (128 antes e depois, todos antigos).
- Dependências de hooks (31): os efeitos que buscam dados quando o usuário ou um id muda ficaram marcados como intencionais, com o motivo na linha; incluir as funções faria o efeito rodar sem parar.
- Fast refresh (24): funções e constantes que estavam junto dos componentes foram para arquivos próprios (ex.: `src/components/moodOptions.ts`, `src/lib/routePermissions.ts`, `src/components/legal/consents.ts`); a regra fica desligada só para os componentes do shadcn/ui e os contextos (provider e hook no mesmo arquivo).
- Estilo (18): `const`, chaves nos `case`, blocos vazios comentados, `import` no `tailwind.config.ts`.
- As edge functions mudaram só em tipos (mesmo comportamento); vão junto na próxima publicação delas. Não foi possível checar os tipos delas com o Deno nesta sessão (a rede não chega a `esm.sh` e `deno.land`); o `deno lint` passa sem erro de sintaxe.

### 22. Limpezas no Stripe de teste e nos secrets (registrada e resolvida em 2026-11-08)

- Canceladas no Stripe (modo de teste) as 2 assinaturas de US$ 15 ("myproduct", sem e-mail) criadas pelo `stripe trigger` em 28/09 e 13/10, que renovavam sozinhas. Apagados dos secrets do Supabase `DAILY_API_KEY` e `FIREBASE_SERVER_KEY`, sem uso no código (o push usa a conta de serviço: `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`).
- Ficou de propósito: a assinatura de teste do `paciente01@gmail.com` no preço antigo do Premium (R$ 120, lida como Completo), a única ativa. Trocar para um plano novo no próximo teste de assinatura.

### 21. Documentos dos psicólogos e fotos do chat em bucket público (registrada e resolvida em 2026-11-08)

- Os buckets `documents` (documentos de cadastro e fotos do chat) e `psychologist-documents` estavam públicos: quem tinha o link abria sem login. O admin passou a abrir os documentos com link assinado de 5 minutos (`src/lib/storageDocument.ts`) e a migration `20261108230000_documentos_privados.sql` foi aplicada: os 4 buckets agora são privados. Conferido: o link público responde 400; pelo banco, o admin (com 2 etapas) e o dono leem o documento, e outra conta ou o admin sem 2 etapas não.
- Se a Lovable ainda não tiver publicado o front de 2026-11-08, os botões "Visualizar" e "Baixar" do painel de aprovação só voltam a abrir depois da publicação (o visualizador embaixo deles já funciona).

### 20. Edge functions antigas publicadas fora do repositório (registrada e resolvida em 2026-11-08)

- O Supabase tinha 6 edge functions que não existiam mais em `supabase/functions/` nem eram chamadas pelo app (sobras das versões antigas da Lovable), algumas sem as checagens de acesso atuais; uma delas mexia em contas de administrador. Apagadas em 2026-11-08: a lista do Supabase agora é igual às pastas do repositório e a chamada a elas responde 404. No banco só existe um admin, com 2 etapas; nada indica uso indevido.

### Varredura do Supabase (resolvida em 2026-11-07)

- Limpeza (funções e tabela sem uso, índices duplicados), índices nas chaves estrangeiras, políticas otimizadas e unificadas, visitante sem login sem acesso além do cadastro, funções internas fechadas para o app, lembretes de hábitos 478 ms → 27 ms. Testes de ponta a ponta repetidos depois: tudo igual para o usuário. Detalhes: `docs/visao-geral-do-produto.md` (2026-11-07) e ficha 20. Ficaram de fora, por decisão: `pg_net` no schema `public` (mover reinstala a extensão das rotinas) e índices ainda sem uso (o app ainda tem pouco tráfego para julgar; revisar depois do lançamento).

### Planos Essencial, Flex e Completo no modo de teste (resolvido em 2026-11-07)

- Plus virou Essencial, Premium virou Completo e o Flex é novo; Plano Grátis com limites; repasse R$ 85,00 / R$ 40,00. Migration `20261107120000_planos_essencial_flex_completo.sql` aplicada no Supabase, 12 edge functions publicadas (mesmo `verify_jwt` de antes), produtos e preços do modo de teste no Stripe e secrets `STRIPE_PRICE_ESSENCIAL`, `STRIPE_PRICE_FLEX` e `STRIPE_PRICE_COMPLETO` conferidos. Falta o modo real (pendência 17), o aviso aos psicólogos (18) e o teste pelo app (19).

### 8. SOS por mensagem (sugerida em 2026-10-04, feita em 2026-11-02)

- Na confirmação do SOS, "Por vídeo" (padrão) ou "Por mensagem". Conversa em tela cheia, 25 min a partir da 1ª resposta do psicólogo, "digitando…" e "visto". Psicólogo fora da conversa por 60 s ou sem responder por 2 min: o paciente pode chamar outro psicólogo (SOS devolvido) e o psicólogo recebe push urgente. Cota e repasse como no vídeo; mensagens guardadas por 3 meses (ficha 02).

### 10. Plano pós-crise para o paciente (sugerida em 2026-10-04, feita em 2026-11-01)

- Na chamada (SOS ou consulta), o psicólogo preenche um plano de segurança com o paciente pelo botão "Plano pós-crise". O paciente recebe ao fim do atendimento, em "Recomendados para você", e salva (pode editar antes) ou ignora. O plano salvo mantém o selo "Recomendado por [nome]" (ficha 14).

### 9. Triagem rápida no SOS (sugerida em 2026-10-04, feita em 2026-10-31)

- Opções para tocar na tela de confirmação, todas opcionais (ficha 02). Risco de suicídio ou perigo: números de emergência na hora e pedido na frente da fila do psicólogo. O pedido continua indo para todos os psicólogos online.

### 7. Repositório renomeado para `soliv` (registrada em 2026-10-04, resolvida em 2026-10-13)

- Renomeado direto no GitHub (`HenriquePetrelli/soliv`), sem desconectar a Lovable: a sincronização continuou. O endereço antigo (`calmconnect-auth-flow`) redireciona para o novo.
- Não desconectar a Lovable do GitHub: ao reconectar, ela cria um repositório novo e não importa o existente.

### Webhook do Stripe no modo de teste (resolvido em 2026-10-13)

- Destino "veliv" na área restrita do Stripe apontando para `stripe-webhook`, com os 8 eventos que o app trata, e `STRIPE_WEBHOOK_SECRET` nos secrets. Teste com `stripe trigger customer.subscription.updated`: `invoice.paid`, `customer.subscription.created` e `customer.subscription.updated` entregues com 200.
- No lançamento: repetir no modo real com as chaves de produção (ficha 08).

### 3. Firebase para o push (registrada em 2026-10-04, resolvida em 2026-10-13)

- App Web criado no projeto Firebase `app-soliv` (o mesmo do app Android) e configuração no `.env` (6 valores e a chave do certificado push da Web). A conta de serviço (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`) foi cadastrada nos secrets das edge functions.
- Teste: aviso de teste criado pelo banco para a conta paciente01 chegou como push.
- Limites do push pelo navegador (não são defeitos do app): no Android, a economia de bateria pode atrasar ou bloquear o push com o Chrome fechado (liberar em Configurações → Apps → Chrome → Bateria → "Sem restrições"); no iPhone, só funciona com o site adicionado à Tela de Início pelo Safari (iOS 16.4+); no computador, só com o Chrome aberto ou rodando em segundo plano. O app Android instalado recebe sempre.

### 1. Senha do admin exposta no repositório (registrada em 2026-10-03, resolvida em 2026-10-13)

- A senha da conta de admin, que estava em texto puro na migração `20250729171947-8c6e37ba-06ef-4ba2-96e4-260ba4e8a0f3.sql`, foi trocada. A senha antiga continua no histórico do Git, mas não abre mais a conta.
- Em 2026-10-30, a verificação em duas etapas passou a ser obrigatória para o admin (app autenticador; ficha 19). Fica para depois: trocar o e-mail do admin quando houver domínio (em 2026-11-08 a única conta admin no banco é `admin@admin.com`, com 2 etapas; o `admin@calmconnect.com` citado antes não existe mais).

### Decisões de produto (registradas de 2026-10-04 a 2026-10-19, decididas em 2026-10-28)

- **4. SOS de antes da correção do repasse:** não serão pagos; o app ainda não estava em produção. Os registros foram apagados do livro.
- **11. Resumo da sessão:** dois campos. O resumo continua visível ao paciente; a **anotação privada** fica só com o psicólogo (ficha 04).
- **12. Denúncias nos grupos:** mantidas as 3 denúncias pendentes de pessoas diferentes (ficha 16).
- **13. SOS curto:** o SOS só entra no repasse com 5 minutos de chamada com os dois conectados, como a consulta (ficha 09).
- **14. Repasses de psicólogo excluído:** arquivados por 5 anos sem ligação com a conta, só para o admin; depois uma rotina apaga (ficha 09).
- **15. Consulta depois do fim do plano:** cancelada quando o plano termina, com aviso ao paciente 3 dias antes; com o plano marcado para não renovar, não dá para agendar depois do fim (fichas 04 e 08).

### Avaliação da consulta agendada (registrada em 2026-10-04, resolvida em 2026-10-04)

- O fim da chamada já pedia a avaliação; faltava o resto. Agora: se o paciente fechar o app ou a chamada cair antes da tela de avaliação, o app convida a avaliar ao abrir de novo (sem bloquear, dá para pular); o histórico de consultas mostra a nota de cada consulta ou o botão "Avaliar" (até 30 dias depois); a avaliação fica ligada à consulta e ao psicólogo e entra na média dele.
- Achados no caminho e corrigidos: o histórico de consultas do paciente aparecia sempre vazio (usava a lista de próximas consultas), e qualquer usuário podia gravar avaliação para uma sessão da qual não participou, mexendo na média de qualquer psicólogo.

### Varredura de segurança (resolvida em 2026-10-04)

- Corrigido (migrations `20261003210511_25be134c-176c-4bfc-8b28-4715f7b98a8f.sql` e `20261004220000_storage_upload_limits.sql` e edge functions): rotinas agendadas que qualquer pessoa podia disparar com a chave pública do app; psicólogo não aprovado lendo e aceitando pedidos de SOS (com nome e sintomas do paciente); Premium grátis inserindo a própria assinatura; psicólogo se aprovando e paciente se desbloqueando direto na tabela; CPF, Pix, e-mail e documentos de todos os psicólogos visíveis para qualquer usuário; funções que gravavam dados de outros usuários; limite de requisições que dava para esgotar no nome de outra pessoa (bloquear o SOS dela); cancelamento do SOS de outra pessoa; injeção de HTML nos e-mails de suporte; papel do usuário (admin/psicólogo) lido de um campo que o próprio usuário edita; força bruta de código de empresa; uploads sem limite de tipo e tamanho no servidor.
- Verificado sem problema: SQL injection (todas as consultas usam parâmetros; o SQL dinâmico só existe em migrations, com identificadores escapados), XSS (o React escapa o texto; o único HTML cru é o CSS do gráfico), webhook do Stripe (assinatura conferida), prompt injection (o app não usa IA).

### Excluir conversa apagava para os dois lados (registrada em 2026-10-04, resolvida em 2026-10-04)

- "Excluir" agora oculta a conversa só para quem excluiu, como no WhatsApp; o outro lado continua com o histórico, e a conversa volta à lista se chegar mensagem nova. Reabrir com o mesmo psicólogo recupera a conversa (antes dava erro de conversa duplicada). Migration `20261003232116_d6f3adac-0952-4317-8e77-a3a5ec8ff312.sql`.

### Ajustes de privacidade achados ao documentar (registrados e resolvidos em 2026-10-04)

- Curtidas dos grupos de apoio não são mais legíveis por outros usuários (só os totais); trocar a reação passou a funcionar (falhava em silêncio); o autor não altera mais os contadores do próprio depoimento; a pontuação dos questionários é recalculada em qualquer alteração; o limite de 2 anotações por dia do diário é conferido também no banco (e a data não pode ser retroativa). Migration `20261003232116_d6f3adac-0952-4317-8e77-a3a5ec8ff312.sql`.
- Mensagens de regra do banco voltaram a aparecer para o usuário: o app trocava todas por uma mensagem genérica, porque os erros do Supabase chegam como objeto e não como `Error` (`src/utils/errorMessage.ts`).
- O app publicado não abre mais dentro de outros sites (proteção contra clickjacking, `src/lib/frameGuard.ts`), já que a hospedagem não permite o cabeçalho `X-Frame-Options`.
