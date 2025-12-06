import React, { useRef } from 'react';
import { Upload, SkipForward, RotateCcw, FileCode, AlertTriangle, Cpu, CornerDownRight } from 'lucide-react';
import { AppState, StepType } from '../types';

interface ControlPanelProps {
  appState: AppState;
  onFileUpload: (content: string, fileName: string) => void;
  onStep: () => void;
  onStepIn: () => void;
  onReset: () => void;
  onAnalyze: () => void;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({ 
  appState, 
  onFileUpload, 
  onStep, 
  onStepIn,
  onReset,
  onAnalyze
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const currentStep = appState.analysis?.steps[appState.currentStepIndex];
  const totalSteps = appState.analysis?.steps.length || 0;
  const isFinished = appState.analysis && appState.currentStepIndex >= totalSteps - 1;
  const canStepIn = currentStep?.type === StepType.CALL;

  return (
    <div className="w-80 bg-[#111] border-r border-gray-800 flex flex-col h-full overflow-y-auto">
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

        {appState.code && !appState.analysis && !appState.isLoading && (
          <button
            onClick={onAnalyze}
            className="mt-4 w-full bg-blue-700 hover:bg-blue-600 text-white py-2 rounded font-medium transition-colors shadow-lg shadow-blue-900/20 flex items-center justify-center gap-2"
          >
            <Cpu size={16} />
            Analyze Flow
          </button>
        )}
      </div>

      {/* Execution Controls */}
      <div className="p-6 flex-1">
        <h2 className="text-sm font-semibold text-gray-300 mb-4 uppercase tracking-wider">Debugger</h2>
        
        <div className="flex gap-2 mb-2">
          <button
            onClick={onStep}
            disabled={!appState.analysis || isFinished}
            className="flex-1 bg-green-700 hover:bg-green-600 disabled:opacity-30 disabled:hover:bg-green-700 text-white py-3 rounded flex flex-col items-center justify-center gap-1 transition-all active:scale-95 shadow-md"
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

        <button
          onClick={onStepIn}
          disabled={!canStepIn}
          className={`w-full py-2 rounded flex items-center justify-center gap-2 mb-6 border transition-all ${
            canStepIn 
              ? 'bg-purple-900/50 border-purple-500 text-purple-200 hover:bg-purple-800/50 cursor-pointer shadow-[0_0_10px_rgba(168,85,247,0.2)]' 
              : 'bg-gray-900 border-gray-800 text-gray-600 cursor-not-allowed'
          }`}
          title="Jump to Subroutine Definition"
        >
          <CornerDownRight size={16} />
          <span className="text-xs font-bold">STEP IN</span>
        </button>

        {/* Current State Info */}
        {appState.analysis && (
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
    </div>
  );
};