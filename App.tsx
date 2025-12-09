
import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { ControlPanel } from './components/ControlPanel';
import { CodeViewer } from './components/CodeViewer';
import { AnalysisPanel } from './components/AnalysisPanel';
import { AppState, AnalysisResult, StepType, ReachabilityResult, NavigationSnapshot, Z80Flags } from './types';
import { analyzeZ80Code, checkLabelReachability } from './services/geminiService';
import { simulateLine } from './services/z80Simulator';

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
    history: [],
    liveRegA: 0,
    liveFlags: { z: false, c: false, s: false },
    liveMemory: {}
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
      history: [],
      error: null,
      liveRegA: 0,
      liveFlags: { z: false, c: false, s: false },
      liveMemory: {}
    }));
  };

  const handleAnalyze = async () => {
    if (!appState.code) return;

    setAppState(prev => ({ 
        ...prev, isLoading: true, error: null, manualLine: null, 
        callStack: [], history: [], liveRegA: 0, liveFlags: { z: false, c: false, s: false }, liveMemory: {} 
    }));

    try {
      const result = await analyzeZ80Code(appState.code);
      
      const initialMem: { [name: string]: number } = {};
      result.initialVariables.forEach(v => {
          initialMem[v.name.toUpperCase()] = v.value;
      });

      setAppState(prev => ({
        ...prev,
        isLoading: false,
        analysis: result,
        currentStepIndex: 0,
        liveMemory: initialMem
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

  const findNextInstructionLine = (startLine: number, lines: string[]): number | null => {
    for (let i = startLine; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (trimmed && !trimmed.startsWith(';') && !trimmed.includes('EQU')) {
        if (trimmed.endsWith(':') && !trimmed.includes(' ')) {
           continue; 
        }
        return i + 1;
      }
    }
    return null;
  };

  const checkCondition = (cond: string, flags: Z80Flags): boolean => {
      const c = cond.toUpperCase();
      if (c === 'Z') return flags.z;
      if (c === 'NZ') return !flags.z;
      if (c === 'C') return flags.c;
      if (c === 'NC') return !flags.c;
      if (c === 'M') return flags.s; // Minus
      if (c === 'P') return !flags.s; // Plus
      return true; // Unconditional
  };

  const handleStep = () => {
    setAppState(prev => {
        // 1. SAVE HISTORY
        const snapshot: NavigationSnapshot = {
           currentStepIndex: prev.currentStepIndex,
           manualLine: prev.manualLine,
           callStack: prev.callStack,
           liveRegA: prev.liveRegA,
           liveFlags: { ...prev.liveFlags },
           liveMemory: { ...prev.liveMemory }
        };
        const newHistory = [...prev.history, snapshot].slice(-10);

        // 2. SIMULATE EXECUTION
        const lines = prev.code.split('\n');
        let lineToExecute = -1;
        
        if (prev.manualLine !== null) {
            lineToExecute = prev.manualLine;
        } else if (prev.analysis) {
            const step = prev.analysis.steps[prev.currentStepIndex];
            if (step) lineToExecute = step.lineNumber;
        }

        let newRegA = prev.liveRegA;
        let newFlags = { ...prev.liveFlags };
        let newMemory = { ...prev.liveMemory };

        if (lineToExecute !== -1 && prev.analysis) {
            const lineContent = lines[lineToExecute - 1];
            const result = simulateLine(
                lineContent, 
                { regA: prev.liveRegA, flags: prev.liveFlags, memory: prev.liveMemory },
                prev.analysis.symbolTable
            );
            newRegA = result.regA;
            newFlags = result.flags;
            newMemory = result.memory;
        }

        const nextStateBase = { 
            ...prev, 
            history: newHistory, 
            liveRegA: newRegA, 
            liveFlags: newFlags, 
            liveMemory: newMemory 
        };

        // 3. MOVE POINTER (Handling Conditional Jumps)
        
        // --- MANUAL MODE ---
        if (prev.manualLine !== null) {
           const currentLineContent = lines[prev.manualLine - 1].trim();
           const cleanContent = currentLineContent.split(';')[0].trim();
           
           if (/^(RET|RETI|RETN)\b/i.test(cleanContent)) {
             if (prev.callStack.length === 0) return nextStateBase;
             const newStack = [...prev.callStack];
             const frame = newStack.pop();
             if (!frame) return nextStateBase;
             const nextLineAfterCall = findNextInstructionLine(frame.returnLine, lines);
             return { ...nextStateBase, callStack: newStack, manualLine: nextLineAfterCall || frame.returnLine };
           }
           
           const jumpMatch = cleanContent.match(/^(?:JP|JR)\s+(.*)$/i);
           if (jumpMatch) {
               const operands = jumpMatch[1].split(',').map(s => s.trim());
               let targetLabel = '';
               let shouldJump = true;

               if (operands.length === 2) {
                   // Conditional: JP Z, Label
                   shouldJump = checkCondition(operands[0], prev.liveFlags); // Use PREV flags because simulateLine updated them for *after* this instruction, but JP tests flags *before* (actually JP doesn't change flags, CP does before it. But simulateLine executed the current line. Wait. CP sets flags. JP reads them. If the current line is JP, simulateLine does nothing to flags. So `newFlags` is correct).
                   // Actually, if current line is "JP Z", simulateLine preserves flags. So we can use newFlags.
                   targetLabel = operands[1];
               } else {
                   // Unconditional
                   targetLabel = operands[0];
               }

               if (shouldJump) {
                   if (prev.analysis && prev.analysis.labels) {
                       const targetLine = prev.analysis.labels[targetLabel.toUpperCase()];
                       if (targetLine) {
                            return { ...nextStateBase, manualLine: targetLine };
                       }
                   }
                   // Fallback regex lookup
                   const labelRegex = new RegExp(`^\\s*${targetLabel}:`, 'i');
                   for (let i = 0; i < lines.length; i++) {
                       const raw = lines[i].split(';')[0];
                       if (labelRegex.test(raw)) {
                           return { ...nextStateBase, manualLine: i + 1 };
                       }
                   }
               }
               // If shouldJump is false, we just fall through to next line
           }

           const nextLine = findNextInstructionLine(prev.manualLine, lines);
           if (nextLine) return { ...nextStateBase, manualLine: nextLine };
           return nextStateBase;
        }

        // --- ANALYSIS MODE ---
        if (!prev.analysis) return prev;
        const currentStep = prev.analysis!.steps[prev.currentStepIndex];
        let nextIndex = prev.currentStepIndex + 1;

        if (currentStep.type === StepType.JUMP) {
            const parts = currentStep.operands.split(',').map(s => s.trim());
            let targetLabel = '';
            let shouldJump = true;

            if (parts.length === 2) {
                // Conditional
                shouldJump = checkCondition(parts[0], prev.liveFlags); // Check Flags
                targetLabel = parts[1];
            } else {
                targetLabel = parts[0];
            }

            if (shouldJump) {
                const targetLabelUpper = targetLabel.toUpperCase();
                const targetLine = prev.analysis!.labels[targetLabelUpper];
                if (targetLine) {
                    const jumpStepIndex = prev.analysis!.steps.findIndex(s => s.lineNumber >= targetLine);
                    if (jumpStepIndex !== -1) {
                        nextIndex = jumpStepIndex;
                    }
                }
            }
        }

        if (nextIndex < (prev.analysis?.steps.length || 0)) {
            return { ...nextStateBase, currentStepIndex: nextIndex };
        }
        return nextStateBase;
    });

    setTimeout(() => {
       const element = document.getElementById(`step-${appState.currentStepIndex}`); 
       if(element) element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };

  const handleStepIn = () => {
    let labelToFind = '';
    let currentLineNum = 0;

    const lines = appState.code.split('\n');

    if (appState.manualLine !== null) {
       currentLineNum = appState.manualLine;
       const lineContent = lines[currentLineNum - 1].split(';')[0].trim();
       const match = lineContent.match(/(?:CALL|JP|JR)\s+(?:.*,\s*)?([A-Za-z0-9_]+)/i);
       if (match) labelToFind = match[1].trim();
       else return; 
    } else if (appState.analysis) {
       const currentStep = appState.analysis.steps[appState.currentStepIndex];
       currentLineNum = currentStep.lineNumber;
       if (currentStep.type === StepType.CALL || currentStep.type === StepType.JUMP) {
          const operands = currentStep.operands.split(',');
          labelToFind = operands[operands.length - 1].trim();
       } else return;
    }

    if (!labelToFind) return;

    let foundLine = -1;
    if (appState.analysis && appState.analysis.labels[labelToFind.toUpperCase()]) {
        foundLine = appState.analysis.labels[labelToFind.toUpperCase()];
    } 
    else {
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
      setAppState(prev => ({
        ...prev,
        history: [...prev.history, {
            currentStepIndex: prev.currentStepIndex,
            manualLine: prev.manualLine,
            callStack: prev.callStack,
            liveRegA: prev.liveRegA,
            liveFlags: { ...prev.liveFlags },
            liveMemory: { ...prev.liveMemory }
        }].slice(-10),
        callStack: [
          ...prev.callStack,
          {
            returnLine: currentLineNum,
            returnStepIndex: prev.currentStepIndex,
            subroutineName: labelToFind
          }
        ],
        manualLine: foundLine
      }));
    }
  };

  const handleStepOut = () => {
    if (appState.callStack.length === 0) return;

    setAppState(prev => {
       const snapshot: NavigationSnapshot = {
           currentStepIndex: prev.currentStepIndex,
           manualLine: prev.manualLine,
           callStack: prev.callStack,
           liveRegA: prev.liveRegA,
           liveFlags: { ...prev.liveFlags },
           liveMemory: { ...prev.liveMemory }
       };
       const newHistory = [...prev.history, snapshot].slice(-10);

       const newStack = [...prev.callStack];
       const frame = newStack.pop();
       if (!frame) return prev;

       const lines = prev.code.split('\n');
       const nextLineAfterCall = findNextInstructionLine(frame.returnLine, lines);

       return {
         ...prev,
         history: newHistory,
         callStack: newStack,
         manualLine: nextLineAfterCall || frame.returnLine, 
       };
    });
  };

  const handleUndo = () => {
    setAppState(prev => {
        if (prev.history.length === 0) return prev;
        
        const previousState = prev.history[prev.history.length - 1];
        const newHistory = prev.history.slice(0, -1);
        
        return {
            ...prev,
            history: newHistory,
            currentStepIndex: previousState.currentStepIndex,
            manualLine: previousState.manualLine,
            callStack: previousState.callStack,
            liveRegA: previousState.liveRegA,
            liveFlags: previousState.liveFlags,
            liveMemory: previousState.liveMemory
        };
    });
  };

  const handleReset = () => {
    setAppState(prev => {
        const initialMem: { [name: string]: number } = {};
        if (prev.analysis) {
             prev.analysis.initialVariables.forEach(v => {
                initialMem[v.name.toUpperCase()] = v.value;
             });
        }

        return { 
          ...prev, 
          currentStepIndex: 0, 
          manualLine: null,
          callStack: [],
          history: [],
          liveRegA: 0,
          liveFlags: { z: false, c: false, s: false },
          liveMemory: initialMem
        };
    });
    setTimeout(() => {
        document.getElementById('step-0')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 100);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'z' && e.ctrlKey) {
          e.preventDefault();
          handleUndo();
          return;
      }
      if (e.key === 'F10' || (e.key === 'ArrowRight' && e.ctrlKey)) {
        e.preventDefault();
        handleStep();
      }
      if (e.key === 'F11') {
        e.preventDefault();
        if (e.shiftKey) handleStepOut();
        else handleStepIn();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [appState]);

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
          onUndo={handleUndo}
          onReset={handleReset}
          onAnalyze={handleAnalyze}
          onCheckLabel={handleCheckLabel}
        />
        <CodeViewer appState={appState} />
        <AnalysisPanel appState={appState} />
      </main>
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
