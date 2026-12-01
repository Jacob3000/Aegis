import * as fs from 'fs';
let content = fs.readFileSync('src/components/sandbox/SandboxScreen.tsx', 'utf8');

content = content.replace(
    "import { InterventionType } from '../../domain/intervention';",
    "import { InterventionType } from '../../domain/intervention';\nimport { OutcomeAnalysisView } from './OutcomeAnalysisView';"
);

content = content.replace(
    "</div>\n\n      </div>\n    </div>",
    "</div>\n        <OutcomeAnalysisView outcomes={outcomeRecords} />\n      </div>\n    </div>"
);

fs.writeFileSync('src/components/sandbox/SandboxScreen.tsx', content);
