
import { Z80Flags, Z80Registers, VDPState } from "../types";
import { getMSXInfo } from "./msxContext";

// Helper to parse numerical values
const parseValue = (valStr: string): number | null => {
  if (!valStr) return null;
  valStr = valStr.trim().toUpperCase();

  // Handle simple multiplication (e.g. "4 * 8")
  if (valStr.includes('*')) {
      const parts = valStr.split('*');
      if (parts.length === 2) {
          const v1 = parseValue(parts[0]);
          const v2 = parseValue(parts[1]);
          if (v1 !== null && v2 !== null) return v1 * v2;
      }
  }

  try {
    if (valStr.startsWith('#')) return parseInt(valStr.substring(1), 16);
    if (valStr.startsWith('$')) return parseInt(valStr.substring(1), 16);
    if (valStr.startsWith('&H')) return parseInt(valStr.substring(2), 16);
    if (valStr.endsWith('H')) return parseInt(valStr.substring(0, valStr.length - 1), 16);
    if (valStr.endsWith('B')) return parseInt(valStr.substring(0, valStr.length - 1), 2);
    if (valStr.startsWith('%')) return parseInt(valStr.substring(1), 2);
    if (!isNaN(parseInt(valStr))) return parseInt(valStr);
  } catch (e) { return null; }
  return null;
};

export interface SimulationState {
  registers: Z80Registers;
  flags: Z80Flags;
  memory: { [name: string]: number };
  vdp: VDPState;
}

