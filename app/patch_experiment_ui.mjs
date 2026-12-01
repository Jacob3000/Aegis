import fs from 'fs';
let code = fs.readFileSync('src/components/experiment/ExperimentScreen.tsx', 'utf8');

code = code.replace(
  "const [activeTab, setActiveTab] = useState<'library' | 'history'>('library');",
  "const [activeTab, setActiveTab] = useState<'library' | 'history' | 'compare'>('library');"
);

code = code.replace(
  "</button>\n        </div>",
  `</button>
          <button 
            onClick={() => setActiveTab('compare')}
            className={\`pb-3 text-sm font-medium border-b-2 transition-colors \${activeTab === 'compare' ? 'border-purple-600 text-purple-700' : 'border-transparent text-zinc-500 hover:text-zinc-700'}\`}
          >
            Run Comparison
          </button>
        </div>`
);

let compareView = `
        ) : activeTab === 'compare' ? (
          <div>
            <h2 className="text-lg font-semibold mb-4">Run Comparison</h2>
            {history.length < 2 ? (
              <p className="text-zinc-500 text-sm">Need at least 2 completed runs to compare.</p>
            ) : (
              <div className="grid grid-cols-2 gap-6">
                 <div className="bg-white border rounded-xl p-6">
                   <h3 className="font-semibold text-sm mb-4">Run A: {history[history.length - 2].experimentId} ({history[history.length - 2].scenarioId})</h3>
                   <div className="space-y-2 text-sm text-zinc-700">
                     <p>Final GT Deg: {history[history.length - 2].summary?.finalGroundTruthDegradation?.toFixed(3)}</p>
                     <p>Final Est Deg: {history[history.length - 2].summary?.finalEstimatedDegradation?.toFixed(3)}</p>
                   </div>
                 </div>
                 <div className="bg-white border rounded-xl p-6">
                   <h3 className="font-semibold text-sm mb-4">Run B: {history[history.length - 1].experimentId} ({history[history.length - 1].scenarioId})</h3>
                   <div className="space-y-2 text-sm text-zinc-700">
                     <p>Final GT Deg: {history[history.length - 1].summary?.finalGroundTruthDegradation?.toFixed(3)}</p>
                     <p>Final Est Deg: {history[history.length - 1].summary?.finalEstimatedDegradation?.toFixed(3)}</p>
                   </div>
                 </div>
              </div>
            )}
          </div>
        ) : (`

code = code.replace(
  "        ) : (\n          <div>",
  compareView + "\n          <div>"
);

fs.writeFileSync('src/components/experiment/ExperimentScreen.tsx', code);
