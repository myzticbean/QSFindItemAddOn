// Throwaway Paper/Folia server: downloads (verified + cached), setup, start/stop/restart, RCON.
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, '..');
const CACHE = path.join(HERE, '.cache');          // downloaded jars, kept between runs
const EXTRA = path.join(HERE, 'extra-plugins');   // jars you supply yourself (paid plugins), git-ignored
const HEADERS = { 'User-Agent': 'QSFindItemAddOn-smoke-test (github.com/myzticbean/QSFindItemAddOn)' };

// Modrinth slugs; `slug@version` pins a version instead of taking the newest one.
const BASE = ['quickshop-hikari', 'vaultunlocked', 'essentialsx', 'viaversion', 'viabackwards'];
export const OUTDATED_QS = '6.2.0.11';            // the last release below the minimum
// EssentialsX doesn't run on Folia, this unofficial fork does. One fixed build with its checksum, so nothing new sneaks in
// by itself. Newer ones: https://github.com/Euphillya/Essentials-Folia/releases
const ESSENTIALS_FOLIA = {
  build: 'build-folia-patches-131',
  file: 'EssentialsX-2.22.1-dev+50-eb66dc1-Folia.jar',
  sha256: '7793b07c86b7be09598e49d956811e74356cef108661f9cf2709cf09d796f961',
};
export const PROFILES = {
  // No optional integration except EssentialsX (QS-Hikari needs an economy and it is one).
  smoke: { port: 25599, modrinth: BASE },
  // Everything QSFindItemAddOn integrates with, on one server. PlayerWarps is paid: see README.
  regression: {
    port: 25589,
    modrinth: [...BASE, 'luckperms', 'worldedit', 'worldguard', 'bentobox'],
    bentoAddons: ['bskyblock'],
    zrips: ['CMILib', 'Residence'],
  },
  // A QuickShop that is too old for the plugin. No bots join, so no Via plugins.
  outdated: { port: 25579, modrinth: [`quickshop-hikari@${OUTDATED_QS}`, 'vaultunlocked', 'essentialsx'] },
  // Not a test: a server that stays open for you to take pictures on.
  showcase: { port: 25569, modrinth: BASE },
};

// ---------- downloads ----------
async function getJson(url, { allow404 = false } = {}) {
  const res = await fetch(url, { headers: HEADERS });
  if (allow404 && res.status === 404) return null;
  if (!res.ok) throw new Error(`GET ${url} -> ${res.status}`);
  return res.json();
}

async function download(url, name, algo, expected) {
  const file = path.join(CACHE, path.basename(name));
  const hash = buf => createHash(algo ?? 'sha256').update(buf).digest('hex');
  if (fs.existsSync(file) && (!expected || hash(fs.readFileSync(file)) === expected)) return file;
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`GET ${url} -> ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.readUInt32BE(0) !== 0x504b0304) throw new Error(`${url} is not a jar`);
  if (expected && hash(buf) !== expected) throw new Error(`${algo} mismatch for ${url}`);
  fs.mkdirSync(CACHE, { recursive: true });
  // Write-then-rename: both profiles may download the same jar at the same time.
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, buf);
  fs.renameSync(tmp, file);
  return file;
}

// Latest STABLE build from the Fill API (versions are listed newest first), or the pinned version.
async function fetchServerJar({ folia, mcVersion }) {
  const project = folia ? 'folia' : 'paper';
  const base = `https://fill.papermc.io/v3/projects/${project}`;
  const versions = mcVersion ? [mcVersion] : Object.values((await getJson(base)).versions).flat();
  for (const v of versions) {
    const build = await getJson(`${base}/versions/${v}/builds/latest`, { allow404: true });
    if (!build || (build.channel !== 'STABLE' && !mcVersion)) continue;
    const dl = build.downloads['server:default'];
    return { mcVersion: v, label: `${project} ${v} build ${build.id} (${build.channel})`, jar: await download(dl.url, dl.name, 'sha256', dl.checksums.sha256) };
  }
  throw new Error(`no ${project} build found${mcVersion ? ` for ${mcVersion}` : ''}`);
}

// Newest Modrinth release for this loader + game version. Plugins often lag on version tags, so fall
// back to the newest release for the loader, and say so. A pinned `slug@version` is taken as is.
async function fetchModrinth(spec, mcVersion, loader) {
  const [slug, pinned] = spec.split('@');
  const list = (q, project = slug) => getJson(`https://api.modrinth.com/v2/project/${project}/version?loaders=${encodeURIComponent(JSON.stringify([loader]))}${q}`);
  let note = '';
  const forThisMc = `&game_versions=${encodeURIComponent(JSON.stringify([mcVersion]))}`;
  let versions = pinned ? (await list('')).filter(x => x.version_number === pinned) : await list(forThisMc);
  if (!versions.length && !pinned) { versions = await list(''); note = ` (not tagged for ${mcVersion})`; }
  const isRelease = x => x.version_type === 'release';
  // The Via plugins only work as a pair: if ViaVersion has just a dev build for this version, ViaBackwards needs one too.
  const devPair = slug === 'viabackwards' && !(await list(forThisMc, 'viaversion')).some(isRelease);
  const v = (devPair ? undefined : versions.find(isRelease)) ?? versions[0];
  if (!v) throw new Error(`Modrinth: no ${spec} build for ${loader}`);
  const f = v.files.find(x => x.primary) ?? v.files[0];
  return { label: `${slug} ${v.version_number}${note}`, jar: await download(f.url, f.filename, 'sha512', f.hashes.sha512) };
}

