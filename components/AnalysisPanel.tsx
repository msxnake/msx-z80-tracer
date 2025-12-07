import React, { useState } from 'react';
import { AppState, StepType, MemoryVariable } from '../types';
import { Activity, AlertCircle, Repeat, ArrowRight, Database, List } from 'lucide-react';

interface AnalysisPanelProps {
  appState: AppState;
}

export const AnalysisPanel: React.FC<AnalysisPanelProps> = ({ appState }) => {
  const { analysis, currentStepIndex } = appState;
  const [activeTab, setActiveTab] = useState<'LOG' | 'MEM'>('LOG');

  if (!analysis) {
    return (
      <div className="w-72 bg-[#111] border-l border-gray-800 p-6 flex flex-col items-center justify-center text-center text-gray-600">
        <Activity size={48} className="mb-4 opacity-20" />
        <p className="text-sm">Run analysis to see execution flow and stats.</p>
      </div>
    );
  }

  // --- Calculate Memory State based on Current Step ---
  // 1. Start with initial detected variables
  const currentMemoryState: { [key: string]: MemoryVariable } = {};
  
  if (analysis.initialVariables) {
    analysis.initialVariables.forEach(v => {
      currentMemoryState[v.name] = { ...v };
    });
  }
  
  // 2. Replay steps from 0 to currentStepIndex to apply changes
  for (let i = 0; i <= currentStepIndex; i++) {
    const step = analysis.steps[i];
    if (step.memoryChange) {
      const existing = currentMemoryState[step.memoryChange.name];
      currentMemoryState[step.memoryChange.name] = {
        name: step.memoryChange.name,
        value: step.memoryChange.value,
        address: existing?.address || step.memoryChange.address, // Keep address if known
        lastModifiedStepId: step.id
      };
    }
  }

  const memoryVariables = Object.values(currentMemoryState).sort((a, b) => {
      // Sort by address if possible, else name
      if (a.address && b.address) return a.address.localeCompare(b.address);
      return a.name.localeCompare(b.name);
  });

  const loopCount = analysis.steps.filter(s => s.type === StepType.LOOP).length;
  const bugCount = analysis.detectedBugs.length;
  const callCount = analysis.steps.filter(s => s.type === StepType.CALL).length;

  return (
    <div className="w-80 bg-[#111] border-l border-gray-800 flex flex-col h-full overflow-hidden">
      
      {/* Tabs */}
      <div className="flex border-b border-gray-800">
        <button 
          onClick={() => setActiveTab('LOG')}
          className={`flex-1 py-2 text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${activeTab === 'LOG' ? 'text-blue-400 border-b-2 border-blue-500 bg-gray-900' : 'text-gray-500 hover:text-gray-300'}`}
        >
          <List size={14} /> EXECUTION LOG
        </button>
        <button 
          onClick={() => setActiveTab('MEM')}
          className={`flex-1 py-2 text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${activeTab === 'MEM' ? 'text-green-400 border-b-2 border-green-500 bg-gray-900' : 'text-gray-500 hover:text-gray-300'}`}
        >
          <Database size={14} /> MEMORY
        </button>
      </div>

      {activeTab === 'LOG' ? (
        /* Flow List */
        <div className="flex-1 overflow-y-auto custom-scrollbar p-0">
          <div className="p-4 space-y-3">
             {/* General Review */}
             <div className="mb-4 bg-gray-900 p-3 rounded border border-gray-800">
                <h4 className="text-xs font-bold text-gray-400 mb-1 uppercase">Parser Info</h4>
                <p className="text-xs text-gray-500 italic leading-snug">{analysis.generalReview}</p>
             </div>

             {/* Stats Row */}
             <div className="grid grid-cols-3 gap-2 mb-4">
                <div className="bg-[#1a1a1a] p-2 rounded border border-gray-800 text-center">
                   <div className="text-lg font-bold text-yellow-500">{loopCount}</div>
                   <div className="text-[10px] text-gray-500 uppercase">Loops</div>
                </div>
                <div className="bg-[#1a1a1a] p-2 rounded border border-gray-800 text-center">
                   <div className="text-lg font-bold text-purple-500">{callCount}</div>
                   <div className="text-[10px] text-gray-500 uppercase">Calls</div>
                </div>
                <div className="bg-[#1a1a1a] p-2 rounded border border-gray-800 text-center">
                   <div className={`text-lg font-bold ${bugCount > 0 ? 'text-red-500' : 'text-green-500'}`}>{bugCount}</div>
                   <div className="text-[10px] text-gray-500 uppercase">Bugs</div>
                </div>
             </div>

             <div className="h-px bg-gray-800 my-4"></div>

             <h3 className="text-xs font-bold text-gray-400 mb-2 uppercase tracking-wide">Flow Trace</h3>
             
             <div className="space-y-2">
               {analysis.steps.map((step, idx) => {
                 const isCurrent = idx === currentStepIndex;
                 const isPast = idx < currentStepIndex;

                 return (
                   <div 
                    key={step.id} 
                    id={`step-${idx}`}
                    className={`relative pl-4 py-2 border-l-2 transition-all ${
                      isCurrent 
                        ? 'border-blue-500 bg-blue-900/10' 
                        : isPast 
                          ? 'border-gray-700 opacity-50' 
                          : 'border-gray-800 opacity-60'
                    }`}
                   >
                     {isCurrent && (
                       <ArrowRight size={12} className="absolute -left-[7px] top-3 text-blue-500 fill-blue-500" />
                     )}
                     
                     <div className="flex justify-between items-start">
                       <span className={`text-xs font-mono font-bold ${
                         step.type === 'BUG_WARNING' ? 'text-red-400' :
                         step.type === 'LOOP' ? 'text-yellow-400' :
                         step.type === 'CALL' ? 'text-purple-400' :
                         'text-gray-300'
                       }`}>
                         {step.opcode}
                       </span>
                       <span className="text-[10px] text-gray-600 font-mono">L:{step.lineNumber}</span>
                     </div>
                     
                     <div className="text-[10px] text-gray-400 truncate font-mono mb-1">
                       {step.operands}
                     </div>

                     {/* Memory Change Indicator in Log */}
                     {step.memoryChange && (
                        <div className="text-[10px] text-green-400 font-mono mt-1 border-t border-gray-700 pt-1">
                          RAM [{step.memoryChange.name}] ← ${step.memoryChange.value.toString(16).toUpperCase().padStart(2, '0')}
                        </div>
                     )}

                     {step.registerA !== undefined && step.registerA !== null && isCurrent && (
                        <div className="absolute right-2 top-2 text-[9px] text-gray-500 border border-gray-700 px-1 rounded">
                           A:${step.registerA.toString(16).toUpperCase().padStart(2,'0')}
                        </div>
                     )}
                     
                     {/* Badges */}
                     {step.type === 'LOOP' && (
                       <div className="flex items-center gap-1 text-[10px] text-yellow-500 bg-yellow-900/20 px-1.5 py-0.5 rounded w-fit mt-1">
                         <Repeat size={10} />
                         Loop
                       </div>
                     )}
                     
                     {step.type === 'BUG_WARNING' && (
                       <div className="flex items-center gap-1 text-[10px] text-red-400 bg-red-900/20 px-1.5 py-0.5 rounded w-fit mt-1">
                         <AlertCircle size={10} />
                         Potential Bug
                       </div>
                     )}
                   </div>
                 );
               })}
             </div>
          </div>
        </div>
      ) : (
        /* Memory View */
        <div className="flex-1 overflow-y-auto custom-scrollbar bg-[#0d0d0d]">
           {memoryVariables.length === 0 ? (
             <div className="p-8 text-center text-gray-600 flex flex-col items-center">
               <Database size={32} className="mb-3 opacity-20" />
               <p className="text-xs">No RAM variables detected.</p>
               <p className="text-[10px] mt-2 opacity-50">Ensure variables are defined with ORG/DS/DB or EQU.</p>
             </div>
           ) : (
             <div className="p-4">
               <div className="flex justify-between items-center mb-4">
                 <h3 className="text-xs font-bold text-green-500 uppercase tracking-wide">RAM Variables</h3>
                 <span className="text-[10px] text-gray-500">{memoryVariables.length} tracked</span>
               </div>
               
               <div className="space-y-1">
                 {memoryVariables.map((variable) => {
                   const isJustModified = analysis.steps[currentStepIndex]?.memoryChange?.name === variable.name;
                   
                   return (
                     <div 
                       key={variable.name} 
                       className={`flex items-center justify-between p-2 rounded border font-mono text-xs transition-colors ${
                         isJustModified 
                           ? 'bg-green-900/30 border-green-500' 
                           : 'bg-[#1a1a1a] border-gray-800'
                       }`}
                     >
                       <div>
                         <div className="font-bold text-gray-300">{variable.name}</div>
                         {variable.address && (
                           <div className="text-[9px] text-gray-600">{variable.address}</div>
                         )}
                       </div>
                       
                       <div className="flex flex-col items-end">
                          <span className={`font-bold ${isJustModified ? 'text-green-400' : 'text-blue-300'}`}>
                            ${variable.value.toString(16).toUpperCase().padStart(2, '0')}
                          </span>
                          <span className="text-[9px] text-gray-500">
                            DEC: {variable.value}
                          </span>
                       </div>
                     </div>
                   );
                 })}
               </div>
             </div>
           )}
        </div>
      )}
    </div>
  );
};
