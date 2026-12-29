// Copies shared code to public/pattern-tools/lib, so the pattern checker and
// the inventory value page run in the browser the same code as the site and the API. The copy
// is not committed; it is made before `npm start` and `npm run build`.
const fs = require('fs');
const path = require('path');

const FROM = path.join(__dirname, '..', 'src', 'shared');
const TO = path.join(__dirname, '..', 'public', 'pattern-tools', 'lib');
const FILES = ['inspectLink.js', 'patternPercent.js', 'blueTable.js', 'dopplerPhase.js', 'skinFacts.js', 'inventoryValue.js', 'PATTERN-LICENSE.txt'];

fs.mkdirSync(TO, { recursive: true });
for (const file of FILES) fs.copyFileSync(path.join(FROM, file), path.join(TO, file));
fs.copyFileSync(path.join(__dirname, '..', 'api', '_lib', 'doppler-icons.js'), path.join(TO, 'doppler-icons.js'));
