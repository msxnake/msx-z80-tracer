
import React, { useEffect, useRef } from 'react';
import { AppState } from '../types';

interface CodeViewerProps {
  appState: AppState;
  onToggleBreakpoint: (line: number) => void;
  onCodeChange: (code: string) => void;
}

export const CodeViewer: React.FC<CodeViewerProps> = ({ appState, onCodeChange }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  
  const currentCode = appState.currentFileName ? appState.projectFiles[appState.currentFileName] : '';
  const lines = currentCode.split('\n');
  
  const currentStep = appState.analysis?.steps[appState.currentStepIndex];
  const activeLine = (currentStep && currentStep.fileName === appState.currentFileName) ? currentStep.lineNumber : null;

  if (appState.isEditing) {
    return (
      <div className="flex-1 bg-[#1e1e1e] flex flex-col h-full overflow-hidden">
        <div className="bg-[#252526] h-8 flex items-center px-4 border-b border-[#333] justify-between">
           <span className="text-[10px] text-blue-400 font-bold uppercase">{appState.currentFileName} - EDITOR</span>
        </div>
        <textarea 
          className="flex-1 bg-[#1e1e1e] text-gray-300 font-mono text-sm p-4 outline-none resize-none leading-6 custom-scrollbar"
          value={currentCode}
          onChange={(e) => onCodeChange(e.target.value)}
          spellCheck={false}
        />
      </div>
    );
  }

  return (
    <div className="flex-1 bg-[#1e1e1e] flex flex-col h-full overflow-hidden relative">
      <div className="bg-[#252526] h-8 flex items-center px-4 border-b border-[#333]">
         <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">{appState.currentFileName || 'No file selected'}</span>
      </div>
      <div ref={containerRef} className="flex-1 overflow-auto font-mono text-sm leading-6 custom-scrollbar p-4 relative">
        {!appState.currentFileName ? (
           <div className="h-full flex items-center justify-center text-gray-600 italic">Select a file to begin.</div>
        ) : (
          lines.map((line, idx) => {
            const lineNum = idx + 1;
            const isExecuting = activeLine === lineNum;
            return (
              <div 
                key={lineNum} 
                className={`flex hover:bg-gray-800 transition-colors ${isExecuting ? 'bg-blue-900/40 border-l-4 border-blue-500' : ''}`}
              >
                <div className="w-10 text-right pr-4 text-gray-600 select-none border-r border-gray-800 mr-4 text-xs">
                  {lineNum}
                </div>
                <pre className={`text-gray-300 ${isExecuting ? 'text-white font-bold' : ''}`}>
                  {line || ' '}
                </pre>
              </div>
            );
          })
        )}
      </div>
      {appState.isLoading && (
          <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center backdrop-blur-sm">
              <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-4"></div>
              <p className="text-blue-400 font-bold text-xs animate-pulse">Analyzing Project Tree...</p>
          </div>
      )}
    </div>
  );
};
