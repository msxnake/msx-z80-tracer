
export enum StepType {
  INSTRUCTION = 'INSTRUCTION',
  CALL = 'CALL',
  JUMP = 'JUMP',
  RETURN = 'RETURN',
  LOOP = 'LOOP',
  INFINITE_LOOP = 'INFINITE_LOOP',
  BUG_WARNING = 'BUG_WARNING',
}

export interface MemoryVariable {
  name: string;
  address?: string; // Hex string like C000 if defined via EQU
  value: number; // The byte value (0-255)
  lastModifiedStepId: number;
}

export interface ExecutionStep {
  id: number;
  lineNumber: number; // The visual line number in the source file
  opcode: string;
  operands: string;
  type: StepType;
  description: string; // "Call init_sprites", "Loop repeats 10 times"
  riskLevel?: 'LOW' | 'MEDIUM' | 'HIGH'; // For bugs
  
  // State Simulation
  registerA?: number | null; // Value of Accumulator at this step
  memoryChange?: { name: string; value: number; address?: string } | null; // Did this step write to RAM?
}

export interface AnalysisResult {
  steps: ExecutionStep[];
  generalReview: string;
  detectedBugs: string[];
  initialVariables: MemoryVariable[]; // Initial state of variables detected (usually 0)
  symbolTable: { [label: string]: number }; // Map of labels to Addresses (values)
  labels: { [label: string]: number }; // Map of labels to Line Numbers (source code)
}

export interface StackFrame {
  returnLine: number; // The visual line number to return to
  returnStepIndex: number; // The step index in the main analysis (if applicable)
  subroutineName: string; // Name of the subroutine we entered
}

export interface ReachabilityResult {
  isReachable: boolean;
  status: 'EXECUTED' | 'REFERENCED' | 'DEAD_CODE' | 'NOT_FOUND';
  tracePath: string[]; // A short path example "Start -> init -> main_loop -> target"
  referenceCount: number;
  labelLine: number;
}

export interface AppState {
  code: string;
  fileName: string | null;
  isLoading: boolean;
  error: string | null;
  analysis: AnalysisResult | null;
  currentStepIndex: number;
  
  // Recursive Navigation State
  manualLine: number | null; // If not null, we are stepping manually at this line number (off-road)
  callStack: StackFrame[]; // Stack history for Step In/Out
}
