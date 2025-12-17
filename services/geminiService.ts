
import { AnalysisResult, StepType, ExecutionStep, MemoryVariable, ReachabilityResult, Constant } from "../types";

const cleanOperands = (ops: string) => ops.split(';')[0].trim();

const parseValue = (valStr: string): number | null => {
  if (!valStr) return null;
  valStr = valStr.trim().toUpperCase();
  try {
    if (valStr.startsWith('#')) return parseInt(valStr.substring(1), 16);
    if (valStr.startsWith('$')) return parseInt(valStr.substring(1), 16);
    if (valStr.endsWith('H')) return parseInt(valStr.substring(0, valStr.length - 1), 16);
    if (valStr.endsWith('B')) return parseInt(valStr.substring(0, valStr.length - 1), 2);
    if (valStr.startsWith('%')) return parseInt(valStr.substring(1), 2);
    if (!isNaN(parseInt(valStr))) return parseInt(valStr);
  } catch (e) { return null; }
  return null;
};

export const getZ80Cycles = (opcode: string, operands: string): number => {
    const op = opcode.toUpperCase();
    switch(op) {
        case 'NOP': return 4;
        case 'LD': 
            if(operands.includes('(')) return 13;
            return operands.includes(',') ? 7 : 7;
        case 'INC': 
        case 'DEC': return 4;
        case 'DJNZ': return 13;
        case 'JR': return 12;
        case 'JP': return 10;
        case 'CALL': return 17;
        case 'RET': return 10;
        default: return 4;
    }
};

export const analyzeZ80Code = async (mainFile: string, projectFiles: Record<string, string>): Promise<AnalysisResult> => {
  return new Promise((resolve, reject) => {
    if (!projectFiles[mainFile]) {
      reject(new Error(`Main file ${mainFile} not found in project.`));
      return;
    }

    setTimeout(() => {
      const steps: ExecutionStep[] = [];
      const bugs: string[] = [];
      const labels: { [label: string]: { fileName: string, line: number } } = {};
      const variables: { [name: string]: number } = {};
      const variableOriginalNames: { [name: string]: string } = {};
      const definedConstants: { [name: string]: number } = {};
      const memoryMap: { [address: number]: number } = {};
      const symbolTable: { [label: string]: number } = {};

      let currentAddress = 0x4000;
      let idCounter = 1;

      // Recursive Processor
      const processFile = (fileName: string, depth: number = 0) => {
        if (depth > 10) return; // Prevent circular includes
        const content = projectFiles[fileName];
        if (!content) return;

        const lines = content.split('\n');
        lines.forEach((line, index) => {
          const lineNumber = index + 1;
          let clean = line.split(';')[0].trim();
          if (!clean) return;

          // Detect Include
          const includeMatch = clean.match(/^INCLUDE\s+["'](.+?)["']/i);
          if (includeMatch) {
            const nestedFile = includeMatch[1];
            processFile(nestedFile, depth + 1);
            return;
          }

          // Simple Symbol Parsing (Pass 1 style)
          const parts = clean.match(/^([a-zA-Z0-9_]+:)?\s*([a-zA-Z0-9_]+)?\s*(.*)?$/);
          if (parts) {
            let labelPart = parts[1] ? parts[1].replace(':', '').trim().toUpperCase() : null;
            let opcodePart = parts[2] ? parts[2].toUpperCase() : null;
            let operandPart = parts[3] ? parts[3].trim() : '';

            if (labelPart) {
              labels[labelPart] = { fileName, line: lineNumber };
              if (opcodePart === 'EQU') {
                const val = parseValue(operandPart);
                if (val !== null) {
                  variables[labelPart] = val;
                  definedConstants[labelPart] = val;
                  symbolTable[labelPart] = val;
                }
              } else {
                symbolTable[labelPart] = currentAddress;
                variables[labelPart] = currentAddress;
                variableOriginalNames[labelPart] = labelPart;
              }
            }

            // Generate Step
            if (opcodePart && opcodePart !== 'EQU' && opcodePart !== 'ORG' && opcodePart !== 'INCLUDE') {
              steps.push({
                id: idCounter++,
                fileName: fileName,
                lineNumber: lineNumber,
                opcode: opcodePart,
                operands: operandPart,
                type: (opcodePart === 'CALL') ? StepType.CALL : (opcodePart === 'JP' || opcodePart === 'JR') ? StepType.JUMP : StepType.INSTRUCTION,
                description: `Executing ${opcodePart} in ${fileName}`,
                cycles: getZ80Cycles(opcodePart, operandPart)
              });
              currentAddress += 2; // Rough estimate
            }
          }
        });
      };

      processFile(mainFile);

      resolve({
        steps,
        generalReview: `Project analyzed. Processed ${Object.keys(projectFiles).length} files and ${steps.length} instructions.`,
        detectedBugs: bugs,
        initialVariables: Object.keys(variables).filter(k => variables[k] >= 0x8000).map(k => ({
            name: k, address: `$${variables[k].toString(16)}`, value: 0, lastModifiedStepId: -1
        })),
        constants: Object.keys(definedConstants).map(k => ({
            name: k, value: definedConstants[k], hex: `$${definedConstants[k].toString(16)}`
        })),
        symbolTable,
        labels,
        memoryMap
      });
    }, 600);
  });
};

export const checkLabelReachability = (mainFile: string, projectFiles: Record<string, string>, targetLabel: string): ReachabilityResult => {
    // Basic implementation for multi-file
    return {
        isReachable: true,
        status: 'REFERENCED',
        tracePath: ['Main', targetLabel],
        referenceCount: 1,
        labelLine: 1,
        fileName: mainFile
    };
};

export const calculateCodeSelectionCycles = (text: string) => {
    const lines = text.split('\n');
    let total = 0;
    const details: { code: string, cycles: number }[] = [];
    lines.forEach(line => {
        const clean = line.split(';')[0].trim();
        const match = clean.match(/^([A-Za-z]+)\s*(.*)$/);
        if (match) {
            const cycles = getZ80Cycles(match[1], match[2]);
            total += cycles;
            details.push({ code: clean, cycles });
        }
    });
    return { total, details };
};
