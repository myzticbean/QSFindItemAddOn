// Puts the whole wiki together: node docs/wiki/build.mjs <output folder>
// The pages here are copied as they are. The sample config and the changelog pages come from the files they describe,
// so they can't fall behind. modrinth-release.yml runs this after every full release and pushes the result, which means
// that edits made on the GitHub wiki itself are overwritten. Change the pages here instead.
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

const HERE = import.meta.dirname, REPO = path.join(HERE, '../..');
const OUT = process.argv[2];
assert(OUT, 'usage: node docs/wiki/build.mjs <output folder>');
const read = file => fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const headings = text => text.match(/^## .*/gm);

// One page per big version: 2.0.9.0 belongs to 2.0, 2.1.3.0 to 2.1. The order stays as in the file, newest first.
const changelog = read(path.join(REPO, 'CHANGELOG.md'));
const pages = new Map();
for (const section of changelog.split(/^(?=## )/m).filter(s => s.startsWith('## '))) {
  const version = section.match(/^## \D*(\d+\.\d+)/)?.[1];
  assert(version, `no version number in this CHANGELOG.md heading: ${section.split('\n')[0]}`);
  pages.set(version, (pages.get(version) ?? '') + section.trimEnd() + '\n\n');
}
assert.deepEqual([...pages.values()].flatMap(headings).sort(), headings(changelog).sort(), 'every release belongs on exactly one page');

fs.cpSync(HERE, OUT, { recursive: true, filter: f => !f.endsWith('build.mjs') });
for (const [version, text] of pages) fs.writeFileSync(path.join(OUT, `Changelog-${version}.md`), text);
const fill = (page, name, text) => {
  const file = path.join(OUT, page), before = read(file);
  assert(before.includes(name), `${page} has no ${name}`);
  fs.writeFileSync(file, before.replace(name, () => text.trimEnd()));
};
fill('Sample-config.yml.md', '{{sample-config.yml}}', read(path.join(REPO, 'src/main/resources/sample-config.yml')));
fill('_Sidebar.md', '{{changelogs}}', [...pages.keys()].map(v => `- [Changelog ${v}](Changelog-${v})`).join('\n'));
console.log([...pages].map(([v, text]) => `Changelog ${v}: ${headings(text).length} releases`).join('\n'));
