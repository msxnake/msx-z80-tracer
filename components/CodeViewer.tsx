import React, { useEffect, useRef, useMemo } from 'react';
import { AppState, StepType } from '../types';
import { getMSXInfo } from '../services/msxContext';
import { BookOpen, Info, Tag } from 'lucide-react';

interface CodeViewerProps {
  appState: AppState;
}

export const CodeViewer: React.FC<CodeViewerProps> = ({ appState }) => {
  const lineRefs = useRef<{ [key: number]: HTMLDivElement | null }>({});
  const containerRef = useRef<HTMLDivElement>(null);

  const lines = appState.code ? appState.code.split('\n') : [];
  
  // Find the actual line number from the current step
  const currentStep = appState.analysis?.steps[appState.currentStepIndex];
  
  // Priority: Manual Line > Current Analysis Step
  const isManualMode = appState.manualLine !== null;
  const activeLineNumber = isManualMode 
    ? appState.manualLine 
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

  // Create a fast lookup map for constants
  const constantMap = useMemo(() => {
    const map = new Map<string, { hex: string, value: number }>();
    if (appState.analysis?.constants) {
        appState.analysis.constants.forEach(c => {
            map.set(c.name, { hex: c.hex, value: c.value });
        });
    }
    return map;
  }, [appState.analysis]);

  // --- MSX CONTEXT LOGIC ---
  let msxInfo = null;
  if (activeLineNumber && appState.code) {
     const lineContent = lines[activeLineNumber - 1].trim();
     
     // 1. Try to match specific instruction patterns for BIOS/Vars
     const match = lineContent.match(/(?:CALL|JP|JR|LD|INC|DEC)\s+(?:.*,\s*)?\(?([a-zA-Z0-9_$]+)\)?/i);
     
     if (match) {
        const targetRaw = match[1];
        const targetUpper = targetRaw.toUpperCase();

        // Check if it matches a known BIOS name or Sysvar directly
        msxInfo = getMSXInfo(targetUpper);

        // If not found, resolve via Symbol Table (if alias used, e.g. MY_CHGMOD EQU $005F)
        if (!msxInfo && appState.analysis?.symbolTable && appState.analysis.symbolTable[targetUpper]) {
           const address = appState.analysis.symbolTable[targetUpper];
           msxInfo = getMSXInfo(address);
        }
     }
  }

  return (
    <div className="flex-1 bg-[#1e1e1e] flex flex-col h-full overflow-hidden relative">
      {/* Tab/Title */}
      <div className="bg-[#252526] h-9 flex items-center px-4 border-b border-[#333]">
        <span className="text-xs text-gray-300 font-sans">Main.asm</span>
        {isManualMode && (
          <span className="ml-4 text-[10px] text-purple-400 bg-purple-900/30 px-2 py-0.5 rounded border border-purple-500/30 animate-pulse">
            MANUAL TRACING ACTIVE
          </span>
        )}
      </div>

      {/* Code Area */}
      <div 
        ref={containerRef}
        className="flex-1 overflow-auto font-mono text-sm leading-6 custom-scrollbar p-4 relative"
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
               if (isManualMode) {
                  // Manual Mode Highlight (Purple)
                  highlightClass = "bg-purple-900/60 border-l-4 border-purple-500";
                  textClass = "text-white";
               } else {
                 // Standard Analysis Execution Styles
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

            // Find Constants in this line (for inline hints)
            let lineConstants: { name: string, hex: string }[] = [];
            if (!isComment && constantMap.size > 0) {
                // Extract words
                const words = line.split(/[^a-zA-Z0-9_]/).filter(Boolean);
                // Filter out words that are definitions (followed by EQU or inside EQU line)
                if (!line.toUpperCase().includes('EQU')) {
                    const uniqueWords = Array.from(new Set(words));
                    uniqueWords.forEach((w: string) => {
                        const c = constantMap.get(w.toUpperCase());
                        if (c) {
                            lineConstants.push({ name: w, hex: c.hex });
                        }
                    });
                }
            }

            return (
              <div 
                key={lineNumber} 
                ref={(el) => { lineRefs.current[lineNumber] = el; }}
                className={`flex hover:bg-[#2a2d2e] transition-colors duration-75 group relative ${highlightClass}`}
              >
                {/* Line Number */}
                <span className="w-10 text-right mr-4 text-gray-600 select-none border-r border-[#333] pr-2 text-xs pt-[2px]">
                  {lineNumber}
                </span>
                
                {/* Line Content */}
                <pre className={`whitespace-pre flex-1 ${textClass} font-mono z-10 relative flex items-center`}>
                  {line}
                  
                  {/* Inline Constant Hints */}
                  {lineConstants.length > 0 && (
                      <span className="ml-4 flex gap-2 select-none opacity-60">
                          {lineConstants.map(c => (
                              <span key={c.name} className="flex items-center gap-1 text-[10px] bg-gray-800 text-orange-300 px-1.5 rounded border border-gray-700">
                                  <Tag size={8} />
                                  {c.name}={c.hex}
                              </span>
                          ))}
                      </span>
                  )}
                </pre>
                
                {/* Inline Labels */}
                {isActive && isManualMode && (
                   <span className="mr-4 text-xs bg-purple-700 text-white font-bold px-2 py-0.5 rounded self-center shadow-lg">
                     MANUAL
                   </span>
                )}
                {isActive && !isManualMode && currentStep?.type === StepType.LOOP && (
                   <span className="mr-4 text-xs bg-yellow-700 text-black font-bold px-2 py-0.5 rounded self-center opacity-80 animate-pulse">
                     LOOP
                   </span>
                )}
                
                {/* MSX INFO CARD OVERLAY */}
                {isActive && msxInfo && (
                   <div className="absolute left-[60%] top-0 z-50 transform translate-y-2 animate-fade-in-up">
                      <div className={`shadow-2xl rounded-lg border p-3 w-80 backdrop-blur-md ${
                          msxInfo.type === 'BIOS' 
                            ? 'bg-blue-950/90 border-blue-400 text-blue-100' 
                            : 'bg-green-950/90 border-green-400 text-green-100'
                      }`}>
                         <div className="flex items-center gap-2 mb-2 border-b border-white/20 pb-2">
                            {msxInfo.type === 'BIOS' ? <BookOpen size={16} /> : <Info size={16} />}
                            <span className="font-bold text-sm tracking-wide">{msxInfo.label}</span>
                            <span className="text-xs font-mono opacity-70 ml-auto bg-black/30 px-1 rounded">
                              ${msxInfo.address.toString(16).toUpperCase().padStart(4,'0')}
                            </span>
                         </div>
                         <p className="text-xs mb-2 leading-relaxed font-sans">{msxInfo.description}</p>
                         
                         {msxInfo.inputs && (
                           <div className="text-[10px] bg-black/20 p-1.5 rounded mb-1">
                             <span className="font-bold opacity-70 block mb-0.5">INPUT:</span>
                             <span className="font-mono">{msxInfo.inputs}</span>
                           </div>
                         )}
                         {msxInfo.outputs && (
                           <div className="text-[10px] bg-black/20 p-1.5 rounded">
                             <span className="font-bold opacity-70 block mb-0.5">OUTPUT:</span>
                             <span className="font-mono">{msxInfo.outputs}</span>
                           </div>
                         )}
                         <div className={`absolute -left-2 top-3 w-4 h-4 transform rotate-45 border-l border-b ${
                           msxInfo.type === 'BIOS' 
                             ? 'bg-blue-900 border-blue-400' 
                             : 'bg-green-900 border-green-400'
                         }`}></div>
                      </div>
                   </div>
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
