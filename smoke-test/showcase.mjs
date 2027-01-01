// Showcase: a server with good-looking shops that stays open, so you can join with your own game and take the
// pictures for the wiki. The bots can build the shops, but they have no screen.
import { Vec3 } from 'vec3';
import { PAGE, Y, assert, joinBot, sleep } from './harness.mjs';
import { PROFILES } from './server.mjs';

const at = (x, z) => new Vec3(x, Y, z);
// The chest wants the components as NBT, /give wants them in brackets
const item = (name, price, components, opts) => ({ name, price, opts: { stock: 1, ...opts, components: components && {
  nbt: `{${Object.entries(components).map(([k, v]) => `"minecraft:${k}":${v}`)}}`,
  cmd: `[${Object.entries(components).map(([k, v]) => `${k}=${v}`)}]`,
} } });
const named = (text, color, ...lore) => ({ custom_name: `{text:"${text}",color:"${color}",italic:false}`, lore: `[${lore.map(l => `{text:"${l}",color:"gray",italic:false}`)}]` });

const SHOPS = [
  item('diamond', 12.5, null, { stock: 64 }), item('diamond', 14, null, { stock: 23 }), item('diamond', 20, null, { stock: 5 }),
  item('diamond', 8, null, { buying: true }), item('diamond', 6.5, null, { buying: true }),
  item('netherite_sword', 25000, { enchantments: '{"minecraft:sharpness":5,"minecraft:looting":3,"minecraft:unbreaking":3,"minecraft:mending":1}' }),
  item('netherite_sword', 9000, { enchantments: '{"minecraft:smite":4,"minecraft:knockback":2}' }),
  item('enchanted_book', 4500, { stored_enchantments: '{"minecraft:mending":1}' }),
  item('potion', 150, { potion_contents: '{potion:"minecraft:strong_healing"}' }),
  item('potion', 120, { potion_contents: '{potion:"minecraft:long_night_vision"}' }),
  item('potion', 900, { potion_contents: '{custom_color:16738740,custom_effects:[{id:"minecraft:speed",amplifier:2,duration:3600},{id:"minecraft:jump_boost",amplifier:1,duration:3600}]}', ...named('Rabbit Rush', 'light_purple', 'Brewed by hand') }),
  item('iron_sword', 50000, { ...named('Excalibur', 'gold', 'Pulled from a stone.', 'The stone wants it back.'), enchantments: '{"minecraft:sharpness":5}' }),
  item('golden_apple', 1152, null, { stock: 16 }),
];
const COLOURS = ['white', 'light_gray', 'gray', 'black', 'brown', 'red', 'orange', 'yellow', 'lime', 'green', 'cyan', 'light_blue', 'blue', 'purple', 'magenta', 'pink'];
const BLOCKS = ['wool', 'concrete', 'terracotta', 'stained_glass', 'candle'];     // 80 more, so there are three pages

// What to photograph. `find` is something that has to be in the results.
const SHOTS = [
  { file: 'command.png', type: '/finditem ', look: 'the suggestions above the chat, don\'t press Enter' },
  { file: 'help.png', type: '/finditem', look: 'the command list in the chat' },
  { file: 'results.png', type: '/finditem TO_BUY diamond', look: 'the menu, mouse on the first diamond', find: 'diamond' },
  { file: 'results-sell.png', type: '/finditem TO_SELL diamond', look: 'the menu, mouse on the first diamond', find: 'diamond' },
  { file: 'pages.png', type: '/finditem TO_BUY *', look: 'the second page, mouse on "Next"', find: 'golden_apple', pages: true },
  { file: 'enchantments.png', type: '/finditem TO_BUY netherite_sword', look: 'mouse on the second sword', find: 'netherite_sword' },
  { file: 'potions.png', type: '/finditem TO_BUY potion', look: 'mouse on the pink potion', find: 'potion' },
  { file: 'custom-items.png', type: '/finditem TO_BUY excalibur', look: 'mouse on the sword', find: 'iron_sword' },
];

export async function showcase({ server, log, test, setup }) {
  await setup('build the shops', async () => {
    const p = await joinBot(server, 'Seller');
    await p.rcon('op Seller');
    await p.rcon('eco give Seller 100000000');
    await p.rcon('time set noon');
    await p.tp(at(6, -6));
    await p.say('/setwarp market', 'set');
    await p.rcon('finditemadmin reload');             // otherwise the warp shows up in 15 minutes
    const all = [...SHOPS, ...BLOCKS.flatMap((b, i) => COLOURS.map((c, j) => item(`${c}_${b}`, 2 + i + j / 4, null, { stock: 64 })))];
    for (const [i, s] of all.entries()) await p.createShop(at((i % 16) * 2, Math.floor(i / 16) * 4), s.name, s.price, s.opts);
    await p.tp(at(6, -6));
    for (const { type, find, pages } of SHOTS.filter(s => s.find)) await test(`${type} has something to show`, async () => {
      const found = await p.search(type);
      assert(Array.isArray(found), `no menu opened: ${found}`);
      assert(pages ? found.length === PAGE : found.some(i => i.name === find), `got ${found.map(i => i.name)}`);
    });
    await p.quit();
  });

  console.log(`
The showcase server is open. Join 127.0.0.1:${PROFILES.showcase.port} with your own game, in creative mode and as OP.
Put the pictures in docs/wiki/images/ under these names:

${SHOTS.map(s => `  ${s.file.padEnd(18)} ${s.type.padEnd(34)} ${s.look}`).join('\n')}

Done? Type /stop in the game.
`);
  for (let from = server.log.length; !/Stopping (the )?server/.test(server.log); await sleep(500)) {
    const to = server.log.length;
    for (const [, name] of server.log.slice(from, to).matchAll(/: (\w+)\[\/\S+ logged in with entity id/g)) {
      log(`welcome, ${name}`);
      for (const c of [`op ${name}`, `gamemode creative ${name}`, `minecraft:tp ${name} 6 ${Y} -8 0 0`]) await server.rcon(c);
    }
    from = to;
  }
}
