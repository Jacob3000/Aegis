import fs from 'fs';
let code = fs.readFileSync('src/components/GlobalNav.tsx', 'utf8');

if (!code.includes("Research")) {
  code = code.replace(
    "import { FlaskConical, Beaker, Inbox,",
    "import { BarChart3, FlaskConical, Beaker, Inbox,"
  );
  code = code.replace(
    "{ id: 'experiments', icon: FlaskConical, label: 'Experiments', active: activeView === 'experiments' },",
    "{ id: 'experiments', icon: FlaskConical, label: 'Experiments', active: activeView === 'experiments' },\n    { id: 'research', icon: BarChart3, label: 'Research Baseline', active: activeView === 'research' },"
  );
  code = code.replace(
    "activeView: 'centre' | 'workspace' | 'mission' | 'decisions' | 'assets' | 'onboarding' | 'sandbox' | 'experiments';",
    "activeView: 'centre' | 'workspace' | 'mission' | 'decisions' | 'assets' | 'onboarding' | 'sandbox' | 'experiments' | 'research';"
  );
  code = code.replace(
    "onViewChange: (view: 'centre' | 'mission' | 'decisions' | 'assets' | 'sandbox' | 'experiments') => void;",
    "onViewChange: (view: 'centre' | 'mission' | 'decisions' | 'assets' | 'sandbox' | 'experiments' | 'research') => void;"
  );
  code = code.replace(
    "if (item.id === 'centre' || item.id === 'mission' || item.id === 'decisions' || item.id === 'assets' || item.id === 'sandbox' || item.id === 'experiments') {",
    "if (item.id === 'centre' || item.id === 'mission' || item.id === 'decisions' || item.id === 'assets' || item.id === 'sandbox' || item.id === 'experiments' || item.id === 'research') {"
  );
  code = code.replace(
    "onViewChange(item.id as 'centre' | 'mission' | 'decisions' | 'assets' | 'sandbox' | 'experiments');",
    "onViewChange(item.id as 'centre' | 'mission' | 'decisions' | 'assets' | 'sandbox' | 'experiments' | 'research');"
  );
  fs.writeFileSync('src/components/GlobalNav.tsx', code);
}
