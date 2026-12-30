// Works out what to release, so nobody has to type a version number twice.
// The one place that has it is the top heading of CHANGELOG.md: "## Release 2.1.0.0".
//
//   node .github/version.mjs pick <beta|release|sunday>   used by release.yml: what goes out now, if anything?
//   node .github/version.mjs check <branch>               used by version.yml: may this pull request go into that branch?
//
// Both read git only, with all branches and tags fetched. Tests: node --test .github/version.test.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';

const higher = (a, b) => {
  const [x, y] = [a, b].map(v => v.split('.').map(Number));
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
};

/** Tags come in all shapes: 2.0.10.0-release, 2.0.8.3-RELEASE, 2.0.8.0, v2.0.6.4-release. Betas end in -snapshot-<number>. */
const parse = tag => {
  const [, number, kind = 'release', beta] = tag.match(/^v?(\d+(?:\.\d+)+)(?:-(release|snapshot)(?:-(\d+))?)?$/i) ?? [];
  return number && { tag, number, beta: kind.toLowerCase() === 'snapshot' ? Number(beta ?? 0) : undefined };
};
const parseAll = tags => tags.map(parse).filter(Boolean);
const releases = tags => parseAll(tags).filter(t => t.beta === undefined);
const lastRelease = tags => releases(tags).reduce((a, b) => higher(b.number, a.number) ? b : a);

