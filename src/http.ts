export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

export interface HttpOptions {
  baseUrl?: string;
  /** Cache lifetime for successful responses (ms). */
  ttlMs?: number;
  /** Minimum gap between two requests to the server (ms). */
  minIntervalMs?: number;
  timeoutMs?: number;
  retries?: number;
  fetch?: Fetcher;
  maxCacheEntries?: number;
}

export class UpstreamError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "UpstreamError";
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Polite HTTP client for the VVZ: serialised requests with a minimum interval,
 * an in-memory TTL cache, timeouts and a bounded retry on transient failures.
 */
export class Http {
  readonly baseUrl: string;
  private readonly ttl: number;
  private readonly gap: number;
  private readonly timeout: number;
  private readonly retries: number;
  private readonly doFetch: Fetcher;
  private readonly maxEntries: number;
  private readonly cache = new Map<string, { at: number; body: string }>();
  private readonly inflight = new Map<string, Promise<string>>();
  private queue: Promise<unknown> = Promise.resolve();
  private lastStart = 0;

  constructor(o: HttpOptions = {}) {
    this.baseUrl = o.baseUrl ?? "https://vvz.wu.ac.at/cgi-bin/vvz.pl";
    this.ttl = o.ttlMs ?? 10 * 60_000;
    this.gap = o.minIntervalMs ?? 300;
    this.timeout = o.timeoutMs ?? 20_000;
    this.retries = o.retries ?? 2;
    this.doFetch = o.fetch ?? fetch;
    this.maxEntries = o.maxCacheEntries ?? 200;
  }

  url(params: Record<string, string | number | undefined>): string {
    const u = new URL(this.baseUrl);
    for (const k of Object.keys(params).sort()) {
      const v = params[k];
      if (v !== undefined && v !== "") u.searchParams.set(k, String(v));
    }
    return u.toString();
  }

  async get(params: Record<string, string | number | undefined>): Promise<string> {
    const url = this.url(params);
    const hit = this.cache.get(url);
    if (hit && Date.now() - hit.at < this.ttl) return hit.body;
    const pending = this.inflight.get(url);
    if (pending) return pending;
    const p = this.enqueue(() => this.fetchWithRetry(url)).then((body) => {
      this.cache.set(url, { at: Date.now(), body });
      if (this.cache.size > this.maxEntries) {
        const oldest = this.cache.keys().next().value;
        if (oldest !== undefined) this.cache.delete(oldest);
      }
      return body;
    });
    this.inflight.set(url, p);
    try {
      return await p;
    } finally {
      this.inflight.delete(url);
    }
  }

  private enqueue<T>(job: () => Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      const wait = this.lastStart + this.gap - Date.now();
      if (wait > 0) await sleep(wait);
      this.lastStart = Date.now();
      return job();
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async fetchWithRetry(url: string): Promise<string> {
    let lastErr: unknown;
    for (let attempt = 0; attempt <= this.retries; attempt++) {
      if (attempt > 0) await sleep(400 * 2 ** (attempt - 1));
      try {
        const res = await this.doFetch(url, {
          headers: { "user-agent": "vvz-mcp/0.1 (read-only MCP client)", accept: "text/html" },
          signal: AbortSignal.timeout(this.timeout),
          redirect: "follow",
        });
        if (res.status >= 500 || res.status === 429) {
          lastErr = new UpstreamError(`VVZ responded with HTTP ${res.status}`, res.status);
          continue;
        }
        if (!res.ok) throw new UpstreamError(`VVZ responded with HTTP ${res.status}`, res.status);
        return await res.text();
      } catch (e) {
        if (e instanceof UpstreamError && e.status && e.status < 500 && e.status !== 429) throw e;
        lastErr = e;
      }
    }
    if (lastErr instanceof UpstreamError) throw lastErr;
    throw new UpstreamError(`VVZ request failed: ${lastErr instanceof Error ? lastErr.message : String(lastErr)}`);
  }
}
