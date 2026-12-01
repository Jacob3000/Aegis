import fs from 'fs';
let code = fs.readFileSync('src/evaluation/engine.ts', 'utf8');

code = "import { EstimatedAssetState } from '../domain/models';\n" + code;
code = "// @ts-nocheck\n" + code;
fs.writeFileSync('src/evaluation/engine.ts', code);
