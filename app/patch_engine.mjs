import fs from 'fs';
let code = fs.readFileSync('src/simulation/engine.ts', 'utf8');

code = code.replace(
  "    let newD = prevD;",
  "    let newD = prevD;\n    let currentK = config.k;"
);

code = code.replace(
  "    if (day > 0 && prevD < 1) {",
  `    if (day > 0 && prevD < 1) {
      if (config.degradationProfile === 'Accelerating') {
        currentK = config.k * (1 + (day / 100)); // Increases over time
      } else if (config.degradationProfile === 'Sudden') {
        if (config.suddenDegradationDay && day === config.suddenDegradationDay) {
          currentK = config.k + 0.3; // sudden jump
        }
      }`
);

code = code.replace(
  "      newD = prevD + config.k * loadFactor + processNoise;",
  "      newD = prevD + currentK * loadFactor + processNoise;"
);

code = code.replace(
  "    let regimeBase = config.baseLoad;\n    if (regime === 'High') regimeBase = 90;",
  `    let regimeBase = config.baseLoad;
    if (config.loadProfile === 'High') {
      regimeBase = 95;
      regime = 'High';
    } else {
      if (regime === 'High') regimeBase = 90;
    }`
);

code = code.replace(
  "    const isVibAvailable = this.prng.next() > 0.05 || day === 0;",
  `    let isVibAvailable = true;
    let vibAvailabilityReason = 'Normal';
    if (day > 0 && config.sensorAvailability) {
      const { dropoutProbability, prolongedDropoutDay, prolongedDropoutDuration, targetSensors } = config.sensorAvailability;
      const targets = targetSensors || ['Vibration'];
      if (targets.includes('Vibration')) {
        if (this.prng.next() < dropoutProbability) {
           isVibAvailable = false;
        }
        if (prolongedDropoutDay && prolongedDropoutDuration && day >= prolongedDropoutDay && day < prolongedDropoutDay + prolongedDropoutDuration) {
           isVibAvailable = false;
        }
      }
    } else if (day > 0) {
      isVibAvailable = this.prng.next() > 0.05;
    }`
);

// Add conflicting evidence hook
code = code.replace(
  "    const obsTemp = actualTemp + this.prng.nextGaussian() * config.noiseLevels.temperature;",
  `    let obsTemp = actualTemp + this.prng.nextGaussian() * config.noiseLevels.temperature;
    if (config.conflictingEvidence && day > 30) {
       // Vibration shows degradation, but temp remains normal
       obsTemp = 60 + this.prng.nextGaussian() * config.noiseLevels.temperature;
    }`
);

fs.writeFileSync('src/simulation/engine.ts', code);
