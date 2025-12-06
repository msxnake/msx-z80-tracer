export enum StepType {
  INSTRUCTION = 'INSTRUCTION',
  CALL = 'CALL',
  JUMP = 'JUMP',
  RETURN = 'RETURN',
  LOOP = 'LOOP',
  INFINITE_LOOP = 'INFINITE_LOOP',
  BUG_WARNING = 'BUG_WARNING',
}

export interface ExecutionStep {
  id: number;
  lineNumber: number; // The visual line number in the source file
  opcode: string;
  operands: string;
  type: StepType;
  description: string; // "Call init_sprites", "Loop repeats 10 times"
  riskLevel?: 'LOW' | 'MEDIUM' | 'HIGH'; // For bugs
}

export interface AnalysisResult {
  steps: ExecutionStep[];
  generalReview: string;
  detectedBugs: string[];
}

export interface AppState {
  code: string;
  fileName: string | null;
  isLoading: boolean;
  error: string | null;
  analysis: AnalysisResult | null;
  currentStepIndex: number;
  peekLine: number | null; // For "Step In" functionality - overrides the view to a specific line
}