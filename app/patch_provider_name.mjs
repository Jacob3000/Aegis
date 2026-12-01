import fs from 'fs';
let code = fs.readFileSync('src/simulation/provider.ts', 'utf8');

code = code.replace("export class SimulationProvider", "export class SimulationDataProvider");

fs.writeFileSync('src/simulation/provider.ts', code);
