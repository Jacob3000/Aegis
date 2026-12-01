import * as fs from 'fs';
let content = fs.readFileSync('src/components/sandbox/SandboxScreen.tsx', 'utf8');

if (!content.includes('import { ComparativeAnalysisView }')) {
    content = content.replace(
        "import { OutcomeAnalysisView } from './OutcomeAnalysisView';",
        "import { OutcomeAnalysisView } from './OutcomeAnalysisView';\nimport { ComparativeAnalysisView } from './ComparativeAnalysisView';"
    );
    
    content = content.replace(
        "<OutcomeAnalysisView outcomes={outcomeRecords} />",
        "<OutcomeAnalysisView outcomes={outcomeRecords} />\n        <ComparativeAnalysisView currentConfig={state.config} />"
    );
    
    fs.writeFileSync('src/components/sandbox/SandboxScreen.tsx', content);
}
