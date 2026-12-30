// Regression profile: every feature and integration, one config variant at a time. Each setConfig()
// starts from the shipped defaults, so modes that exclude each other never overlap.
import fs from 'node:fs';
import path from 'node:path';
import { Vec3 } from 'vec3';
import YAML from 'yaml';
import { PAGE, SLOT, Y, assert, configWith, defaults, equal, field, get, joinBot, loreOf, msg, setConfig, sleep, strip, until } from './harness.mjs';

const at = (x, z, y = Y) => new Vec3(x, y, z);
const ISLES = 'bskyblock_world';
// Selling shops owned by Seller unless noted. Spaced so that a teleport can't be mistaken for a neighbour.
const CHEAP = at(0, 0), DEAR = at(12, 0), BUYS = at(24, 0), SWORD = at(36, 0), EMPTY = at(48, 0);
const THOUSANDS = at(60, 0), MILLIONS = at(72, 0), UNSAFE = at(84, 0), BUYERS = at(96, 0), NOSIGN = at(108, 0);
const REGION = at(100, 100), RESIDENCE = at(200, 200), FAR = at(600, 600);
const STONES = 2 * PAGE, stone = i => at((i % 15) * 2, 40 + Math.floor(i / 15) * 4);
const WARP = at(20, -20), FARWARP = at(300, -300);

const DIRECT = 'player-shop-teleportation.direct-shop-tp-mode';
const WARPTP = 'player-shop-teleportation.nearest-warp-tp-mode';
const CUSTOM = 'player-shop-teleportation.custom-commands';
const warpTp = mode => ({ 'nearest-warp-mode': mode, [`${DIRECT}.tp-player-directly-to-shop`]: false, [`${WARPTP}.tp-player-to-nearest-warp`]: true });
const NO_SHOPS = msg('find-item-command.no-shop-found-message');
const NOT_FOUND = msg('find-item-command.invalid-material-message');

const opened = r => (assert(Array.isArray(r), `no GUI opened, plugin said: ${r}`), r);
const loc = pos => `${pos.x}, ${pos.y}, ${pos.z}`;
const places = r => opened(r).map(i => field(i, 'SHOP_LOC'));
const says = (r, text) => assert(!Array.isArray(r) && r.includes(text), `want "${text}", got ${Array.isArray(r) ? `${r.length} results` : `"${r}"`}`);