const topSection = changelog => changelog.replaceAll('\r\n', '\n').split(/^(?=## )/m).find(s => s.startsWith('## ')) ?? '';
function topVersion(changelog) {
  const heading = topSection(changelog).split('\n')[0];
  const version = heading.match(/^## Release (\d+(?:\.\d+){3})\s*$/)?.[1];
  if (!version) throw new Error(`The top heading of CHANGELOG.md has to look like "## Release 2.1.0.0", but it is "${heading}".`);
  return version;
}

/** The release notes: the top section without its heading. */
export function changes(changelog) {
  const text = topSection(changelog).replace(/^.*\n?/, '').trim();
  if (!text) throw new Error('The top section of CHANGELOG.md is empty.');
  return text;
}

/**
 * What goes out now: { version, branch, reason }, or only a reason if it is nothing.
 * @param master, snapshot  CHANGELOG.md of those branches
 * @param snapshotTags      the tags on the newest commit of snapshot/v2
 * @param snapshotMerged    whether master already has everything from snapshot/v2
 * @param releasedToday     whether a full release went out today
 */
export function pick({ what, master, snapshot, tags, snapshotTags, snapshotMerged, releasedToday }) {
  if (!['beta', 'release', 'sunday'].includes(what)) throw new Error(`"${what}" is not beta, release or sunday.`);
  const isOut = version => releases(tags).some(t => t.number === version);

  if (what !== 'beta') {
    const version = topVersion(master);
    if (!isOut(version)) return { version: `${version}-release`, branch: 'master', reason: `${version} on master isn't out yet.` };
    if (what === 'release') return { reason: `${version} on master is already out.` };
    if (releasedToday) return { reason: 'A full release went out today, so the beta can wait until Thursday.' };
  }

  const version = topVersion(snapshot);
  if (isOut(version)) return { reason: `${version} on snapshot/v2 is already out as a full release.` };
  if (snapshotMerged) return { reason: `${version} is merged into master and goes out as a full release on Sunday.` };
  const same = parseAll(snapshotTags).find(t => t.number === version && t.beta !== undefined);
  if (same) return { reason: `Nothing new on snapshot/v2 since ${same.tag}.` };
  // Every version starts at 1. Counted from the tags and not from the workflow's runs: a run that stopped halfway gets the same number again
  const beta = Math.max(0, ...parseAll(tags).filter(t => t.number === version).map(t => t.beta ?? 0)) + 1;
  return { version: `${version}-snapshot-${beta}`, branch: 'snapshot/v2', reason: `snapshot/v2 has something new for ${version}.` };
}

/**
 * What is wrong with a pull request, in words that say what to do. Empty if it is fine.
 * @param base          the branch it goes into, and baseChangelog the CHANGELOG.md there
 * @param pluginChanged whether src/main or pom.xml differ from the last release
 */
export function check({ base, baseChangelog, changelog, pom, tags, pluginChanged }) {
  const problems = [];
  if (!pom.includes('<version>${revision}</version>') || !pom.includes('<revision>dev-snapshot</revision>')) {
    problems.push('pom.xml holds no version number: keep <version>${revision}</version> and <revision>dev-snapshot</revision>. The version belongs in the top heading of CHANGELOG.md.');
  }
  const version = topVersion(changelog), last = lastRelease(tags).number;
  if (pluginChanged && releases(tags).some(t => t.number === version)) {
    problems.push(`${version} is already released. Add a new \`## Release\` section on top of CHANGELOG.md.`);
  } else if (pluginChanged && higher(last, version)) {
    problems.push(`${version} is lower than ${last}, which is already released. Use a higher number in the top heading of CHANGELOG.md.`);
  }
  const waiting = topVersion(baseChangelog);
  if (base === 'master' && waiting !== version && !releases(tags).some(t => t.number === waiting)) {
    problems.push(`${waiting} is on master and still waiting for Sunday. Merge this once it is out, or it would never be released.`);
  }
  return problems;
}

// ---------- command line ----------
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const lines = text => text.split('\n').filter(Boolean);
/** For git commands that answer with their exit code: 0 is yes, 1 is no. */
const yes = (...args) => {
  const { status, stderr } = spawnSync('git', args, { encoding: 'utf8' });
  if (status !== 0 && status !== 1) throw new Error(stderr);
  return status === 0;
};
const differ = (a, b, ...paths) => !yes('diff', '--quiet', a, b, '--', ...paths);

function runPick(what) {
  const result = pick({
    what,
    master: git('show', 'origin/master:CHANGELOG.md'),
    snapshot: git('show', 'origin/snapshot/v2:CHANGELOG.md'),
    tags: lines(git('tag')),
    snapshotTags: lines(git('tag', '--points-at', 'origin/snapshot/v2')),
    snapshotMerged: yes('merge-base', '--is-ancestor', 'origin/snapshot/v2', 'origin/master'),
    releasedToday: process.env.LAST_RELEASE_AT?.slice(0, 10) === new Date().toISOString().slice(0, 10),
  });
  const output = { version: result.version ?? '' };
  let summary = `Nothing goes out. ${result.reason}`;
  if (result.version) {
    const branch = `origin/${result.branch}`;
    // GitHub would refuse the tag, but only at the very end, with the beta already on Modrinth
    if (differ('origin/master', branch, '.github/workflows')) throw new Error(`The workflow files on ${result.branch} differ from master's, so GitHub won't let this workflow tag ${result.version}. Bring both branches in line first.`);
    output.sha = git('rev-parse', branch);
    output.type = result.branch === 'master' ? 'release' : 'beta';
    output.changelog = changes(git('show', `${branch}:CHANGELOG.md`));
    output.game_versions = git('show', `${branch}:.github/minecraft-versions.txt`);
    summary = `## ${result.version}\n\n${result.reason}\n\nMinecraft versions: ${lines(output.game_versions).join(', ')}\n\n${output.changelog}`;
  }
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
  if (process.env.GITHUB_OUTPUT) {
    const end = `EOF_${crypto.randomUUID()}`;
    for (const [name, value] of Object.entries(output)) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${name}<<${end}\n${value}\n${end}\n`);
  }
}

function runCheck(base) {
  const tags = lines(git('tag'));
  const problems = check({
    base,
    baseChangelog: git('show', `origin/${base}:CHANGELOG.md`),
    changelog: git('show', 'HEAD:CHANGELOG.md'),
    pom: git('show', 'HEAD:pom.xml'),
    tags,
    pluginChanged: differ(lastRelease(tags).tag, 'HEAD', 'src/main', 'pom.xml'),
  });
  for (const problem of problems) console.log(`::error::${problem}`);
  if (problems.length) process.exitCode = 1;
  else console.log('The version is fine.');
}

if (process.argv[1] === import.meta.filename) {
  try {
    const [command, argument] = process.argv.slice(2);
    if (command === 'pick') runPick(argument);
    else if (command === 'check') runCheck(argument);
    else throw new Error('Usage: node .github/version.mjs pick <beta|release|sunday>, or check <branch>');
  } catch (e) {
    console.log(`::error::${e.message}`);
    process.exitCode = 1;
  }
}
