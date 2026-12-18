import { REMOTE_SERVER } from '@/context/AdminSettingsContext';

/** Common local API / web-dev ports probed when Electron IPC is unavailable. */
const FALLBACK_CANDIDATE_PORTS = [
  ...range(3000, 3020),
  4000, 4200, 5000, 5174, 8000, 8080, 8081, 8888, 9000,
];

function range(from: number, to: number): number[] {
  const out: number[] = [];
  for (let p = from; p <= to; p += 1) out.push(p);
  return out;
}

function probePortInBrowser(port: number, timeoutMs = 400): Promise<boolean> {
  return new Promise((resolve) => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    // Hit /api first — HafezWay backends answer there even when / is empty.
    void fetch(`http://127.0.0.1:${port}/api`, {
      method: 'GET',
      mode: 'no-cors',
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(() => resolve(true))
      .catch(() => {
        const controller2 = new AbortController();
        const timer2 = window.setTimeout(() => controller2.abort(), timeoutMs);
        void fetch(`http://127.0.0.1:${port}/`, {
          method: 'GET',
          mode: 'no-cors',
          cache: 'no-store',
          signal: controller2.signal,
        })
          .then(() => resolve(true))
          .catch(() => resolve(false))
          .finally(() => window.clearTimeout(timer2));
      })
      .finally(() => window.clearTimeout(timer));
  });
}

async function listLocalHttpPortsViaBrowser(): Promise<number[]> {
  const found: number[] = [];
  const concurrency = 8;
  for (let i = 0; i < FALLBACK_CANDIDATE_PORTS.length; i += concurrency) {
    const batch = FALLBACK_CANDIDATE_PORTS.slice(i, i + concurrency);
    const results = await Promise.all(
      batch.map(async (port) => ((await probePortInBrowser(port)) ? port : null)),
    );
    for (const port of results) {
      if (port != null) found.push(port);
    }
  }
  return found.sort((a, b) => a - b);
}

export type LocalHttpPortsResult = {
  ports: number[];
  urls: string[];
  source: 'electron' | 'browser';
  error?: string;
};

function selfDevPort(): number | null {
  if (typeof window === 'undefined') return null;
  const raw = window.location.port;
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function finalizePorts(ports: number[]): number[] {
  const skip = selfDevPort();
  return [...new Set(ports)]
    .filter((p) => Number.isInteger(p) && p > 0 && p !== skip)
    .sort((a, b) => a - b);
}

/** Discover locally listening HTTP ports for the backend API picker. */
export async function discoverLocalHttpPorts(): Promise<LocalHttpPortsResult> {
  const bridge = typeof window !== 'undefined' ? window.hafezwayAdmin : undefined;
  if (bridge?.listLocalHttpPorts) {
    try {
      const result = await bridge.listLocalHttpPorts();
      if (result?.ok && Array.isArray(result.ports)) {
        const ports = finalizePorts(result.ports);
        return {
          ports,
          urls: ports.map((port) => `http://localhost:${port}`),
          source: 'electron',
        };
      }
      if (result?.error) {
        const ports = finalizePorts(await listLocalHttpPortsViaBrowser());
        return {
          ports,
          urls: ports.map((port) => `http://localhost:${port}`),
          source: 'browser',
          error: result.error,
        };
      }
    } catch (error) {
      const ports = finalizePorts(await listLocalHttpPortsViaBrowser());
      return {
        ports,
        urls: ports.map((port) => `http://localhost:${port}`),
        source: 'browser',
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  const ports = finalizePorts(await listLocalHttpPortsViaBrowser());
  return {
    ports,
    urls: ports.map((port) => `http://localhost:${port}`),
    source: 'browser',
  };
}

export function isLocalApiBase(url: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(url.trim().replace(/\/$/, ''));
}

/**
 * If the selected API is a local URL that is not among live ports,
 * prefer the first live local URL, otherwise the remote server.
 */
export function resolveReachableApiUrl(
  currentUrl: string,
  liveLocalUrls: string[],
): string {
  const current = currentUrl.trim().replace(/\/$/, '');
  if (!isLocalApiBase(current)) return current;
  if (liveLocalUrls.includes(current)) return current;
  if (liveLocalUrls.length > 0) return liveLocalUrls[0];
  return REMOTE_SERVER;
}