export async function regression({ server, test, skip, setup, log }) {
  const { rcon } = server;
  let seller, buyer, island;
  const perm = async (node, value) => {
    await rcon(value === undefined ? `lp user Buyer permission unset ${node}` : `lp user Buyer permission set ${node} ${value}`);
    await sleep(400);                                 // LuckPerms applies console changes asynchronously
  };
  const warpLore = async (item = 'diamond') => field(opened(await seller.search(`/finditem TO_BUY ${item}`))[0], 'NEAREST_WARP');
  const clickFirst = async (p, item, from = at(-40, -40)) => {
    await p.close(); await p.tp(from);
    opened(await p.search(`/finditem TO_BUY ${item}`));
    const n = p.chat.length;
    await p.click(0);
    return n;
  };
  const heard = (p, n, text, ms) => until(() => `"${text}" in chat; got ${JSON.stringify(p.chat.slice(n))}`, () => p.chat.slice(n).some(m => m.includes(text)), ms);
  const arrives = (p, pos, r) => until(() => `${p.name} near ${pos}, is at ${p.at()}`, () => p.near(pos, r), 6000);

  // For everything that needs a BentoBox island
  const bentoTest = server.folia ? name => skip(name, 'BentoBox has no Folia build') : test;

  // ---------- startup ----------
  for (const name of ['QuickShop-Hikari', 'Essentials', 'WorldGuard', 'Residence']) {
    await test(`startup: "Found ${name}"`, () => until('the line in the server log', () => server.log.includes(`Found ${name}`)));
  }

  await test('startup: shops.json is there within 10 seconds, not only after a shutdown', () =>
    until('shops.json', () => fs.existsSync(path.join(server.pluginDir, 'QSFindItemAddOn/shops.json'))));

  // ---------- world ----------
  await setup('players join (Seller is OP, Buyer is not)', async () => {
    [seller, buyer] = await Promise.all([joinBot(server, 'Seller'), joinBot(server, 'Buyer')]);
    await rcon('op Seller');
    for (const p of [seller, buyer]) await rcon(`eco give ${p.name} 100000000`);
    for (const n of ['quickshop.player', 'finditem.use', 'finditem.shoptp', 'finditem.hideshop', 'essentials.warp', 'essentials.warps.*']) await perm(n, true);
  });
  await setup('create the shops', async () => {
    await seller.createShop(CHEAP, 'diamond', 12.5, { stock: 5 });
    await seller.createShop(DEAR, 'diamond', 20, { stock: 30 });
    await seller.createShop(BUYS, 'diamond', 8, { buying: true });
    await seller.createShop(SWORD, 'iron_sword', 50, { stock: 1, components: { nbt: '{"minecraft:custom_name":"Excalibur"}', cmd: '[custom_name="Excalibur"]' } });
    await seller.createShop(EMPTY, 'emerald', 3);
    await rcon(`minecraft:setblock ${EMPTY.x} ${EMPTY.y} ${EMPTY.z} chest[facing=north]{Items:[]}`);   // Folia has no /item
    await seller.createShop(THOUSANDS, 'gold_ingot', 250000);
    await seller.createShop(MILLIONS, 'netherite_ingot', 1500000);
    await seller.createShop(UNSAFE, 'coal', 2);
    await rcon(`setblock ${UNSAFE.x} ${UNSAFE.y - 1} ${UNSAFE.z - 1} magma_block`);
    await seller.createShop(NOSIGN, 'quartz', 2);
    await seller.createShop(REGION, 'redstone', 4);
    await seller.createShop(RESIDENCE, 'lapis_lazuli', 6);
    await seller.createShop(FAR, 'diamond', 99);
    await buyer.createShop(BUYERS, 'apple', 1);
  });
  await setup(`create ${STONES} stone shops, two players at once`, async () => {
    await rcon('op Buyer');                           // only OPs are exempt from the chat spam kick
    await Promise.all([seller, buyer].map(async (p, k) => { for (let i = k; i < STONES; i += 2) await p.createShop(stone(i), 'stone', 1); }));
    await rcon('deop Buyer');
  });
  await setup('EssentialsX warps, WorldGuard regions, Residence + subzone', async () => {
    for (const [name, pos] of [['nearwarp', WARP], ['farwarp', FARWARP]]) { await seller.tp(pos); await seller.say(`/setwarp ${name}`, 'set'); }
    const box = async (c, r) => {
      await seller.say(`//pos1 ${c.x - r},-64,${c.z - r}`, 'First position');
      await seller.say(`//pos2 ${c.x + r},-50,${c.z + r}`, 'Second position');
    };
    await seller.tp(REGION.offset(0, 0, -2));
    for (const [name, r, prio] of [['market_low', 8, 1], ['market_high', 5, 9]]) {
      await box(REGION, r);
      await seller.say(`/rg define ${name}`, 'has been made');
      await seller.say(`/rg setpriority ${name} ${prio}`, 'Priority');
    }
    await seller.tp(RESIDENCE.offset(0, 0, -2));
    await box(RESIDENCE, 6); await seller.say('/res select worldedit', 'Successful'); await seller.say('/res create smokeres', 'created residence');
    await box(RESIDENCE, 3); await seller.say('/res select worldedit', 'Successful'); await seller.say('/res subzone smokeres shopzone', 'Created Subzone');
  });
  if (!server.folia) await setup('BentoBox island with a shop', async () => {
    await seller.say('/island create default', 'Your island is ready', 30_000);
    await until('arrival on the island', () => seller.at().y > 0 && seller.bot.entity.onGround);
    const p = seller.at().floored();
    island = p.offset(3, 0, 5);
    await rcon(`execute in minecraft:${ISLES} run fill ${island.x - 2} ${island.y - 1} ${island.z - 3} ${island.x + 2} ${island.y - 1} ${island.z + 1} stone`);
    await rcon(`execute in minecraft:${ISLES} run fill ${island.x - 2} ${island.y} ${island.z - 3} ${island.x + 2} ${island.y + 2} ${island.z + 1} air`);
    await seller.createShop(island, 'melon_seeds', 2, { world: ISLES });
  });
  await setup('reload with the default config', () => setConfig(server, {}, { reloads: 2 }));
  await seller.tp(at(-40, -40));

  // ---------- searching ----------
  await test('search: TO_BUY lists selling shops, cheapest first', async () => equal(places(await seller.search('/finditem TO_BUY diamond')), [CHEAP, DEAR, FAR].map(loc), 'shops'));
  await test('search: TO_SELL lists buying shops only', async () => equal(places(await seller.search('/finditem TO_SELL diamond')), [loc(BUYS)], 'shops'));
  await test('search: by part of a custom item name, any case', async () => equal(places(await seller.search('/finditem TO_BUY excal')), [loc(SWORD)], 'shops'));
  await test('search: unknown item, item without shops, blacklisted item, bad usage', async () => {
    says(await seller.search('/finditem TO_BUY nosuchthing'), NOT_FOUND);
    says(await seller.search('/finditem TO_BUY beacon'), NO_SHOPS);
    says(await seller.search('/finditem TO_BUY barrier'), 'This material is not allowed.');
    says(await seller.search('/finditem TO_BUY'), msg('find-item-command.incorrect-usage-message'));
  });
  await test('search: command aliases', async () => {
    // WorldEdit has its own /searchitem, which wins over ours; the smoke profile covers that alias.
    for (const a of get(defaults, 'find-item-command.command-alias').filter(a => a !== 'searchitem')) equal(places(await seller.search(`/${a} TO_SELL diamond`)), [loc(BUYS)], `/${a}`);
  });
  await test('search: /qs finditem, including bad usage', async () => {
    equal(places(await seller.search('/qs finditem TO_SELL diamond')), [loc(BUYS)], 'TO_SELL');
    says(await seller.search('/qs finditem diamond'), msg('find-item-command.incorrect-usage-message'));
  });
  await test('commands: help lists what the player may use, from /qs finditem and the console too', async () => {
    for (const c of ['/finditem', '/qs finditem']) {
      const n = seller.chat.length;
      await seller.say(c, 'Command aliases:');
      for (const line of ['/finditem TO_BUY {item type | item name}', '/finditem TO_SELL', '/finditem hideshop', '/finditem revealshop']) await heard(seller, n, line);
    }
    says(await rcon('finditemadmin'), '/finditemadmin debug-mode {enable | disable}');
  });
  await test('commands: autocomplete offers names, items and nothing that is not an item', async () => {
    equal((await seller.complete('/finditem ')).sort(), ['TO_BUY', 'TO_SELL', 'hideshop', 'revealshop'], 'names');
    for (const c of ['/finditem', '/qs finditem']) assert((await seller.complete(`${c} TO_BUY diamon`)).includes('DIAMOND'), `${c} doesn't offer DIAMOND`);
    equal(await seller.complete('/finditem TO_SELL legacy_'), [], 'legacy items');
    equal(await seller.complete('/finditem TO_BUY wall_torc'), [], 'a block without an item');
    equal(await seller.complete('/fiadmin debug-mode e'), ['enable'], 'debug-mode');
  });
  await test('commands: a player sees neither the admin command nor the prefixed ones', async () => {
    const ours = p => p.commands.filter(c => /finditem|fiadmin/.test(c)).sort();
    equal(ours(buyer), ['finditem'], 'Buyer');
    assert(ours(seller).includes('finditemadmin'), `an OP doesn't see finditemadmin, only ${ours(seller)}`);
  });
  await test('commands: subcommand names and blacklisted items follow a reload', async () => {
    try {
      await setConfig(server, { 'find-item-command.to-buy-autocomplete': 'KAUFEN', 'blacklisted-materials': [...get(defaults, 'blacklisted-materials'), 'DIAMOND'] });
      assert(!(await seller.complete('/finditem KAUFEN diamon')).includes('DIAMOND'), 'DIAMOND is still offered');
      await setConfig(server, { 'find-item-command.to-buy-autocomplete': 'KAUFEN' });
      equal(places(await seller.search('/finditem KAUFEN diamond')), [CHEAP, DEAR, FAR].map(loc), 'shops');
      says(await seller.search('/finditem TO_BUY diamond'), msg('find-item-command.incorrect-usage-message'));
    } finally { await setConfig(server); }
  });
  await test('search: a non-OP player finds shops too', async () => equal(places(await buyer.search('/finditem TO_SELL diamond')), [loc(BUYS)], 'shops'));

  // ---------- result items ----------
  await test('lore: price, amount, stock, owner, location, world, warp, visits, teleport hint', async () => {
    const [item] = opened(await seller.search('/finditem TO_BUY diamond'));
    equal(['ITEM_PRICE', 'SHOP_STOCK', 'SHOP_OWNER', 'SHOP_LOC', 'SHOP_WORLD', 'NEAREST_WARP', 'SHOP_VISITS'].map(f => field(item, f)),
      ['12.50', '5', 'Seller', loc(CHEAP), 'world', 'nearwarp', '0'], 'lore');
    assert(loreOf(item).some(l => l.includes('per 1 item(s)')), 'no amount in the price line');
    assert(loreOf(item).includes(msg(`${DIRECT}.click-to-teleport-message`)), 'no teleport hint');
  });
  await test('lore: short currency format', async () => {
    equal(field(opened(await seller.search('/finditem TO_BUY gold_ingot'))[0], 'ITEM_PRICE'), '250.00K', 'thousands');
    equal(field(opened(await seller.search('/finditem TO_BUY netherite_ingot'))[0], 'ITEM_PRICE'), '1.50M', 'millions');
  });
  await test('config: long currency format, custom lore, title and prefix', async () => {
    await setConfig(server, { 'shop-gui.use-shorter-currency-format': false, 'shop-gui-item-lore': ['&fCosts {ITEM_PRICE} at {SHOP_LOC}'], 'shop-search-gui-title': '&cBazaar', 'plugin-prefix': '&8[Shop Search] Custom ' });
    const [item] = opened(await seller.search('/finditem TO_BUY netherite_ingot'));
    equal(loreOf(item)[0], `Costs 1,500,000.00 at ${loc(MILLIONS)}`, 'lore');
    equal(seller.title(), 'Bazaar', 'title');
    says(await seller.search('/finditem TO_BUY beacon'), `Custom ${NO_SHOPS}`);
  });

  // ---------- sorting and filters ----------
  await test('shop-sorting-method 3 = most stock first, 1 = random, invalid = by price', async () => {
    await setConfig(server, { 'shop-sorting-method': 3 });
    equal(places(await seller.search('/finditem TO_BUY diamond'))[0], loc(DEAR), 'most stocked');
    await setConfig(server, { 'shop-sorting-method': 1 });
    const orders = new Set();
    for (let i = 0; i < 12; i++) {                    // 3 shops: the same order 12 times is a 1 in 360 million event
      const r = places(await seller.search('/finditem TO_BUY diamond'));
      equal([...r].sort(), [CHEAP, DEAR, FAR].map(loc).sort(), 'random keeps all shops');
      orders.add(r.join('|'));
    }
    assert(orders.size > 1, 'order never changed');
  });
  await test('ignore-empty-chests', async () => {
    await setConfig(server);
    says(await seller.search('/finditem TO_BUY emerald'), NO_SHOPS);
    await setConfig(server, { 'ignore-empty-chests': false });
    equal(field(opened(await seller.search('/finditem TO_BUY emerald'))[0], 'SHOP_STOCK'), '0', 'stock');
  });
  await test('shop-search-max-distance', async () => {
    await setConfig(server, { 'shop-search-max-distance': 100 });
    await seller.close(); await seller.tp(at(5, -5));
    equal(places(await seller.search('/finditem TO_BUY diamond')), [CHEAP, DEAR].map(loc), 'near shops');
    await seller.close(); await seller.tp(FAR.offset(0, 0, -5));
    equal(places(await seller.search('/finditem TO_BUY diamond')), [loc(FAR)], 'from the far shop');
    await seller.close(); await seller.tp(at(-40, -40));
  });
  await test('search-loaded-shops-only leaves out shops in unloaded chunks', async () => {
    await setConfig(server, { 'search-loaded-shops-only': true });
    await until('the far chunk to unload', async () => {
      const r = places(await seller.search('/finditem TO_BUY diamond'));
      return r.length === 2 && !r.includes(loc(FAR));
    }, 30_000);
  });
  await test('blacklisted-worlds', async () => {
    await setConfig(server, { 'blacklisted-worlds': [ISLES] });
    says(await seller.search('/finditem TO_BUY melon_seeds'), NO_SHOPS);
    equal(opened(await seller.search('/finditem TO_SELL diamond')).length, 1, 'other worlds');
  });
  await test('blacklisted-materials', async () => {
    const from = server.log.length;
    await setConfig(server, { 'blacklisted-materials': ['DIAMOND', 'GRASS_PATH'] });
    says(await seller.search('/finditem TO_BUY diamond'), 'This material is not allowed.');
    assert(server.log.slice(from).includes("Unknown item 'GRASS_PATH' in blacklisted-materials"), 'nothing in the log about an item that does not exist (any more)');
  });
  await test('disable-search-all-shops', async () => {
    await setConfig(server, { 'find-item-command.disable-search-all-shops': true });
    says(await seller.search('/finditem TO_BUY *'), NOT_FOUND);
  });
  await test('TO_SELL leaves out shops whose owner cannot pay', async () => {
    await setConfig(server);
    await rcon('eco set Seller 1');
    try { says(await buyer.search('/finditem TO_SELL diamond'), NO_SHOPS); } finally { await rcon('eco set Seller 100000000'); }
    equal(places(await buyer.search('/finditem TO_SELL diamond')), [loc(BUYS)], 'once the owner has money');
  });

  // ---------- GUI ----------
  await test('GUI: page forward and back, alerts at both ends, close button', async () => {
    equal(opened(await seller.search('/finditem TO_BUY stone')).length, PAGE, 'page 1');
    let n = seller.chat.length;
    await seller.click(SLOT.back); await heard(seller, n, msg('shop-gui.shop-navigation.first-page-alert-message'));
    equal((await seller.clickToPage(SLOT.next)).length, STONES - PAGE, 'page 2');
    n = seller.chat.length;
    await seller.click(SLOT.next); await heard(seller, n, msg('shop-gui.shop-navigation.last-page-alert-message'));
    equal((await seller.clickToPage(SLOT.back)).length, PAGE, 'page 1 again');
    await seller.click(SLOT.close);
    await until('GUI to close', () => !seller.bot.currentWindow);
  });
  await test('GUI: custom button materials, first/last page buttons', async () => {
    await setConfig(server, { 'shop-gui.back-button-material': 'ARROW', 'shop-gui.filler-item': 'GLASS_PANE', 'shop-gui.goto-first-page-button-material': 'LEVER', 'shop-gui.goto-last-page-button-material': 'TORCH' });
    opened(await seller.search('/finditem TO_BUY *'));
    const slots = seller.bot.currentWindow.slots;
    equal([SLOT.back, SLOT.first, 47, SLOT.close, SLOT.last, SLOT.next].map(s => slots[s]?.name), ['arrow', 'lever', 'glass_pane', 'barrier', 'torch', 'green_concrete'], 'bottom row');
    const last = await seller.clickToPage(SLOT.last);
    assert(last.length > 0 && last.length < PAGE, `last page has ${last.length} items`);
    equal((await seller.clickToPage(SLOT.first)).length, PAGE, 'first page');
  });
  await test('GUI: "last page" with an exact multiple of 45 results', async () => {
    opened(await seller.search('/finditem TO_BUY stone'));
    equal((await seller.clickToPage(SLOT.last)).length, PAGE, 'last page items');
  });

  // ---------- hide / reveal ----------
  const HIDDEN = msg('find-item-command.shop-hide-success-message'), SHOWN = msg('find-item-command.shop-reveal-success-message');
  const NOT_YOURS = msg('find-item-command.hiding-shop-owner-invalid-message');
  await test('hideshop / revealshop: facing the chest, repeated, and via /qs finditem', async () => {
    await setConfig(server);
    await seller.close(); await seller.faceChest(BUYS);
    await seller.say('/finditem hideshop', HIDDEN);
    await until('it to be hidden', async () => !Array.isArray(await seller.search('/finditem TO_SELL diamond')));
    await seller.say('/finditem hideshop', msg('find-item-command.shop-already-hidden-message'));
    await seller.say('/finditem revealshop', SHOWN);
    await until('it to be listed', async () => Array.isArray(await seller.search('/finditem TO_SELL diamond')));
    await seller.close();
    await seller.say('/finditem revealshop', msg('find-item-command.shop-already-public-message'));
    await seller.say('/qs finditem hideshop', HIDDEN); await sleep(300);
    await seller.say('/qs finditem revealshop', SHOWN);
  });
  await test('hideshop / revealshop: facing the shop sign', async () => {
    await seller.close(); await seller.faceSign(BUYS);
    await seller.say('/finditem hideshop', HIDDEN); await sleep(300);
    await seller.say('/finditem revealshop', SHOWN);
  });
  await test('hideshop: not a shop, someone else\'s shop (refused, unless finditem.admin)', async () => {
    await seller.faceChest(BUYERS); await seller.say('/finditem hideshop', HIDDEN); await sleep(300); await seller.say('/finditem revealshop', SHOWN);
    await buyer.close(); await buyer.faceChest(CHEAP); await buyer.say('/finditem hideshop', NOT_YOURS); await buyer.say('/finditem revealshop', NOT_YOURS);
    await buyer.tp(at(-40, -40)); await buyer.aim(at(-40, -39, Y - 1).offset(0.5, 1, 0.5));
    await buyer.say('/finditem hideshop', msg('find-item-command.invalid-shop-block-message'));
  });

  // ---------- permissions ----------
  await test('permissions: finditem.use, finditem.hideshop', async () => {
    await perm('finditem.use', false); await perm('finditem.hideshop', false);
    try {
      says(await buyer.search('/finditem TO_BUY diamond'), 'No permission!');
      await buyer.faceChest(BUYERS); await buyer.say('/finditem hideshop', 'No permission!'); await buyer.say('/finditem revealshop', 'No permission!');
    } finally { await perm('finditem.use', true); await perm('finditem.hideshop', true); }
    await buyer.say('/finditem hideshop', HIDDEN); await sleep(300); await buyer.say('/finditem revealshop', SHOWN);
  });
  await test('permissions: finditemadmin reload and debug-mode', async () => {
    await perm('finditem.reload', false); await perm('finditem.admin', false);
    for (const c of ['reload', 'debug-mode enable']) await buyer.say(`/finditemadmin ${c}`, /unknown/i);   // for them it doesn't exist
    await perm('finditem.reload', true); await buyer.say('/fiadmin reload', 'Config reloaded!');
    await buyer.say('/fiadmin debug-mode enable', /permission/i);
    await perm('finditem.admin', true); await buyer.say('/fiadmin debug-mode enable', 'enabled successfully');
    await buyer.say('/fiadmin debug-mode disable', 'disabled successfully');
    await perm('finditem.reload'); await perm('finditem.admin');
  });

  // ---------- direct teleport ----------
  await test('teleport: click goes to the shop, /back returns, visit is counted once per cooldown', async () => {
    await setConfig(server);
    const from = at(-40, -40);
    await clickFirst(seller, 'gold_ingot', from); await arrives(seller, THOUSANDS);
    await seller.say('/back'); await arrives(seller, from);
    await clickFirst(seller, 'gold_ingot'); await arrives(seller, THOUSANDS); await sleep(300);
    equal(field(opened(await seller.search('/finditem TO_BUY gold_ingot'))[0], 'SHOP_VISITS'), '1', 'visits within the cooldown');
    await setConfig(server, { 'shop-player-visit-cooldown-in-minutes': 0 });
    await clickFirst(seller, 'gold_ingot'); await arrives(seller, THOUSANDS); await sleep(300);
    equal(field(opened(await seller.search('/finditem TO_BUY gold_ingot'))[0], 'SHOP_VISITS'), '2', 'visits without cooldown');
  });
  await test('teleport: finditem.shoptp', async () => {
    await setConfig(server); await perm('finditem.shoptp', false);
    try {
      const [item] = opened(await buyer.search('/finditem TO_BUY diamond'));
      assert(!loreOf(item).includes(msg(`${DIRECT}.click-to-teleport-message`)), 'teleport hint shown without permission');
      const n = await clickFirst(buyer, 'diamond');
      await heard(buyer, n, msg(`${DIRECT}.shop-tp-no-permission-message`));
    } finally { await perm('finditem.shoptp', true); }
    await clickFirst(buyer, 'diamond'); await arrives(buyer, CHEAP);
  });
  await test('teleport: own shop without finditem.shoptp.own shows its own message', async () => {
    await perm('finditem.shoptp.own', false);
    try { const n = await clickFirst(buyer, 'apple'); await heard(buyer, n, msg(`${DIRECT}.tp-to-own-shop-no-permission-message`), 3000); } finally { await perm('finditem.shoptp.own', true); }
  });
  await test('teleport: own shop with finditem.shoptp.own', async () => { await clickFirst(buyer, 'apple'); await arrives(buyer, BUYERS); });
  await test('teleport: delay, and finditem.shoptp-delay.bypass', async () => {
    await setConfig(server, { [`${DIRECT}.tp-delay-in-seconds`]: 2 });
    const n = await clickFirst(buyer, 'diamond'), t0 = Date.now();
    await heard(buyer, n, msg(`${DIRECT}.tp-delay-message`).replace('{DELAY}', '2'));
    await arrives(buyer, CHEAP);
    assert(Date.now() - t0 > 1500, `teleported after ${Date.now() - t0}ms`);
    await perm('finditem.shoptp-delay.bypass', true);
    const t1 = Date.now(); await clickFirst(buyer, 'diamond'); await arrives(buyer, CHEAP);
    await perm('finditem.shoptp-delay.bypass');
    assert(Date.now() - t1 < 1900, `bypass still waited ${Date.now() - t1}ms`);
  });
  await test('teleport: unsafe landing spot, and finditem.shoptp.bypass-safetycheck', async () => {
    await setConfig(server); await perm('finditem.shoptp.bypass-safetycheck', false);
    const n = await clickFirst(buyer, 'coal');
    await heard(buyer, n, msg(`${DIRECT}.unsafe-shop-area-message`));
    await perm('finditem.shoptp.bypass-safetycheck', true);
    await clickFirst(buyer, 'coal'); await arrives(buyer, UNSAFE);
    await perm('finditem.shoptp.bypass-safetycheck');
  });
  await test('teleport: shop whose sign is gone', async () => {
    await rcon(`setblock ${NOSIGN.x} ${NOSIGN.y} ${NOSIGN.z - 1} air`);
    const n = await clickFirst(buyer, 'quartz');
    await heard(buyer, n, msg(`${DIRECT}.unsafe-shop-area-message`), 3000);
  });
  await test('custom commands run with every placeholder filled in', async () => {
    await setConfig(server, { [`${DIRECT}.tp-player-directly-to-shop`]: true, [`${CUSTOM}.run-custom-commands`]: true, [`${CUSTOM}.commands-list`]: ['minecraft:tell {PLAYER_NAME} visit {SHOP_WORLD} {SHOP_LOC_X} {SHOP_LOC_Y} {SHOP_LOC_Z}'] });
    const n = await clickFirst(buyer, 'diamond');
    await heard(buyer, n, `visit world ${CHEAP.x}.0 ${CHEAP.y}.0 ${CHEAP.z}.0`);
  });
  await test('no teleport mode enabled: a click only closes the GUI', async () => {
    await setConfig(server, { [`${DIRECT}.tp-player-directly-to-shop`]: false });
    await clickFirst(buyer, 'diamond'); await sleep(1000);
    assert(buyer.near(at(-40, -40)), `moved to ${buyer.at()}`);
    assert(!buyer.bot.currentWindow, 'GUI still open');
  });

  // ---------- nearest warp: 1 EssentialsX, 2 PlayerWarps, 3 WorldGuard, 4 Residence ----------
  await test('EssentialsX: nearest warp in lore, click warps there', async () => {
    await setConfig(server, warpTp(1), { reloads: 2 });
    equal(await warpLore(), 'nearwarp', 'warp');
    await clickFirst(buyer, 'diamond'); await arrives(buyer, WARP);
  });
  await test('EssentialsX: direct teleport wins when both modes are on', async () => {
    await setConfig(server, { [`${WARPTP}.tp-player-to-nearest-warp`]: true }, { reloads: 2 });
    await clickFirst(buyer, 'diamond'); await arrives(buyer, CHEAP);
  });
  await bentoTest('EssentialsX: a warp in another world is not "nearest"', async () => {
    await seller.close(); await seller.tp(at(FAR.x, FAR.z, 100), 0, ISLES);
    await seller.say('/setwarp isle', 'set'); await seller.tp(at(-40, -40));
    await setConfig(server, { 'nearest-warp-mode': 1, 'shop-search-max-distance': 0 }, { reloads: 2 });
    try { equal(field(opened(await seller.search('/finditem TO_BUY diamond')).at(-1), 'NEAREST_WARP'), 'nearwarp', 'warp'); } finally { await seller.close(); await seller.say('/delwarp isle', 'removed'); }
  });
  await test('EssentialsX: message when there are no warps', async () => {
    for (const w of ['nearwarp', 'farwarp']) await seller.say(`/delwarp ${w}`, 'removed');
    await setConfig(server, warpTp(1), { reloads: 2 });
    equal(await warpLore(), msg(`${WARPTP}.no-warp-near-shop-error-message`), 'lore');
  });
  await test('EssentialsX: clicking a shop that has no warp', async () => {
    const from = server.log.length;
    await clickFirst(buyer, 'diamond'); await sleep(1000);
    const reply = buyer.chat.at(-1);
    assert(!/warp/i.test(reply), `tried to warp: "${reply}" ${server.log.slice(from).match(/.*warp .*No warp.*/)?.[0] ?? ''}`);
  });
  await test('nearest-warp-mode 2 without PlayerWarps falls back to the "no warp" message', async () => {
    if (server.log.includes('Found PlayerWarps')) return;
    await setConfig(server, { 'nearest-warp-mode': 2 });
    equal(await warpLore(), msg(`${WARPTP}.no-warp-near-shop-error-message`), 'lore');
  });
  if (server.log.includes('Found PlayerWarps')) {
    await test('PlayerWarps: nearest warp in lore, click warps there', async () => {
      await buyer.close(); await buyer.tp(BUYERS.offset(3, 0, -3));
      await rcon('op Buyer'); await buyer.say('/pw set applewarp'); await sleep(2000); await rcon('deop Buyer');
      await setConfig(server, warpTp(2), { reloads: 2 });
      equal(await warpLore('apple'), 'applewarp', 'warp');
      await clickFirst(seller, 'apple'); await arrives(seller, BUYERS, 6);
    });
  } else skip('PlayerWarps: nearest warp in lore, click warps there', 'paid plugin (Olzie): put its jar in smoke-test/extra-plugins/ to run this');
  await test('WorldGuard: highest-priority region in lore, message outside regions', async () => {
    await setConfig(server, { 'nearest-warp-mode': 3 });
    equal(await warpLore('redstone'), 'market_high', 'region');
    equal(await warpLore(), msg(`${WARPTP}.no-wg-region-near-shop-error-message`), 'outside');
  });
  await test('Residence: name in lore (subzone off and on), message outside, click teleports', async () => {
    await setConfig(server, warpTp(4));
    equal(await warpLore('lapis_lazuli'), 'smokeres', 'residence');
    equal(await warpLore(), msg(`${WARPTP}.no-residence-near-shop-error-message`), 'outside');
    await clickFirst(seller, 'lapis_lazuli'); await arrives(seller, RESIDENCE, 12);
    await setConfig(server, { ...warpTp(4), [`${WARPTP}.use-residence-subzones`]: true });
    equal(await warpLore('lapis_lazuli'), 'smokeres.shopzone', 'subzone');
  });
  await test('warp mode: two shops with the same lore keep separate entries', async () => {
    await setConfig(server, { ...warpTp(3), 'shop-gui-item-lore': ['Shop'] });
    equal(opened(await seller.search('/finditem TO_BUY diamond')).length, 3, 'entries');
  });
  await test('one reload is enough after switching nearest-warp-mode', async () => {
    await setConfig(server, { 'nearest-warp-mode': 3 });
    await seller.close(); await seller.tp(WARP); await seller.say('/setwarp fresh', 'set');
    await setConfig(server, { 'nearest-warp-mode': 1 });
    equal(await warpLore(), 'fresh', 'warp');
  });

  // ---------- BentoBox ----------
  await bentoTest('BentoBox: shops on a locked island are hidden from visitors only, unless switched off', async () => {
    await setConfig(server);
    const listed = async p => Array.isArray(await p.search('/finditem TO_BUY melon_seeds'));
    assert(await listed(buyer), 'not listed on an unlocked island');
    assert((await rcon('bsbadmin settings Seller LOCK member')).includes('Success'), 'could not lock the island');
    assert(!await listed(buyer), 'visitor still sees the shop on a locked island');
    assert(await listed(seller), 'island owner no longer sees the shop');
    await setConfig(server, { 'bentobox.ignore-locked-island-shops': false });
    assert(await listed(buyer), 'filter is off but the shop is hidden');
  });

  // ---------- shops changing at runtime ----------
  await test('a removed shop drops out of the results', async () => {
    await setConfig(server); await seller.close(); await seller.faceChest(MILLIONS); await seller.say('/qs remove');
    await until('the shop to drop out', async () => !Array.isArray(await seller.search('/finditem TO_BUY netherite_ingot')));
  });

  // ---------- restart: persistence, migrations, options that are only read at startup ----------
  const data = path.join(server.pluginDir, 'QSFindItemAddOn'), shopsJson = path.join(data, 'shops.json');
  const entry = (shops, pos) => shops.find(s => s.x === pos.x && s.y === pos.y && s.z === pos.z);
  const uuid = seller.bot.player.uuid;
  let saved;
  await setup('hide two shops, stop, write an old config and hiddenShops.json, start', async () => {
    for (const s of [BUYS, SWORD]) { await seller.close(); await seller.faceChest(s); await seller.say('/finditem hideshop', HIDDEN); await sleep(300); }
    await Promise.all([seller.quit(), buyer.quit()]);
    await server.stop();
    saved = JSON.parse(fs.readFileSync(shopsJson, 'utf8'));
    // BUYS stays exactly as the plugin saved it. SWORD gets the owner as a name, which is what versions up to
    // 2.0.8.2 saved for newly created shops.
    const edited = structuredClone(saved);
    for (const s of edited) if (s.x === SWORD.x && s.y === SWORD.y && s.z === SWORD.z) s.shopOwnerUUID = 'Seller'; // one entry per create event
    fs.writeFileSync(shopsJson, JSON.stringify(edited));
    fs.writeFileSync(path.join(data, 'hiddenShops.json'), JSON.stringify([{ worldName: 'world', ...CHEAP, pitch: 0, yaw: 0, shopOwnerUUID: uuid }]));
    const old = YAML.parseDocument(configWith({ 'config-version': 15, 'find-item-command.to-buy-autocomplete': 'KAUFEN', 'find-item-command.command-alias': ['findshop'], 'find-item-command.remove-hideshop-revealshop-subcommands': true }));
    for (const k of ['bentobox', 'shop-search-max-distance', 'suppress-update-notifications']) old.delete(k);
    fs.writeFileSync(path.join(data, 'config.yml'), old.toString());
    await server.start();
    [seller, buyer] = await Promise.all([joinBot(server, 'Seller'), joinBot(server, 'Buyer')]);
  });
  await test('restart: shops.json holds hidden state and visits', () => {
    equal([BUYS, SWORD, DEAR].map(s => entry(saved, s)?.isHiddenFromSearch), [true, true, false], 'hidden');
    equal(entry(saved, THOUSANDS)?.playerVisitList.length, 2, 'visits');
    assert(!entry(saved, MILLIONS), 'removed shop is still in shops.json');
  });
  await test('restart: hidden state and visits are loaded, other shops still found', async () => {
    says(await seller.search('/finditem KAUFEN iron_sword'), NO_SHOPS);
    equal(field(opened(await seller.search('/finditem KAUFEN gold_ingot'))[0], 'SHOP_VISITS'), '2', 'visits');
  });
  await test('restart: a shop hidden in the same session it was created in stays hidden', async () => {
    assert(!Array.isArray(await seller.search('/finditem TO_SELL diamond')), 'shop is visible again');
  });
  await test('restart: hiddenShops.json from before 2.0 is migrated', async () =>
    equal(places(await seller.search('/finditem KAUFEN diamond')), [DEAR, FAR].map(loc), 'shops'));
  await test('restart: hiddenShops.json is deleted after the migration', () =>
    assert(!fs.existsSync(path.join(data, 'hiddenShops.json')), 'hiddenShops.json was not deleted'));
  await test('restart: old config gets the missing keys and keeps custom values', () => {
    const cfg = YAML.parse(fs.readFileSync(path.join(data, 'config.yml'), 'utf8'));
    for (const k of ['bentobox.ignore-locked-island-shops', 'shop-search-max-distance', 'suppress-update-notifications', 'config-version']) equal(get(cfg, k), get(defaults, k), k);
    equal(get(cfg, 'find-item-command.to-buy-autocomplete'), 'KAUFEN', 'custom value');
  });
  await test('restart: custom subcommand name and alias, hideshop/revealshop removed', async () => {
    equal(places(await seller.search('/findshop KAUFEN gold_ingot')).length, 1, 'alias');
    await seller.close(); await seller.faceChest(DEAR);
    const n = seller.chat.length;
    await seller.say('/finditem hideshop'); await sleep(1000);
    assert(!seller.chat.slice(n).some(m => m.includes(HIDDEN)), 'hideshop still works');
  });
  await Promise.all([seller.quit(), buyer.quit()]);
}
