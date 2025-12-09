
import { AnalysisResult, StepType, ExecutionStep, MemoryVariable, ReachabilityResult, Constant } from "../types";

// Helper to sanitize operands
const cleanOperands = (ops: string) => ops.split(';')[0].trim();

// Helper to parse numerical values from ASM strings (e.g., #FF, $FF, 255, 0FFh)
const parseValue = (valStr: string): number | null => {
  if (!valStr) return null;
  valStr = valStr.trim().toUpperCase();
  
  // Handle specific suffixes/prefixes
  try {
    if (valStr.startsWith('#')) return parseInt(valStr.substring(1), 16);
    if (valStr.startsWith('$')) return parseInt(valStr.substring(1), 16);
    if (valStr.startsWith('&H')) return parseInt(valStr.substring(2), 16); // BASIC style
    if (valStr.endsWith('H')) return parseInt(valStr.substring(0, valStr.length - 1), 16);
    
    // Binary
    if (valStr.endsWith('B')) return parseInt(valStr.substring(0, valStr.length - 1), 2);
    if (valStr.startsWith('%')) return parseInt(valStr.substring(1), 2);

    if (!isNaN(parseInt(valStr))) return parseInt(valStr);
  } catch (e) {
    return null;
  }
  return null;
};

export const checkLabelReachability = (code: string, targetLabel: string): ReachabilityResult => {
  const lines = code.split('\n');
  const target = targetLabel.trim().toUpperCase();
  
  const labelMap: { [label: string]: number } = {};
  const instructions: { line: number, opcode: string, targetLabel?: string }[] = [];
  
  let startLine = 1;
  let initLabel = '';

  // 1. Build Label Map & Instruction List
  lines.forEach((line, index) => {
    const lineNum = index + 1;
    const clean = line.split(';')[0].trim();
    if (!clean) return;

    // Header Detection (MSX)
    if (line.toUpperCase().includes('DB "AB"') || line.toUpperCase().includes("DB 'AB'")) {
         for(let i = 1; i <= 5; i++) {
             const nextLine = lines[index + i];
             if(!nextLine) break;
             const dwMatch = nextLine.match(/DW\s+([a-zA-Z0-9_]+)/i);
             if (dwMatch) {
               initLabel = dwMatch[1].toUpperCase();
               break;
             }
         }
    }

    // Label Def
    const parts = clean.match(/^([a-zA-Z0-9_]+:)?\s*([a-zA-Z0-9_]+)?\s*(.*)?$/);
    if (parts) {
       let labelPart = parts[1] ? parts[1].replace(':', '').trim().toUpperCase() : null;
       let opcode = parts[2] ? parts[2].toUpperCase() : null;
       const operands = parts[3] ? parts[3].trim() : '';

       // Handle "VAR EQU VAL" format where VAR is labelPart if matched loosely
       if (!labelPart && opcode && operands) {
          const firstWord = operands.split(/\s+/)[0].toUpperCase();
          if (['EQU', 'DB', 'DW', 'DS'].includes(firstWord)) {
             labelPart = parts[2]?.toUpperCase() || null;
             opcode = firstWord;
          }
       }

       if (labelPart) {
         labelMap[labelPart] = lineNum;
       }
       
       if (opcode && !['EQU', 'DB', 'DW', 'DS', 'ORG'].includes(opcode)) {
          // It's an instruction
          let jumpTarget = undefined;
          
          if (['JP', 'JR', 'CALL', 'DJNZ'].includes(opcode)) {
             // Extract label from operands (handling conditions like "NZ, label")
             const opParts = operands.split(',');
             jumpTarget = opParts[opParts.length - 1].trim().toUpperCase();
          }

          instructions.push({ line: lineNum, opcode, targetLabel: jumpTarget });
       }
    }
  });

  // Determine Entry Point
  if (initLabel && labelMap[initLabel]) {
    startLine = labelMap[initLabel];
  }

  const targetLine = labelMap[target];

  // 2. Scan for references (Data usage)
  let referenceCount = 0;
  lines.forEach(line => {
     const clean = line.split(';')[0].toUpperCase();
     // Simple regex to see if label appears in operands
     if (clean.includes(target) && !clean.startsWith(target + ':')) {
        referenceCount++;
     }
  });

  if (!targetLine) {
    return { isReachable: false, status: 'NOT_FOUND', tracePath: [], referenceCount, labelLine: -1 };
  }

  // 3. Graph Traversal (BFS)
  const queue: { line: number, path: string[] }[] = [{ line: startLine, path: ['Start'] }];
  const visited = new Set<number>();
  let foundPath: string[] = [];
  let isReachable = false;

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current.line)) continue;
    visited.add(current.line);

    // Check if we hit the target
    if (current.line === targetLine) {
       isReachable = true;
       foundPath = [...current.path, target];
       break;
    }

    // Find instruction at this line
    const instr = instructions.find(i => i.line === current.line);
    
    // Add Labels found at this line to path if meaningful
    const labelAtThisLine = Object.keys(labelMap).find(key => labelMap[key] === current.line);
    const newPath = labelAtThisLine ? [...current.path, labelAtThisLine] : current.path;

    if (instr) {
       // Logic for next lines
       const nextLineIndex = instructions.findIndex(i => i.line > current.line);
       const nextInstructionLine = nextLineIndex !== -1 ? instructions[nextLineIndex].line : null;

       // Branching Logic
       if (instr.opcode === 'JP' || instr.opcode === 'JR') {
          // Unconditional?
          const isConditional = lines[instr.line - 1].toUpperCase().includes(','); // crude check for "JP NZ, label"
          
          if (instr.targetLabel && labelMap[instr.targetLabel]) {
             queue.push({ line: labelMap[instr.targetLabel], path: newPath });
          }
          
          // If conditional, flow also goes to next
          if (isConditional && nextInstructionLine) {
             queue.push({ line: nextInstructionLine, path: newPath });
          }
       } 
       else if (instr.opcode === 'CALL') {
          // Flow goes to target
          if (instr.targetLabel && labelMap[instr.targetLabel]) {
             queue.push({ line: labelMap[instr.targetLabel], path: newPath });
          }
          // AND flow returns to next line (assuming RET)
          if (nextInstructionLine) {
             queue.push({ line: nextInstructionLine, path: newPath });
          }
       }
       else if (instr.opcode === 'RET' || instr.opcode === 'RETI' || instr.opcode === 'RETN') {
          // End of this branch (returns to caller, which is handled by the CALL edge adding next line)
       } 
       else {
          // Normal instruction, flow to next
          if (nextInstructionLine) {
             queue.push({ line: nextInstructionLine, path: newPath });
          }
       }
    } else {
       // No instruction here (maybe just a label or data), move to next physical instruction
       const nextLineIndex = instructions.findIndex(i => i.line > current.line);
       if (nextLineIndex !== -1) {
          queue.push({ line: instructions[nextLineIndex].line, path: newPath });
       }
    }
  }

  let status: ReachabilityResult['status'] = 'DEAD_CODE';
  if (isReachable) status = 'EXECUTED';
  else if (referenceCount > 0) status = 'REFERENCED';

  return {
    isReachable,
    status,
    tracePath: foundPath.length > 5 ? ['...', ...foundPath.slice(-4)] : foundPath,
    referenceCount,
    labelLine: targetLine
  };
};

