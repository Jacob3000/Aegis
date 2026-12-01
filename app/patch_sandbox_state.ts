import * as fs from 'fs';
let content = fs.readFileSync('src/components/sandbox/SandboxScreen.tsx', 'utf8');

content = content.replace(
    "const [decisionRecords, setDecisionRecords] = useState<DecisionRecord[]>([]);",
    "const [decisionRecords, setDecisionRecords] = useState<DecisionRecord[]>([]);\n  const [outcomeRecords, setOutcomeRecords] = useState<any[]>([]);"
);

content = content.replace(
    "const records = await provider.getDecisionRecords('ast-sim-001');",
    "const records = await provider.getDecisionRecords('ast-sim-001');\n      if ((provider as any).getOutcomeRecords) {\n        const outs = await (provider as any).getOutcomeRecords('ast-sim-001');\n        setOutcomeRecords(outs);\n      }"
);

fs.writeFileSync('src/components/sandbox/SandboxScreen.tsx', content);
