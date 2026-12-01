#!/usr/bin/env node
// Fetches the apps of every configured App Store developer ID through the
// iTunes Lookup API and writes them to site/data/apps.json.
// Exits with a non-zero code if any request fails or any ID returns no apps,
// so the deploy workflow stops and the previously published site stays online.

import { readFile, writeFile, mkdir, rename } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const configPath = resolve(rootDir, "scripts/apps.config.json");
const outputPath = resolve(rootDir, "site/data/apps.json");

const REQUEST_TIMEOUT_MS = 20000;
const MAX_ATTEMPTS = 3;

async function loadConfig() {
  const config = JSON.parse(await readFile(configPath, "utf8"));
  const ids = (config.developerIds ?? []).map(String).filter(Boolean);
  if (ids.length === 0) {
    throw new Error("No developer IDs configured in scripts/apps.config.json");
  }
  return { ids, country: config.country || "us" };
}

async function fetchJson(url) {
  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        headers: { Accept: "application/json" },
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }
      return await response.json();
    } catch (error) {
      lastError = error;
      if (attempt < MAX_ATTEMPTS) {
        await new Promise((r) => setTimeout(r, attempt * 2000));
      }
    }
  }
  throw new Error(`Request failed after ${MAX_ATTEMPTS} attempts: ${url} (${lastError.message})`);
}

function cleanUrl(value) {
  try {
    const url = new URL(value);
    url.search = "";
    return url.toString();
  } catch {
    return null;
  }
}

function toApp(result) {
  const url = cleanUrl(result.trackViewUrl);
  const icon = result.artworkUrl512 || result.artworkUrl100 || result.artworkUrl60;
  if (!result.trackId || !result.trackName || !url || !icon) return null;
  return {
    id: result.trackId,
    name: result.trackName.trim(),
    icon,
    url,
    genre: result.primaryGenreName || null,
  };
}

async function fetchDeveloperApps(developerId, country) {
  const url = new URL("https://itunes.apple.com/lookup");
  url.search = new URLSearchParams({
    id: developerId,
    entity: "software",
    limit: "200",
    country,
  }).toString();

  const data = await fetchJson(url);
  const apps = (data.results ?? [])
    .filter((r) => r.wrapperType === "software" && r.kind === "software")
    .map(toApp)
    .filter(Boolean);

  if (apps.length === 0) {
    throw new Error(`Developer ID ${developerId} returned no apps`);
  }
  return apps;
}

async function main() {
  const { ids, country } = await loadConfig();
  const byId = new Map();

  for (const developerId of ids) {
    const apps = await fetchDeveloperApps(developerId, country);
    console.log(`Developer ${developerId}: ${apps.length} apps`);
    for (const app of apps) {
      if (!byId.has(app.id)) byId.set(app.id, app);
    }
  }

  const apps = [...byId.values()].sort((a, b) =>
    a.name.localeCompare(b.name, "en", { sensitivity: "base" })
  );

  const payload = {
    generatedAt: new Date().toISOString(),
    developerIds: ids,
    apps,
  };

  await mkdir(dirname(outputPath), { recursive: true });
  const tmpPath = `${outputPath}.tmp`;
  await writeFile(tmpPath, JSON.stringify(payload, null, 2) + "\n");
  await rename(tmpPath, outputPath);
  console.log(`Wrote ${apps.length} unique apps to ${outputPath}`);
}

main().catch((error) => {
  console.error(`Error: ${error.message}`);
  process.exit(1);
});
