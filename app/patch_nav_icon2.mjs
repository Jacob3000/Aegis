import fs from 'fs';
let code = fs.readFileSync('src/components/GlobalNav.tsx', 'utf8');

code = code.replace(
  "import { FlaskConical, Beaker,",
  "import { BarChart3, FlaskConical, Beaker,"
);
fs.writeFileSync('src/components/GlobalNav.tsx', code);
