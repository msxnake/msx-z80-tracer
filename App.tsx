import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { ControlPanel } from './components/ControlPanel';
import { CodeViewer } from './components/CodeViewer';
import { AnalysisPanel } from './components/AnalysisPanel';
import { AppState, AnalysisResult, StepType } from './types';
import { analyzeZ80Code } from './services/geminiService';

const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState>({
    code: '',
    fileName: null,
    isLoading: false,
    error: null,
    analysis: null,
    currentStepIndex: 0,
    peekLine: null,
  });

  const handleFileUpload = (content: string, fileName: string) => {
    setAppState(prev => ({
      ...prev,
      code: content,
      fileName: fileName,
      analysis: null,
      currentStepIndex: 0,
      peekLine: null,
      error: null
    }));
  };

  const handleAnalyze = async () => {
    if (!appState.code) return;

    setAppState(prev => ({ ...prev, isLoading: true, error: null, peekLine: null }));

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

  const handleStep = () => {
    if (!appState.analysis) return;
    
    // If we were peeking inside a subroutine, step just brings us back to the main trace view
    if (appState.peekLine !== null) {
      setAppState(prev => ({ ...prev, peekLine: null }));
      return;
    }

    setAppState(prev => {
      const nextIndex = prev.currentStepIndex + 1;
      if (nextIndex < (prev.analysis?.steps.length || 0)) {
        return { ...prev, currentStepIndex: nextIndex, peekLine: null };
      }
      return prev;
    });

    // Auto-scroll the analysis panel to keep current step in view
    const stepElement = document.getElementById(`step-${appState.currentStepIndex + 1}`);
    stepElement?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleStepIn = () => {
    const currentStep = appState.analysis?.steps[appState.currentStepIndex];
    if (!currentStep || currentStep.type !== StepType.CALL || !appState.code) return;

    // Extract label from operands. 
    // Example: "init_sprites" or "NZ, init_sprites"
    const operands = currentStep.operands.split(',');
    const label = operands[operands.length - 1].trim();

    if (!label) return;

    // Find the line number where "label:" is defined in the code
    const lines = appState.code.split('\n');
    let foundLine = -1;

    // Regex to match "label:" or "label equ" (case insensitive)
    // We strictly look for label followed by colon for subroutines
    const labelRegex = new RegExp(`^\\s*${label}:`, 'i');

    for (let i = 0; i < lines.length; i++) {
      // Remove comments for search check
      const cleanLine = lines[i].split(';')[0];
      if (labelRegex.test(cleanLine)) {
        foundLine = i + 1; // 1-based index
        break;
      }
    }

    if (foundLine !== -1) {
      setAppState(prev => ({ ...prev, peekLine: foundLine }));
    } else {
      // If label definition not found, maybe show a temporary error or just log
      console.warn(`Label definition for '${label}' not found.`);
    }
  };

  const handleReset = () => {
    setAppState(prev => ({ ...prev, currentStepIndex: 0, peekLine: null }));
    document.getElementById('step-0')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
        handleStepIn();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [appState.analysis, appState.currentStepIndex, appState.peekLine]);

  return (
    <div className="flex flex-col h-screen bg-[#111]">
      <Header />
      
      <main className="flex-1 flex overflow-hidden">
        <ControlPanel 
          appState={appState} 
          onFileUpload={handleFileUpload} 
          onStep={handleStep}
          onStepIn={handleStepIn}
          onReset={handleReset}
          onAnalyze={handleAnalyze}
        />
        
        <CodeViewer appState={appState} />
        
        <AnalysisPanel appState={appState} />
      </main>

      {/* Footer / Status Bar */}
      <footer className="h-6 bg-[#0078d7] text-white text-[10px] flex items-center px-4 justify-between select-none">
        <div className="flex gap-4">
          <span>MSX-DOS 2.20</span>
          <span>FREE MEM: 24KB</span>
        </div>
        <div>
          {appState.error && <span className="text-red-200 font-bold">ERROR: {appState.error}</span>}
          {!appState.error && appState.analysis && <span>ANALYSIS COMPLETE</span>}
        </div>
      </footer>
    </div>
  );
};

export default App;