export const simulateLine = (
  lineCode: string, 
  currentState: SimulationState,
  symbolTable: { [label: string]: number },
  memoryMap?: { [address: number]: number } 
): SimulationState => {
  const nextState = {
    registers: { ...currentState.registers },
    flags: { ...currentState.flags },
    memory: { ...currentState.memory },
    vdp: { 
        vram: [...currentState.vdp.vram], 
        addressRegister: currentState.vdp.addressRegister,
        writeLatch: currentState.vdp.writeLatch,
        registerLatch: currentState.vdp.registerLatch
    }
  };

  const clean = lineCode.split(';')[0].trim();
  if (!clean) return nextState;

  // Extract Opcode
  let instr = clean;
  if (instr.includes(':')) {
    const parts = instr.split(':');
    if (parts[1]) instr = parts[1].trim();
    else return nextState; 
  }

  const match = instr.match(/^([A-Za-z]+)\s*(.*)$/);
  if (!match) return nextState;

  const opcode = match[1].toUpperCase();
  const operands = match[2];
  const args = operands.split(',').map(s => s.trim());
  const arg0 = args[0] ? args[0].toUpperCase() : '';
  const arg1 = args[1] ? args[1].toUpperCase() : '';

  const resolveValue = (valStr: string): number | null => {
    // 1. Try Direct Parse (Handles Hex, Dec, Bin, simple '*')
    const direct = parseValue(valStr);
    if (direct !== null) return direct;

    // --- MATH EXPRESSION HANDLING ---
    // Handle Addition "LABEL + 5" or "CHRTBL2 + #800"
    if (valStr.includes('+')) {
        const parts = valStr.split('+');
        let total = 0;
        let valid = true;
        for (const part of parts) {
            const val = resolveValue(part.trim());
            if (val === null) { valid = false; break; }
            total += val;
        }
        if (valid) return total & 0xFFFF;
    }

    // Handle Subtraction "LABEL - 5"
    // We check index > 0 to avoid interpreting negative numbers (handled by parseValue) as subtraction
    const minusIdx = valStr.indexOf('-');
    if (minusIdx > 0) {
        const left = valStr.substring(0, minusIdx).trim();
        const right = valStr.substring(minusIdx + 1).trim();
        const v1 = resolveValue(left);
        const v2 = resolveValue(right);
        if (v1 !== null && v2 !== null) return (v1 - v2) & 0xFFFF;
    }

    const upper = valStr.toUpperCase();
    
    // 2. Try Symbol Table (User defined labels)
    if (symbolTable && symbolTable[upper] !== undefined) {
       return symbolTable[upper];
    }

    // 3. Try MSX Knowledge Base (Standard BIOS/System constants)
    const msxInfo = getMSXInfo(upper);
    if (msxInfo) return msxInfo.address;

    // 4. Try Common Constants hardcoded if not in KB
    if (upper === 'CHRTBL2') return 0x0000;
    if (upper === 'NAMTBL2') return 0x1800;
    if (upper === 'CLRTBL2') return 0x2000;
    if (upper === 'SPRAT2') return 0x1B00;
    if (upper === 'SPRPAT2') return 0x3800;
    if (upper === 'TILE_PATTERN_BANK0') return 0x4000;

    return null;
  };

  const updateZeroSign = (val: number) => {
      nextState.flags.z = (val & 0xFF) === 0;
      nextState.flags.s = (val & 0x80) !== 0; // Bit 7 set
  };

  // Helper to set register by name string
  const setReg = (name: string, val: number) => {
      const v = val & 0xFF;
      switch(name) {
          case 'A': nextState.registers.a = v; break;
          case 'B': nextState.registers.b = v; break;
          case 'C': nextState.registers.c = v; break;
          case 'D': nextState.registers.d = v; break;
          case 'E': nextState.registers.e = v; break;
          case 'H': nextState.registers.h = v; break;
          case 'L': nextState.registers.l = v; break;
      }
  };

  const getReg = (name: string): number => {
      switch(name) {
          case 'A': return nextState.registers.a;
          case 'B': return nextState.registers.b;
          case 'C': return nextState.registers.c;
          case 'D': return nextState.registers.d;
          case 'E': return nextState.registers.e;
          case 'H': return nextState.registers.h;
          case 'L': return nextState.registers.l;
          default: return 0;
      }
  };

  // Helper for 16-bit registers
  const setPair = (pair: string, val: number) => {
      const high = (val >> 8) & 0xFF;
      const low = val & 0xFF;
      if (pair === 'HL') { nextState.registers.h = high; nextState.registers.l = low; }
      else if (pair === 'BC') { nextState.registers.b = high; nextState.registers.c = low; }
      else if (pair === 'DE') { nextState.registers.d = high; nextState.registers.e = low; }
      else if (pair === 'AF') { 
          nextState.registers.a = high; 
          // low byte is flags
          nextState.flags.z = (low & 0x40) !== 0;
          nextState.flags.s = (low & 0x80) !== 0;
          nextState.flags.c = (low & 0x01) !== 0;
      }
  };
  
  const getPair = (pair: string): number => {
      if (pair === 'HL') return (nextState.registers.h << 8) | nextState.registers.l;
      if (pair === 'BC') return (nextState.registers.b << 8) | nextState.registers.c;
      if (pair === 'DE') return (nextState.registers.d << 8) | nextState.registers.e;
      if (pair === 'AF') {
          let f = 0;
          if(nextState.flags.z) f |= 0x40;
          if(nextState.flags.s) f |= 0x80;
          if(nextState.flags.c) f |= 0x01;
          return (nextState.registers.a << 8) | f;
      }
      return 0;
  };

  // --- INSTRUCTION LOGIC ---

  // 1. LD (Load)
  if (opcode === 'LD') {
     const isReg8 = ['A','B','C','D','E','H','L'].includes(arg0);
     const isReg16 = ['BC','DE','HL','SP','IX','IY'].includes(arg0);

     if (isReg8) {
        if (['A','B','C','D','E','H','L'].includes(arg1)) {
            setReg(arg0, getReg(arg1));
        } else if (arg1.startsWith('(') && arg1.endsWith(')')) {
            const content = arg1.slice(1,-1).trim().toUpperCase();
            const addrName = content;
            if (nextState.memory[addrName] !== undefined) {
                 setReg(arg0, nextState.memory[addrName]);
            } else {
                 setReg(arg0, 0); 
            }
        } else {
            const val = resolveValue(arg1);
            if (val !== null) setReg(arg0, val);
        }
     }
     else if (isReg16) {
        if (arg0 === 'SP' && arg1 === 'HL') {
            nextState.registers.sp = getPair('HL');
        } else {
            const val = resolveValue(arg1);
            if (val !== null) {
                if (arg0 === 'SP') nextState.registers.sp = val & 0xFFFF;
                else setPair(arg0, val);
            }
        }
     }
     else if (arg0.startsWith('(') && arg0.endsWith(')')) {
        const targetRaw = arg0.slice(1, -1).trim().toUpperCase();
        let valToWrite: number | null = null;
        if (['A','B','C','D','E','H','L'].includes(arg1)) valToWrite = getReg(arg1);
        else valToWrite = resolveValue(arg1);

        if (valToWrite !== null) {
           nextState.memory[targetRaw] = valToWrite & 0xFF;
        }
     }
  }

  // 2. EX DE, HL
  else if (opcode === 'EX' && clean.replace(/\s/g,'').includes('DE,HL')) {
      const de = getPair('DE');
      const hl = getPair('HL');
      setPair('DE', hl);
      setPair('HL', de);
  }

  // 3. PUSH / POP
  else if (opcode === 'PUSH') {
      const val = getPair(arg0); // BC, DE, HL, AF
      // Decrement SP by 2
      nextState.registers.sp = (nextState.registers.sp - 2) & 0xFFFF;
      const sp = nextState.registers.sp;
      nextState.memory[`STACK:${sp}`] = (val & 0xFF); // Low
      nextState.memory[`STACK:${sp+1}`] = ((val >> 8) & 0xFF); // High
  }
  else if (opcode === 'POP') {
      const sp = nextState.registers.sp;
      const low = nextState.memory[`STACK:${sp}`] || 0;
      const high = nextState.memory[`STACK:${sp+1}`] || 0;
      const val = (high << 8) | low;
      
      setPair(arg0, val);
      nextState.registers.sp = (nextState.registers.sp + 2) & 0xFFFF;
  }

  // 4. CP (Compare A)
  else if (opcode === 'CP') {
      const val = resolveValue(arg0);
      if (val !== null) {
          const result = nextState.registers.a - val;
          nextState.flags.z = (result === 0);
          nextState.flags.c = (nextState.registers.a < val);
          nextState.flags.s = (result & 0x80) !== 0;
      }
  }

  // 5. INC / DEC
  else if (opcode === 'INC' || opcode === 'DEC') {
      const diff = opcode === 'INC' ? 1 : -1;

      if (['BC','DE','HL','SP'].includes(arg0)) {
          // 16-bit Inc/Dec
          if (arg0 === 'SP') nextState.registers.sp = (nextState.registers.sp + diff) & 0xFFFF;
          else {
              const current = getPair(arg0);
              setPair(arg0, (current + diff) & 0xFFFF);
          }
      } 
      else if (['A','B','C','D','E','H','L'].includes(arg0)) {
          const current = getReg(arg0);
          const newVal = (current + diff) & 0xFF;
          setReg(arg0, newVal);
          updateZeroSign(newVal);
      }
  }

  // 6. LOGIC OPS
  else if (opcode === 'XOR') {
     const val = resolveValue(arg0);
     if (val !== null) {
         nextState.registers.a = nextState.registers.a ^ val;
         updateZeroSign(nextState.registers.a);
         nextState.flags.c = false;
     }
  }
  else if (opcode === 'OR') {
      const val = resolveValue(arg0);
      if (val !== null) {
          nextState.registers.a = nextState.registers.a | val;
          updateZeroSign(nextState.registers.a);
          nextState.flags.c = false;
      }
  }
  else if (opcode === 'AND') {
      const val = resolveValue(arg0);
      if (val !== null) {
          nextState.registers.a = nextState.registers.a & val;
          updateZeroSign(nextState.registers.a);
          nextState.flags.c = false;
      }
  }

  // 7. MATH
  else if (opcode === 'ADD' && arg0 === 'A') {
      const val = resolveValue(arg1);
      if (val !== null) {
          const res = nextState.registers.a + val;
          nextState.registers.a = res & 0xFF;
          nextState.flags.c = res > 255;
          updateZeroSign(nextState.registers.a);
      }
  }
  else if (opcode === 'SUB') {
      const val = resolveValue(arg0); 
      if (val !== null) {
          const res = nextState.registers.a - val;
          nextState.registers.a = res & 0xFF;
          nextState.flags.c = nextState.registers.a < val;
          updateZeroSign(nextState.registers.a);
      }
  }
  
  // 8. FLAGS
  else if (opcode === 'SCF') {
      nextState.flags.c = true;
  }
  else if (opcode === 'CCF') {
      nextState.flags.c = !nextState.flags.c;
  }

  // --- VDP / MSX SPECIFIC OPS ---

  // 9. OUT (VDP Simulation)
  else if (opcode === 'OUT') {
     const portStr = arg0.replace('(', '').replace(')', '').trim();
     const val = ['A','B','C','D','E','H','L'].includes(arg1) ? getReg(arg1) : resolveValue(arg1);

     if (val !== null) {
        if (portStr === '$98' || portStr === '98H' || portStr === '152') {
             const vramAddr = nextState.vdp.addressRegister & 0x3FFF;
             nextState.vdp.vram[vramAddr] = val & 0xFF;
             nextState.vdp.addressRegister = (nextState.vdp.addressRegister + 1) & 0x3FFF;
             nextState.vdp.writeLatch = false;
        }
        else if (portStr === '$99' || portStr === '99H' || portStr === '153') {
             if (!nextState.vdp.writeLatch) {
                 nextState.vdp.registerLatch = val & 0xFF;
                 nextState.vdp.writeLatch = true;
             } else {
                 const high = val & 0xFF;
                 const low = nextState.vdp.registerLatch;
                 if ((high & 0xC0) === 0x40) {
                 } else {
                     const addr = ((high & 0x3F) << 8) | low;
                     nextState.vdp.addressRegister = addr;
                 }
                 nextState.vdp.writeLatch = false;
             }
        }
     }
  }

  // 10. BIOS CALLS (VRAM Hooks)
  else if (opcode === 'CALL') {
      const target = resolveValue(arg0);
      
      // WRTVRM (0x004D) - Write A to VRAM(HL)
      if (target === 0x004D) {
          const addr = getPair('HL') & 0x3FFF;
          const val = nextState.registers.a;
          nextState.vdp.vram[addr] = val;
      }
      
      // LDIRVM (0x005C) - Block Transfer RAM -> VRAM
      else if (target === 0x005C) {
          let src = getPair('HL');
          let dst = getPair('DE') & 0x3FFF;
          let len = getPair('BC');
          for (let i = 0; i < len; i++) {
               let val = 0;
               // Try reading from static Memory Map (ROM data usually)
               if (memoryMap && memoryMap[src + i] !== undefined) {
                   val = memoryMap[src + i];
               } else {
                   // Fallback: If memory map is missing data (e.g. invalid label resolution), write 0
                   val = 0; 
               }
               
               nextState.vdp.vram[(dst + i) & 0x3FFF] = val;
          }
      }
      
      // FILVRM (0x0056) - Fill VRAM
      else if (target === 0x0056) {
          let addr = getPair('HL') & 0x3FFF;
          let len = getPair('BC');
          const val = nextState.registers.a;
          for(let i=0; i<len; i++) {
              nextState.vdp.vram[(addr + i) & 0x3FFF] = val;
          }
      }
  }

  return nextState;
};

