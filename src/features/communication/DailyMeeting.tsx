import { useEffect, useRef, useState } from 'react';
import DailyIframe, { type DailyCall, type DailyParticipant } from '@daily-co/daily-js';
import { Button } from '@/components/ui/button';
import { validateMeetingAccess, type MeetingServices } from './meeting-integration';

interface Props {
  roomId?: string;
  services?: MeetingServices;
}

type Translate = MeetingServices['translate'];

function MediaTrack({ track, video, muted, label, t }: {
  track: MediaStreamTrack;
  video: boolean;
  muted: boolean;
  label: string;
  t: Translate;
}) {
  const element = useRef<HTMLVideoElement | null>(null);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    const node = element.current;
    if (!node) return;
    let active = true;
    node.srcObject = new MediaStream([track]);
    setBlocked(false);
    void node.play().catch(() => { if (active) setBlocked(true); });
    return () => {
      active = false;
      node.pause();
      node.srcObject = null;
      // Tracks belong to Daily. Do not stop a shared track when a tile unmounts.
    };
  }, [track]);

  return (
    <div className={video ? 'relative aspect-video overflow-hidden rounded-xl bg-slate-950' : 'flex items-center justify-center'}>
      <video ref={element} autoPlay playsInline muted={muted} aria-label={label}
        className={video ? 'h-full w-full object-contain' : 'hidden'} />
      {blocked && (
        <button type="button" className="rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground"
          onClick={() => {
            void element.current?.play().then(() => setBlocked(false)).catch(() => setBlocked(true));
          }}>
          {t('communication.meeting.enablePlayback')}
        </button>
      )}
    </div>
  );
}

function ParticipantTile({ participant, t }: { participant: DailyParticipant; t: Translate }) {
  const tracks = participant.tracks;
  const camera = tracks.video.state === 'playable' ? tracks.video.persistentTrack : null;
  const audio = tracks.audio.state === 'playable' ? tracks.audio.persistentTrack : null;
  const screen = tracks.screenVideo.state === 'playable' ? tracks.screenVideo.persistentTrack : null;
  const screenAudio = tracks.screenAudio.state === 'playable' ? tracks.screenAudio.persistentTrack : null;
  const name = participant.user_name || t('communication.meeting.participant');

  return (
    <article className="space-y-2 rounded-xl border bg-card p-3 text-foreground">
      {camera ? <MediaTrack track={camera} video muted label={name} t={t} /> : (
        <div className="flex aspect-video items-center justify-center rounded-xl bg-muted px-4 text-center text-sm text-muted-foreground">
          {t('communication.meeting.cameraOff')}
        </div>
      )}
      <p className="truncate text-sm font-medium">{name}{participant.local ? ` · ${t('communication.meeting.you')}` : ''}</p>
      {!participant.local && audio && <MediaTrack track={audio} video={false} muted={false} label={name} t={t} />}
      {screen && <MediaTrack track={screen} video muted label={t('communication.meeting.sharedScreen')} t={t} />}
      {!participant.local && screenAudio && <MediaTrack track={screenAudio} video={false} muted={false} label={t('communication.meeting.sharedScreen')} t={t} />}
    </article>
  );
}

