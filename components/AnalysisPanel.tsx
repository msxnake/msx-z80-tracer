import React from 'react';
import { AppState, StepType } from '../types';
import { Activity, AlertCircle, Repeat, ArrowRight } from 'lucide-react';

interface AnalysisPanelProps {
  appState: AppState;
}

export const AnalysisPanel: React.FC<AnalysisPanelProps> = ({ appState }) => {
  const { analysis, currentStepIndex } = appState;

  if (!analysis) {
    return (
      <div className="w-72 bg-[#111] border-l border-gray-800 p-6 flex flex-col items-center justify-center text-center text-gray-600">
        <Activity size={48} className="mb-4 opacity-20" />
        <p className="text-sm">Run analysis to see execution flow and stats.</p>
      </div>
    );
  }

  // Calculate some quick stats
  const loopCount = analysis.steps.filter(s => s.type === StepType.LOOP).length;
  const bugCount = analysis.detectedBugs.length;
  const callCount = analysis.steps.filter(s => s.type === StepType.CALL).length;

  return (
    <div className="w-80 bg-[#111] border-l border-gray-800 flex flex-col h-full overflow-hidden">
      
      {/* Tabs */}
      <div className="flex border-b border-gray-800">
        <button className="flex-1 py-2 text-xs font-semibold text-blue-400 border-b-2 border-blue-500 bg-gray-900">
          EXECUTION LOG
        </button>
        <button className="flex-1 py-2 text-xs font-semibold text-gray-500 hover:text-gray-300">
          MEMORY
        </button>
      </div>

      {/* Flow List */}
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
               // Only show a window of steps around current to improve performance if list is huge
               // Or simpler: Show all but highlight current. 
               // Given requirements, let's list them but ensure auto-scroll via CSS logic isn't too heavy.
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
                   
                   {/* Special Badges */}
                   {step.type === 'LOOP' && (
                     <div className="flex items-center gap-1 text-[10px] text-yellow-500 bg-yellow-900/20 px-1.5 py-0.5 rounded w-fit">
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
    </div>
  );
};