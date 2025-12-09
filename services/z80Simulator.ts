
import { Z80Flags } from "../types";

// Helper to parse numerical values
const parseValue = (valStr: string): number | null => {
  if (!valStr) return null;
  valStr = valStr.trim().toUpperCase();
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

interface SimulationState {
  regA: number | null;
  flags: Z80Flags;
  memory: { [name: string]: number };
}

export const simulateLine = (
  lineCode: string, 
  currentState: SimulationState,
  symbolTable: { [label: string]: number }
): SimulationState => {
  const nextState = {
    regA: currentState.regA,
    flags: { ...currentState.flags },
    memory: { ...currentState.memory }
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
    const direct = parseValue(valStr);
    if (direct !== null) return direct;
    const upper = valStr.toUpperCase();
    if (symbolTable && symbolTable[upper] !== undefined) {
       return symbolTable[upper];
    }
    return null;
  };

  const updateZeroSign = (val: number) => {
      nextState.flags.z = (val & 0xFF) === 0;
      nextState.flags.s = (val & 0x80) !== 0; // Bit 7 set
  };

  // --- INSTRUCTION LOGIC ---

  // 1. LD (Load) - Flags usually preserved (except LD A, I/R)
  if (opcode === 'LD') {
     if (arg0 === 'A') {
        if (arg1.startsWith('(') && arg1.endsWith(')')) {
           const targetRaw = arg1.slice(1, -1).trim().toUpperCase();
           if (nextState.memory[targetRaw] !== undefined) {
              nextState.regA = nextState.memory[targetRaw];
           } else {
              nextState.regA = 0; // Read from unknown
           }
        } else {
           const val = resolveValue(arg1);
           if (val !== null) nextState.regA = val & 0xFF;
        }
     }
     else if (arg0.startsWith('(') && arg0.endsWith(')')) {
        const targetRaw = arg0.slice(1, -1).trim().toUpperCase();
        let valToWrite: number | null = null;
        if (arg1 === 'A') valToWrite = nextState.regA;
        else valToWrite = resolveValue(arg1);

        if (valToWrite !== null) {
           nextState.memory[targetRaw] = valToWrite & 0xFF;
        }
     }
  }

  // 2. CP (Compare) - A - n (Flags affected, A preserved)
  else if (opcode === 'CP') {
      const val = resolveValue(arg0);
      if (val !== null && nextState.regA !== null) {
          const result = nextState.regA - val;
          nextState.flags.z = (result === 0);
          nextState.flags.c = (nextState.regA < val);
          nextState.flags.s = (result & 0x80) !== 0;
          // N flag would be 1, but we don't track N yet
      }
  }

  // 3. INC
  else if (opcode === 'INC') {
      if (arg0 === 'A') {
         if (nextState.regA !== null) {
             nextState.regA = (nextState.regA + 1) & 0xFF;
             updateZeroSign(nextState.regA);
         }
      } else if (arg0.startsWith('(')) {
         const targetRaw = arg0.slice(1, -1).trim().toUpperCase();
         if (nextState.memory[targetRaw] !== undefined) {
             nextState.memory[targetRaw] = (nextState.memory[targetRaw] + 1) & 0xFF;
             updateZeroSign(nextState.memory[targetRaw]);
         }
      }
      // Note: INC does not affect C flag in Z80
  }

  // 4. DEC
  else if (opcode === 'DEC') {
      if (arg0 === 'A') {
         if (nextState.regA !== null) {
             nextState.regA = (nextState.regA - 1) & 0xFF;
             updateZeroSign(nextState.regA);
         }
      } else if (arg0.startsWith('(')) {
         const targetRaw = arg0.slice(1, -1).trim().toUpperCase();
         if (nextState.memory[targetRaw] !== undefined) {
             nextState.memory[targetRaw] = (nextState.memory[targetRaw] - 1) & 0xFF;
             updateZeroSign(nextState.memory[targetRaw]);
         }
      }
      // Note: DEC does not affect C flag in Z80
  }

  // 5. LOGIC OPS (AND, OR, XOR)
  // These reset Carry to 0 and update Z/S
  else if (opcode === 'XOR') {
     if (arg0 === 'A') {
        nextState.regA = 0;
        nextState.flags.z = true;
        nextState.flags.s = false;
        nextState.flags.c = false;
     } else {
         const val = resolveValue(arg0);
         if (val !== null && nextState.regA !== null) {
             nextState.regA = nextState.regA ^ val;
             updateZeroSign(nextState.regA);
             nextState.flags.c = false;
         }
     }
  }
  else if (opcode === 'OR') {
      if (arg0 === 'A') { 
          // OR A = checks A
          if (nextState.regA !== null) {
              updateZeroSign(nextState.regA);
              nextState.flags.c = false;
          }
      } else {
          const val = resolveValue(arg0);
          if (val !== null && nextState.regA !== null) {
              nextState.regA = nextState.regA | val;
              updateZeroSign(nextState.regA);
              nextState.flags.c = false;
          }
      }
  }
  else if (opcode === 'AND') {
      const val = resolveValue(arg0);
      if (val !== null && nextState.regA !== null) {
          nextState.regA = nextState.regA & val;
          updateZeroSign(nextState.regA);
          nextState.flags.c = false;
      }
  }

  // 6. ADD A, n
  else if (opcode === 'ADD' && arg0 === 'A') {
      const val = resolveValue(arg1);
      if (val !== null && nextState.regA !== null) {
          const res = nextState.regA + val;
          nextState.regA = res & 0xFF;
          nextState.flags.c = res > 255;
          updateZeroSign(nextState.regA);
      }
  }
  
  // 7. SUB n
  else if (opcode === 'SUB') {
      const val = resolveValue(arg0); // SUB n is effectively SUB A, n
      if (val !== null && nextState.regA !== null) {
          const res = nextState.regA - val;
          nextState.regA = res & 0xFF;
          nextState.flags.c = nextState.regA < val; // Borrow
          updateZeroSign(nextState.regA);
      }
  }
  
  // 8. SCF / CCF
  else if (opcode === 'SCF') {
      nextState.flags.c = true;
  }
  else if (opcode === 'CCF') {
      nextState.flags.c = !nextState.flags.c;
  }

  return nextState;
};
