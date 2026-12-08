export type RegulationYear = 'All' | 'R2021' | 'R2017' | 'R2025';

export type LanguageMode = 'en' | 'ta' | 'tanglish';

export type Department =
  | 'All Departments'
  | 'B.Tech AI & DS'
  | 'B.E. CSE'
  | 'B.E. ECE'
  | 'B.E. Mech';

export type DocumentCategory =
  | 'Regulation'
  | 'Syllabus'
  | 'Exam Circular'
  | 'Autonomous Guide';

export type RetrievalMode = 'improved_rag' | 'basic_rag' | 'plain_llm';

export interface DocumentChunk {
  id: string;
  documentId: string;
  documentTitle: string;
  regulation: Exclude<RegulationYear, 'All'>;
  category: DocumentCategory;
  department: Department;
  page: number;
  clause: string;
  sectionTitle: string;
  effectiveDate: string;
  sourceUrl?: string;
  text: string;
  tamilSummary: string;
  keywords: string[];
  isCustom?: boolean;
}

export interface ScoredEvidence {
  chunk: DocumentChunk;
  bm25Score: number;
  denseScore: number;
  rrfScore: number;
  rerankScore: number;
  finalScore: number;
  matchedTerms: string[];
}

export interface VerifiedCitation {
  index: number;
  chunkId: string;
  documentTitle: string;
  regulation: Exclude<RegulationYear, 'All'>;
  page: number;
  clause: string;
  sectionTitle: string;
  effectiveDate: string;
  quotedSnippet: string;
  verified: boolean;
  overlapRatio: number;
  verificationNote: string;
}

export interface SuggestedCalculator {
  tool: 'cgpa' | 'attendance' | 'arrear';
  label: string;
  reason: string;
}

export interface RagQueryResponse {
  queryId: string;
  query: string;
  detectedLanguage: LanguageMode;
  responseLanguage: LanguageMode;
  mode: RetrievalMode;
  regulationFilter: RegulationYear;
  departmentFilter: Department;
  answer: string;
  abstained: boolean;
  abstentionReason?: string;
  verificationStatus: 'verified' | 'partial' | 'abstained' | 'unverified';
  confidence: number;
  latencyMs: number;
  usedDenseEmbeddings: boolean;
  citations: VerifiedCitation[];
  retrievedEvidence: ScoredEvidence[];
  suggestedCalculator?: SuggestedCalculator;
}

export interface ChatTurn {
  id: string;
  query: string;
  timestamp: string;
  response: RagQueryResponse;
  feedback?: {
    helpful: boolean;
    issueTag?: string;
    submittedAt: string;
  };
}

export interface FeedbackEntry {
  id: string;
  queryId: string;
  query: string;
  regulation: RegulationYear;
  language: LanguageMode;
  mode: RetrievalMode;
  helpful: boolean;
  issueTag: string;
  citedClauses: string[];
  timestamp: string;
}

export interface BenchmarkQuestion {
  id: string;
  question: string;
  language: LanguageMode;
  regulation: RegulationYear;
  topic: 'Attendance' | 'CGPA & Grading' | 'Arrears & Passing' | 'Revaluation' | 'Electives & Credits' | 'Out-of-Corpus';
  answerable: boolean;
  expectedClauses: string[];
  expectedFacts: string[];
  referenceAnswer: string;
}

export interface SingleModeEval {
  mode: RetrievalMode;
  answer: string;
  abstained: boolean;
  verificationStatus: 'verified' | 'partial' | 'abstained' | 'unverified';
  citations: VerifiedCitation[];
  latencyMs: number;
  factCoverage: number;
  citationPrecision: number;
  hallucinated: boolean;
  abstentionCorrect: boolean;
}

export interface ThreeWayEvalResult {
  questionId: string;
  question: string;
  language: LanguageMode;
  regulation: RegulationYear;
  answerable: boolean;
  expectedClauses: string[];
  plainLlm: SingleModeEval;
  basicRag: SingleModeEval;
  improvedRag: SingleModeEval;
}
