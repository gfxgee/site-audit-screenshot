import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export async function ensureDirectory(directory) {
  await fs.mkdir(directory, { recursive: true });
}

export function limitPush(collection, value, maximum) {
  if (collection.length < maximum) collection.push(value);
}

export function relativePath(projectRoot, absolutePath) {
  return path.relative(projectRoot, absolutePath).split(path.sep).join('/');
}

function hostnameSlug(url) {
  return new URL(url).hostname
    .replace(/^www\./i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'homepage';
}

function pathSlug(url) {
  try {
    return new URL(url).pathname
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  } catch {
    return '';
  }
}

/**
 * One screenshot filename per URL, stable and unique.
 *
 * Several URLs can share a hostname once a site consolidates its language
 * variants onto paths (infosoft.no, infosoft.no/sv, infosoft.no/en). Those are
 * disambiguated by their path, so the file says which page it is; a hash is
 * the last resort, since "infosoft-no-6f8b2949.png" tells a reader nothing.
 */
export function screenshotNames(urls) {
  const counts = new Map();
  for (const url of urls) {
    const slug = hostnameSlug(url);
    counts.set(slug, (counts.get(slug) ?? 0) + 1);
  }

  const used = new Set();
  return urls.map((url) => {
    const slug = hostnameSlug(url);
    const path = counts.get(slug) > 1 ? pathSlug(url) : '';
    const base = path ? `${slug}-${path}` : slug;

    let name = `${base}.png`;
    if (used.has(name)) {
      const hash = crypto.createHash('sha256').update(url).digest('hex').slice(0, 8);
      name = `${base}-${hash}.png`;
    }
    used.add(name);
    return name;
  });
}

/**
 * Short display name for logs, alerts and the email table.
 *
 * The path is kept when there is one, so language variants on a shared
 * hostname stay distinguishable: three rows reading "infosoft.no" would not
 * say which one broke.
 */
export function hostLabel(url) {
  try {
    const { hostname, pathname } = new URL(url);
    const host = hostname.replace(/^www\./i, '');
    const path = pathname.replace(/\/+$/, '');
    return path ? `${host}${path}` : host;
  } catch {
    return url;
  }
}

export function formatDuration(milliseconds) {
  return `${(milliseconds / 1000).toFixed(1)}s`;
}

export function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Reject if `promise` has not settled within `milliseconds`.
 *
 * Playwright's page.evaluate() has no timeout option of its own, so a page
 * with a busy main thread can stall a worker indefinitely. This is the guard
 * that keeps one bad site from hanging the whole run. The underlying promise
 * is not cancelled; the caller is expected to tear the context down after.
 */
export function withTimeout(promise, milliseconds, label) {
  let timer;
  const expiry = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`${label} exceeded ${milliseconds}ms`)),
      milliseconds,
    );
  });
  return Promise.race([promise, expiry]).finally(() => clearTimeout(timer));
}
