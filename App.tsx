
import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { ControlPanel } from './components/ControlPanel';
import { CodeViewer } from './components/CodeViewer';
import { AnalysisPanel } from './components/AnalysisPanel';
import { AppState, AnalysisResult, StepType, ReachabilityResult } from './types';
import { analyzeZ80Code, checkLabelReachability } from './services/geminiService';

const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState>({
    code: '',
    fileName: null,
    isLoading: false,
    error: null,
    analysis: null,
    currentStepIndex: 0,
    manualLine: null,
    callStack: [],
  });

  const handleFileUpload = (content: string, fileName: string) => {
    setAppState(prev => ({
      ...prev,
      code: content,
      fileName: fileName,
      analysis: null,
      currentStepIndex: 0,
      manualLine: null,
      callStack: [],
      error: null
    }));
  };

  const handleAnalyze = async () => {
    if (!appState.code) return;

    setAppState(prev => ({ ...prev, isLoading: true, error: null, manualLine: null, callStack: [] }));

    try {
      const result = await analyzeZ80Code(appState.code);
      setAppState(prev => ({
        ...prev,
        isLoading: false,
        analysis: result,
        currentStepIndex: 0
      }));
    } catch (err: any) {
      setAppState(prev => ({
        ...prev,
        isLoading: false,
        error: err.message || "An unknown error occurred"
      }));
    }
  };

  const handleCheckLabel = (label: string): ReachabilityResult => {
     return checkLabelReachability(appState.code, label);
  };

  // Logic to find the next valid line of code (skipping comments/empty lines)
  const findNextInstructionLine = (startLine: number, lines: string[]): number | null => {
    for (let i = startLine; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (trimmed && !trimmed.startsWith(';') && !trimmed.includes('EQU')) {
        // If it's just a label "Label:", continue to next line
        if (trimmed.endsWith(':') && !trimmed.includes(' ')) {
           continue; 
        }
        return i + 1; // Return 1-based line number
      }
    }
    return null;
  };

  const handleStep = () => {
    // 1. MANUAL MODE STEPPING
    if (appState.manualLine !== null) {
       const lines = appState.code.split('\n');
       
       // Check current line content before moving
       const currentLineContent = lines[appState.manualLine - 1].trim();
       const cleanContent = currentLineContent.split(';')[0].trim();
       
       // Auto Step-Out on RET
       if (/^(RET|RETI|RETN)\b/i.test(cleanContent)) {
         handleStepOut();
         return;
       }
       
       // Check for Unconditional Jump in Manual Mode (JP label or JR label)
       // Matches: JP Label | JP NZ, Label (Conditional handled by falling through unless specific)
       // We only auto-jump unconditional ones here for simplicity, or we could handle user intent.
       // Regex for Unconditional: Start with JP/JR, whitespace, then NO comma until end or comment
       const jumpMatch = cleanContent.match(/^(?:JP|JR)\s+([^,;]+)$/i);
       
       if (jumpMatch) {
           const targetLabel = jumpMatch[1].trim(); 
           
           // A. Try Analysis Map first (if available) - Most accurate
           if (appState.analysis && appState.analysis.labels) {
               const targetLine = appState.analysis.labels[targetLabel.toUpperCase()];
               if (targetLine) {
                    setAppState(prev => ({ ...prev, manualLine: targetLine }));
                    return;
               }
           }

           // B. Scan file manually (Fallback)
           const labelRegex = new RegExp(`^\\s*${targetLabel}:`, 'i');
           for (let i = 0; i < lines.length; i++) {
               const raw = lines[i].split(';')[0];
               if (labelRegex.test(raw)) {
                   setAppState(prev => ({ ...prev, manualLine: i + 1 }));
                   return;
               }
           }
       }

       // Find next line (Default behavior for non-jumps or failed jumps)
       const nextLine = findNextInstructionLine(appState.manualLine, lines);
       
       if (nextLine) {
         setAppState(prev => ({ ...prev, manualLine: nextLine }));
       }
       return;
    }

    // 2. NORMAL FLOW STEPPING
    if (!appState.analysis) return;
    
    setAppState(prev => {
      const currentStep = prev.analysis!.steps[prev.currentStepIndex];
      let nextIndex = prev.currentStepIndex + 1;

      // Handle Jumps (Unconditional)
      if (currentStep.type === StepType.JUMP) {
           const isConditional = currentStep.operands.includes(',');
           if (!isConditional) {
               const targetLabel = currentStep.operands.trim().toUpperCase();
               const targetLine = prev.analysis!.labels[targetLabel];
               
               if (targetLine) {
                   // FIX: Find step >= targetLine (handles labels on separate lines from instruction)
                   const jumpStepIndex = prev.analysis!.steps.findIndex(s => s.lineNumber >= targetLine);
                   if (jumpStepIndex !== -1) {
                       nextIndex = jumpStepIndex;
                   }
               }
           }
      }

      // Safeguard bounds
      if (nextIndex < (prev.analysis?.steps.length || 0)) {
        return { ...prev, currentStepIndex: nextIndex };
      }
      return prev;
    });

    // Auto-scroll logic
    setTimeout(() => {
       const element = document.getElementById(`step-${appState.currentStepIndex}`); 
       if(element) element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };

  const handleStepIn = () => {
    // Determine the target label.
    let labelToFind = '';
    let currentLineNum = 0;

    const lines = appState.code.split('\n');

    if (appState.manualLine !== null) {
       // Manual Mode
       currentLineNum = appState.manualLine;
       const lineContent = lines[currentLineNum - 1].split(';')[0].trim();
       
       // Regex for CALL or Jump with condition: "CALL NZ, label" or "JP NZ, label" or just "CALL label"
       const match = lineContent.match(/(?:CALL|JP|JR)\s+(?:.*,\s*)?([A-Za-z0-9_]+)/i);
       
       if (match) {
         labelToFind = match[1].trim();
       } else {
         return; 
       }
    } else if (appState.analysis) {
       // Normal Flow Mode
       const currentStep = appState.analysis.steps[appState.currentStepIndex];
       currentLineNum = currentStep.lineNumber;
       
       if (currentStep.type === StepType.CALL || currentStep.type === StepType.JUMP) {
          const operands = currentStep.operands.split(',');
          labelToFind = operands[operands.length - 1].trim();
       } else {
          return;
       }
    }

    if (!labelToFind) return;

    // A. Use Analysis Map (Best)
    let foundLine = -1;
    if (appState.analysis && appState.analysis.labels[labelToFind.toUpperCase()]) {
        foundLine = appState.analysis.labels[labelToFind.toUpperCase()];
    } 
    else {
        // B. Manual Scan Fallback
        const labelRegex = new RegExp(`^\\s*${labelToFind}:`, 'i');
        for (let i = 0; i < lines.length; i++) {
            const cleanLine = lines[i].split(';')[0];
            if (labelRegex.test(cleanLine)) {
                foundLine = i + 1; 
                break;
            }
        }
    }

    if (foundLine !== -1) {
      // PUSH to Stack
      setAppState(prev => ({
        ...prev,
        callStack: [
          ...prev.callStack,
          {
            returnLine: currentLineNum,
            returnStepIndex: prev.currentStepIndex,
            subroutineName: labelToFind
          }
        ],
        manualLine: foundLine // Switch to manual mode at target
      }));
    } else {
      console.warn(`Label '${labelToFind}' not found.`);
    }
  };

  const handleStepOut = () => {
    if (appState.callStack.length === 0) return;

    setAppState(prev => {
       const newStack = [...prev.callStack];
       const frame = newStack.pop();
       
       if (!frame) return prev;

       // If we return, we return to the line AFTER the call.
       const lines = prev.code.split('\n');
       const nextLineAfterCall = findNextInstructionLine(frame.returnLine, lines);

       return {
         ...prev,
         callStack: newStack,
         manualLine: nextLineAfterCall || frame.returnLine, // Go to next line after the call
       };
    });
  };

  const handleReset = () => {
    setAppState(prev => ({ 
      ...prev, 
      currentStepIndex: 0, 
      manualLine: null,
      callStack: [] 
    }));
    setTimeout(() => {
        document.getElementById('step-0')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 100);
  };

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F10' || (e.key === 'ArrowRight' && e.ctrlKey)) {
        e.preventDefault();
        handleStep();
      }
      if (e.key === 'F11') {
        e.preventDefault();
        if (e.shiftKey) {
           handleStepOut();
        } else {
           handleStepIn();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [appState.analysis, appState.currentStepIndex, appState.manualLine, appState.callStack]);

  return (
    <div className="flex flex-col h-screen bg-[#111]">
      <Header />
      
      <main className="flex-1 flex overflow-hidden">
        <ControlPanel 
          appState={appState} 
          onFileUpload={handleFileUpload} 
          onStep={handleStep}
          onStepIn={handleStepIn}
          onStepOut={handleStepOut}
          onReset={handleReset}
          onAnalyze={handleAnalyze}
          onCheckLabel={handleCheckLabel}
        />
        
        <CodeViewer appState={appState} />
        
        <AnalysisPanel appState={appState} />
      </main>

      {/* Footer / Status Bar */}
      <footer className="h-6 bg-[#0078d7] text-white text-[10px] flex items-center px-4 justify-between select-none">
        <div className="flex gap-4">
          <span>MSX-DOS 2.20</span>
          <span>FREE MEM: 24KB</span>
          {appState.manualLine !== null && <span className="text-purple-300 font-bold">MODE: MANUAL DEBUG</span>}
        </div>
        <div>
          {appState.error && <span className="text-red-200 font-bold">ERROR: {appState.error}</span>}
          {!appState.error && appState.analysis && !appState.manualLine && <span>ANALYSIS COMPLETE</span>}
        </div>
      </footer>
    </div>
  );
};

export default App;