function ActiveMeeting({ roomId, services, onExit }: {
  roomId: string;
  services: MeetingServices;
  onExit: () => void;
}) {
  const callRef = useRef<DailyCall | null>(null);
  const [participants, setParticipants] = useState<DailyParticipant[]>([]);
  const [status, setStatus] = useState<'joining' | 'joined' | 'ended' | 'error'>('joining');
  const [controlBusy, setControlBusy] = useState(false);
  const [controlError, setControlError] = useState(false);
  const [cleanupError, setCleanupError] = useState(false);
  const t: Translate = (key, values) => services.translate(key, values);

  useEffect(() => {
    let disposed = false;
    let closed = false;
    let call: DailyCall | null = null;
    let leaseId: string | null = null;
    let unsubscribe: (() => void) | undefined;
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    let expiryCheck: ReturnType<typeof setInterval> | undefined;
    let renewing = false;

    const release = async (id: string) => {
      try {
        await services.releaseAccess(id);
      } catch {
        // Server-side lease expiration remains mandatory if this request fails.
        if (!disposed) setCleanupError(true);
      }
    };

    const shutdown = () => {
      if (closed) return;
      closed = true;
      if (heartbeat) clearInterval(heartbeat);
      if (expiryCheck) clearInterval(expiryCheck);
      try { unsubscribe?.(); } catch { /* Continue media and lease cleanup. */ }
      unsubscribe = undefined;
      const instance = call;
      call = null;
      callRef.current = null;
      if (instance) {
        void (async () => {
          try { await instance.leave(); } catch { /* Destroy even if leaving fails. */ }
          try { await instance.destroy(); } catch { /* Session lease still expires server-side. */ }
        })();
      }
      const id = leaseId;
      leaseId = null;
      if (id) void release(id);
    };

    const finish = (next: 'ended' | 'error') => {
      if (closed || disposed) return;
      setStatus(next);
      setParticipants([]);
      shutdown();
    };

    const start = async () => {
      try {
        const session = await services.getSession();
        if (disposed || closed) return;
        if (!session?.member.active) throw new Error('AUTHENTICATION_REQUIRED');
        const access = await services.acquireAccess({ roomId });
        if (disposed || closed) {
          await release(access.leaseId);
          return;
        }
        leaseId = access.leaseId;
        validateMeetingAccess(access, session);

        const stopSubscription = services.subscribeAccess({
          leaseId,
          onRevoked: () => finish('ended'),
          onError: () => finish('error'),
        });
        if (closed || disposed) { stopSubscription(); return; }
        unsubscribe = stopSubscription;

        const expiresAt = Date.parse(access.expiresAt);
        expiryCheck = setInterval(() => {
          if (Date.now() >= expiresAt) finish('ended');
        }, 1_000);
        heartbeat = setInterval(() => {
          if (renewing || closed || !leaseId) return;
          renewing = true;
          void services.renewAccess(leaseId)
            .catch(() => finish('error'))
            .finally(() => { renewing = false; });
        }, 15_000);

        const instance = DailyIframe.createCallObject();
        call = instance;
        callRef.current = instance;
        const refresh = () => {
          if (!disposed && !closed) setParticipants(Object.values(instance.participants()));
        };
        instance.on('participant-joined', refresh);
        instance.on('participant-updated', refresh);
        instance.on('participant-left', refresh);
        instance.on('track-started', refresh);
        instance.on('track-stopped', refresh);
        instance.on('left-meeting', () => finish('ended'));
        instance.on('error', () => finish('error'));
        instance.on('camera-error', () => { if (!disposed && !closed) setControlError(true); });

        // Tokens remain in memory. Start muted; permission is requested by explicit controls.
        await instance.join({ url: access.url, token: access.token, startAudioOff: true, startVideoOff: true });
        if (disposed || closed) return;
        if (Date.now() >= expiresAt) { finish('ended'); return; }
        setStatus('joined');
        refresh();
      } catch {
        // Do not expose provider errors, URLs or tokens in UI/logs.
        finish('error');
      }
    };

    void start();
    return () => {
      disposed = true;
      shutdown();
    };
  }, [roomId, services]);

  const local = participants.find((participant) => participant.local);
  const micOn = Boolean(local?.audio);
  const cameraOn = Boolean(local?.video);
  const sharing = Boolean(local?.screen);

  const control = async (action: (call: DailyCall) => unknown) => {
    const instance = callRef.current;
    if (!instance || controlBusy || status !== 'joined') return;
    setControlBusy(true);
    setControlError(false);
    try { await action(instance); } catch { setControlError(true); }
    finally { setControlBusy(false); }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-sm text-muted-foreground">{t(`communication.meeting.${status}`)}</p>
        <Button onClick={onExit}>{t('communication.meeting.leave')}</Button>
      </div>
      {controlError && <p role="alert" className="rounded-lg border bg-muted p-3 text-sm">{t('communication.meeting.mediaError')}</p>}
      {cleanupError && <p role="alert" className="rounded-lg border bg-muted p-3 text-sm">{t('communication.meeting.releaseError')}</p>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {participants.map((participant) => <ParticipantTile key={participant.session_id} participant={participant} t={t} />)}
      </div>
      {status === 'joined' && (
        <div className="flex flex-wrap gap-3 rounded-xl bg-muted p-4">
          <Button disabled={controlBusy} aria-pressed={micOn} onClick={() => void control((call) => call.setLocalAudio(!micOn))}>
            {t(micOn ? 'communication.meeting.mute' : 'communication.meeting.unmute')}
          </Button>
          <Button disabled={controlBusy} aria-pressed={cameraOn} onClick={() => void control((call) => call.setLocalVideo(!cameraOn))}>
            {t(cameraOn ? 'communication.meeting.disableCamera' : 'communication.meeting.enableCamera')}
          </Button>
          <Button disabled={controlBusy} aria-pressed={sharing} onClick={() => void control((call) => sharing ? call.stopScreenShare() : call.startScreenShare())}>
            {t(sharing ? 'communication.meeting.stopSharing' : 'communication.meeting.shareScreen')}
          </Button>
        </div>
      )}
    </div>
  );
}

/** Mount from an existing floor door or room button. Keep services stable for the session. */
export function DailyMeeting({ roomId, services }: Props) {
  const [requested, setRequested] = useState(false);

  useEffect(() => { setRequested(false); }, [roomId, services]);

  if (!roomId || !services) {
    return (
      <section className="space-y-3 rounded-2xl border bg-card p-6 text-foreground">
        <h2 className="text-lg font-semibold">Sala de reunião · vídeo</h2>
        <p className="text-sm leading-6 text-muted-foreground">O componente de vídeo Daily está preparado para receber a sala selecionada na planta e o serviço autenticado de acesso. Câmera, microfone e compartilhamento de tela permanecem desligados enquanto essa integração não estiver disponível.</p>
        <Button disabled>Entrar na sala</Button>
      </section>
    );
  }

  return (
    <section className="space-y-4 rounded-2xl border bg-card p-6 text-foreground">
      <h2 className="text-lg font-semibold">{services.translate('communication.meeting.title')}</h2>
      {requested ? <ActiveMeeting key={roomId} roomId={roomId} services={services} onExit={() => setRequested(false)} /> : (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{services.translate('communication.meeting.joinNotice')}</p>
          <Button onClick={() => setRequested(true)}>{services.translate('communication.meeting.join')}</Button>
        </div>
      )}
    </section>
  );
}
