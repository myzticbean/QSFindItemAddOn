// Test harness: bot players, config switching, assertions, PASS/FAIL report.
import fs from 'node:fs';
import path from 'node:path';
import mineflayer from 'mineflayer';
import nbt from 'prismarine-nbt';
import { Vec3 } from 'vec3';
import YAML from 'yaml';
import { REPO } from './server.mjs';
import { watch } from './watch.mjs';

const MC_PROTOCOL = '26.1';               // newest version Mineflayer speaks; ViaBackwards bridges to the server
export const Y = -60;                     // first air block on a default superflat world
export const PAGE = 45;                   // PaginatedMenu.MAX_ITEMS_PER_PAGE
export const SLOT = { back: 45, first: 46, close: 49, last: 52, next: 53 };  // PaginatedMenu.addMenuBottomBar

export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const strip = s => s.replace(/[&§](#[0-9a-f]{6}|[0-9a-fk-orx])/gi, '');
export function assert(cond, msg) { if (!cond) throw new Error(msg); }
export function equal(actual, expected, what) {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)];
  if (a !== e) throw new Error(`${what}: got ${a}, want ${e}`);
}
export async function until(what, fn, ms = 10_000) {
  for (const end = Date.now() + ms; ; await sleep(50)) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`timed out waiting for ${typeof what === 'function' ? what() : what}`);
  }
}

// ---------- config ----------
const defaultsText = fs.readFileSync(path.join(REPO, 'src/main/resources/config.yml'), 'utf8');
export const defaults = YAML.parse(defaultsText);
export const get = (cfg, dotted) => dotted.split('.').reduce((o, k) => o?.[k], cfg);
export const msg = dotted => {
  const v = get(defaults, dotted);
  if (typeof v !== 'string') throw new Error(`config.yml: ${dotted} not found`);
  return strip(v);
};
export function configWith(overrides) {
  const doc = YAML.parseDocument(defaultsText);
  for (const [k, v] of Object.entries(overrides)) {
    assert(get(defaults, k) !== undefined, `config.yml has no key ${k}`);
    doc.setIn(k.split('.'), v);
  }
  return doc.toString();
}

// ---------- items ----------
const flat = c => c == null ? '' : typeof c === 'string' ? c : Array.isArray(c) ? c.map(flat).join('') : (c.text ?? '') + flat(c.extra);
export const loreOf = item => (item?.components?.find(c => c.type === 'lore')?.data ?? []).map(l => flat(nbt.simplify(l)));
// "Price: $12.50 per 1 item(s)" etc: finds the lore line made from the default template containing {PLACEHOLDER}.
export function field(item, placeholder) {
  const tpl = strip(defaults['shop-gui-item-lore'].find(l => l.includes(`{${placeholder}}`)));
  const [pre, post] = tpl.split(`{${placeholder}}`).map(s => s.replace(/\{\w+\}/g, '\0').split('\0'));
  const line = loreOf(item).find(l => l.startsWith(pre[0]));
  return line === undefined ? undefined : line.slice(pre[0].length, post[0] ? line.indexOf(post[0], pre[0].length) : undefined);
}

