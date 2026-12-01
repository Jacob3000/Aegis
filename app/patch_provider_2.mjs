import fs from 'fs';
let code = fs.readFileSync('src/simulation/provider.ts', 'utf8');

code = code.replace("  async saveInformationRequest(req: InformationRequest): Promise<void> {\n    this.infoRequests.push(req);\n  }\n  }\n\n  async getGroundTruthHistory", "  async saveInformationRequest(req: InformationRequest): Promise<void> {\n    this.infoRequests.push(req);\n  }\n\n  async getGroundTruthHistory");

code += "\n}\n";

fs.writeFileSync('src/simulation/provider.ts', code);
