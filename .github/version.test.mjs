// node --test .github/version.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changes, check, pick } from './version.mjs';

const changelog = (...versions) => versions.map(v => `## Release ${v}\n\nWhat's new in ${v}\n`).join('\n');
const POM = '<project><version>${revision}</version><properties><revision>dev-snapshot</revision></properties></project>';
const OLD_TAGS = ['2.0.8.3-SNAPSHOT-37', '2.0.8.3-RELEASE', '2.0.8.0', 'v2.0.6.4-release', 'v2.0-release', 'something-else'];
const OUT = [...OLD_TAGS, '2.0.9.0-release', '2.0.10.0-release'];

// ---------- what goes out ----------
const now = state => {
  const { version, branch, reason } = pick({ snapshotTags: [], snapshotMerged: false, releasedToday: false, tags: OUT, ...state });
  assert.ok(reason, 'every outcome says why');
  return version ? `${version} from ${branch}` : 'nothing';
};
const SMALL = changelog('2.0.10.0', '2.0.9.0'), NEXT = changelog('2.0.11.0', '2.0.10.0'), BIG = changelog('2.1.0.0', '2.0.10.0');

test('Sunday with a waiting release: it goes out, the beta stays home', () => {
  assert.equal(now({ what: 'sunday', master: NEXT, snapshot: BIG }), '2.0.11.0-release from master');
});
test('Sunday without a waiting release: the beta goes out instead', () => {
  assert.equal(now({ what: 'sunday', master: SMALL, snapshot: BIG }), '2.1.0.0-snapshot-1 from snapshot/v2');
});
test('Sunday started twice: no second release, and no beta on top of it', () => {
  assert.equal(now({ what: 'sunday', master: NEXT, snapshot: BIG, tags: [...OUT, '2.0.11.0-release'], releasedToday: true }), 'nothing');
});
test('Sunday started twice with a beta: one beta is enough', () => {
  assert.equal(now({ what: 'sunday', master: SMALL, snapshot: BIG, tags: [...OUT, '2.1.0.0-snapshot-1'], snapshotTags: ['2.1.0.0-snapshot-1'] }), 'nothing');
});
test('Thursday: a beta of every version, big or small, never the release that waits for Sunday', () => {
  assert.equal(now({ what: 'beta', master: NEXT, snapshot: BIG }), '2.1.0.0-snapshot-1 from snapshot/v2');
  assert.equal(now({ what: 'beta', master: SMALL, snapshot: NEXT }), '2.0.11.0-snapshot-1 from snapshot/v2');
});
test('merged into master: no more betas, the full release is next', () => {
  assert.equal(now({ what: 'beta', master: NEXT, snapshot: NEXT, snapshotMerged: true }), 'nothing');
  assert.equal(now({ what: 'sunday', master: NEXT, snapshot: NEXT, snapshotMerged: true }), '2.0.11.0-release from master');
});
test('a fix on snapshot/v2 after the merge gets a beta until it is merged too', () => {
  const tags = [...OUT, '2.0.11.0-snapshot-1'];
  assert.equal(now({ what: 'beta', master: NEXT, snapshot: NEXT, tags }), '2.0.11.0-snapshot-2 from snapshot/v2');
});
test('beta 2 after new commits, with the next number', () => {
  const tags = [...OUT, '2.1.0.0-snapshot-1'];
  assert.equal(now({ what: 'beta', master: SMALL, snapshot: BIG, tags }), '2.1.0.0-snapshot-2 from snapshot/v2');
  assert.equal(now({ what: 'beta', master: SMALL, snapshot: BIG, tags, snapshotTags: ['2.1.0.0-snapshot-1'] }), 'nothing');
});
test('every version starts at beta 1, the betas of others don\'t count', () => {
  const tags = [...OUT, '2.1.0.0-snapshot-1', '2.1.0.0-SNAPSHOT-9', '2.1.0.0-snapshot-10'];
  assert.equal(now({ what: 'beta', master: SMALL, snapshot: BIG, tags }), '2.1.0.0-snapshot-11 from snapshot/v2');
  assert.equal(now({ what: 'beta', master: SMALL, snapshot: changelog('2.2.0.0', '2.1.0.0'), tags }), '2.2.0.0-snapshot-1 from snapshot/v2');
});
test('no beta of a version that is already out', () => {
  assert.equal(now({ what: 'beta', master: BIG, snapshot: BIG, tags: [...OUT, '2.1.0.0-release'] }), 'nothing');
});
test('a full release by hand, on any day', () => {
  assert.equal(now({ what: 'release', master: NEXT, snapshot: BIG, releasedToday: true }), '2.0.11.0-release from master');
  assert.equal(now({ what: 'release', master: SMALL, snapshot: BIG }), 'nothing');
});
test('already released, however the tag is written', () => {
  for (const tag of ['2.0.11.0', '2.0.11.0-RELEASE', '2.0.11.0-release', 'v2.0.11.0-release']) {
    assert.equal(now({ what: 'release', master: NEXT, snapshot: BIG, tags: [...OUT, tag] }), 'nothing', tag);
  }
  assert.equal(now({ what: 'release', master: NEXT, snapshot: BIG, tags: [...OUT, '2.0.11.0-snapshot-40'] }), '2.0.11.0-release from master');
});
test('a heading nobody can read stops everything', () => {
  for (const heading of ['', '## 2.0.11.0', '## Release 2.0.11', '## Release soon', '## Release 2.0.11.0-release']) {
    assert.throws(() => now({ what: 'release', master: heading, snapshot: BIG }), /has to look like "## Release/, heading);
  }
  assert.throws(() => now({ what: 'tuesday', master: NEXT, snapshot: BIG }), /tuesday/);
});

// ---------- the check on a pull request ----------
const problems = state => check({ base: 'snapshot/v2', baseChangelog: SMALL, changelog: NEXT, pom: POM, tags: OUT, pluginChanged: true, ...state }).join('\n');

test('a new version passes', () => {
  assert.equal(problems({}), '');
  assert.equal(problems({ base: 'master' }), '');
  assert.equal(problems({ changelog: SMALL, tags: [...OLD_TAGS, '2.0.9.0-release'] }), '', '2.0.10.0 comes after 2.0.9.0');
});
test('plugin changed without a new heading', () => {
  assert.equal(problems({ changelog: SMALL }), '2.0.10.0 is already released. Add a new `## Release` section on top of CHANGELOG.md.');
});
test('only docs changed: no new heading needed', () => {
  assert.equal(problems({ changelog: SMALL, pluginChanged: false }), '');
});
test('a heading lower than the last release', () => {
  assert.match(problems({ changelog: changelog('2.0.9.1', '2.0.10.0') }), /2\.0\.9\.1 is lower than 2\.0\.10\.0/);
});
test('a number written into pom.xml', () => {
  for (const pom of [POM.replace('${revision}', '2.0.11.0'), POM.replace('dev-snapshot', '2.0.11.0-release')]) {
    assert.match(problems({ pom, pluginChanged: false }), /pom\.xml/);
  }
});
test('master is still waiting for Sunday', () => {
  assert.match(problems({ base: 'master', baseChangelog: NEXT, changelog: BIG }), /2\.0\.11\.0 .*waiting/);
  assert.equal(problems({ base: 'master', baseChangelog: NEXT, changelog: NEXT }), '', 'a last fix for the waiting version');
  assert.equal(problems({ base: 'snapshot/v2', baseChangelog: NEXT, changelog: BIG }), '', 'snapshot/v2 is free');
});

// ---------- release notes ----------
test('release notes are the top section, without its heading', () => {
  assert.equal(changes('# Changelog\r\n\r\n## Release 2.0.11.0\r\n\r\n### New\r\n- A\r\n\r\n## Release 2.0.10.0\r\n- B\r\n'), '### New\n- A');
  assert.throws(() => changes(changelog('2.0.11.0').split('\n')[0] + '\n\n## Release 2.0.10.0\n- B'), /empty/);
});
