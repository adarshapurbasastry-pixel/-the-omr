export interface QAPair {
  id: string;
  questionNumber: string;
  answer: string;
  questionText?: string; // Extracted from Question Paper
  explanation?: string; // AI Generated explanation
  isRevealed?: boolean; // UI state
}

export interface AnalysisResult {
  pairs: QAPair[];
  rawText?: string;
}

export interface QuestionPaperAnalysis {
  questions: Array<{ number: string; text: string }>;
}

export interface SheetPage {
  id: string;
  notebookId: string;
  createdAt: number;
  
  // Answer Key Data
  imageBlob: Blob | null; 
  imageUrl?: string;
  status: 'idle' | 'analyzing' | 'done' | 'error';
  analysis: AnalysisResult | null;
  
  // Question Paper Data
  questionPaperBlob?: Blob | null;
  questionPaperUrl?: string; // Temporary URL
  questionPaperStatus?: 'idle' | 'analyzing' | 'done' | 'error';
  questionAnalysis?: QuestionPaperAnalysis | null;

  name: string;
}

export interface Notebook {
  id: string;
  name: string;
  createdAt: number;
  pageCount: number;
}

export enum ViewState {
  HOME = 'HOME',
  NOTEBOOK_DETAIL = 'NOTEBOOK_DETAIL',
  SHEET_VIEW = 'SHEET_VIEW',
}