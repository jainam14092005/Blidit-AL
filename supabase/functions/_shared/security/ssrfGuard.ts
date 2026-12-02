// Server-side SSRF & URL Safety Guard for BILDIT AI Website Auditor and Enrichment Crawler

export interface UrlValidationResult {
  ok: boolean;
  url?: URL;
  hostname?: string;
  code?:
    | 'INVALID_URL'
    | 'BLOCKED_PROTOCOL'
    | 'BLOCKED_CREDENTIALS'
    | 'BLOCKED_PORT'
    | 'BLOCKED_HOST'
    | 'BLOCKED_PRIVATE_IP';
  reason?: string;
}

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);
const DEFAULT_ALLOWED_PORTS = new Set(['', '80', '443']);

const BLOCKED_EXACT_HOSTS = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata',
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
]);

const BLOCKED_HOST_SUFFIXES = ['.local', '.internal', '.localhost', '.home.arpa', '.lan', '.intranet'];

function parseIpv4Octets(ip: string): number[] | null {
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return null;
  const nums: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    nums.push(n);
  }
  return nums;
}

function isBlockedIpv4Octets(octets: number[]): boolean {
  const [a, b] = octets;
  if (a === 0) return true; // 0.0.0.0/8 "this network"
  if (a === 10) return true; // 10.0.0.0/8 RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
  if (a === 192 && b === 0 && octets[2] === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmarking
  if (a >= 224) return true; // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved
  return false;
}

function isBlockedIpv6(rawHost: string): boolean {
  const host = rawHost.toLowerCase().replace(/^\[/, '').replace(/\]$/, '');
  if (!host.includes(':')) return false;

  // Strip zone index if present (e.g., fe80::1%eth0)
  const zoneFree = host.split('%')[0];
  if (
    zoneFree === '::' ||
    zoneFree === '::1' ||
    zoneFree === '0:0:0:0:0:0:0:0' ||
    zoneFree === '0:0:0:0:0:0:0:1'
  ) {
    return true;
  }

  // IPv4-mapped IPv6 dotted quad e.g. ::ffff:127.0.0.1
  const v4Dotted = zoneFree.match(/(?:^|:)ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
  if (v4Dotted) {
    const octets = parseIpv4Octets(v4Dotted[1]);
    return octets ? isBlockedIpv4Octets(octets) : true;
  }

  // WHATWG URL normalizes ::ffff:127.0.0.1 -> ::ffff:7f00:1 (two hex 16-bit groups)
  const v4Hex = zoneFree.match(/(?:^|:)ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (v4Hex) {
    const hi = parseInt(v4Hex[1], 16);
    const lo = parseInt(v4Hex[2], 16);
    const octets = [(hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff];
    return isBlockedIpv4Octets(octets);
  }

  // Unique local fc00::/7 (fc.. or fd..) and link-local fe80::/10 (fe8., fe9., fea., feb.)
  const firstGroup = zoneFree.split(':')[0] || '0';
  if (/^f[cd][0-9a-f]{0,2}$/.test(firstGroup)) return true;
  if (/^fe[89ab][0-9a-f]?$/.test(firstGroup)) return true;
  if (/^ff/.test(firstGroup)) return true; // multicast

  return false;
}

export function isPublicIpAddress(ip: string): boolean {
  const cleaned = ip.trim().replace(/^\[/, '').replace(/\]$/, '');
  const octets = parseIpv4Octets(cleaned);
  if (octets) {
    return !isBlockedIpv4Octets(octets);
  }
  if (cleaned.includes(':')) {
    return !isBlockedIpv6(cleaned);
  }
  return false;
}

export function validateExternalUrl(
  rawUrl: string,
  options: { allowCustomPorts?: boolean } = {},
): UrlValidationResult {
  if (typeof rawUrl !== 'string' || rawUrl.trim().length === 0) {
    return { ok: false, code: 'INVALID_URL', reason: 'URL is empty or invalid.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, code: 'INVALID_URL', reason: 'Malformed URL syntax.' };
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    return {
      ok: false,
      code: 'BLOCKED_PROTOCOL',
      reason: `Protocol ${parsed.protocol} is not permitted; only HTTP and HTTPS are allowed.`,
    };
  }

  if (parsed.username || parsed.password) {
    return {
      ok: false,
      code: 'BLOCKED_CREDENTIALS',
      reason: 'Embedded URL credentials are not permitted.',
    };
  }

  if (!options.allowCustomPorts && !DEFAULT_ALLOWED_PORTS.has(parsed.port)) {
    return {
      ok: false,
      code: 'BLOCKED_PORT',
      reason: `Port ${parsed.port} is blocked; only standard HTTP/HTTPS ports are permitted.`,
    };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!hostname) {
    return { ok: false, code: 'INVALID_URL', reason: 'Hostname is missing.' };
  }

  if (
    BLOCKED_EXACT_HOSTS.has(hostname) ||
    BLOCKED_HOST_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
  ) {
    return {
      ok: false,
      code: 'BLOCKED_HOST',
      reason: `Host "${hostname}" resolves to a restricted internal namespace.`,
    };
  }

  // Reject single-integer or hex IP obfuscations like http://2130706433 or http://0x7f000001
  if (/^\d+$/.test(hostname) || /^0x[0-9a-f]+$/i.test(hostname)) {
    return {
      ok: false,
      code: 'BLOCKED_PRIVATE_IP',
      reason: 'Numeric or hex IP host notation is blocked.',
    };
  }

  // Check literal IPv4 / IPv6 addresses
  const ipv4 = parseIpv4Octets(hostname);
  if (ipv4) {
    if (isBlockedIpv4Octets(ipv4)) {
      return {
        ok: false,
        code: 'BLOCKED_PRIVATE_IP',
        reason: `Private or reserved IPv4 address "${hostname}" is blocked.`,
      };
    }
    return { ok: true, url: parsed, hostname };
  }

  if (hostname.includes(':') || parsed.hostname.startsWith('[')) {
    if (isBlockedIpv6(parsed.hostname)) {
      return {
        ok: false,
        code: 'BLOCKED_PRIVATE_IP',
        reason: `Private or reserved IPv6 address "${hostname}" is blocked.`,
      };
    }
    return { ok: true, url: parsed, hostname };
  }

  // Public DNS hostname must contain a dot (rejects bare intranet hostnames like "db" or "redis")
  if (!hostname.includes('.')) {
    return {
      ok: false,
      code: 'BLOCKED_HOST',
      reason: `Single-label hostname "${hostname}" is blocked.`,
    };
  }

  return { ok: true, url: parsed, hostname };
}

export async function validateResolvedHostname(
  hostname: string,
  resolveDnsFn: (host: string) => Promise<string[]>,
): Promise<{ ok: boolean; resolvedIps: string[]; reason?: string }> {
  // If literal IP, already validated by validateExternalUrl
  if (parseIpv4Octets(hostname) || hostname.includes(':')) {
    const publicIp = isPublicIpAddress(hostname);
    return {
      ok: publicIp,
      resolvedIps: [hostname],
      reason: publicIp ? undefined : `Blocked non-public IP ${hostname}`,
    };
  }

  const ips = await resolveDnsFn(hostname);
  if (!ips || ips.length === 0) {
    return { ok: false, resolvedIps: [], reason: `No DNS records found for ${hostname}` };
  }

  for (const ip of ips) {
    if (!isPublicIpAddress(ip)) {
      return {
        ok: false,
        resolvedIps: ips,
        reason: `DNS resolved ${hostname} to non-public IP ${ip} (SSRF protection).`,
      };
    }
  }

  return { ok: true, resolvedIps: ips };
}
