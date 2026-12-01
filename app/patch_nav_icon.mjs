import fs from 'fs';
let code = fs.readFileSync('src/components/GlobalNav.tsx', 'utf8');

if (!code.includes("BarChart3")) {
  code = code.replace(
    "import { FlaskConical,",
    "import { BarChart3, FlaskConical,"
  );
  fs.writeFileSync('src/components/GlobalNav.tsx', code);
}
