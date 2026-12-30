// Presses "Run workflow" on Release, like you would by hand. The setup is explained in wrangler.toml.
const RUN_WORKFLOW = 'https://api.github.com/repos/myzticbean/QSFindItemAddOn/actions/workflows/release.yml/dispatches';

// The same lines as in wrangler.toml, letter by letter: that is how Cloudflare says which one went off
const WHAT = {
  '7 15 * * THU': 'beta',
  '7 15 * * SUN': 'sunday',
};

export default {
  async scheduled(controller, env) {
    const what = WHAT[controller.cron];
    // Better nothing than a full release on a Thursday
    if (!what) throw new Error(`Nothing to start for "${controller.cron}": it is in wrangler.toml, but not in worker.js`);
    // A second start does no harm: it waits for the first one and then finds nothing left to publish
    for (let tries = 1; ; tries++) {
      const problem = await start(what, env.GITHUB_TOKEN);
      if (!problem) return console.log(`Release started (${what})`);
      console.error(`Try ${tries}: ${problem}`);
      // Throwing marks the run as failed on Cloudflare. A quiet failure is what GitHub's timer was for
      if (tries === 3) throw new Error(problem);
      await new Promise(resolve => setTimeout(resolve, 60_000));
    }
  },
};

/** Returns what went wrong, or nothing if GitHub took the order. */
async function start(what, token) {
  try {
    const response = await fetch(RUN_WORKFLOW, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'release-timer', // GitHub turns away anyone who doesn't introduce themselves
      },
      body: JSON.stringify({ ref: 'master', inputs: { what } }),
    });
    if (!response.ok) return `GitHub said ${response.status}: ${await response.text()}`;
  } catch (e) {
    return `GitHub didn't answer: ${e.message}`;
  }
}
