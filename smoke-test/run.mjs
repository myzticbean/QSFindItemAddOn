#!/usr/bin/env node
// Entry point. Usage: node run.mjs --accept-eula [smoke|regression|outdated|all|showcase] (see README.md)
import { createRunner, pluginErrors } from './harness.mjs';
import { PROFILES, createServer } from './server.mjs';
import { smoke } from './smoke.mjs';
import { regression } from './regression.mjs';
import { EXPECTED, outdated } from './outdated.mjs';
import { showcase } from './showcase.mjs';
import { enableWatching } from './watch.mjs';

const SUITES = { smoke, regression, outdated, showcase };
const argv = process.argv.slice(2);
const flag = n => argv.includes(`--${n}`);
const value = n => argv.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const unknown = argv.filter(a => !['--accept-eula', '--keep', '--folia', '--watch', 'all', ...Object.keys(SUITES)].includes(a) && !/^--(mc|qs|filter)=./.test(a));
if (unknown.length) { console.error(`unknown argument: ${unknown.join(' ')} (see README.md)`); process.exit(2); }
if (!flag('accept-eula')) {
  console.error('Pass --accept-eula to accept the Minecraft EULA (https://aka.ms/MinecraftEULA) for the throwaway server.');
  process.exit(2);
}
const picked = argv.find(a => a === 'all' || a in SUITES) ?? 'smoke';
const names = picked === 'all' ? Object.keys(SUITES).filter(n => n !== 'showcase') : [picked];   // showcase waits for you

if (flag('folia') && picked !== 'smoke') { console.error('--folia only works with the smoke suite: EssentialsX has no Folia build.'); process.exit(2); }

if (flag('watch')) { try { enableWatching(); } catch (e) { console.error(e.message); process.exit(2); } }

const live = new Set();
const die = code => { for (const s of live) s.killNow(); process.exit(code); };
process.on('SIGINT', () => die(130));
process.on('SIGTERM', () => die(143));

async function run(name) {
  const t0 = Date.now();
  const log = (...a) => console.log(`[${name}]`, ...a);
  const runner = createRunner({ log, filter: value('filter') });
  let server;
  try {
    server = await createServer({ profile: name, folia: flag('folia'), mcVersion: value('mc'), qsVersion: value('qs'), log });
    live.add(server);
    await server.start();
    log(`server up after ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    await SUITES[name]({ server, log, ...runner });
  } catch (e) {
    runner.results.push({ status: 'FAIL', name: 'suite aborted', note: e.message });
    log('ABORTED:', e.stack ?? e);
  }
  await server?.stop();
  live.delete(server);
  if (server) await runner.test('no plugin errors or stack traces in the server log', () => {
    const errors = pluginErrors(server.log).filter(l => name !== 'outdated' || !l.includes(EXPECTED));
    if (errors.length) throw new Error(errors.slice(0, 10).join('\n           '));
  });
  if (!flag('keep')) server?.cleanup();
  return { name, results: runner.results, secs: (Date.now() - t0) / 1000 };
}

const reports = await Promise.all(names.filter(n => n in PROFILES).map(run));
let failed = 0;
for (const { name, results, secs } of reports) {
  const count = s => results.filter(r => r.status === s).length;
  failed += count('FAIL');
  console.log(`\n===== ${name}: ${count('PASS')} passed, ${count('FAIL')} failed, ${count('KNOWN')} known bugs, ${count('SKIP')} skipped, ${count('FIXED')} newly fixed (${secs.toFixed(0)}s) =====`);
  for (const r of results.filter(r => r.status !== 'PASS')) console.log(`${r.status.padEnd(5)} ${r.name}\n        -> ${r.note}`);
}
process.exit(failed ? 1 : 0);
