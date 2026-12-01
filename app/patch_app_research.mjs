import fs from 'fs';
let code = fs.readFileSync('src/App.tsx', 'utf8');

if (!code.includes("ResearchScreen")) {
  code = code.replace(
    "import ExperimentScreen from './components/experiment/ExperimentScreen';",
    "import ExperimentScreen from './components/experiment/ExperimentScreen';\nimport ResearchScreen from './components/research/ResearchScreen';"
  );
  code = code.replace(
    "const [activeView, setActiveView] = useState<'centre' | 'workspace' | 'mission' | 'decisions' | 'assets' | 'sandbox' | 'experiments'>('centre');",
    "const [activeView, setActiveView] = useState<'centre' | 'workspace' | 'mission' | 'decisions' | 'assets' | 'sandbox' | 'experiments' | 'research'>('centre');"
  );
  code = code.replace(
    "} else if (activeView === 'experiments') {",
    "} else if (activeView === 'research') {\n      return <ResearchScreen />;\n    } else if (activeView === 'experiments') {"
  );
  fs.writeFileSync('src/App.tsx', code);
}
