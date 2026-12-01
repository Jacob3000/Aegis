const fs = require('fs');
let code = fs.readFileSync('src/domain/policy.ts', 'utf8');

const newFields = `
    // Additional metrics for Stage 4C.1
    actionDistribution?: Record<string, number>;
    decisionUrgencyIndicator?: number;
    decisionCount?: number;
    interventionCount?: number;
    rationaleTrace?: any;
    firstDecisionType?: string;
    firstInterventionDay?: number;
    firstInterventionType?: string;
    numberOfInformationRequests?: number;
    numberOfInspections?: number;
    numberOfMaintenanceInterventions?: number;
}
`;

code = code.replace(/}\s*$/, newFields);
fs.writeFileSync('src/domain/policy.ts', code);
