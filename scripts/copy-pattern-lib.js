// Copies shared code to public/pattern-tools/lib, so the pattern checker and
// the trade up calculator run in the browser the same code as the API. The copy
// is not committed; it is made before `npm start` and `npm run build`.
const fs = require('fs');
const path = require('path');

const FROM = path.join(__dirname, '..', 'src', 'shared');
const TO = path.join(__dirname, '..', 'public', 'pattern-tools', 'lib');
const FILES = ['inspectLink.js', 'patternPercent.js', 'blueTable.js', 'dopplerPhase.js', 'skinFacts.js', 'tradeUp.js', 'PATTERN-LICENSE.txt'];

fs.mkdirSync(TO, { recursive: true });
for (const file of FILES) fs.copyFileSync(path.join(FROM, file), path.join(TO, file));
