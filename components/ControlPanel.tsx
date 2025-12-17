
import React, { useRef } from 'react';
import { FolderOpen, Cpu, Play, Pause, SkipForward, Monitor, Edit, Eye, FileCode, CheckCircle2 } from 'lucide-react';
import { AppState } from '../types';

interface ControlPanelProps {
  appState: AppState;
  onProjectUpload: (files: Record<string, string>, mainFile: string) => void;
  onSelectFile: (fileName: string) => void;
  onSetMain: (fileName: string) => void;
  onStep: () => void;
  onAnalyze: () => void;
  onTogglePlay: () => void;
  onToggleEdit: () => void;
  onToggleVDP: () => void;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({ 
  appState, onProjectUpload, onSelectFile, onSetMain, onStep, onAnalyze, onTogglePlay, onToggleEdit, onToggleVDP 
}) => {
  const dirInputRef = useRef<HTMLInputElement>(null);

  const handleDirChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    const fileMap: Record<string, string> = {};
    let firstAsm = "";

    for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file.name.endsWith('.asm') || file.name.endsWith('.z80')) {
            const content = await file.text();
            fileMap[file.name] = content;
            if (!firstAsm) firstAsm = file.name;
        }
    }
    
    if (Object.keys(fileMap).length > 0) {
        onProjectUpload(fileMap, firstAsm);
    }
  };

  const projectFileNames = Object.keys(appState.projectFiles);

  return (
    <div className="w-80 bg-[#111] border-r border-gray-800 flex flex-col h-full overflow-hidden">
      <div className="p-4 border-b border-gray-800 bg-[#1a1a1a]">
        <h2 className="text-[10px] font-bold text-gray-500 uppercase mb-3 tracking-widest">Project Files</h2>
        <input type="file" ref={dirInputRef} multiple className="hidden" onChange={handleDirChange} />
        
        <button 
           onClick={() => dirInputRef.current?.click()}
           className="w-full py-2 bg-blue-700/20 hover:bg-blue-700/40 text-blue-400 border border-blue-500/30 rounded flex items-center justify-center gap-2 text-xs font-bold transition-all mb-4"
        >
          <FolderOpen size={14} /> Open Project Folder
        </button>

        <div className="max-h-60 overflow-y-auto custom-scrollbar space-y-1">
            {projectFileNames.map(name => (
                <div 
                    key={name}
                    className={`group flex items-center justify-between p-2 rounded text-xs cursor-pointer transition-colors ${appState.currentFileName === name ? 'bg-blue-900/30 border border-blue-800' : 'hover:bg-gray-800'}`}
                    onClick={() => onSelectFile(name)}
                >
                    <div className="flex items-center gap-2 overflow-hidden">
                        <FileCode size={14} className={appState.mainFileName === name ? "text-yellow-500" : "text-gray-500"} />
                        <span className="truncate text-gray-300">{name}</span>
                    </div>
                    {appState.mainFileName === name ? (
                        <CheckCircle2 size={12} className="text-yellow-500" title="Main Entry" />
                    ) : (
                        <button 
                            onClick={(e) => { e.stopPropagation(); onSetMain(name); }}
                            className="opacity-0 group-hover:opacity-100 text-[9px] bg-gray-700 px-1 rounded text-gray-400 hover:text-white"
                        >
                            SET MAIN
                        </button>
                    )}
                </div>
            ))}
        </div>
      </div>

      <div className="p-4 flex-1 overflow-y-auto custom-scrollbar">
         <button
            onClick={onAnalyze}
            disabled={!appState.mainFileName || appState.isLoading}
            className="w-full bg-blue-600 hover:bg-blue-500 text-white py-3 rounded font-bold text-xs shadow-lg disabled:opacity-50 transition-all mb-4 flex items-center justify-center gap-2"
         >
            <Cpu size={16} /> {appState.analysis ? "RE-ANALYZE PROJECT" : "ANALYZE ENTRY POINT"}
         </button>

         <div className="grid grid-cols-2 gap-2 mb-4">
            <button onClick={onTogglePlay} disabled={!appState.analysis} className="bg-gray-800 p-3 rounded border border-gray-700 hover:border-blue-500 transition-all flex flex-col items-center gap-1">
                {appState.isPlaying ? <Pause size={20} className="text-red-500" /> : <Play size={20} className="text-green-500" />}
                <span className="text-[10px] font-bold">RUN</span>
            </button>
            <button onClick={onStep} disabled={!appState.analysis || appState.isPlaying} className="bg-gray-800 p-3 rounded border border-gray-700 hover:border-blue-500 transition-all flex flex-col items-center gap-1">
                <SkipForward size={20} className="text-blue-400" />
                <span className="text-[10px] font-bold">STEP</span>
            </button>
         </div>

         <button 
            onClick={onToggleVDP}
            className="w-full bg-gray-800 py-2 border border-gray-700 rounded text-[10px] font-bold text-gray-400 hover:text-white transition-all flex items-center justify-center gap-2 mb-2"
         >
            <Monitor size={14} /> VDP MONITOR
         </button>

         <button 
            onClick={onToggleEdit}
            className="w-full bg-gray-800 py-2 border border-gray-700 rounded text-[10px] font-bold text-gray-400 hover:text-white transition-all flex items-center justify-center gap-2"
         >
            {appState.isEditing ? <Eye size={14} /> : <Edit size={14} />} {appState.isEditing ? "VIEW MODE" : "EDIT ACTIVE FILE"}
         </button>
      </div>

      {appState.analysis && (
          <div className="p-4 bg-blue-900/10 border-t border-blue-900/30">
              <div className="text-[10px] font-bold text-blue-400 mb-1 uppercase">Execution Tracking</div>
              <div className="text-[9px] text-gray-500 truncate">
                  STEP {appState.currentStepIndex + 1} / {appState.analysis.steps.length}
              </div>
          </div>
      )}
    </div>
  );
};
