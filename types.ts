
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
  address?: string;
  value: number;
  lastModifiedStepId: number;
}

export interface Constant {
  name: string;
  value: number;
  hex: string;
}

export interface ExecutionStep {
  id: number;
  fileName: string; // WHICH FILE produced this step
  lineNumber: number;
  opcode: string;
  operands: string;
  type: StepType;
  description: string;
  riskLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
  cycles: number;
  registerA?: number | null;
  memoryChange?: { name: string; value: number; address?: string } | null;
}

export interface AnalysisResult {
  steps: ExecutionStep[];
  generalReview: string;
  detectedBugs: string[];
  initialVariables: MemoryVariable[];
  constants: Constant[];
  symbolTable: { [label: string]: number };
  labels: { [label: string]: { fileName: string, line: number } }; // Labels now track file
  memoryMap: { [address: number]: number };
}

export interface StackFrame {
  returnFileName: string;
  returnLine: number;
  returnStepIndex: number;
  subroutineName: string;
}

export interface ReachabilityResult {
  isReachable: boolean;
  status: 'EXECUTED' | 'REFERENCED' | 'DEAD_CODE' | 'NOT_FOUND';
  tracePath: string[];
  referenceCount: number;
  labelLine: number;
  fileName: string;
}

export interface Z80Flags {
  z: boolean;
  c: boolean;
  s: boolean;
}

export interface Z80Registers {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  h: number;
  l: number;
  sp: number;
}

export interface VDPState {
  vram: number[];
  addressRegister: number;
  writeLatch: boolean;
  registerLatch: number;
}

export interface NavigationSnapshot {
  currentStepIndex: number;
  currentFileName: string | null;
  manualLine: number | null;
  callStack: StackFrame[];
  liveRegisters: Z80Registers;
  liveFlags: Z80Flags;
  liveMemory: { [name: string]: number };
  liveVDP: VDPState;
}

export interface AppState {
  projectFiles: Record<string, string>; // Filename -> Content
  currentFileName: string | null; // The file currently visible in editor
  mainFileName: string | null; // The entry point for analysis
  isLoading: boolean;
  error: string | null;
  analysis: AnalysisResult | null;
  currentStepIndex: number;
  
  isEditing: boolean;
  isPlaying: boolean;
  breakpoints: Map<string, Set<number>>; // File -> Set of Lines
  showVDP: boolean;
  
  manualLine: number | null;
  callStack: StackFrame[];
  
  history: NavigationSnapshot[];

  liveRegisters: Z80Registers;
  liveFlags: Z80Flags;
  liveMemory: { [name: string]: number };
  liveVDP: VDPState;
}
