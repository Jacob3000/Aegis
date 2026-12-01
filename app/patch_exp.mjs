import fs from 'fs';
let modelsCode = fs.readFileSync('src/experiment/models.ts', 'utf8');
if (!modelsCode.includes('evaluationRun?: EvaluationRun;')) {
  modelsCode = modelsCode.replace(
    "evaluationId?: string;",
    "evaluationId?: string;\n  evaluationRun?: EvaluationRun;"
  );
  fs.writeFileSync('src/experiment/models.ts', modelsCode);
}

let runnerCode = fs.readFileSync('src/experiment/runner.ts', 'utf8');
if (!runnerCode.includes('run.evaluationRun = evalRun;')) {
  runnerCode = runnerCode.replace(
    "run.evaluationId = evalRun.evaluationId;",
    "run.evaluationId = evalRun.evaluationId;\n      run.evaluationRun = evalRun;"
  );
  fs.writeFileSync('src/experiment/runner.ts', runnerCode);
}
