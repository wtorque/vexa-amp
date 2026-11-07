'use strict';

const { Client } = require('discord-rpc');

let client = null;
let isLoggingIn = false;
let isReady = false;

function getClient() {
  const clientId = process.env.DISCORD_CLIENT_ID;
  if (!clientId) return null;

  if (!client) {
    client = new Client({ transport: 'ipc' });
    client.on('ready', () => {
      isReady = true;
      console.log('[Vexa API] Discord Rich Presence connected');
    });
    client.on('disconnected', () => {
      isReady = false;
      console.log('[Vexa API] Discord Rich Presence disconnected');
    });
    client.on('error', (err) => {
      console.warn('[Vexa API] Discord Rich Presence error:', err?.message || err);
    });
  }

  if (!isLoggingIn && !isReady) {
    isLoggingIn = true;
    client.login({ clientId }).catch((err) => {
      console.warn('[Vexa API] Discord login failed:', err?.message || err);
    }).finally(() => {
      isLoggingIn = false;
    });
  }

  return client;
}

function buildActivity({ title, artist, album, url }) {
  const appUrl = url || process.env.FRONTEND_URL || 'http://localhost:3000';
  const details = title ? title.slice(0, 128) : 'Vexa Amplifier';
  const state = artist ? `by ${artist.slice(0, 128)}` : 'Listening in Vexa';

  return {
    details,
    state,
    timestamps: { start: Date.now() },
    largeImageKey: process.env.DISCORD_LARGE_IMAGE_KEY || 'vexa',
    largeImageText: album ? `${details} • ${album}` : details,
    smallImageKey: 'play',
    smallImageText: 'Listening',
    buttons: [{ label: 'Open Vexa', url: appUrl }],
    instance: false,
  };
}

async function updatePresence(payload = {}) {
  const rpc = getClient();
  if (!rpc) return { enabled: false };

  try {
    const activity = buildActivity(payload);
    await rpc.setActivity(activity);
    return { enabled: true, activity };
  } catch (err) {
    console.warn('[Vexa API] Could not update Discord presence:', err?.message || err);
    return { enabled: false };
  }
}

async function clearPresence() {
  const rpc = getClient();
  if (!rpc) return { enabled: false };

  try {
    await rpc.clearActivity();
    return { enabled: true };
  } catch (err) {
    console.warn('[Vexa API] Could not clear Discord presence:', err?.message || err);
    return { enabled: false };
  }
}

async function shutdownPresence() {
  if (!client) return;

  try {
    await client.clearActivity();
    await client.destroy();
  } catch (err) {
    console.warn('[Vexa API] Discord shutdown warning:', err?.message || err);
  } finally {
    client = null;
    isReady = false;
    isLoggingIn = false;
  }
}

module.exports = {
  updatePresence,
  clearPresence,
  shutdownPresence,
};
