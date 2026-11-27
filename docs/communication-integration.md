# Lobby — etapa 2: fronteira de integração

## Estado desta entrega

A leitura fornecida indica um repositório sem código-fonte da etapa 1. Esta entrega cria uma base React/TanStack Router/Tailwind, uma página de disponibilidade e regras puras de comunicação. Não implementa nem substitui autenticação, presença, RLS, Realtime ou i18n existentes.

Há agora um componente React de vídeo usando o SDK oficial Daily. Ainda não há implementação de conexão Supabase, migrations, armazenamento ou processamento de IA. Os contratos TypeScript não descrevem tabelas reais. Nenhum teste, build ou migration foi executado nesta leitura.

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

- Provedor de vídeo: Daily, conforme o pedido; componente cliente incluído, emissão autenticada de tokens ainda pendente.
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

## Componente de vídeo entregue

`src/features/communication/DailyMeeting.tsx` recebe `roomId` da planta existente e uma instância estável de `MeetingServices`. Sem esses parâmetros, apresenta apenas o estado indisponível; não inventa uma sessão, uma organização ou uma sala. O componente integrado deve ser remontado quando a sessão mudar. Os módulos da etapa 1 não foram modificados.

O componente usa `createCallObject` do SDK oficial, renderiza câmera, áudio e tela compartilhada dos participantes e oferece controles locais de câmera, microfone, compartilhamento e saída. A entrada começa com câmera e microfone desligados. Não oferece gravação, transcrição ou APIs de envio de mídia para IA. Erros do provedor não são expostos, e tokens não são persistidos no armazenamento do navegador.

`meeting-integration.ts` descreve DTOs e uma fronteira de serviço, não endpoints existentes nem esquema de banco. O serviço ainda precisa ser implementado junto à etapa 1:

- `getSession`: reutilizar a sessão existente, sem implementar login paralelo.
- `acquireAccess`: chamar uma edge function autenticada. Ela deve verificar JWT, organização, associação ativa, permissão de entrada e capacidade de 70 participantes de forma atômica. Deve reservar uma participação e emitir token individual de sala privada com expiração, identidade e permissões restritas, sem privilégios de proprietário ou gravação. Apenas o servidor utiliza a chave Daily.
- O identificador da sala recebido do navegador nunca autoriza a entrada. A edge function deve resolver sua associação à organização verificada e selecionar a URL Daily no servidor.
- `subscribeAccess`: acompanhar encerramento, remoção, logout e troca de organização usando canais privados autorizados. Revogação ou erro encerra a mídia local. O servidor também precisa expulsar o participante no Daily: fechar apenas a interface não invalida um token.
- `renewAccess`: renovar a participação a cada 15 segundos. Autorizar novamente a sessão e associação; não estender o token silenciosamente. Falha encerra a chamada local.
- `releaseAccess`: liberar a participação de forma idempotente. O último participante deve encerrar a reunião e bloquear novas entradas com tokens antigos. Um processo no servidor deve expirar participações abandonadas; o fechamento da aba não garante uma requisição de saída.
- Definir timeout finito nas operações do adaptador. A expiração de tokens e a expulsão também precisam ser impostas no Daily, inclusive quando a aba estiver suspensa.

A validação cliente rejeita organizações/usuários divergentes, concessões expiradas e URLs fora de HTTPS em subdomínios Daily. Ela não verifica criptograficamente o token e não substitui autorização no servidor. Domínios personalizados não são aceitos nesta implementação.

O tradutor existente deve fornecer as chaves `communication.meeting.*`: `title`, `joinNotice`, `join`, `joining`, `joined`, `ended`, `error`, `leave`, `participant`, `you`, `cameraOff`, `sharedScreen`, `enablePlayback`, `mediaError`, `releaseError`, `mute`, `unmute`, `disableCamera`, `enableCamera`, `stopSharing` e `shareScreen`. Os seis idiomas reais não foram fornecidos; nenhum catálogo paralelo foi criado. O aviso de entrada deve informar que câmera e microfone começam desligados. Os avisos de gravação e análise continuam pendentes e são separados desse aviso de entrada.

O componente não implementa ainda chat de reunião, levantar a mão, reações, enquetes, gravação, análise, chamadas privadas ou status ocupado. Também não comprova capacidade de 70 participantes: essa capacidade depende da configuração Daily, do controle de admissão e de validação integrada. A página inicial continua indicando indisponibilidade até receber os serviços reais.

## Verificação disponível

O script `npm test` executa os testes locais de domínio e de validação defensiva de acesso incluídos. O script `npm run build` verifica TypeScript e gera o aplicativo. Esses comandos estão definidos, mas não foram executados nesta entrega. Os critérios de aceite com múltiplos usuários continuam pendentes de implementação e verificação integrada.
