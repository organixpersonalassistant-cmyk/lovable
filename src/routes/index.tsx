import { createRoute } from '@tanstack/react-router';
import { Route as rootRoute } from '@/routes/__root';
import { Button } from '@/components/ui/button';
import { DailyMeeting } from '@/features/communication/DailyMeeting';
import { COMMUNICATION_LIMITS, MONTHLY_ANALYSIS_TIERS } from '@/features/communication/config';

export const Route = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: CommunicationPage,
});

const modules = [
  { title: 'Conversas', description: 'Chat por proximidade e conversas diretas, com histórico e exclusão para todos.', detail: 'Regras locais preparadas · persistência pendente', icon: '↔' },
  { title: 'Chamadas e salas', description: 'Chamadas privadas e reuniões com vídeo, tela compartilhada, reações e enquetes.', detail: 'Componente de vídeo Daily criado · tokens e demais recursos pendentes', icon: '◎' },
  { title: 'Gravação', description: 'Consentimento individual, armazenamento temporário e download privado.', detail: 'Captura e armazenamento pendentes', icon: '◉' },
  { title: 'Análise da reunião', description: 'Uma transcrição por reunião, resumos por idioma e consumo mensal compartilhado.', detail: 'Processamento e cotas pendentes', icon: '≋' },
];

function CommunicationPage() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-5">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-xl font-bold text-primary-foreground">L</span>
            <div>
              <p className="text-lg font-bold tracking-tight">Lobby</p>
              <p className="text-xs text-muted-foreground">Escritório virtual</p>
            </div>
          </div>
          <span className="rounded-full border bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">Etapa 2 · Em integração</span>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-8 px-6 py-10 sm:py-14">
        <section className="max-w-3xl space-y-4">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-foreground">Comunicação e colaboração</p>
          <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">Mais perto, mesmo à distância.</h1>
          <p className="text-base leading-7 text-muted-foreground">Conversas ao lado da mesa, encontros em sala e registros das decisões. Esta é a base de integração da segunda etapa do Lobby.</p>
        </section>

        <section aria-labelledby="integration-title" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950">
          <h2 id="integration-title" className="font-semibold">Aguardando conexão com a etapa 1</h2>
          <p className="mt-2 max-w-4xl text-sm leading-6">O código de autenticação, organização, presença e idiomas da etapa 1 não consta nesta leitura do projeto. Esta página não representa uma sessão autenticada. Mensagens, chamadas e gravações ainda não estão habilitadas, e nenhum dado é enviado ou salvo.</p>
        </section>

        <section aria-label="Módulos da comunicação" className="grid gap-5 md:grid-cols-2">
          {modules.map((module) => (
            <article key={module.title} className="flex flex-col rounded-2xl border bg-card p-6 shadow-sm">
              <span aria-hidden="true" className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/20 text-2xl text-foreground">{module.icon}</span>
              <h2 className="text-xl font-semibold">{module.title}</h2>
              <p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">{module.description}</p>
              <p className="mt-6 border-t pt-4 text-xs font-medium text-muted-foreground">{module.detail}</p>
            </article>
          ))}
        </section>

        <DailyMeeting />

        <section className="grid gap-6 rounded-2xl border bg-card p-6 lg:grid-cols-2">
          <div>
            <h2 className="text-lg font-semibold">Parâmetros da etapa</h2>
            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Raio de proximidade</dt><dd className="font-medium">{COMMUNICATION_LIMITS.proximityRadius} posições</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Mensagem</dt><dd className="font-medium">Até {COMMUNICATION_LIMITS.messageCharacters.toLocaleString('pt-BR')} caracteres</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Convite privado</dt><dd className="font-medium">30 segundos</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Participantes por sala</dt><dd className="font-medium">Até {COMMUNICATION_LIMITS.roomParticipants}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Vídeo</dt><dd className="font-medium">Daily · integração pendente</dd></div>
            </dl>
          </div>
          <div className="rounded-xl bg-muted p-5">
            <h3 className="font-semibold">Cota mensal de análise</h3>
            <ul className="mt-4 space-y-3 text-sm">
              {MONTHLY_ANALYSIS_TIERS.map((tier) => (
                <li key={tier.minUsers} className="flex justify-between gap-3">
                  <span className="text-muted-foreground">{tier.minUsers}–{tier.maxUsers} usuários</span>
                  <span className="font-medium">{tier.hours === null ? 'A definir' : `${tier.hours} horas`}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs leading-5 text-muted-foreground">As faixas maiores precisam de valores explícitos antes do lançamento. Nenhum saldo real está sendo consultado.</p>
          </div>
        </section>

        <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
          <Button disabled aria-describedby="availability">Abrir comunicação</Button>
          <p id="availability" className="text-sm text-muted-foreground">Disponível após a integração com os serviços da etapa 1.</p>
        </div>
      </div>
    </main>
  );
}
