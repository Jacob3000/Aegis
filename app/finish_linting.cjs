const fs = require('fs');

let code = fs.readFileSync('src/App.tsx', 'utf8');
code = code.replace(
  "if (view !== 'centre' && view !== 'decisions' && view !== 'epistemic' && view !== 'reasoning' && view !== 'learning') {",
  "if (view !== 'centre' && view !== 'decisions' && (view as string) !== 'epistemic' && (view as string) !== 'reasoning' && (view as string) !== 'learning') {"
);
fs.writeFileSync('src/App.tsx', code);