// ---------- players ----------
export async function joinBot(server, name) {
  const bot = mineflayer.createBot({ host: '127.0.0.1', port: server.port, username: name, version: MC_PROTOCOL, auth: 'offline' });
  const p = { name, bot, chat: [], rcon: c => server.rcon(c) };
  let gone = null;
  bot.on('kicked', r => { gone = new Error(`${name} was kicked: ${JSON.stringify(r)}`); });
  bot.on('error', e => { gone ??= e; });
  bot.on('end', r => { gone ??= new Error(`${name} disconnected: ${r}`); });
  bot.on('messagestr', m => p.chat.push(m));
  // The commands the server tells the client about, prefixed ones included. Sent again whenever permissions change.
  bot._client.on('declare_commands', tree => { p.commands = tree.nodes[tree.rootIndex].children.map(i => tree.nodes[i].extraNodeData.name); });
  const windows = [];
  bot.on('windowOpen', w => windows.push(w));
  let spawned = false;
  bot.once('spawn', () => { spawned = true; });
  const wait = (what, fn, ms) => until(what, () => { if (gone) throw gone; return fn(); }, ms);
  await wait(`${name} to spawn`, () => spawned, 30_000);
  await watch(server.profile, bot);
  bot.digTime = () => 1000;               // the bots only ever tap a block, and Mineflayer trips over enchanted items here

  p.at = () => bot.entity.position;
  p.near = (pos, r = 3) => p.at().distanceTo(pos.offset(0.5, 0, 0.5)) < r;
  // Sends a chat line/command and returns the first message containing (or matching) `expected`.
  p.say = async (text, expected, ms = 5_000) => {
    const from = p.chat.length;
    bot.chat(text);
    if (expected === undefined) return undefined;
    const hit = m => typeof expected === 'string' ? m.includes(expected) : expected.test(m);
    return wait(text, () => p.chat.slice(from).find(hit), ms)
      .catch(e => { throw gone ?? new Error(`no "${expected}" after ${text}; chat: ${JSON.stringify(p.chat.slice(from))}`, { cause: e }); });
  };
  // What the player sees in the autocomplete popup for a half-typed command. Mineflayer's own tabComplete leaves
  // out the transaction id. Paper doesn't answer at all when it has nothing to offer.
  let asked = 0;
  p.complete = async text => {
    const transactionId = ++asked;
    let matches;
    const answer = a => { if (a.transactionId === transactionId) matches = a.matches.map(m => m.match); };
    bot._client.on('tab_complete', answer);
    bot._client.write('tab_complete', { transactionId, text });
    for (let i = 0; i < 40 && !matches; i++) await sleep(50);
    bot._client.off('tab_complete', answer);
    return matches ?? [];
  };
  p.tp = async (pos, yaw = 0, world = 'overworld') => {
    const reply = await server.rcon(`minecraft:execute in ${world.includes(':') ? world : `minecraft:${world}`} run minecraft:tp ${name} ${pos.x + 0.5} ${pos.y} ${pos.z + 0.5} ${yaw} 0`);
    await wait(`${name} at ${pos}`, () => p.near(pos, 0.6)).catch(e => { throw new Error(`${e.message}: is at ${p.at()} in ${bot.game.dimension}, server said "${reply.trim()}"`); });
  };
  // Look packets are sent on the next physics tick, and commands ray-trace server-side: let it arrive.
  p.aim = async target => { await bot.lookAt(target, true); await sleep(250); };
  p.close = async () => { if (bot.currentWindow) { bot.closeWindow(bot.currentWindow); await sleep(100); } };

  // Runs a search. Returns the result items, or the plugin's reply text when no GUI opened.
  p.search = async command => {
    await p.close();
    const [w0, c0] = [windows.length, p.chat.length];
    bot.chat(command);
    const loading = msg('find-item-command.shop-search-loading-message');
    const prefix = msg('plugin-prefix').trim();
    await wait(`a result GUI or a reply to ${command}`, () => windows.length > w0
      || p.chat.slice(c0).some(m => m.startsWith(prefix) && !m.includes(loading)), 20_000);
    if (windows.length === w0) return p.chat.slice(c0).filter(m => !m.includes(loading)).join('\n');
    return p.items();
  };
  p.items = () => bot.currentWindow.slots.slice(0, PAGE).filter(Boolean);
  p.title = () => flat(typeof bot.currentWindow.title === 'string' ? bot.currentWindow.title : bot.currentWindow.title.json ?? bot.currentWindow.title).trim();
  p.click = async slot => { await bot.clickWindow(slot, 0, 0).catch(() => {}); };   // the plugin cancels every click
  p.clickToPage = async slot => {
    const n = windows.length;
    await p.click(slot);
    await wait(`a new page after clicking slot ${slot}`, () => windows.length > n);
    return p.items();
  };

  // Real QS-Hikari flow: punch a stocked chest holding the item, type the price in chat. The bot stands
  // north of the chest, so that's where QS hangs the sign.
  p.createShop = async (pos, item, price, opts) => {
    const from = p.chat.length;
    try { await createShop(pos, item, price, opts); } catch (e) { throw new Error(`${item} shop at ${pos}: ${e.message}; chat: ${JSON.stringify(p.chat.slice(from))}`); }
  };
  const createShop = async (pos, item, price, { buying = false, stock = 5, components = '', world } = {}) => {
    await p.close();                                       // an open GUI swallows inventory updates
    await p.tp(pos.offset(0, 0, -2), 0, world);
    const contents = stock ? `{Items:[{Slot:0b,id:"minecraft:${item}",count:${stock}${components ? `,components:${components.nbt}` : ''}}]}` : '';
    const dim = world ? (world.includes(':') ? world : `minecraft:${world}`) : 'minecraft:overworld';
    const place = `minecraft:execute in ${dim} run setblock ${pos.x} ${pos.y} ${pos.z} chest[facing=north]${contents}`;
    // Right after a long teleport the chunk may not be loaded yet, and Folia's RCON replies are empty: resend
    // until the bot sees the chest.
    await wait('the chest to be placed', async () => {
      await server.rcon(place);
      for (let i = 0; i < 6; i++) { if (bot.blockAt(pos)?.name === 'chest') return true; await sleep(50); }
    });
    await server.rcon(`minecraft:clear ${name}`);          // so that the given item lands in the selected first slot
    await server.rcon(`minecraft:give ${name} ${item}${components ? components.cmd : ''}`);
    const id = bot.registry.itemsByName[item].id;
    await wait(`${item} in hand`, () => bot.heldItem?.type === id);
    await bot.lookAt(pos.offset(0.5, 0.5, 0.5), true);
    const from = p.chat.length;
    // Left click = start digging, which QS intercepts. Folia sometimes loses a click: repeat it if QS stays silent.
    await wait('QS price prompt', async () => {
      bot.dig(bot.blockAt(pos), true).catch(() => {});
      await sleep(100);
      bot.stopDigging();
      for (let i = 0; i < 40; i++) { if (p.chat.slice(from).some(m => m.includes('how much you wish to trade'))) return true; await sleep(50); }
    });
    bot.chat(String(price));
    await wait('QS shop sign', () => bot.blockAt(pos.offset(0, 0, -1))?.name.includes('sign'));
    if (buying) { await p.aim(pos.offset(0.5, 0.5, 0.5)); await p.say('/qs buy', 'BUYING'); }
  };
  // Stand west of the chest and look at its side, clear of the sign.
  p.faceChest = async pos => { await p.tp(pos.offset(-1, 0, 0), -90); await p.aim(pos.offset(0.5, 0.5, 0.5)); };
  p.faceSign = async pos => { await p.tp(pos.offset(0, 0, -2), 0); await p.aim(pos.offset(0.5, 0.5, -0.05)); };
  p.quit = () => new Promise(r => { bot.once('end', r); bot.quit(); });
  return p;
}

