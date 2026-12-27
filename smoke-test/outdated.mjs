// Outdated profile: a server with a QuickShop-Hikari below the minimum. The plugin has to say so in one clear
// line and switch itself off, instead of falling over later with an error nobody understands (issue #112).
import { assert, sleep } from './harness.mjs';
import { OUTDATED_QS } from './server.mjs';

export const EXPECTED = `QuickShop-Hikari ${OUTDATED_QS} is too old: this version needs QuickShop-Hikari 6.3.0.0 or newer. Get it at https://modrinth.com/plugin/quickshop-hikari`;

export async function outdated({ server, test }) {
  await sleep(3000);                                  // the plugin's startup continues on the first ticks after "Done"
  await test('one clear line says QuickShop is too old', () =>
    assert(server.log.split(EXPECTED).length === 2, `want this line exactly once: ${EXPECTED}`));
  await test('the plugin does not start', () => assert(!server.log.includes('Registering tasks'), '"Registering tasks" is in the server log'));
  await test('the plugin is switched off', async () => {
    const reply = await server.rcon('finditemadmin reload');
    assert(!server.log.includes('Registered /finditem'), `commands were registered; /finditemadmin says "${reply.trim()}"`);
  });
}
