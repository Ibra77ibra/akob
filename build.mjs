// يولّد sw.js ببصمات الملفات. شغّله بعد أي تعديل: node build.mjs
import { readFileSync, writeFileSync, readdirSync, statSync } from 'fs';
import { createHash } from 'crypto';
import { join, relative, dirname } from 'path';
import { fileURLToPath } from 'url';
const root = dirname(fileURLToPath(import.meta.url)), app = join(root, 'app');
const log = JSON.parse(readFileSync(join(app, 'changelog.json'), 'utf8'));
const version = log[0].version;
const schema = Number(readFileSync(join(app, 'js/db.js'), 'utf8').match(/DB_SCHEMA = (\d+)/)[1]);
const walk = d => readdirSync(d).flatMap(n => statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]);
const files = walk(app).map(f => relative(app, f)).filter(f => f !== 'sw.js' && !f.startsWith('.') && !f.endsWith('.txt')).sort()
  .map(f => ['./' + f, createHash('sha256').update(readFileSync(join(app, f))).digest('hex')]);
writeFileSync(join(app, 'sw.js'), readFileSync(join(root, 'sw.template.js'), 'utf8').replace('__VERSION__', version).replace('__SCHEMA__', schema).replace('__FILES__', JSON.stringify(files, null, 1)));
console.log('built', version, 'files', files.length, 'bytes', files.reduce((s, [f]) => s + statSync(join(app, f)).size, 0));
