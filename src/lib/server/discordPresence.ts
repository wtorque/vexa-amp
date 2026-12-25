import { Client } from 'discord-rpc';

export interface PresencePayload {
  title?: string;
  artist?: string;
  album?: string;
  url?: string;
  thumbnail?: string;
  duration?: number;
  position?: number;
}

interface DiscordState {
  client: Client | null;
  loginPromise: Promise<Client | null> | null;
  isReady: boolean;
}

const g = globalThis as typeof globalThis & { __vexaDiscord?: DiscordState };
const state: DiscordState = (g.__vexaDiscord ??= {
  client: null,
  loginPromise: null,
  isReady: false,
});

async function getClient(): Promise<Client | null> {
  const clientId = process.env.DISCORD_CLIENT_ID;
  if (!clientId) return null;

  if (state.client && state.isReady) {
    return state.client;
  }

  if (state.loginPromise) {
    return state.loginPromise;
  }

  const newClient = new Client({ transport: 'ipc' });

  newClient.on('ready', () => {
    state.isReady = true;
    console.log('[Vexa API] Discord Rich Presence connected');
  });

  newClient.on('disconnected', () => {
    state.isReady = false;
    state.client = null;
    state.loginPromise = null;
    console.log('[Vexa API] Discord Rich Presence disconnected');
  });

  newClient.on('error', (err) => {
    console.warn('[Vexa API] Discord Rich Presence error:', err?.message || err);
  });

  state.loginPromise = newClient
    .login({ clientId })
    .then(() => {
      state.client = newClient;
      state.isReady = true;
      return state.client;
    })
    .catch((err) => {
      console.warn('[Vexa API] Discord login failed:', err?.message || err);
      state.client = null;
      state.isReady = false;
      return null;
    })
    .finally(() => {
      state.loginPromise = null;
    });

  return state.loginPromise;
}

function isPublicHttpUrl(url?: string): url is string {
  return Boolean(
    url &&
      (url.startsWith('https://') || url.startsWith('http://')) &&
      !url.includes('localhost') &&
      !url.includes('127.0.0.1'),
  );
}

function buildActivity({ title, artist, album, url, thumbnail, duration, position }: PresencePayload) {
  const details = title ? String(title).slice(0, 128) : 'Vexa Amplifier';
  const stateLabel = artist ? String(artist).slice(0, 128) : 'Listening';

  const now = Date.now();
  const dur = typeof duration === 'number' && duration > 0 ? Math.round(duration) : 0;
  const pos = typeof position === 'number' && position >= 0 ? Math.round(position) : 0;

  const timestamps =
    dur > 0
      ? { start: Math.round(now - pos), end: Math.round(now - pos + dur) }
      : { start: now };

  const largeImage = thumbnail || process.env.DISCORD_LARGE_IMAGE_KEY || 'vexa';
  const assets = {
    large_image: largeImage,
    large_text: album ? `${details} • ${album}`.slice(0, 128) : details,
    small_image: 'play',
    small_text: 'Playing',
  };

  // Discord rejects localhost/127.0.0.1 button URLs.
  const buttons: { label: string; url: string }[] = [];
  if (isPublicHttpUrl(url)) {
    buttons.push({ label: 'Play on YouTube', url: url.slice(0, 512) });
  }

  const appUrl = process.env.PUBLIC_APP_URL;
  if (isPublicHttpUrl(appUrl) && buttons.length < 2) {
    buttons.push({ label: 'Open in Vexa', url: appUrl.slice(0, 512) });
  }

  return {
    type: 2, // LISTENING ("Listening to <Application Name>")
    details,
    state: stateLabel,
    instance: false,
    timestamps,
    assets,
    ...(buttons.length > 0 ? { buttons } : {}),
  };
}

/**
 * Connect to local Discord IPC and update the active Listening Rich Presence.
 */
export async function updatePresence(payload: PresencePayload = {}) {
  const rpc = await getClient();
  if (!rpc) {
    return {
      enabled: false,
      reason: process.env.DISCORD_CLIENT_ID
        ? 'Discord client not connected or not running'
        : 'DISCORD_CLIENT_ID not set',
    };
  }

  try {
    const activity = buildActivity(payload);
    try {
      await rpc.request('SET_ACTIVITY', {
        pid: process.pid,
        activity,
      });
    } catch {
      await rpc.setActivity({
        details: activity.details,
        state: activity.state,
        startTimestamp: activity.timestamps?.start,
        endTimestamp: activity.timestamps?.end,
        largeImageKey: activity.assets?.large_image,
        largeImageText: activity.assets?.large_text,
        smallImageKey: activity.assets?.small_image,
        smallImageText: activity.assets?.small_text,
        buttons: activity.buttons,
        instance: false,
      });
    }
    return { enabled: true, activity };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn('[Vexa API] Could not update Discord presence:', message);
    state.client = null;
    state.isReady = false;
    return { enabled: false, error: message };
  }
}

/**
 * Clear active Discord Rich Presence if connected.
 */
export async function clearPresence() {
  if (!state.client || !state.isReady) return { enabled: false };

  try {
    await state.client.clearActivity();
    return { enabled: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn('[Vexa API] Could not clear Discord presence:', message);
    state.client = null;
    state.isReady = false;
    return { enabled: false };
  }
}

/**
 * Clear activity and destroy the Discord IPC socket on process shutdown.
 */
export async function shutdownPresence() {
  if (!state.client) return;

  try {
    await state.client.clearActivity();
    await state.client.destroy();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn('[Vexa API] Discord shutdown warning:', message);
  } finally {
    state.client = null;
    state.isReady = false;
    state.loginPromise = null;
  }
}