export const analyzeZ80Code = async (code: string): Promise<AnalysisResult> => {
  return new Promise((resolve) => {
    setTimeout(() => {
      const lines = code.split('\n');
      const steps: ExecutionStep[] = [];
      const bugs: string[] = [];
      const labelToLineMap: { [key: string]: number } = {};
      
      // Variable tracking
      // We store keys in UPPERCASE to be case-insensitive during lookup
      const variables: { [name: string]: number } = {}; // UpperName -> Address
      const variableOriginalNames: { [name: string]: string } = {}; // UpperName -> Original Name (for display)
      const initialVarValues: { [name: string]: number } = {}; // UpperName -> Initial Value (if DB)
      
      // Constants tracking (EQU values that are NOT RAM variables)
      const definedConstants: { [name: string]: number } = {}; // UpperName -> Value

      let startLine = 0;
      let initLabel = '';

      // --- PASS 1: Symbol Table, Address Counting & Variable Detection ---
      
      let currentAddress = 0; // Tracks the PC/ORG
      
      lines.forEach((line, index) => {
        const lineNumber = index + 1;
        let clean = line.trim();
        
        // Remove comments for parsing
        const commentIndex = clean.indexOf(';');
        if (commentIndex !== -1) {
          clean = clean.substring(0, commentIndex).trim();
        }

        if (!clean) return;

        // 1. Detect Header (MSX)
        if (line.toUpperCase().includes('DB "AB"') || line.toUpperCase().includes("DB 'AB'")) {
          // Look ahead for start address
           for(let i = 1; i <= 5; i++) {
             const nextLine = lines[index + i];
             if(!nextLine) break;
             const dwMatch = nextLine.match(/DW\s+([a-zA-Z0-9_]+)/i);
             if (dwMatch) {
               initLabel = dwMatch[1].toUpperCase();
               break;
             }
          }
        }

        // 2. Parse Line Structure: [Label:] [Opcode] [Operands]
        // Regex handles: "Label:", "Label: Opcode", "  Opcode", "Label EQU Val"
        const parts = clean.match(/^([a-zA-Z0-9_]+:)?\s*([a-zA-Z0-9_]+)?\s*(.*)?$/);
        
        if (!parts) return;

        let labelPart = parts[1] ? parts[1].replace(':', '').trim() : null;
        let opcodePart = parts[2] ? parts[2].toUpperCase() : null;
        let operandPart = parts[3] ? parts[3].trim() : '';

        // --- ENHANCED LABEL DETECTION ---
        // Handle case where label has no colon, e.g. "VAR EQU #C000" or "VAR DB 0"
        // The regex captures "VAR" as opcodePart and "EQU #C000" as operandPart.
        if (!labelPart && opcodePart && operandPart) {
           const firstWord = operandPart.split(/\s+/)[0].toUpperCase();
           // If the 'operand' starts with a definition directive, the 'opcode' was actually a label
           if (['EQU', 'DB', 'DW', 'DS', 'DEFB', 'DEFW', 'DEFS', 'DEFM'].includes(firstWord)) {
              labelPart = parts[2]; // Treat the original 2nd group as label
              opcodePart = firstWord;
              operandPart = operandPart.substring(firstWord.length).trim();
           }
        }

        // Handle Label Definition
        if (labelPart) {
          const normLabel = labelPart.toUpperCase();
          variableOriginalNames[normLabel] = labelPart;
          labelToLineMap[normLabel] = lineNumber;
          
          // Check if it's an EQU (Variable definition by constant)
          // Handle "MYVAR EQU $C000" or "MYVAR: EQU $C000"
          if (opcodePart === 'EQU') {
             const val = parseValue(operandPart);
             if (val !== null) {
                variables[normLabel] = val; // Store ALL variables/constants in symbol table
                definedConstants[normLabel] = val; // Track as potential constant
             }
             return; // EQU doesn't consume memory space
          }

          variables[normLabel] = currentAddress;
          
          // If current address is in RAM range (e.g. >= 0x8000 for standard MSX RAM or user defined area)
          if (currentAddress >= 0x8000) {
            // If it's a DB, we can capture initial value
            if (opcodePart === 'DB' || opcodePart === 'DEFB') {
               const val = parseValue(operandPart.split(',')[0]);
               if (val !== null) initialVarValues[normLabel] = val;
            }
          }
        }

        // Handle Address Advance
        if (opcodePart === 'ORG') {
          const val = parseValue(operandPart);
          if (val !== null) currentAddress = val;
        } else if (opcodePart === 'DB' || opcodePart === 'DEFB' || opcodePart === 'DEFM') {
          // Count bytes (commas + 1) or string length
          if (operandPart.includes('"') || operandPart.includes("'")) {
             currentAddress += Math.max(0, operandPart.length - 2); 
          } else {
             currentAddress += operandPart.split(',').length;
          }
        } else if (opcodePart === 'DW' || opcodePart === 'DEFW') {
          currentAddress += (operandPart.split(',').length * 2);
        } else if (opcodePart === 'DS' || opcodePart === 'DEFS' || opcodePart === 'RMB') { // RMB is common in some assemblers
          const count = parseValue(operandPart);
          if (count !== null) currentAddress += count;
        } else if (opcodePart && opcodePart !== 'EQU') {
           // Standard instruction estimate (1-4 bytes usually). 
           currentAddress += 2; 
        }
      });

      if (initLabel && labelToLineMap[initLabel]) {
        startLine = labelToLineMap[initLabel];
      }

      // --- PASS 2: Instruction Parsing & Simulation ---
      let idCounter = 1;
      let regA: number | null = 0; // Accumulator
      
      lines.forEach((line, index) => {
        const lineNumber = index + 1;
        
        if (initLabel && lineNumber < startLine) return;

        const raw = line.trim();
        if (!raw || raw.startsWith(';')) return;

        const parts = raw.split(';');
        const contentPart = parts[0].trim();
        const commentPart = parts[1] ? parts[1].trim() : '';

        // Extract instruction vs label
        let instructionStr = contentPart;
        if (contentPart.includes(':')) {
           const splitLabel = contentPart.split(':');
           if (splitLabel[1] && splitLabel[1].trim().length > 0) {
             instructionStr = splitLabel[1].trim();
           } else {
             // Just a label on this line
             return; 
           }
        }

        const match = instructionStr.match(/^([A-Za-z]+)\s*(.*)$/);
        
        if (match) {
          const opcode = match[1].toUpperCase();
          const operands = cleanOperands(match[2]);

          let type = StepType.INSTRUCTION;
          let description = commentPart || `Execute ${opcode}`;
          
          let memoryChange: { name: string; value: number; address?: string } | null = null;

          // --- LOGIC: Simulation & Step Classification ---

          // 1. Track Accumulator (LD A, n)
          if (opcode === 'LD') {
             const args = operands.split(',').map(s => s.trim());
             const arg0 = args[0].toUpperCase();
             const arg1 = args[1] ? args[1] : ''; 
             const arg1Upper = arg1.toUpperCase();

             if (arg0 === 'A' && arg1) {
               const val = parseValue(arg1);
               if (val !== null) {
                 regA = val;
                 description = `A = ${val} ($${val.toString(16).toUpperCase().padStart(2, '0')})`;
               } else if (arg1.startsWith('(') && arg1.endsWith(')')) {
                  regA = null; 
               }
             }
             
             if (args[0].startsWith('(') && args[0].endsWith(')')) {
               const rawTarget = args[0].slice(1, -1).trim();
               const normTarget = rawTarget.toUpperCase();
               
               let valueToWrite: number | null = null;
               
               if (arg1Upper === 'A' && regA !== null) {
                 valueToWrite = regA;
               } else {
                 valueToWrite = parseValue(arg1);
               }

               if (valueToWrite !== null) {
                 const knownAddress = variables[normTarget];
                 const isRawAddress = parseValue(rawTarget) !== null;

                 if (knownAddress || !isRawAddress) {
                   const finalName = (knownAddress && variableOriginalNames[normTarget]) 
                                      ? variableOriginalNames[normTarget] 
                                      : rawTarget;
                   
                   memoryChange = {
                     name: finalName,
                     value: valueToWrite,
                     address: knownAddress ? `$${knownAddress.toString(16).toUpperCase()}` : undefined
                   };
                   description = `RAM [${finalName}] = $${valueToWrite.toString(16).toUpperCase().padStart(2, '0')}`;
                 }
               }
             }
          }

          // 2. Track INC/DEC on memory
          if ((opcode === 'INC' || opcode === 'DEC') && operands.startsWith('(') && operands.endsWith(')')) {
             const rawTarget = operands.slice(1, -1).trim();
             const normTarget = rawTarget.toUpperCase();
             const knownAddress = variables[normTarget];
             
             const finalName = (knownAddress && variableOriginalNames[normTarget]) 
                                ? variableOriginalNames[normTarget] 
                                : rawTarget;

             memoryChange = {
                name: finalName,
                value: opcode === 'INC' ? 1 : 0, 
                address: knownAddress ? `$${knownAddress.toString(16).toUpperCase()}` : undefined
             };
             description = `${opcode} [${finalName}] (Value Modified)`;
          }

          // Flow Control Classification
          if (opcode === 'CALL') {
            type = StepType.CALL;
            description = commentPart || `Call subroutine ${operands}`;
          } else if (['JP', 'JR'].includes(opcode)) {
             if (operands === '$') {
               type = StepType.INFINITE_LOOP;
               description = "Infinite Loop (Wait for interrupt)";
               bugs.push(`Infinite Loop detected at line ${lineNumber}`);
             } else {
               type = StepType.JUMP;
               description = commentPart || `Jump to ${operands}`;
             }
          } else if (['RET', 'RETI', 'RETN'].includes(opcode)) {
            type = StepType.RETURN;
            description = commentPart || "Return from subroutine";
          } else if (['DJNZ', 'LDIR', 'LDDR', 'CPIR', 'CPDR'].includes(opcode)) {
            type = StepType.LOOP;
            description = commentPart || "Loop instruction";
          }

          if (opcode === 'POP' && !operands) {
             type = StepType.BUG_WARNING;
             bugs.push(`Line ${lineNumber}: POP requires an operand`);
          }

          steps.push({
            id: idCounter++,
            lineNumber: lineNumber,
            opcode,
            operands,
            type,
            description,
            riskLevel: type === StepType.BUG_WARNING ? 'HIGH' : undefined,
            registerA: regA,
            memoryChange
          });
        }
      });

      // Process Results
      const initialVariables: MemoryVariable[] = Object.keys(variables)
         .filter(normName => variables[normName] >= 0x8000) // RAM Variables
         .map(normName => ({
            name: variableOriginalNames[normName] || normName,
            address: `$${variables[normName].toString(16).toUpperCase()}`,
            value: initialVarValues[normName] || 0,
            lastModifiedStepId: -1
         }));

      // Constants are EQU definitions that are NOT in RAM area (or explicitly defined as EQUs < 8000)
      const constants: Constant[] = Object.keys(definedConstants)
         .filter(normName => definedConstants[normName] < 0x8000) // Filter out High RAM vars
         .map(normName => ({
            name: variableOriginalNames[normName] || normName,
            value: definedConstants[normName],
            hex: `$${definedConstants[normName].toString(16).toUpperCase()}`
         }));

      resolve({
        steps,
        generalReview: initLabel 
          ? `MSX ROM Header detected. Simulation started at '${initLabel}' (Line ${startLine}).` 
          : `Analysis started. Detected ${Object.keys(variables).length} symbols.`,
        detectedBugs: bugs,
        initialVariables,
        constants,
        symbolTable: variables,
        labels: labelToLineMap 
      });
    }, 500);
  });
};
