
import React, { useRef, useState } from 'react';
import { Upload, SkipForward, RotateCcw, FileCode, AlertTriangle, Cpu, CornerDownRight, CornerUpLeft, Layers, Search, X, CheckCircle, XCircle } from 'lucide-react';
import { AppState, StepType, ReachabilityResult } from '../types';

interface ControlPanelProps {
  appState: AppState;
  onFileUpload: (content: string, fileName: string) => void;
  onStep: () => void;
  onStepIn: () => void;
  onStepOut: () => void;
  onReset: () => void;
  onAnalyze: () => void;
  onCheckLabel?: (label: string) => ReachabilityResult;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({ 
  appState, 
  onFileUpload, 
  onStep, 
  onStepIn,
  onStepOut,
  onReset,
  onAnalyze,
  onCheckLabel
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Dialog State
  const [showSearchDialog, setShowSearchDialog] = useState(false);
  const [searchLabel, setSearchLabel] = useState('');
  const [searchResult, setSearchResult] = useState<ReachabilityResult | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          onFileUpload(event.target.result as string, file.name);
        }
      };
      reader.readAsText(file);
    }
  };
  
  const executeLabelCheck = () => {
    if(!onCheckLabel || !searchLabel) return;
    const result = onCheckLabel(searchLabel);
    setSearchResult(result);
  };

  const closeDialog = () => {
    setShowSearchDialog(false);
    setSearchLabel('');
    setSearchResult(null);
  };

  const currentStep = appState.analysis?.steps[appState.currentStepIndex];
  const totalSteps = appState.analysis?.steps.length || 0;
  const isFinished = !appState.manualLine && appState.analysis && appState.currentStepIndex >= totalSteps - 1;
  
  // Logic for enabling buttons
  const isManualMode = appState.manualLine !== null;
  const canStepIn = isManualMode 
    ? true // In manual mode, we check line content in App logic, but button can be enabled to attempt
    : currentStep?.type === StepType.CALL;
    
  const canStepOut = appState.callStack.length > 0;

  return (
    <div className="w-80 bg-[#111] border-r border-gray-800 flex flex-col h-full overflow-y-auto relative">
      {/* File Loader */}
      <div className="p-6 border-b border-gray-800">
        <h2 className="text-sm font-semibold text-gray-300 mb-4 uppercase tracking-wider">Source Code</h2>
        <input 
          type="file" 
          accept=".asm,.z80,.txt" 
          ref={fileInputRef} 
          className="hidden" 
          onChange={handleFileChange}
        />
        
        {!appState.fileName ? (
          <button 
            onClick={() => fileInputRef.current?.click()}
            className="w-full h-32 border-2 border-dashed border-gray-700 rounded-lg flex flex-col items-center justify-center text-gray-500 hover:border-blue-500 hover:text-blue-400 transition-colors bg-gray-900/50"
          >
            <Upload size={24} className="mb-2" />
            <span className="text-sm">Load .ASM File</span>
          </button>
        ) : (
          <div className="bg-gray-800 rounded p-3 flex items-center justify-between border border-gray-700">
            <div className="flex items-center gap-2 overflow-hidden">
              <FileCode size={18} className="text-blue-400 flex-shrink-0" />
              <span className="text-sm truncate font-mono text-gray-200">{appState.fileName}</span>
            </div>
            <button 
              onClick={() => fileInputRef.current?.click()}
              className="text-xs text-gray-400 hover:text-white underline"
            >
              Change
            </button>
          </div>
        )}

        <div className="flex gap-2 mt-4">
           {appState.code && !appState.analysis && !appState.isLoading && (
            <button
              onClick={onAnalyze}
              className="flex-1 bg-blue-700 hover:bg-blue-600 text-white py-2 rounded font-medium transition-colors shadow-lg shadow-blue-900/20 flex items-center justify-center gap-2"
            >
              <Cpu size={16} />
              Analyze Flow
            </button>
          )}
          
          {appState.code && (
            <button
               onClick={() => setShowSearchDialog(true)}
               className="w-10 bg-gray-800 hover:bg-gray-700 border border-gray-600 rounded flex items-center justify-center text-gray-300"
               title="Check Label Usage"
            >
               <Search size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Execution Controls */}
      <div className="p-6 flex-1">
        <h2 className="text-sm font-semibold text-gray-300 mb-4 uppercase tracking-wider">
          {isManualMode ? "Manual Debugger" : "Flow Debugger"}
        </h2>
        
        <div className="flex gap-2 mb-2">
          <button
            onClick={onStep}
            disabled={!appState.analysis || isFinished}
            className={`flex-1 text-white py-3 rounded flex flex-col items-center justify-center gap-1 transition-all active:scale-95 shadow-md ${
              isManualMode 
                ? 'bg-purple-700 hover:bg-purple-600' 
                : 'bg-green-700 hover:bg-green-600 disabled:opacity-30 disabled:hover:bg-green-700'
            }`}
            title="Next Instruction (F10)"
          >
            <SkipForward size={20} />
            <span className="text-xs font-bold">STEP</span>
          </button>
          
          <button
            onClick={onReset}
            disabled={!appState.analysis}
            className="w-16 bg-gray-800 hover:bg-gray-700 disabled:opacity-30 text-white rounded flex flex-col items-center justify-center gap-1 border border-gray-600 transition-all active:scale-95"
            title="Reset Execution"
          >
            <RotateCcw size={18} />
            <span className="text-[10px]">RST</span>
          </button>
        </div>

        <div className="flex gap-2 mb-6">
          <button
            onClick={onStepIn}
            disabled={!canStepIn}
            className={`flex-1 py-2 rounded flex items-center justify-center gap-2 border transition-all ${
              canStepIn 
                ? 'bg-purple-900/50 border-purple-500 text-purple-200 hover:bg-purple-800/50 cursor-pointer shadow-[0_0_10px_rgba(168,85,247,0.2)]' 
                : 'bg-gray-900 border-gray-800 text-gray-600 cursor-not-allowed'
            }`}
            title="Step Into (F11) - Enter Subroutine"
          >
            <CornerDownRight size={16} />
            <span className="text-xs font-bold">IN</span>
          </button>

          <button
            onClick={onStepOut}
            disabled={!canStepOut}
            className={`flex-1 py-2 rounded flex items-center justify-center gap-2 border transition-all ${
              canStepOut 
                ? 'bg-orange-900/50 border-orange-500 text-orange-200 hover:bg-orange-800/50 cursor-pointer' 
                : 'bg-gray-900 border-gray-800 text-gray-600 cursor-not-allowed'
            }`}
            title="Step Out (Shift+F11) - Return to Caller"
          >
            <CornerUpLeft size={16} />
            <span className="text-xs font-bold">OUT</span>
          </button>
        </div>

        {/* Call Stack Display */}
        {appState.callStack.length > 0 && (
          <div className="mb-4 bg-[#0a0a0a] border border-gray-800 rounded p-3">
             <div className="flex items-center gap-2 mb-2 border-b border-gray-800 pb-2">
               <Layers size={12} className="text-purple-400" />
               <span className="text-xs font-bold text-gray-300 uppercase">Call Stack (Depth: {appState.callStack.length})</span>
             </div>
             <div className="space-y-1">
               {/* Current Location (Top of stack conceptually is where we are, but user is looking at manualLine) */}
                <div className="text-[10px] text-purple-300 font-mono pl-2 border-l-2 border-purple-500 truncate">
                  &gt; Current Execution
                </div>
               {[...appState.callStack].reverse().map((frame, i) => (
                 <div key={i} className="text-[10px] text-gray-500 font-mono pl-2 border-l-2 border-gray-700 truncate">
                   {frame.subroutineName || 'Unknown'} (Line {frame.returnLine})
                 </div>
               ))}
             </div>
          </div>
        )}

        {/* Current State Info */}
        {appState.analysis && !isManualMode && (
          <div className="space-y-4">
             <div className="bg-[#0a0a0a] border border-gray-800 rounded p-3">
              <span className="text-xs text-gray-500 block mb-1">Execution Progress</span>
              <div className="flex justify-between items-end">
                <span className="text-2xl font-mono text-blue-400">
                  {String(appState.currentStepIndex + 1).padStart(3, '0')}
                </span>
                <span className="text-xs text-gray-600 mb-1">/ {totalSteps}</span>
              </div>
              <div className="w-full bg-gray-800 h-1 mt-2 rounded-full overflow-hidden">
                <div 
                  className="bg-blue-500 h-full transition-all duration-300" 
                  style={{ width: `${((appState.currentStepIndex + 1) / totalSteps) * 100}%` }}
                />
              </div>
            </div>

            {currentStep && (
              <div className="animate-fade-in">
                <div className={`border-l-4 p-3 rounded bg-opacity-10 ${
                  currentStep.type === 'BUG_WARNING' ? 'border-red-500 bg-red-900' :
                  currentStep.type === 'LOOP' ? 'border-yellow-500 bg-yellow-900' :
                  currentStep.type === 'CALL' ? 'border-purple-500 bg-purple-900' :
                  'border-blue-500 bg-blue-900'
                }`}>
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      currentStep.type === 'BUG_WARNING' ? 'bg-red-600 text-white' :
                      currentStep.type === 'LOOP' ? 'bg-yellow-600 text-black' :
                      'bg-gray-700 text-gray-300'
                    }`}>
                      {currentStep.type}
                    </span>
                    <span className="text-xs font-mono text-gray-400">Line {currentStep.lineNumber}</span>
                  </div>
                  <p className="text-sm font-medium text-gray-100 mb-1">
                    {currentStep.opcode} {currentStep.operands}
                  </p>
                  <p className="text-xs text-gray-400 leading-relaxed">
                    {currentStep.description}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {isManualMode && (
           <div className="bg-purple-900/20 border border-purple-800 p-3 rounded">
             <h4 className="text-xs font-bold text-purple-300 mb-1">Manual Investigation Mode</h4>
             <p className="text-[10px] text-gray-400">
               You are manually stepping through code. The automated flow analysis is paused.
             </p>
           </div>
        )}
      </div>

      {/* Bugs Detected Summary */}
      {appState.analysis && appState.analysis.detectedBugs.length > 0 && (
        <div className="p-4 bg-red-900/20 border-t border-red-900/50">
          <div className="flex items-center gap-2 text-red-400 mb-2">
            <AlertTriangle size={16} />
            <span className="text-xs font-bold uppercase">Bugs Detected</span>
          </div>
          <ul className="text-xs text-red-300 list-disc list-inside space-y-1">
            {appState.analysis.detectedBugs.slice(0, 3).map((bug, i) => (
              <li key={i} className="truncate">{bug}</li>
            ))}
          </ul>
        </div>
      )}

      {/* MODAL DIALOG: SEARCH LABEL */}
      {showSearchDialog && (
         <div className="absolute inset-0 bg-black/80 backdrop-blur-sm z-50 flex flex-col p-4 animate-fade-in">
             <div className="flex justify-between items-center mb-4">
               <h3 className="text-sm font-bold text-white flex items-center gap-2">
                 <Search size={16} /> Check Label Reachability
               </h3>
               <button onClick={closeDialog} className="text-gray-400 hover:text-white">
                 <X size={18} />
               </button>
             </div>
             
             <div className="bg-[#1a1a1a] rounded p-3 mb-4">
               <label className="text-xs text-gray-500 block mb-1">Label Name (e.g., main_loop)</label>
               <div className="flex gap-2">
                 <input 
                   type="text" 
                   value={searchLabel}
                   onChange={(e) => setSearchLabel(e.target.value)}
                   onKeyDown={(e) => e.key === 'Enter' && executeLabelCheck()}
                   className="flex-1 bg-black border border-gray-700 rounded px-2 py-1 text-sm text-white focus:border-blue-500 outline-none font-mono"
                   placeholder="Enter label..."
                   autoFocus
                 />
                 <button 
                   onClick={executeLabelCheck}
                   className="bg-blue-700 hover:bg-blue-600 text-white px-3 py-1 rounded text-xs font-bold"
                 >
                   CHECK
                 </button>
               </div>
             </div>
             
             {searchResult && (
               <div className="flex-1 overflow-auto">
                 <div className={`p-3 rounded border mb-2 ${
                    searchResult.isReachable ? 'bg-green-900/20 border-green-500/50' : 
                    searchResult.status === 'NOT_FOUND' ? 'bg-gray-800 border-gray-600' :
                    'bg-red-900/20 border-red-500/50'
                 }`}>
                    <div className="flex items-center gap-2 mb-2">
                       {searchResult.isReachable ? (
                         <CheckCircle size={18} className="text-green-500" />
                       ) : searchResult.status === 'REFERENCED' ? (
                         <AlertTriangle size={18} className="text-yellow-500" />
                       ) : (
                         <XCircle size={18} className={searchResult.status === 'NOT_FOUND' ? 'text-gray-400' : 'text-red-500'} />
                       )}
                       <span className={`font-bold text-sm ${
                         searchResult.isReachable ? 'text-green-400' :
                         searchResult.status === 'REFERENCED' ? 'text-yellow-400' :
                         'text-red-400'
                       }`}>
                         {searchResult.status.replace('_', ' ')}
                       </span>
                    </div>
                    
                    <p className="text-xs text-gray-400 leading-relaxed mb-2">
                       {searchResult.status === 'EXECUTED' && "This label is reachable via the execution flow."}
                       {searchResult.status === 'DEAD_CODE' && "This label exists but is never jumped to or called."}
                       {searchResult.status === 'REFERENCED' && "Label is used as data (LD/DW) but never executed as code."}
                       {searchResult.status === 'NOT_FOUND' && "Label does not exist in the source code."}
                    </p>

                    <div className="text-[10px] text-gray-500 font-mono">
                      Line: {searchResult.labelLine > 0 ? searchResult.labelLine : 'N/A'} | References: {searchResult.referenceCount}
                    </div>
                 </div>
                 
                 {searchResult.tracePath.length > 0 && (
                   <div className="bg-[#0a0a0a] rounded p-3 border border-gray-800">
                     <h4 className="text-[10px] text-gray-500 font-bold uppercase mb-2">Trace Path</h4>
                     <div className="flex flex-wrap gap-1">
                       {searchResult.tracePath.map((node, i) => (
                         <React.Fragment key={i}>
                           <span className="text-[10px] bg-gray-800 text-gray-300 px-1.5 py-0.5 rounded font-mono">
                             {node}
                           </span>
                           {i < searchResult.tracePath.length - 1 && (
                             <span className="text-gray-600">→</span>
                           )}
                         </React.Fragment>
                       ))}
                     </div>
                   </div>
                 )}
               </div>
             )}
         </div>
      )}
    </div>
  );
};
