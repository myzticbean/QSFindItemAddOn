// Smoke profile: the release-checklist basics on a server without the optional integrations.
import { Vec3 } from 'vec3';
import { PAGE, SLOT, Y, assert, equal, field, get, defaults, joinBot, msg, strip, until } from './harness.mjs';

const FILLERS = 48;                                   // + 1 diamond seller = 49 -> pages of 45 and 4
const grid = i => new Vec3((i % 10) * 2, Y, Math.floor(i / 10) * 4);
const SELLER = grid(0), BUYER = grid(1), AWAY = new Vec3(-10, Y, -10);
const prices = items => (assert(Array.isArray(items), `no GUI opened: ${items}`), items.map(i => `${i.name} ${field(i, 'ITEM_PRICE')}`));

export async function smoke({ server, test, setup }) {
  let p;
  await setup('bot joins, gets OP and money', async () => {
    p = await joinBot(server, 'SmokeBot');
    await p.rcon('op SmokeBot');
    await p.rcon('eco give SmokeBot 1000000');
  });
  await setup('create a diamond SELLING shop via punch + chat price', () => p.createShop(SELLER, 'diamond', 12.5));
  await setup('create a diamond BUYING shop (/qs buy)', () => p.createShop(BUYER, 'diamond', 8, { buying: true }));
  await setup(`create ${FILLERS} more shops`, async () => { for (let i = 0; i < FILLERS; i++) await p.createShop(grid(i + 2), 'stone', 1); });
  await p.tp(AWAY);

  for (const [cmd, price] of [['TO_BUY', '12.50'], ['TO_SELL', '8.00']]) {
    await test(`/finditem ${cmd} diamond: title, price, owner`, async () => {
      const items = await p.search(`/finditem ${cmd} diamond`);
      equal(prices(items), [`diamond ${price}`], 'results');
      equal(p.title(), strip(get(defaults, 'shop-search-gui-title')).trim(), 'title');
      equal(field(items[0], 'SHOP_OWNER'), 'SmokeBot', 'owner');
    });
  }
  await test('/finditem TO_BUY *: next/back work, last page is not empty', async () => {
    equal((await p.search('/finditem TO_BUY *')).length, PAGE, 'page 1');
    equal((await p.clickToPage(SLOT.next)).length, FILLERS + 1 - PAGE, 'page 2');
    const from = p.chat.length;
    await p.click(SLOT.next);
    await until('last-page alert', () => p.chat.slice(from).some(m => m.includes(msg('shop-gui.shop-navigation.last-page-alert-message'))));
    equal((await p.clickToPage(SLOT.back)).length, PAGE, 'page 1 again');
  });
  await test('clicking a result teleports to the shop', async () => {
    await p.tp(new Vec3(60, Y, 60));
    prices(await p.search('/finditem TO_BUY diamond'));
    await p.click(0);
    await until('teleport', () => p.near(SELLER));
  });
  await test('hideshop / revealshop', async () => {
    await p.faceChest(SELLER);
    await p.say('/finditem hideshop', msg('find-item-command.shop-hide-success-message'));
    await until('shop to be hidden', async () => String(await p.search('/finditem TO_BUY diamond')).includes(msg('find-item-command.no-shop-found-message')));
    await p.say('/finditem revealshop', msg('find-item-command.shop-reveal-success-message'));
    await until('shop to be listed', async () => Array.isArray(await p.search('/finditem TO_BUY diamond')));
  });
  await test('/qs finditem and every command alias', async () => {
    for (const c of ['qs finditem', ...get(defaults, 'find-item-command.command-alias')]) equal(prices(await p.search(`/${c} TO_BUY diamond`)), ['diamond 12.50'], c);
  });
  await test('/fiadmin reload', async () => {
    const from = p.chat.length;
    await p.say('/fiadmin reload', 'Config reloaded!');
    await until('shop count', () => p.chat.slice(from).some(m => m.includes(`Found ${FILLERS + 2} shops`)));
  });
  await test('shop created / removed at runtime shows up / drops out', async () => {
    const pos = grid(FILLERS + 5);
    await p.createShop(pos, 'diamond', 20);
    equal(prices(await p.search('/finditem TO_BUY diamond')), ['diamond 12.50', 'diamond 20.00'], 'after create');
    await p.close();
    await p.faceChest(pos);
    await p.say('/qs remove');
    await until('removed shop to drop out', async () => {
      const r = await p.search('/finditem TO_BUY diamond');
      return Array.isArray(r) && prices(r).join() === 'diamond 12.50';
    });
  });
  await p.quit();
}
