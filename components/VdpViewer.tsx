
import React, { useEffect, useRef, useState } from 'react';
import { VDPState } from '../types';
import { X, Grid, Image, Binary, RefreshCw, Ghost } from 'lucide-react';

interface VdpViewerProps {
  vdpState: VDPState;
  onClose: () => void;
}

export const VdpViewer: React.FC<VdpViewerProps> = ({ vdpState, onClose }) => {
  const [activeTab, setActiveTab] = useState<'SCREEN' | 'PATTERNS' | 'MEM' | 'SPRITES'>('SCREEN');
  const [forceUpdate, setForceUpdate] = useState(0); 
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  const PALETTE = [
    '#000000', '#000000', '#20C020', '#60E060', '#2020E0', '#4060E0', '#A02020', '#40C0E0',
    '#E02020', '#E06060', '#C0C020', '#C0C080', '#208020', '#C040A0', '#A0A0A0', '#FFFFFF',
  ];

  const parseColor = (hex: string) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return [r, g, b];
  };

  useEffect(() => {
    if (!canvasRef.current || activeTab === 'MEM' || activeTab === 'SPRITES') return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, canvasRef.current.width, canvasRef.current.height);

    const { vram } = vdpState;
    const PGT_BASE = 0x0000;
    const PCT_BASE = 0x2000;
    const PNT_BASE = 0x1800;

    if (activeTab === 'SCREEN') {
        const imgData = ctx.createImageData(256, 192);
        const data = imgData.data;

        for (let row = 0; row < 24; row++) {
            for (let col = 0; col < 32; col++) {
                const pntIndex = PNT_BASE + (row * 32) + col;
                const charCode = vram[pntIndex] || 0;
                const bank = Math.floor(row / 8); 
                const offset = (bank * 0x800) + (charCode * 8);
                
                for (let y = 0; y < 8; y++) {
                    const patternByte = vram[PGT_BASE + offset + y] || 0;
                    const colorByte = vram[PCT_BASE + offset + y] || 0;
                    const fg = parseColor(PALETTE[(colorByte >> 4) & 0x0F]);
                    const bg = parseColor(PALETTE[colorByte & 0x0F]);

                    for (let x = 0; x < 8; x++) {
                        const bit = (patternByte >> (7 - x)) & 1;
                        const pixelIdx = (((row * 8 + y) * 256) + (col * 8 + x)) * 4;
                        const color = bit ? fg : bg;
                        data[pixelIdx] = color[0];
                        data[pixelIdx + 1] = color[1];
                        data[pixelIdx + 2] = color[2];
                        data[pixelIdx + 3] = 255;
                    }
                }
            }
        }
        ctx.putImageData(imgData, 0, 0);
    } 
    else if (activeTab === 'PATTERNS') {
        const imgData = ctx.createImageData(256, 192);
        const data = imgData.data;

        for (let i = 0; i < 768; i++) {
             const bank = Math.floor(i / 256);
             const charCode = i % 256;
             const tileCol = i % 32;
             const tileRow = Math.floor(i / 32);
             const offset = (bank * 0x800) + (charCode * 8);

             for (let y = 0; y < 8; y++) {
                const patternByte = vram[PGT_BASE + offset + y] || 0;
                const colorByte = vram[PCT_BASE + offset + y] || 0;
                let fgIdx = (colorByte >> 4) & 0x0F;
                let bgIdx = colorByte & 0x0F;
                if (fgIdx === bgIdx) { fgIdx = 15; bgIdx = 4; }
                const fg = parseColor(PALETTE[fgIdx]);
                const bg = parseColor(PALETTE[bgIdx]);

                for (let x = 0; x < 8; x++) {
                    const bit = (patternByte >> (7 - x)) & 1;
                    const pixelIdx = (((tileRow * 8 + y) * 256) + (tileCol * 8 + x)) * 4;
                    const color = bit ? fg : bg;
                    data[pixelIdx] = color[0];
                    data[pixelIdx + 1] = color[1];
                    data[pixelIdx + 2] = color[2];
                    data[pixelIdx + 3] = 255;
                }
             }
        }
        ctx.putImageData(imgData, 0, 0);
    }
  }, [vdpState, activeTab, forceUpdate]);

  // Helper to render a single sprite pattern to a data URL
  const getSpritePreview = (patternIdx: number, colorIdx: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = 8;
    canvas.height = 8;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    const SPRPAT_BASE = 0x3800;
    const patternAddr = SPRPAT_BASE + (patternIdx * 8);
    const color = PALETTE[colorIdx & 0x0F] || '#FFFFFF';

    ctx.fillStyle = color;
    for (let y = 0; y < 8; y++) {
      const byte = vdpState.vram[patternAddr + y] || 0;
      for (let x = 0; x < 8; x++) {
        if ((byte >> (7 - x)) & 1) {
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    return canvas.toDataURL();
  };

  const renderSpritesTab = () => {
    const SAT_BASE = 0x1B00;
    const sprites = [];
    let stopProcessing = false;

    for (let i = 0; i < 32; i++) {
      const addr = SAT_BASE + (i * 4);
      const y = vdpState.vram[addr];
      const x = vdpState.vram[addr + 1];
      const pattern = vdpState.vram[addr + 2];
      const attributes = vdpState.vram[addr + 3];

      if (y === 208) stopProcessing = true;

      sprites.push({
        id: i,
        y: y,
        x: x,
        pattern: pattern,
        colorIdx: attributes & 0x0F,
        earlyClock: (attributes & 0x80) !== 0,
        isHidden: stopProcessing || y >= 192
      });
    }

    return (
      <div className="w-full h-full overflow-y-auto custom-scrollbar p-2">
        <div className="grid grid-cols-4 gap-2">
          {sprites.map(s => (
            <div key={s.id} className={`p-2 rounded border flex flex-col items-center gap-1 transition-all ${s.isHidden ? 'bg-gray-900/30 border-gray-800 opacity-40' : 'bg-gray-800 border-gray-700 hover:border-blue-500'}`}>
              <div className="text-[10px] text-gray-500 font-bold self-start">#{s.id}</div>
              <img src={getSpritePreview(s.pattern, s.colorIdx)} className="w-8 h-8 image-pixelated bg-black border border-gray-600 mb-1" style={{ imageRendering: 'pixelated' }} />
              <div className="text-[9px] font-mono leading-tight text-center">
                <div className="text-blue-300">X:{s.x} Y:{s.y}</div>
                <div className="text-gray-400">PAT:{s.pattern}</div>
              </div>
              {s.earlyClock && <div className="text-[8px] bg-red-900/50 text-red-300 px-1 rounded">EC</div>}
            </div>
          ))}
        </div>
        <div className="mt-4 p-2 bg-blue-900/20 border border-blue-800 rounded text-[10px] text-blue-300 italic">
          SAT at $1B00 | SPT at $3800. Sprites from Y=208 onwards are ignored by VDP.
        </div>
      </div>
    );
  };

  return (
    <div className="absolute inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center animate-fade-in p-4">
       <div className="bg-[#1a1a1a] rounded-lg shadow-2xl border border-gray-700 w-full max-w-2xl flex flex-col overflow-hidden max-h-[90vh]">
          <div className="bg-[#252526] p-3 flex justify-between items-center border-b border-gray-800">
             <div className="flex items-center gap-2 text-gray-200">
                <Image size={18} className="text-blue-400" />
                <h2 className="font-bold text-sm tracking-wide">VDP MONITOR (Screen 2)</h2>
             </div>
             <div className="flex gap-2">
                 <button onClick={() => setForceUpdate(n => n + 1)} className="text-gray-400 hover:text-white transition-colors p-1"><RefreshCw size={16} /></button>
                 <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors p-1"><X size={20} /></button>
             </div>
          </div>

          <div className="bg-[#111] p-2 flex gap-2 border-b border-gray-800">
              <button onClick={() => setActiveTab('SCREEN')} className={`px-3 py-1 text-xs rounded font-bold flex items-center gap-2 ${activeTab === 'SCREEN' ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-400'}`}><Image size={14} /> Screen</button>
              <button onClick={() => setActiveTab('PATTERNS')} className={`px-3 py-1 text-xs rounded font-bold flex items-center gap-2 ${activeTab === 'PATTERNS' ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-400'}`}><Grid size={14} /> Patterns</button>
              <button onClick={() => setActiveTab('SPRITES')} className={`px-3 py-1 text-xs rounded font-bold flex items-center gap-2 ${activeTab === 'SPRITES' ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-400'}`}><Ghost size={14} /> Sprites</button>
              <button onClick={() => setActiveTab('MEM')} className={`px-3 py-1 text-xs rounded font-bold flex items-center gap-2 ${activeTab === 'MEM' ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-400'}`}><Binary size={14} /> Mem</button>
          </div>

          <div className="flex-1 bg-[#0a0a0a] p-4 overflow-auto flex justify-center items-start min-h-[400px]">
              {activeTab === 'SPRITES' ? renderSpritesTab() : activeTab !== 'MEM' ? (
                  <canvas ref={canvasRef} width={256} height={192} className="image-pixelated w-[512px] h-[384px] border-2 border-gray-800 shadow-lg" style={{ imageRendering: 'pixelated' }} />
              ) : (
                  <div className="w-full font-mono text-[10px] text-gray-400">
                      <div className="grid grid-cols-[80px_1fr] gap-4">
                          {[...Array(64)].map((_, row) => {
                             const addr = row * 16;
                             const bytes = vdpState.vram.slice(addr, addr + 16);
                             return (
                                <React.Fragment key={addr}>
                                   <div className="text-blue-500 font-bold">${addr.toString(16).toUpperCase().padStart(4, '0')}</div>
                                   <div className="flex gap-2">
                                      {bytes.map((b, i) => <span key={i} className={b === 0 ? 'text-gray-800' : 'text-gray-300'}>{b.toString(16).toUpperCase().padStart(2, '0')}</span>)}
                                   </div>
                                </React.Fragment>
                             );
                          })}
                      </div>
                  </div>
              )}
          </div>
       </div>
    </div>
  );
};
