import fs from 'fs';
let code = fs.readFileSync('src/evaluation/engine.ts', 'utf8');

code = code.replace(
  "const isCovered = actual.degradation >= h.range.lowerBound && actual.degradation <= h.range.upperBound;",
  "const isCovered = h.range ? (actual.degradation >= h.range.lowerBound && actual.degradation <= h.range.upperBound) : false;"
);

code = code.replace(
  "lowerBound: h.range.lowerBound,",
  "lowerBound: h.range ? h.range.lowerBound : 0,"
);
code = code.replace(
  "upperBound: h.range.upperBound,",
  "upperBound: h.range ? h.range.upperBound : 0,"
);
code = code.replace(
  "intervalWidth: h.range.upperBound - h.range.lowerBound,",
  "intervalWidth: h.range ? (h.range.upperBound - h.range.lowerBound) : 0,"
);
code = code.replace(
  "lowerBound: h.range.lowerBound,",
  "lowerBound: h.range ? h.range.lowerBound : 0,"
);
code = code.replace(
  "upperBound: h.range.upperBound,",
  "upperBound: h.range ? h.range.upperBound : 0,"
);
code = code.replace(
  "intervalWidth: h.range.upperBound - h.range.lowerBound,",
  "intervalWidth: h.range ? (h.range.upperBound - h.range.lowerBound) : 0,"
);

fs.writeFileSync('src/evaluation/engine.ts', code);
