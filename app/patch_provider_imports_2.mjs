import fs from 'fs';
let code = fs.readFileSync('src/simulation/provider.ts', 'utf8');

code = code.replace("from '../data/mockData'", "from '../data'");

fs.writeFileSync('src/simulation/provider.ts', code);
