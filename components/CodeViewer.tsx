import React, { useEffect, useRef } from 'react';
import { AppState, StepType } from '../types';

interface CodeViewerProps {
  appState: AppState;
}

export const CodeViewer: React.FC<CodeViewerProps> = ({ appState }) => {
  const lineRefs = useRef<{ [key: number]: HTMLDivElement | null }>({});
  const containerRef = useRef<HTMLDivElement>(null);

  const lines = appState.code ? appState.code.split('\n') : [];
  
  // Find the actual line number from the current step
  const currentStep = appState.analysis?.steps[appState.currentStepIndex];
  
  // If we are "peeking" (Stepped In), that takes precedence for the visual
  const activeLineNumber = appState.peekLine !== null 
    ? appState.peekLine 
    : currentStep?.lineNumber;

  // Auto-scroll to active line
  useEffect(() => {
    if (activeLineNumber && lineRefs.current[activeLineNumber]) {
      lineRefs.current[activeLineNumber]?.scrollIntoView({
        behavior: 'smooth',
        block: 'center'
      });
    }
  }, [activeLineNumber]);

  return (
    <div className="flex-1 bg-[#1e1e1e] flex flex-col h-full overflow-hidden relative">
      {/* Tab/Title */}
      <div className="bg-[#252526] h-9 flex items-center px-4 border-b border-[#333]">
        <span className="text-xs text-gray-300 font-sans">Main.asm</span>
        {appState.peekLine !== null && (
          <span className="ml-4 text-[10px] text-purple-400 bg-purple-900/30 px-2 py-0.5 rounded border border-purple-500/30 animate-pulse">
            INSIDE SUBROUTINE VIEW
          </span>
        )}
      </div>

      {/* Code Area */}
      <div 
        ref={containerRef}
        className="flex-1 overflow-auto font-mono text-sm leading-6 custom-scrollbar p-4"
      >
        {!appState.code ? (
          <div className="h-full flex flex-col items-center justify-center text-gray-600 select-none">
            <p>No code loaded.</p>
          </div>
        ) : (
          lines.map((line, index) => {
            const lineNumber = index + 1;
            const isActive = activeLineNumber === lineNumber;
            const isComment = line.trim().startsWith(';');
            
            // Determine highlight color
            let highlightClass = "";
            let textClass = isComment ? "text-green-600 italic" : "text-gray-300";

            if (isActive) {
               // Special style for Step In (Peek)
               if (appState.peekLine !== null) {
                  highlightClass = "bg-purple-900/60 border-l-4 border-purple-500";
                  textClass = "text-white";
               } else {
                 // Standard Execution Styles
                 if (currentStep?.type === StepType.BUG_WARNING) {
                   highlightClass = "bg-red-900/40 border-l-2 border-red-500";
                   textClass = "text-white";
                 } else if (currentStep?.type === StepType.LOOP) {
                   highlightClass = "bg-yellow-900/30 border-l-2 border-yellow-500";
                   textClass = "text-yellow-100";
                 } else if (currentStep?.type === StepType.CALL) {
                   highlightClass = "bg-purple-900/40 border-l-2 border-purple-500";
                   textClass = "text-purple-100";
                 } else {
                   highlightClass = "bg-[#2643a4]/40 border-l-2 border-[#3b82f6]"; // MSX Blue-ish selection
                   textClass = "text-white";
                 }
               }
            }

            return (
              <div 
                key={lineNumber} 
                ref={(el) => { lineRefs.current[lineNumber] = el; }}
                className={`flex hover:bg-[#2a2d2e] transition-colors duration-75 ${highlightClass}`}
              >
                {/* Line Number */}
                <span className="w-10 text-right mr-4 text-gray-600 select-none border-r border-[#333] pr-2 text-xs pt-[2px]">
                  {lineNumber}
                </span>
                
                {/* Line Content */}
                <pre className={`whitespace-pre flex-1 ${textClass} font-mono`}>
                  {line}
                </pre>
                
                {/* Inline Labels */}
                {isActive && appState.peekLine !== null && (
                   <span className="mr-4 text-xs bg-purple-700 text-white font-bold px-2 py-0.5 rounded self-center shadow-lg">
                     ENTRY
                   </span>
                )}
                {isActive && appState.peekLine === null && currentStep?.type === StepType.LOOP && (
                   <span className="mr-4 text-xs bg-yellow-700 text-black font-bold px-2 py-0.5 rounded self-center opacity-80 animate-pulse">
                     LOOP
                   </span>
                )}
                {isActive && appState.peekLine === null && currentStep?.type === StepType.BUG_WARNING && (
                   <span className="mr-4 text-xs bg-red-600 text-white font-bold px-2 py-0.5 rounded self-center">
                     BUG?
                   </span>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Loading Overlay */}
      {appState.isLoading && (
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center z-20">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4"></div>
          <p className="text-blue-400 font-mono animate-pulse">Synthesizing execution flow...</p>
        </div>
      )}
    </div>
  );
};