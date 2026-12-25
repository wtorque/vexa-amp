declare module 'discord-rpc' {
  export interface PresenceButton {
    label: string;
    url: string;
  }

  export interface SetActivityOptions {
    details?: string;
    state?: string;
    startTimestamp?: number;
    endTimestamp?: number;
    largeImageKey?: string;
    largeImageText?: string;
    smallImageKey?: string;
    smallImageText?: string;
    buttons?: PresenceButton[];
    instance?: boolean;
  }

  export class Client {
    constructor(options: { transport: 'ipc' | 'websocket' });
    on(event: 'ready' | 'disconnected', listener: () => void): this;
    on(event: 'error', listener: (err: Error) => void): this;
    login(options: { clientId: string }): Promise<this>;
    request(cmd: string, args?: Record<string, unknown>): Promise<unknown>;
    setActivity(args: SetActivityOptions): Promise<unknown>;
    clearActivity(): Promise<unknown>;
    destroy(): Promise<void>;
  }
}

declare module 'yt-search' {
  export interface YtsVideo {
    videoId: string;
    title: string;
    url: string;
    image?: string;
    thumbnail?: string;
    seconds: number;
    author?: { name?: string };
  }

  export interface YtsSingleVideo {
    videoId?: string;
    title?: string;
    url?: string;
    thumbnail?: string;
    duration?: { seconds?: number };
    author?: { name?: string };
  }

  export interface YtsSearchResult {
    videos?: YtsVideo[];
  }

  function yts(query: { query: string }): Promise<YtsSearchResult>;
  function yts(query: { videoId: string }): Promise<YtsSingleVideo>;
  export default yts;
}