// NEW: Helper to find next executable line skipping directives
const findNextLine = (startLine: number, lines: string[]): number | null => {
  for (let i = startLine; i < lines.length; i++) {
    const raw = lines[i];
    const clean = raw.split(';')[0].trim();
    if (!clean) continue;
    if (/\b(EQU|ORG|INCLUDE|INCBIN|DS|DB|DW|DEFB|DEFW|DEFS|DEFM|MACRO|ENDM)\b/i.test(clean)) continue;
    if (clean.endsWith(':') && !clean.includes(' ')) continue;
    return i + 1;
  }
  return null;
};

// NEW: Recursive/Loop Simulation for "Step Over"
export const simulateStepsAhead = (
  startLine: number,
  initialState: SimulationState,
  lines: string[],
  symbolTable: { [label: string]: number },
  labels: { [label: string]: number },
  memoryMap: { [address: number]: number },
  maxSteps: number = 2000
): SimulationState => {
  let currentState = initialState;
  let currentLine = startLine;
  let steps = 0;
  let depth = 1; // We start "inside" the call (conceptually) or right at it.
  
  // If we are calling this function, we assume the instruction AT startLine is a CALL that we want to execute completely.
  // BUT the 'simulateLine' function processes the CALL instruction itself.
  // So first, we simulate the CALL instruction.
  
  // 1. Execute the CALL itself
  currentState = simulateLine(lines[currentLine - 1], currentState, symbolTable, memoryMap);
  
  // 2. Resolve where to go
  const lineContent = lines[currentLine - 1].split(';')[0].trim();
  const match = lineContent.match(/^CALL\s+(?:.*,\s*)?([A-Za-z0-9_]+)/i);
  let nextLine: number | null = null;
  
  if (match) {
     const label = match[1].trim().toUpperCase();
     // If it's a BIOS call, simulateLine already handled it. We are done.
     const msxInfo = getMSXInfo(label);
     const resolvedAddr = symbolTable[label];
     
     if (msxInfo || (resolvedAddr && getMSXInfo(resolvedAddr))) {
         // It was a BIOS call, state is updated.
         return currentState;
     }
     
     // It's a User Call. Find jump target.
     if (labels[label]) {
         nextLine = labels[label];
     }
  }
  
  if (!nextLine) return currentState; // Could not resolve target, treat as simple skip
  
  currentLine = nextLine;
  
  // 3. Loop until RET brings depth to 0
  while (steps < maxSteps && depth > 0 && currentLine !== null) {
      const raw = lines[currentLine - 1];
      const clean = raw.split(';')[0].trim();
      
      // Skip labels/comments/directives
      if (!clean || clean.endsWith(':') || /\b(EQU|ORG|DB|DW)\b/i.test(clean)) {
           currentLine = findNextLine(currentLine, lines) || 0;
           if(currentLine === 0) break;
           continue;
      }

      // Check Flow Control
      if (/^RET/i.test(clean)) {
          depth--;
          if (depth === 0) break;
          // Simple RET simulation: we don't have a real stack of return addresses in this mini-sim
          // We assume linear flow or simplistic structure for "Fast Forward".
          // In a real emulator we'd pop PC. Here we might get stuck if we don't know where to return.
          // LIMITATION: Without a real stack of line numbers, we can't truly return.
          // FAST FIX: If we hit RET, and we don't track stack, we stop simulation to avoid jumping to 0.
          break; 
      }
      else if (/^CALL/i.test(clean)) {
          // Nested call? We treat it as depth increase?
          // Or we just execute it via simulateLine (which handles BIOS calls)
          // If it's a user call, we won't jump into it recursively here to avoid complexity. 
          // We just execute 'simulateLine' which might do nothing for user calls.
      }
      
      currentState = simulateLine(raw, currentState, symbolTable, memoryMap);
      
      // Handle simple Jumps within the subroutine (Loops)
      if (/^DJNZ/i.test(clean)) {
           const bVal = currentState.registers.b; // simulateLine already decremented it? 
           // Wait, simulateLine handles INC/DEC/LD but not DJNZ decrement logic fully for PC?
           // simulateLine doesn't touch PC/Lines. It returns state.
           // We need to handle DJNZ jump logic here.
           const currentB = (currentState.registers.b - 1) & 0xFF;
           currentState.registers.b = currentB;
           if (currentB !== 0) {
               const target = clean.replace('DJNZ', '').trim();
               if (labels[target.toUpperCase()]) currentLine = labels[target.toUpperCase()];
               else currentLine = findNextLine(currentLine, lines) || 0;
               steps++;
               continue;
           }
      }
      else if (/^JP\s+/i.test(clean) || /^JR\s+/i.test(clean)) {
           // Simple unconditional jump support
           if (!clean.includes(',')) { // Unconditional
                const target = clean.replace(/^(JP|JR)/i, '').trim();
                if (labels[target.toUpperCase()]) {
                     currentLine = labels[target.toUpperCase()];
                     steps++;
                     continue;
                }
           }
           // Conditional jumps - tricky without full flag parsing helper here
           // For safety, we just fall through for conditionals in this basic fast-forward
      }

      currentLine = findNextLine(currentLine, lines) || 0;
      if (currentLine === 0) break;
      steps++;
  }
  
  return currentState;
};
