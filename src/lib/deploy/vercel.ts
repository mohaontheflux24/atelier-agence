import { readFile } from "fs/promises";
import { join } from "path";
import { ENGINE_3D } from "@/lib/site/product3d-render";
import "server-only";
import { readStored } from "../storage";
import { renderSiteFiles } from "../site/render";
import type { SiteDoc } from "../site/schema";

/**
 * Déploiement des sites générés sur Vercel (sites statiques) via l'API REST.
 * - Un projet Vercel par site client (nommé d'après le slug du projet).
 * - Les images stockées localement sont embarquées dans le déploiement (assets/…).
 * - Le statut n'est jamais supposé : il est lu sur l'API (readyState).
 * Variables : VERCEL_TOKEN (obligatoire), VERCEL_TEAM_ID (optionnel).
 */

const API = "https://api.vercel.com";

export class DeployError extends Error {
  constructor(message: string, public code: "NOT_CONFIGURED" | "API" | "INVALID") { super(message); }
}

export function deployStatus() {
  return { provider: "vercel", configured: !!process.env.VERCEL_TOKEN };
}

function qs(extra: Record<string, string> = {}) {
  const p = new URLSearchParams(extra);
  if (process.env.VERCEL_TEAM_ID) p.set("teamId", process.env.VERCEL_TEAM_ID);
  const s = p.toString();
  return s ? `?${s}` : "";
}

async function vercel<T>(method: string, path: string, body?: unknown, query: Record<string, string> = {}): Promise<T> {
  const token = process.env.VERCEL_TOKEN;
  if (!token) throw new DeployError("Publication non configurée : ajoutez VERCEL_TOKEN.", "NOT_CONFIGURED");
  const res = await fetch(`${API}${path}${qs(query)}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: { message?: string; code?: string } };
  if (!res.ok) throw new DeployError(`Vercel : ${json.error?.message ?? res.statusText} (${res.status}${json.error?.code ? `, ${json.error.code}` : ""})`, "API");
  return json;
}

export interface BuiltFile { file: string; data: string; encoding: "utf-8" | "base64" }

/** Construit tous les fichiers du site, images incluses. */
export async function buildDeploymentFiles(doc: SiteDoc, opts: { canonicalBase?: string; formEndpoint?: string; track?: { endpoint: string; id: string }; nlDoc?: SiteDoc | null }): Promise<BuiltFile[]> {
  const json = JSON.stringify(doc) + (opts.nlDoc ? JSON.stringify(opts.nlDoc) : "");
  const refs = Array.from(new Set(json.match(/\/api\/files\/[A-Za-z0-9_\-/.]+/g) ?? []));
  const assetMap = new Map<string, string>();
  const files: BuiltFile[] = [];
  for (const ref of refs) {
    const rel = ref.replace("/api/files/", "");
    try {
      const buf = await readStored(rel);
      const name = `assets/${rel.split("/").pop()}`;
      assetMap.set(ref, `/${name}`);
      files.push({ file: name, data: buf.toString("base64"), encoding: "base64" });
    } catch {
      // image manquante : ignorée (l'emplacement devient un dégradé neutre)
      assetMap.set(ref, "");
    }
  }
  const common = {
    canonicalBase: opts.canonicalBase,
    formEndpoint: opts.formEndpoint,
    track: opts.track,
    assetUrl: (src: string) => (assetMap.has(src) ? assetMap.get(src)! : src),
  };
  const pages = opts.nlDoc
    ? [
        ...renderSiteFiles(doc, { ...common, lang: { current: "fr", altHref: (s) => `/nl/${s ? `${s}/` : ""}` } }),
        ...renderSiteFiles({ ...opts.nlDoc, meta: { ...opts.nlDoc.meta, lang: "nl" } }, { ...common, basePath: "nl/", lang: { current: "nl", altHref: (s) => `/${s ? `${s}/` : ""}` } }),
      ]
    : renderSiteFiles(doc, common);
  for (const p of pages) files.push({ file: p.file, data: p.data, encoding: "utf-8" });
  if (pages.some((p) => p.data.includes(`src="${ENGINE_3D}"`))) {
    files.push({ file: ENGINE_3D.slice(1), data: await readFile(join(process.cwd(), "public", ENGINE_3D), "utf8"), encoding: "utf-8" });
  }
  files.push({ file: "vercel.json", data: JSON.stringify({ cleanUrls: true, trailingSlash: true }), encoding: "utf-8" });
  return files;
}

export interface VercelDeployment { id: string; url: string; readyState: string; projectId?: string; errorMessage?: string; alias?: string[] }

export async function createDeployment(projectName: string, files: BuiltFile[]): Promise<VercelDeployment> {
  const name = projectName.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 90) || "site-client";
  return vercel<VercelDeployment>("POST", "/v13/deployments", {
    name,
    files,
    target: "production",
    projectSettings: { framework: null, buildCommand: null, outputDirectory: null, installCommand: null },
  }, { skipAutoDetectionConfirmation: "1" });
}

export async function getDeployment(id: string): Promise<VercelDeployment> {
  return vercel<VercelDeployment>("GET", `/v13/deployments/${encodeURIComponent(id)}`);
}

export async function addDomain(projectId: string, domain: string) {
  return vercel<{ name: string; verified: boolean; verification?: { type: string; domain: string; value: string; reason: string }[] }>("POST", `/v10/projects/${encodeURIComponent(projectId)}/domains`, { name: domain });
}

export async function getDomainConfig(domain: string) {
  return vercel<{ misconfigured: boolean; configuredBy?: string | null; acceptedChallenges?: string[] }>("GET", `/v6/domains/${encodeURIComponent(domain)}/config`);
}

export async function verifyDomain(projectId: string, domain: string) {
  return vercel<{ verified: boolean }>("POST", `/v9/projects/${encodeURIComponent(projectId)}/domains/${encodeURIComponent(domain)}/verify`);
}

/** Correspondance des états Vercel -> états internes */
export function mapReadyState(s: string): "PENDING" | "BUILDING" | "READY" | "ERROR" | "CANCELED" {
  switch (s) {
    case "READY": return "READY";
    case "ERROR": return "ERROR";
    case "CANCELED": return "CANCELED";
    case "BUILDING": case "INITIALIZING": return "BUILDING";
    default: return "PENDING";
  }
}

/** Test réel du token : authentification + droit de lister les projets. Ne crée, ne modifie, ne supprime rien. */
export async function testVercelToken(): Promise<string> {
  if (!process.env.VERCEL_TOKEN) throw new DeployError("Non configuré : VERCEL_TOKEN manquant.", "NOT_CONFIGURED");
  const user = await vercel<{ user?: { username?: string; name?: string } }>("GET", "/v2/user");
  const who = user.user?.username || user.user?.name || "compte Vercel";
  try {
    await vercel<{ projects: unknown[] }>("GET", "/v9/projects", undefined, { limit: "1" });
  } catch {
    return `Token accepté (connecté en tant que ${who}), mais la liste des projets est inaccessible : le token est peut-être limité. La publication sera à confirmer au premier déploiement réel.`;
  }
  return `Token accepté — connecté en tant que ${who}. Les droits permettent de créer des projets et des déploiements.`;
}