async function fetchEssentialsFolia() {
  const { build, file, sha256 } = ESSENTIALS_FOLIA;
  const url = `https://github.com/Euphillya/Essentials-Folia/releases/download/${build}/${encodeURIComponent(file)}`;
  return { label: `Essentials-Folia ${build}`, jar: await download(url, file, 'sha256', sha256) };
}

// Residence and CMILib: current builds are only on their author's site (GitHub releases lag and Modrinth
// has neither). It publishes no checksums, so these two rely on HTTPS alone.
async function fetchZrips(name) {
  const base = `https://www.zrips.net/${name}/`;
  const res = await fetch(base, { headers: HEADERS });
  if (!res.ok) throw new Error(`GET ${base} -> ${res.status}`);
  const links = [...(await res.text()).matchAll(new RegExp(`href="([^"]*${name}(\\d+(?:\\.\\d+)+)\\.jar)"`, 'g'))].map(([, href, v]) => ({ href, v }));
  if (!links.length) throw new Error(`no ${name} jar listed at ${base}`);
  const { href, v } = links.sort((x, y) => y.v.localeCompare(x.v, 'en', { numeric: true }))[0];
  return { label: `${name} ${v} (zrips.net, no checksum published)`, jar: await download(new URL(href, base).href, `${name}${v}.jar`) };
}

// Paper downloads and patches the vanilla server on first use. Do it once, into the cache, so later boots
// skip it and parallel profiles don't write the same files.
let unpacked;
const BUNDLER = `-DbundlerRepoDir=${path.join(CACHE, 'bundler')}`;
const unpackServer = jar => unpacked ??= new Promise((resolve, reject) => {
  fs.mkdirSync(path.join(CACHE, 'bundler'), { recursive: true });
  let out = '';
  const p = spawn('java', [BUNDLER, '-Dpaperclip.patchonly=true', '-jar', jar], { cwd: CACHE });
  for (const s of [p.stdout, p.stderr]) s.on('data', d => { out += d; });
  p.once('error', reject);
  p.once('exit', code => code === 0 && !/Exception/.test(out) ? resolve() : reject(new Error(`unpacking ${path.basename(jar)} failed:\n${out}`)));
});

const newestMtime = dir => Math.max(...fs.readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter(e => e.isFile()).map(e => fs.statSync(path.join(e.parentPath, e.name)).mtimeMs));

