// `npm run build`: react-scripts build, with the webpack runtime as its own
// file instead of an inline <script> in index.html, so the Content Security
// Policy in vercel.json can allow scripts from 'self' only (no inline code).
process.env.INLINE_RUNTIME_CHUNK = 'false';
require('./copy-pattern-lib');
require('react-scripts/scripts/build');
