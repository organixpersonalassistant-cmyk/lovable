# Lobby — etapa 2: fronteira de integração

## Estado desta entrega

A leitura fornecida indica um repositório sem código-fonte da etapa 1. Esta entrega cria uma base React/TanStack Router/Tailwind, uma página de disponibilidade e regras puras de comunicação. Não implementa nem substitui autenticação, presença, RLS, Realtime ou i18n existentes.

Não há conexão Supabase, migrations, armazenamento, SDK Daily nem processamento de IA nesta entrega. Os contratos TypeScript não descrevem tabelas reais. Nenhum teste, build ou migration foi executado nesta leitura.

## Regras implementadas localmente

- Raio configurável em `src/features/communication/config.ts`.
- Distância euclidiana entre coordenadas do mesmo piso; a borda de três posições está incluída.
- Seleção de destinatários ativos e online da mesma organização no instante do envio.
- Lista imutável de destinatários, incluindo o autor, para preservar o histórico após deslocamento.
- Mensagens de até 2.000 pontos de código Unicode, após remoção dos espaços das extremidades.
- Exclusão pelo autor com conteúdo nulo e marcador identificado por chave de tradução.
- Validação de conversa direta entre usuários distintos, ativos e da mesma organização.
- Cálculo de expiração de convite em 30 segundos.

Estas funções não são mecanismos de autorização. Seus testes cobrem somente regras locais, não RLS, entrega Realtime ou persistência.

## Contrato com a etapa 1

`src/features/communication/integration.ts` define o adaptador de comunicação. Sua implementação deverá reutilizar o cliente Supabase, sessão, associação à organização, presença e tradutor da etapa 1, sem criar um segundo sistema de contas.

O serviço deve obter autor e organização da sessão verificada. A posição e os destinatários precisam ser verificados no servidor; a lista calculada no navegador nunca autoriza uma entrega. A gravação da mensagem e dos destinatários deve ser atômica. Consultas e eventos devem respeitar tanto a organização quanto os destinatários originais. Um canal público da organização com filtragem apenas no navegador não atende ao requisito.

O histórico deve usar paginação por cursor estável, com ordenação por instante e identificador. Reenvios usam chave de idempotência. Exclusões removem o corpo persistido, inclusive de prévias, e publicam um marcador para os destinatários originais. Na reconexão, o histórico deve ser reconciliado para não manter conteúdo excluído em cache.

Após mudança de sessão ou organização, o adaptador deve cancelar assinaturas e limpar dados locais. Contadores de não lidas devem ser derivados de leitura persistida, não apenas de eventos recebidos.

## Decisões registradas

- Provedor de vídeo: Daily, conforme o pedido; ainda não integrado.
- Exclusão de mensagem: remoção do conteúdo para todos, mantendo marcador.
- Faixa de 1–10 usuários: 10 horas mensais de análise.
- Faixas de 11–25, 26–40 e 41–70: valores intencionalmente nulos até decisão explícita; não liberar análise usando uma estimativa silenciosa.
- Gravação e análise: limites independentes de quatro horas.
- Seis reações fixas definidas na configuração.

## Requisitos de segurança ainda não implementados

Tokens Daily devem ser emitidos por uma edge function após verificar sessão, organização, associação à reunião e limite de participantes. A chave Daily nunca deve ser enviada ao frontend. Encerrar a reunião precisa invalidar o acesso à sala; expiração de token isoladamente não substitui encerramento e controle de participantes ativos.

Gravação e análise precisam de consentimentos separados. O sistema deve aguardar a decisão de todos; participantes que recusarem continuam na reunião, mas suas faixas de mídia não podem entrar no processamento correspondente. Novos participantes precisam decidir antes de suas faixas serem incluídas. A gravação deve respeitar também a restrição de membros gravarem a si mesmos, sem presumir autorização para gravar terceiros. Não habilitar gravação composta de toda a sala sem comprovar a exclusão de quem não consentiu.

A limpeza de gravações temporárias precisa de execução no servidor e prazo de expiração. Eventos de fechamento de página não garantem exclusão, pois podem não ser enviados. O download deve ser privado e o arquivo eliminado após confirmação de conclusão; também deve haver limpeza para abandono, queda de conexão e expiração. Cada gravação pertence ao seu iniciador.

A análise exige reserva e liquidação atômicas da cota para evitar consumo concorrente excessivo, deduplicação da transcrição por reunião, resumos por idioma e acesso restrito aos participantes que consentiram. O consentimento de análise não pode depender da gravação baixável. Análise posterior exige mídia autorizada capturada durante a reunião, com política explícita de retenção.

Os avisos de gravação e análise deverão ser adicionados aos seis catálogos reais da etapa 1. Os idiomas não foram presumidos. Compras de horas extras exigem confirmação confiável do pagamento, sem crédito concedido pelo navegador. Delegação ao RH e painel de consumo devem ser verificados no servidor.

## Verificação disponível

O script `npm test` executa os testes locais de domínio incluídos. O script `npm run build` verifica TypeScript e gera o aplicativo. Esses comandos estão definidos, mas não foram executados nesta entrega. Os critérios de aceite com múltiplos usuários continuam pendentes de implementação e verificação integrada.
