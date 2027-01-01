// Presses "Run workflow" on Modrinth Release, like you would by hand. The setup is explained in wrangler.toml.
const RUN_WORKFLOW = 'https://api.github.com/repos/myzticbean/QSFindItemAddOn/actions/workflows/modrinth-release.yml/dispatches';

export default {
  async scheduled(controller, env) {
    // A second start does no harm: it waits for the first one and then finds nothing left to publish
    for (let tries = 1; ; tries++) {
      const problem = await start(env.GITHUB_TOKEN);
      if (!problem) return console.log('Modrinth Release started');
      console.error(`Try ${tries}: ${problem}`);
      // Throwing marks the run as failed on Cloudflare. A quiet failure is what GitHub's timer was for
      if (tries === 3) throw new Error(problem);
      await new Promise(resolve => setTimeout(resolve, 60_000));
    }
  },
};

/** Returns what went wrong, or nothing if GitHub took the order. */
async function start(token) {
  try {
    const response = await fetch(RUN_WORKFLOW, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'release-timer', // GitHub turns away anyone who doesn't introduce themselves
      },
      body: JSON.stringify({ ref: 'master' }),
    });
    if (!response.ok) return `GitHub said ${response.status}: ${await response.text()}`;
  } catch (e) {
    return `GitHub didn't answer: ${e.message}`;
  }
}