// Always the locally built jar, never a published one: this is what you are about to release.
function localPluginJar() {
  const dir = path.join(REPO, 'target');
  const jars = (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter(f => /^QSFindItemAddOn-.*\.jar$/.test(f));
  if (jars.length !== 1) throw new Error(`expected exactly one target/QSFindItemAddOn-*.jar, found ${jars.length}: run \`mvn clean package\``);
  const jar = path.join(dir, jars[0]);
  if (newestMtime(path.join(REPO, 'src/main')) > fs.statSync(jar).mtimeMs) throw new Error(`${jars[0]} is older than src/main: run \`mvn clean package\``);
  return jar;
}

// ---------- server ----------
export async function createServer({ profile, folia, mcVersion: pinned, qsVersion, log }) {
  const { port, zrips = [], ...wanted } = PROFILES[profile];
  // BentoBox has no Folia build at all
  const modrinth = wanted.modrinth.filter(s => !(folia && s === 'bentobox'));
  const bentoAddons = folia ? [] : wanted.bentoAddons ?? [];
  const dir = path.join(HERE, `.server-${profile}`);
  const logFile = path.join(HERE, `server-${profile}.log`);
  const pluginDir = path.join(dir, 'plugins');
  const password = randomBytes(12).toString('hex');
  const rconPort = port - 1;

  const pluginJar = localPluginJar();              // fail before downloading anything
  const { mcVersion, label, jar } = await fetchServerJar({ folia, mcVersion: pinned });
  await unpackServer(jar);
  const loader = folia ? 'folia' : 'paper';
  const [plugins, addons] = await Promise.all([
    Promise.all([...modrinth.map(s => folia && s === 'essentialsx' ? fetchEssentialsFolia() : fetchModrinth(qsVersion && s === 'quickshop-hikari' ? `${s}@${qsVersion}` : s, mcVersion, loader)), ...zrips.map(fetchZrips)]),
    Promise.all(bentoAddons.map(s => fetchModrinth(s, mcVersion, loader))),
  ]);
  const extra = profile === 'regression' && fs.existsSync(EXTRA) ? fs.readdirSync(EXTRA).filter(f => f.endsWith('.jar')) : [];

  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(pluginDir, 'BentoBox/addons'), { recursive: true });
  for (const p of plugins) fs.copyFileSync(p.jar, path.join(pluginDir, path.basename(p.jar)));
  for (const a of addons) fs.copyFileSync(a.jar, path.join(pluginDir, 'BentoBox/addons', path.basename(a.jar)));
  for (const f of extra) fs.copyFileSync(path.join(EXTRA, f), path.join(pluginDir, f));
  // Libraries that plugins download at startup: keep them between runs. Per profile, so parallel runs don't clash.
  for (const [target, name] of [[path.join(dir, 'libraries'), 'server'], [path.join(pluginDir, 'QuickShop-Hikari/lib'), 'quickshop']]) {
    const cached = path.join(CACHE, `libs-${profile}`, name);
    fs.mkdirSync(cached, { recursive: true });
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.symlinkSync(cached, target, 'junction');
  }
  fs.copyFileSync(pluginJar, path.join(pluginDir, path.basename(pluginJar)));
  fs.writeFileSync(path.join(dir, 'eula.txt'), 'eula=true\n');      // run.mjs only gets here with --accept-eula
  fs.writeFileSync(path.join(dir, 'bukkit.yml'), 'settings:\n  allow-end: false\n');
  fs.writeFileSync(path.join(dir, 'server.properties'), [
    'online-mode=false', 'white-list=false', 'enforce-whitelist=false', 'server-ip=127.0.0.1', `server-port=${port}`,
    'enable-rcon=true', `rcon.port=${rconPort}`, `rcon.password=${password}`,
    'level-type=minecraft\\:flat', 'generate-structures=false', 'spawn-protection=0',
    'gamemode=survival', 'difficulty=peaceful', 'spawn-monsters=false', 'spawn-animals=false',
    'allow-nether=false', 'view-distance=4', 'simulation-distance=4',
  ].join('\n') + '\n');
  for (const l of [label, ...[...plugins, ...addons].map(p => p.label), ...extra, `UNDER TEST: ${path.basename(pluginJar)}`]) log(' ', l);

  fs.writeFileSync(logFile, '');
  const server = { port, dir, pluginDir, profile, folia, log: '', rcon: null };
  let proc = null, sock = null;

  server.start = async () => {
    const from = server.log.length;
    proc = spawn('java', ['-Xmx2G', BUNDLER, '-jar', jar, '--nogui'], { cwd: dir });
    const p = proc;
    for (const s of [p.stdout, p.stderr]) s.on('data', d => { server.log += d; fs.appendFileSync(logFile, d); });
    let died = null;
    p.once('error', e => { died = e; });            // e.g. java not on PATH
    p.once('exit', code => { died ??= new Error(`server exited with code ${code}`); });
    for (const end = Date.now() + 240_000; !/Done \(\d/.test(server.log.slice(from)); await new Promise(r => setTimeout(r, 200))) {
      if (died) throw new Error(`${died.message} (see ${logFile})`);
      if (Date.now() > end) throw new Error(`server not ready after 240s (see ${logFile})`);
    }
    [server.rcon, sock] = await connectRcon(rconPort, password);
  };
  server.stop = async () => {
    sock?.destroy();
    if (!proc?.pid || proc.exitCode !== null || proc.signalCode) return;
    const exited = new Promise(r => proc.once('exit', r));
    proc.stdin.write('stop\n');
    const t = setTimeout(() => proc.kill('SIGKILL'), 45_000);
    await exited; clearTimeout(t);
  };
  server.killNow = () => proc?.kill('SIGKILL');
  server.cleanup = () => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  return server;
}

// ---------- minimal Source RCON client ----------
async function connectRcon(port, password) {
  const sock = net.connect(port, '127.0.0.1');
  await new Promise((res, rej) => { sock.once('connect', res); sock.once('error', rej); });
  const waiting = new Map();
  let buf = Buffer.alloc(0), id = 0;
  const failAll = msg => { for (const w of waiting.values()) w.reject(new Error(msg)); waiting.clear(); };
  sock.on('error', () => {});
  sock.on('close', () => failAll('RCON connection closed'));
  sock.on('data', d => {
    buf = Buffer.concat([buf, d]);
    while (buf.length >= 4 && buf.length >= buf.readInt32LE(0) + 4) {
      const len = buf.readInt32LE(0), reqId = buf.readInt32LE(4);
      const body = buf.toString('utf8', 12, 4 + len - 2);
      buf = buf.subarray(4 + len);
      if (reqId === -1) { failAll('RCON auth failed'); continue; }
      waiting.get(reqId)?.resolve(body);
      waiting.delete(reqId);
    }
  });
  const send = (type, body) => new Promise((resolve, reject) => {
    const payload = Buffer.from(body, 'utf8'), pkt = Buffer.alloc(14 + payload.length);
    pkt.writeInt32LE(10 + payload.length, 0); pkt.writeInt32LE(++id, 4); pkt.writeInt32LE(type, 8);
    payload.copy(pkt, 12);
    waiting.set(id, { resolve, reject });
    sock.write(pkt);
  });
  await send(3, password);
  // One at a time: the server drops the connection when two commands arrive in the same TCP segment.
  let last = Promise.resolve();
  return [cmd => { const r = last.then(() => send(2, cmd)); last = r.catch(() => {}); return r; }, sock];
}
