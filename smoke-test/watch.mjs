// --watch: see what each bot sees, live in your browser (my fork of prismarine-viewer,
// which also draws chests, signs, menus and chat: https://github.com/myzticbean/prismarine-viewer).
// It gets a stand-in instead of the real bot, so that a page survives the bot leaving and joining again.
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import net from 'node:net';
import nbt from 'prismarine-nbt';
import { Vec3 } from 'vec3';

const FIRST_PORT = 3007, PATIENCE = 60;
const INSTALL = 'npm install --no-save https://github.com/myzticbean/prismarine-viewer/releases/download/v1.33.0-qsfinditem.1/prismarine-viewer-1.33.0-qsfinditem.1.tgz';
const require = createRequire(import.meta.url);
const watched = new Map();                 // one page per bot; it survives the bot leaving and joining again
let viewer;                                // stays undefined without --watch
let audience;                              // settles once somebody is watching

export function enableWatching() {
  try { viewer = require('prismarine-viewer').mineflayer; }
  catch (e) { throw new Error(`--watch needs one more package, please run: ${INSTALL}\n(${e.message.split('\n')[0]})`); }
}

export async function watch(profile, bot) {
  if (!viewer) return;
  const key = `${profile}/${bot.username}`;
  let page = watched.get(key);
  if (!page) {
    const port = FIRST_PORT + watched.size;
    watched.set(key, page = standIn());
    page.show(bot);
    await new Promise((ok, no) => {        // the viewer would crash the whole run on a taken port, so look first
      const probe = net.createServer().once('error', e => no(new Error(`--watch: port ${port} is taken (${e.code})`)));
      probe.listen(port, '127.0.0.1', () => probe.close(ok));
    });
    viewer(page, { port: { port, host: '127.0.0.1', toString: () => String(port) }, viewDistance: 4, firstPerson: true });
    console.log(`[${profile}] watch ${bot.username}: http://127.0.0.1:${port}`);
  } else page.show(bot);
  audience ??= firstVisit();
  await audience;
}

// The bots build their shops within seconds of joining, so give you time to open a page first.
async function firstVisit() {
  console.log(`Open one of the links, then the bots start. Without a visitor they start in ${PATIENCE} seconds.`);
  const visited = () => [...watched.values()].some(page => page.listenerCount('move') > 0);    // the viewer adds one per open page
  for (const end = Date.now() + PATIENCE * 1000; !visited() && Date.now() < end;) await new Promise(r => setTimeout(r, 200));
  if (visited()) await new Promise(r => setTimeout(r, 3000));          // the page still has to draw the world
}

// The viewer has no model for these and logs an error for each.
const drawable = e => !/_display$|^interaction$|^marker$/.test(e?.name);

function standIn() {
  const page = new EventEmitter().setMaxListeners(0);
  let bot, text;                           // text: the bot's chat component class
  const signs = new Map(), troubles = new Set();
  Object.defineProperties(page, Object.fromEntries(['version', 'username', 'entity', 'players', 'registry'].map(k => [k, { get: () => bot[k] }])));
  Object.defineProperty(page, 'entities', { get: () => Object.fromEntries(Object.entries(bot.entities).filter(([, e]) => drawable(e))) });
  page.world = {
    raycast: () => null,                   // clicking in the page does nothing
    getColumnAt: pos => bot.world.getColumnAt(pos),
  };
  page.show = next => {
    bot = next;
    text = require('prismarine-chat')(next.registry);
    for (const name of ['entitySpawn', 'entityUpdate', 'entityMoved', 'entityAttach', 'entityDetach', 'entityHurt', 'entityGone']) next.on(name, e => { if (drawable(e)) page.emit(name, e); });
    for (const name of ['chunkColumnLoad', 'chunkColumnUnload', 'login', 'move']) next.on(name, arg => page.emit(name, arg));
    next.on('blockUpdate', (old, now) => { if (now) page.emit('blockUpdate', now, now); });
    next.on('message', m => draw(() => page.viewer.showChat(line(m))));
    next.on('windowOpen', w => draw(() => page.viewer.showWindow(menu(w))));
    next.on('windowClose', () => draw(() => page.viewer.showWindow(null)));
    next.once('end', () => { for (const e of Object.values(next.entities)) if (drawable(e)) page.emit('entityGone', e); });
    for (const { chunkX, chunkZ } of next.world.getColumns()) page.emit('chunkColumnLoad', new Vec3(chunkX * 16, 0, chunkZ * 16));
  };

  // Watching must never fail a test: say what couldn't be drawn, and carry on.
  function draw(what) {
    if (!page.viewer) return;
    try { what(); } catch (e) {
      if (!troubles.has(e.message)) console.warn(`--watch: couldn't draw something: ${e.stack}`);
      troubles.add(e.message);             // once is enough
    }
  }
  const line = c => (c?.toMotd ? c : text.fromNotch(c)).toMotd();
  // A head's texture is base64 JSON with a link to textures.minecraft.net/texture/<hash>.
  const skinOf = item => {
    const value = item.componentMap?.get('profile')?.data?.properties?.find(p => p.name === 'textures')?.value;
    return value && /texture\/([0-9a-f]+)/.exec(JSON.parse(Buffer.from(value, 'base64')).textures.SKIN?.url)?.[1];
  };
  const menu = w => ({
    title: line(w.title),
    size: w.inventoryStart,
    slots: w.slots.flatMap((item, slot) => !item ? [] : [{
      slot, name: item.name, count: item.count, skin: skinOf(item),
      tip: [item.customName ? line(item.customName) : item.displayName, ...(item.customLore ?? []).map(line)],
    }]),
  });

  // ponytail: looks through the loaded signs twice a second; follow the sign packets if that ever costs too much.
  function drawSigns() {
    const seen = new Set();
    for (const { chunkX, chunkZ, column } of bot.world.getColumns()) for (const [at, tag] of Object.entries(column.blockEntities)) {
      const front = tag?.value.front_text;  // some block entities come without data
      if (!front) continue;
      const [x, y, z] = at.split(',').map(Number), pos = new Vec3(x, y, z);
      const block = column.getBlock(pos);
      if (!block.name.endsWith('_wall_sign')) continue;
      const id = `sign ${chunkX * 16 + x},${y},${chunkZ * 16 + z}`;
      const lines = nbt.simplify(front).messages.map(l => new text(l[''] ?? l).toMotd());
      seen.add(id);
      const now = JSON.stringify(lines);
      if (signs.get(id) === now) continue;
      signs.set(id, now);
      page.viewer.drawSignText(id, new Vec3(chunkX * 16 + x, y, chunkZ * 16 + z), block.getProperties().facing, lines);
    }
    for (const id of signs.keys()) if (!seen.has(id)) { signs.delete(id); page.viewer.erase(id); }
  }

  setInterval(() => {
    page.emit('move');                     // a page opened while the bot stands still needs a position too
    draw(drawSigns);
  }, 500).unref();
  return page;
}
