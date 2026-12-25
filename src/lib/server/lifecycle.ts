import { shutdownPresence } from './discordPresence';
import { killActiveStreams } from './stream';

/**
 * Register once-only SIGTERM/SIGINT handlers so ffmpeg children and Discord RPC
 * shut down cleanly when the Next.js Node server stops.
 */
export function registerShutdownHooks(): void {
  const g = globalThis as typeof globalThis & { __vexaShutdownRegistered?: boolean };
  if (g.__vexaShutdownRegistered) return;
  g.__vexaShutdownRegistered = true;

  const cleanup = async (signal: string) => {
    console.log(`[Vexa] received ${signal}, cleaning up streams and Discord RPC`);
    killActiveStreams();
    await shutdownPresence();
  };

  process.once('SIGTERM', () => { void cleanup('SIGTERM'); });
  process.once('SIGINT', () => { void cleanup('SIGINT'); });
}
