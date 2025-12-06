import { AnalysisResult, StepType, ExecutionStep } from "../types";

// Helper to sanitize operands
const cleanOperands = (ops: string) => ops.split(';')[0].trim();

export const analyzeZ80Code = async (code: string): Promise<AnalysisResult> => {
  // We simulate an async delay slightly to not freeze UI on huge files, though mostly instant.
  return new Promise((resolve) => {
    setTimeout(() => {
      const lines = code.split('\n');
      const steps: ExecutionStep[] = [];
      const bugs: string[] = [];
      const labelMap: { [key: string]: number } = {};

      let startLine = 0;
      let initLabel = '';

      // --- PASS 1: Symbol Table & Header Detection ---
      lines.forEach((line, index) => {
        const lineNumber = index + 1;
        const clean = line.trim();
        
        if (!clean || clean.startsWith(';')) return;

        // Header Detection (MSX Standard: DB "AB" at start)
        // We look for the init address which is typically the second DW after DB "AB"
        // Structure:
        // DB "AB"
        // DW init_addr
        if (clean.toUpperCase().includes('DB "AB"') || clean.toUpperCase().includes("DB 'AB'")) {
          // Look ahead for the init address
          for(let i = 1; i <= 5; i++) {
             const nextLine = lines[index + i];
             if(!nextLine) break;
             // Match DW label
             const dwMatch = nextLine.match(/DW\s+([a-zA-Z0-9_]+)/i);
             if (dwMatch) {
               initLabel = dwMatch[1];
               break;
             }
          }
        }

        // Label Detection: "label:" or "label equ"
        const labelMatch = clean.match(/^([a-zA-Z0-9_]+):/);
        if (labelMatch) {
          labelMap[labelMatch[1]] = lineNumber;
        }
      });

      // Find start line based on init label if found
      if (initLabel && labelMap[initLabel]) {
        startLine = labelMap[initLabel];
      }

      // --- PASS 2: Instruction Parsing ---
      let idCounter = 1;

      lines.forEach((line, index) => {
        const lineNumber = index + 1;
        
        // Skip lines before the detected start address (header skip)
        // Only if we found a valid init label. Otherwise parse everything.
        if (initLabel && lineNumber < startLine) return;

        const raw = line.trim();
        if (!raw || raw.startsWith(';')) return;

        // Separate instruction from inline comment
        const parts = raw.split(';');
        const contentPart = parts[0].trim();
        const commentPart = parts[1] ? parts[1].trim() : '';

        // Extract Label (if exists) and Instruction
        // Case: "Label: LD A, B" vs "Label:" vs "LD A, B"
        let instructionStr = contentPart;
        
        if (contentPart.includes(':')) {
           const splitLabel = contentPart.split(':');
           // If there is code after the colon
           if (splitLabel[1] && splitLabel[1].trim().length > 0) {
             instructionStr = splitLabel[1].trim();
           } else {
             // Just a label line, skip adding a step unless you want to step on labels
             return; 
           }
        }

        // Regex to match Opcode + Operands
        const match = instructionStr.match(/^([A-Za-z]+)\s*(.*)$/);
        
        if (match) {
          const opcode = match[1].toUpperCase();
          const operands = cleanOperands(match[2]);

          let type = StepType.INSTRUCTION;
          let description = commentPart || `Execute ${opcode}`;
          
          // Classify Type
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

          // Basic Bug Checks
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
            riskLevel: type === StepType.BUG_WARNING ? 'HIGH' : undefined
          });
        }
      });

      resolve({
        steps,
        generalReview: initLabel 
          ? `MSX ROM Header detected. Execution simulation started at '${initLabel}' (Line ${startLine}).` 
          : "Linear static analysis. No MSX header detected, starting from top.",
        detectedBugs: bugs
      });
    }, 500); // Small fake delay for UX
  });
};