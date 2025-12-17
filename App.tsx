
import React, { useState, useEffect, useRef } from 'react';
import { Header } from './components/Header';
import { ControlPanel } from './components/ControlPanel';
import { CodeViewer } from './components/CodeViewer';
import { AnalysisPanel } from './components/AnalysisPanel';
import { VdpViewer } from './components/VdpViewer';
import { AppState, AnalysisResult, StepType, NavigationSnapshot, Z80Flags, Z80Registers } from './types';
import { analyzeZ80Code, checkLabelReachability } from './services/geminiService';
import { simulateLine, simulateStepsAhead } from './services/z80Simulator';

const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState>({
    projectFiles: {},
    currentFileName: null,
    mainFileName: null,
    isLoading: false,
    error: null,
    analysis: null,
    currentStepIndex: 0,
    manualLine: null,
    callStack: [],
    history: [],
    liveRegisters: { a:0, b:0, c:0, d:0, e:0, h:0, l:0, sp: 0xF380 },
    liveFlags: { z: false, c: false, s: false },
    liveMemory: {},
    liveVDP: { vram: new Array(16384).fill(0), addressRegister: 0, writeLatch: false, registerLatch: 0 },
    isPlaying: false,
    isEditing: false,
    showVDP: false,
    breakpoints: new Map()
  });

  const playIntervalRef = useRef<number | null>(null);

  const handleProjectUpload = (files: Record<string, string>, mainFile: string) => {
    setAppState(prev => ({
      ...prev,
      projectFiles: files,
      currentFileName: mainFile,
      mainFileName: mainFile,
      analysis: null,
      currentStepIndex: 0,
      manualLine: null,
      callStack: [],
      history: [],
      error: null,
      liveVDP: { vram: new Array(16384).fill(0), addressRegister: 0, writeLatch: false, registerLatch: 0 },
      isPlaying: false,
      breakpoints: new Map()
    }));
  };

  const handleSelectFile = (fileName: string) => {
      setAppState(prev => ({ ...prev, currentFileName: fileName }));
  };

  const handleSetMain = (fileName: string) => {
      setAppState(prev => ({ ...prev, mainFileName: fileName }));
  };

  const handleToggleEdit = () => {
      setAppState(prev => ({ ...prev, isEditing: !prev.isEditing }));
  };
  
  const handleToggleVDP = () => {
      setAppState(prev => ({ ...prev, showVDP: !prev.showVDP }));
  };

  const handleCodeChange = (newCode: string) => {
      if (!appState.currentFileName) return;
      setAppState(prev => ({ 
          ...prev, 
          projectFiles: { ...prev.projectFiles, [prev.currentFileName!]: newCode } 
      }));
  };

  const handleAnalyze = async () => {
    if (!appState.mainFileName || !appState.projectFiles[appState.mainFileName]) {
        setAppState(prev => ({ ...prev, error: "Please select a Main file first." }));
        return;
    }

    setAppState(prev => ({ ...prev, isLoading: true, error: null, currentStepIndex: 0, manualLine: null }));

    try {
      const result = await analyzeZ80Code(appState.mainFileName, appState.projectFiles);
      setAppState(prev => ({
        ...prev,
        isLoading: false,
        analysis: result,
        currentStepIndex: 0
      }));
    } catch (err: any) {
      setAppState(prev => ({ ...prev, isLoading: false, error: err.message }));
    }
  };

  const performStep = () => {
      setAppState(prev => {
        const totalSteps = prev.analysis?.steps.length || 0;
        if (prev.currentStepIndex >= totalSteps - 1) return { ...prev, isPlaying: false };

        const nextIndex = prev.currentStepIndex + 1;
        const nextStep = prev.analysis!.steps[nextIndex];
        
        // Auto-switch file in viewer if it changes in execution
        return {
            ...prev,
            currentStepIndex: nextIndex,
            currentFileName: nextStep.fileName // SYNC VIEWER TO EXECUTION
        };
      });
  };

  useEffect(() => {
     if (appState.isPlaying) playIntervalRef.current = window.setInterval(performStep, 100);
     else if (playIntervalRef.current) { clearInterval(playIntervalRef.current); playIntervalRef.current = null; }
     return () => { if (playIntervalRef.current) clearInterval(playIntervalRef.current); };
  }, [appState.isPlaying]);

  const handleStep = () => { performStep(); };

  return (
    <div className="flex flex-col h-screen bg-[#111]">
      <Header />
      <main className="flex-1 flex overflow-hidden relative">
        <ControlPanel 
          appState={appState} 
          onProjectUpload={handleProjectUpload} 
          onSelectFile={handleSelectFile}
          onSetMain={handleSetMain}
          onStep={handleStep}
          onAnalyze={handleAnalyze}
          onTogglePlay={() => setAppState(p => ({ ...p, isPlaying: !p.isPlaying }))}
          onToggleEdit={handleToggleEdit}
          onToggleVDP={handleToggleVDP}
        />
        <CodeViewer 
           appState={appState} 
           onToggleBreakpoint={() => {}} 
           onCodeChange={handleCodeChange}
        />
        <AnalysisPanel appState={appState} />
        {appState.showVDP && <VdpViewer vdpState={appState.liveVDP} onClose={handleToggleVDP} />}
      </main>
      <footer className="h-6 bg-[#0078d7] text-white text-[10px] flex items-center px-4 justify-between">
        <div className="flex gap-4">
          <span>PROJECT: {Object.keys(appState.projectFiles).length} FILES</span>
          <span>MAIN: {appState.mainFileName}</span>
        </div>
      </footer>
    </div>
  );
};

export default App;
