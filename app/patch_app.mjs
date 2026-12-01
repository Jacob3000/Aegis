import fs from 'fs';
let code = fs.readFileSync('src/App.tsx', 'utf8');

if (!code.includes('ExperimentScreen')) {
  code = code.replace(
    "import { SandboxScreen } from './components/sandbox/SandboxScreen';",
    "import { SandboxScreen } from './components/sandbox/SandboxScreen';\nimport { ExperimentScreen } from './components/experiment/ExperimentScreen';"
  );
}

if (!code.includes("currentView === 'experiments'")) {
  code = code.replace(
    "      ) : currentView === 'sandbox' ? (",
    "      ) : currentView === 'experiments' ? (\n        <ExperimentScreen />\n      ) : currentView === 'sandbox' ? ("
  );
}

code = code.replace(
  "const handleNavChange = (view: 'centre' | 'mission' | 'decisions' | 'assets' | 'sandbox') => {",
  "const handleNavChange = (view: 'centre' | 'mission' | 'decisions' | 'assets' | 'sandbox' | 'experiments') => {"
);

fs.writeFileSync('src/App.tsx', code);