// ---------- plugin config switching ----------
// Every scenario starts from the shipped defaults plus its overrides, so scenarios don't leak into each other.
export async function setConfig(server, overrides = {}, { reloads = 1 } = {}) {
  fs.writeFileSync(path.join(server.pluginDir, 'QSFindItemAddOn/config.yml'), configWith(overrides));
  for (let i = 0; i < reloads; i++) {
    const from = server.log.length;
    await server.rcon('finditemadmin reload');
    await until('config reload', () => server.log.slice(from).includes('Config loaded!'));
  }
  await sleep(100);
}

// ---------- runner ----------
export function createRunner({ log, filter }) {
  const results = [];
  const record = (status, name, t0, note) => {
    results.push({ status, name, note });
    log(`${status.padEnd(5)} ${name} (${((Date.now() - t0) / 1000).toFixed(1)}s)${note ? `\n        -> ${note}` : ''}`);
  };
  const wanted = name => !filter || name.toLowerCase().includes(filter.toLowerCase());
  return {
    results,
    async test(name, fn) {
      if (!wanted(name)) return;
      const t0 = Date.now();
      try { await fn(); record('PASS', name, t0); } catch (e) { record('FAIL', name, t0, e.message); }
    },
    // A plugin bug we know about. It must keep failing for the stated reason; any other error is a real
    // FAIL, and a pass is reported as FIXED so the marker gets removed.
    async knownBug(name, expected, why, fn) {
      if (!wanted(name)) return;
      const t0 = Date.now();
      try { await fn(); record('FIXED', name, t0, 'passes now: turn this knownBug() into a test()'); }
      catch (e) { expected.test(e.message) ? record('KNOWN', name, t0, why) : record('FAIL', name, t0, e.message); }
    },
    skip(name, why) { if (wanted(name)) record('SKIP', name, Date.now(), why); },
    // Setup steps always run, whatever the filter; if one fails the rest is meaningless.
    async setup(name, fn) {
      const t0 = Date.now();
      try { await fn(); record('PASS', `setup: ${name}`, t0); } catch (e) { record('FAIL', `setup: ${name}`, t0, e.message); throw new Error(`setup failed: ${name}`); }
    },
  };
}

// Anything our plugin logged as an error, or any stack trace that goes through our code.
export function pluginErrors(serverLog) {
  const lines = serverLog.split(/\r?\n/), found = [];
  lines.forEach((l, i) => {
    if (/ERROR\]/.test(l) && /QS(-|)FindItemAddOn|QuickShop-FindItemAddOn/i.test(l)) found.push(l);
    else if (/^\s+at .*io\.myzticbean\.finditemaddon/.test(l)) {
      let j = i; while (j > 0 && /^\s+(at|\.\.\.) /.test(lines[j])) j--;
      if (!found.includes(lines[j])) found.push(lines[j]);
    }
  });
  return found;
}
