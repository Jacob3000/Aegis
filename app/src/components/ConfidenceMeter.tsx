import React from 'react';

interface ConfidenceMeterProps {
  confidence: number;
}

export function ConfidenceMeter({ confidence }: ConfidenceMeterProps) {
  // Confidence is not certainty. 
  // We represent the known vs unknown visually.
  const knownWidth = `${confidence}%`;
  const unknownWidth = `${100 - confidence}%`;

  return (
    <div className="w-full">
      <div className="flex justify-between items-end mb-1">
        <span className="text-xs font-medium text-zinc-500 uppercase tracking-wider">System Confidence</span>
        <span className="text-lg font-light text-zinc-900 leading-none">{confidence}%</span>
      </div>
      
      <div className="h-2 w-full flex rounded overflow-hidden">
        {/* Solid bar for confidence */}
        <div 
          className="h-full bg-zinc-800 transition-all duration-1000 ease-out"
          style={{ width: knownWidth }}
        />
        {/* Striped/hashed bar for uncertainty */}
        <div 
          className="h-full bg-zinc-200 transition-all duration-1000 ease-out relative overflow-hidden"
          style={{ width: unknownWidth }}
        >
          <div className="absolute inset-0 opacity-20" style={{ backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 4px, #000 4px, #000 8px)' }} />
        </div>
      </div>
      <div className="flex justify-between mt-1 text-[10px] text-zinc-400 font-medium tracking-wide">
        <span>SUPPORTED BY EVIDENCE</span>
        <span>UNCERTAINTY MARGIN</span>
      </div>
    </div>
  );
}
