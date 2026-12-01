const fs = require('fs');
if (fs.existsSync('test_stage4c.ts')) {
    let ce = fs.readFileSync('test_stage4c.ts', 'utf8');
    ce = ce.replace("maintenanceEffect: 0.5", "maintenanceEffect: 0.5 as any");
    fs.writeFileSync('test_stage4c.ts', ce);
}
