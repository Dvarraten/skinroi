// Writes src/shared/blueTable.js: how blue every Case Hardened / Heat Treated
// pattern is, from the csgo-blue-gem-calculator package (MIT, by chescos; it
// counts blue pixels per pattern, the numbers csgoskins.gg and Skinport show).
// Only needed when Valve adds a weapon with one of these finishes:
//
//   npm install --no-save csgo-blue-gem-calculator && npm run patterns:update
//
// The package holds 1 MB of blue, purple, gold and other; only blue is kept,
// as two base-36 characters per seed (tenths of a percent), about 90 KB.
const fs = require('fs');
const path = require('path');
const pkg = require('csgo-blue-gem-calculator');

const OUT = path.join(__dirname, '..', 'src', 'shared', 'blueTable.js');
const Calculator = pkg.default || pkg;
const calc = new Calculator();

const lines = [];
for (const finish of ['Case Hardened', 'Heat Treated']) {
  lines.push(`  '${finish}': {`);
  for (const weapon of calc.getSupportedItems(finish)) {
    const { percentages } = calc.getAllPercentages(finish, weapon);
    if (percentages.length !== 1001) throw new Error(`${weapon}: ${percentages.length} seeds`);
    // The side people price by comes first.
    const sides = Object.keys(percentages[0]).filter((k) => k !== 'seed');
    lines.push(`    '${weapon}': {`);
    for (const side of sides) {
      const row = percentages.map((p) => Math.round(p[side].blue * 10).toString(36).padStart(2, '0')).join('');
      lines.push(`      ${side}: '${row}',`);
    }
    lines.push('    },');
  }
  lines.push('  },');
}

fs.writeFileSync(OUT, `// Blue % per paint seed (0-1000), read by patternPercent.js. Written by
// scripts/build-blue-table.js, don't edit by hand.
// Data: csgo-blue-gem-calculator, MIT License, Copyright (c) chescos.
export const BLUE_TABLE = {
${lines.join('\n')}
};
`);
console.log(`Wrote ${OUT} (${Math.round(fs.statSync(OUT).size / 1024)} KB)`);
