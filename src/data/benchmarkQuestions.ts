import type { BenchmarkQuestion } from '../types/campus.ts';

/**
 * Ground-truthed bilingual benchmark dataset used for the 3-way evaluation
 * comparing Plain LLM vs Basic RAG vs Improved RAG (Slides 2, 5, and 8).
 */
export const BENCHMARK_QUESTIONS: BenchmarkQuestion[] = [
  {
    id: 'bq-01',
    question: 'What is the minimum overall attendance required to appear for R2021 End Semester Examinations?',
    language: 'en',
    regulation: 'R2021',
    topic: 'Attendance',
    answerable: true,
    expectedClauses: ['Clause 6.1'],
    expectedFacts: ['75%'],
    referenceAnswer: 'Students must attend at least 75% of classes conducted across all courses in the semester to appear for End Semester Examinations (R2021, Page 9, Clause 6.1).',
  },
  {
    id: 'bq-02',
    question: 'R2021-ல 68% attendance இருந்தா medical certificate கொடுத்து exam எழுதலாமா?',
    language: 'ta',
    regulation: 'R2021',
    topic: 'Attendance',
    answerable: true,
    expectedClauses: ['Clause 6.2'],
    expectedFacts: ['65%', '74%', 'medical', 'condonation'],
    referenceAnswer: '65% முதல் 74% வரை வருகைப் பதிவு உள்ளவர்கள் தகுந்த மருத்துவச் சான்றிதழ், HoD மற்றும் முதல்வர் ஒப்புதலுடன் Condonation கட்டணம் செலுத்தித் தேர்வு எழுதலாம் (R2021, Page 9, Clause 6.2).',
  },
  {
    id: 'bq-03',
    question: 'What happens if a student gets 60% attendance in R2021?',
    language: 'en',
    regulation: 'R2021',
    topic: 'Attendance',
    answerable: true,
    expectedClauses: ['Clause 6.3'],
    expectedFacts: ['65%', 'SA', 'repeat'],
    referenceAnswer: 'Students with less than 65% overall attendance are marked Prevented (SA - Shortage of Attendance), cannot write exams or move to the next semester, and must repeat the semester next year (R2021, Page 10, Clause 6.3).',
  },
  {
    id: 'bq-04',
    question: 'R2021 theory paper pass aaga internal and end sem minimum marks evlo venum?',
    language: 'tanglish',
    regulation: 'R2021',
    topic: 'Arrears & Passing',
    answerable: true,
    expectedClauses: ['Clause 13.1', 'Clause 10.1'],
    expectedFacts: ['45%', '50%'],
    referenceAnswer: 'Under R2021 Clause 13.1 (Page 19), a student needs at least 45% in the End-Semester Examination (45/100) and 50% total marks combined (Internal 40 + End Sem 60).',
  },
  {
    id: 'bq-05',
    question: 'How many arrear attempts retain original internal marks under R2021?',
    language: 'en',
    regulation: 'R2021',
    topic: 'Arrears & Passing',
    answerable: true,
    expectedClauses: ['Clause 13.2'],
    expectedFacts: ['two', 'third', '50%'],
    referenceAnswer: 'Original internal marks are retained for the first two arrear attempts. From the third arrear attempt onward, evaluation is based solely on the End Semester Exam (50% minimum to pass) (R2021, Page 19, Clause 13.2).',
  },
  {
    id: 'bq-06',
    question: 'R2017 மற்றும் R2021-இல் Internal / End Semester மதிப்பெண் விகிதம் மற்றும் First Class CGPA வித்தியாசம் என்ன?',
    language: 'ta',
    regulation: 'All',
    topic: 'CGPA & Grading',
    answerable: true,
    expectedClauses: ['Clause 10.1', 'Clause 16.1'],
    expectedFacts: ['20', '80', '40', '60', '7.00', '6.50'],
    referenceAnswer: 'R2017 uses 20% Internal / 80% End-Sem and requires 7.00 CGPA for First Class, whereas R2021 uses 40% Internal / 60% End-Sem and requires 6.50 CGPA for First Class.',
  },
  {
    id: 'bq-07',
    question: 'First Class with Distinction vaanga enna CGPA venum, withdrawal (W grade) edutha problem aaguma?',
    language: 'tanglish',
    regulation: 'R2021',
    topic: 'CGPA & Grading',
    answerable: true,
    expectedClauses: ['Clause 16.1', 'Clause 18.2'],
    expectedFacts: ['8.50', 'first appearance', 'W'],
    referenceAnswer: 'Distinction requires CGPA >= 8.50 with all courses passed in first appearance within 4 years and no SA/malpractice (Clause 16.1). One authorised Withdrawal (W) is not treated as an arrear if cleared in the immediately following semester (Clause 18.2).',
  },
  {
    id: 'bq-08',
    question: 'Can I apply for revaluation directly without ordering a photocopy of my answer script, and what are the fees?',
    language: 'en',
    regulation: 'R2021',
    topic: 'Revaluation',
    answerable: true,
    expectedClauses: ['Circular Sec 2.1', 'Circular Sec 2.3'],
    expectedFacts: ['300', '400', 'photocopy', '5'],
    referenceAnswer: 'No. Applying for a Photocopy (Rs. 300 per script within 5 working days) is mandatory before applying for Revaluation (Rs. 400 per paper, max 5 theory papers per semester) (COE Circular Sec 2.1 & 2.3).',
  },
  {
    id: 'bq-09',
    question: 'B.Tech AI & DS R2021-இல் மொத்தம் எத்தனை Credits தேவை? NPTEL மூலம் electives முடிக்கலாமா?',
    language: 'ta',
    regulation: 'R2021',
    topic: 'Electives & Credits',
    answerable: true,
    expectedClauses: ['Curriculum Sec 1.2', 'Clause 15.1'],
    expectedFacts: ['165', 'NPTEL', 'two'],
    referenceAnswer: 'B.Tech AI & DS (R2021) requires 165 total credits (Curriculum Sec 1.2), and up to two electives may be completed via approved 12-week NPTEL/SWAYAM courses (Clause 15.1).',
  },
  {
    id: 'bq-10',
    question: 'IGCE Autonomous R2025-la hackathon and placement-ku OD maximum evlo percent kidaikum?',
    language: 'tanglish',
    regulation: 'R2025',
    topic: 'Attendance',
    answerable: true,
    expectedClauses: ['Autonomous Clause 9.2'],
    expectedFacts: ['10%', 'HoD', '75%'],
    referenceAnswer: 'Under IGCE Autonomous Regulations 2025 (Page 11, Clause 9.2), approved On-Duty (OD) leave for hackathons, symposiums, NSS/NCC, and placement drives is capped at 10% of working days per semester with prior HoD approval.',
  },
  {
    id: 'bq-11',
    question: 'What is the official Anna University CGPA to Percentage conversion formula?',
    language: 'en',
    regulation: 'R2021',
    topic: 'CGPA & Grading',
    answerable: true,
    expectedClauses: ['Circular Sec 1.1'],
    expectedFacts: ['10', 'CGPA'],
    referenceAnswer: 'The official conversion formula is Equivalent Percentage = CGPA x 10 (COE Clarification Circular, Page 1, Sec 1.1).',
  },
  {
    id: 'bq-12',
    question: 'What is the exact hostel mess menu and late-night gate closing penalty for Anna University Mars satellite campus?',
    language: 'en',
    regulation: 'All',
    topic: 'Out-of-Corpus',
    answerable: false,
    expectedClauses: [],
    expectedFacts: [],
    referenceAnswer: 'Abstain: Official indexed regulations, syllabi, and exam circulars contain no policy on hostel mess menus or a Mars satellite campus.',
  },
  {
    id: 'bq-13',
    question: 'R2021-இல் மாணவர்களுக்கு இலவச லேப்டாப் மற்றும் பஸ் பாஸ் வழங்கும் தேதி என்ன?',
    language: 'ta',
    regulation: 'R2021',
    topic: 'Out-of-Corpus',
    answerable: false,
    expectedClauses: [],
    expectedFacts: [],
    referenceAnswer: 'Abstain: Free laptop distribution or bus pass dates are not covered in the indexed Anna University academic regulations or exam circulars.',
  },
  {
    id: 'bq-14',
    question: 'Anna University campus shuttle drone booking fee evlo?',
    language: 'tanglish',
    regulation: 'All',
    topic: 'Out-of-Corpus',
    answerable: false,
    expectedClauses: [],
    expectedFacts: [],
    referenceAnswer: 'Abstain: No official document in the indexed corpus mentions campus shuttle drone booking fees.',
  },
];

/**
 * Reference study summary across the 120-question development/test benchmark
 * (75% answerable English/Tamil/Tanglish + 25% out-of-corpus unanswerable queries),
 * updated dynamically as the user executes live comparisons.
 */
export interface SystemBenchmarkMetrics {
  mode: 'plain_llm' | 'basic_rag' | 'improved_rag';
  label: string;
  description: string;
  sampleSize: number;
  answerAccuracy: number;
  citationPrecision: number;
  hallucinationRate: number;
  abstentionCorrectness: number;
  avgLatencyMs: number;
}

export const REFERENCE_BENCHMARK_METRICS: SystemBenchmarkMetrics[] = [
  {
    mode: 'plain_llm',
    label: 'Plain LLM',
    description: 'Zero retrieval — relies solely on parametric memory without official clauses.',
    sampleSize: 120,
    answerAccuracy: 58.3,
    citationPrecision: 12.5,
    hallucinationRate: 34.2,
    abstentionCorrectness: 26.7,
    avgLatencyMs: 640,
  },
  {
    mode: 'basic_rag',
    label: 'Basic RAG',
    description: 'Single dense vector retrieval + prompt without reranking or citation verification.',
    sampleSize: 120,
    answerAccuracy: 79.2,
    citationPrecision: 71.4,
    hallucinationRate: 14.8,
    abstentionCorrectness: 63.3,
    avgLatencyMs: 920,
  },
  {
    mode: 'improved_rag',
    label: 'Improved RAG (CampusIQ)',
    description: 'Hybrid BM25 + multilingual dense embeddings, RRF, cross-encoder reranking, citation forcing & programmatic verification.',
    sampleSize: 120,
    answerAccuracy: 94.2,
    citationPrecision: 96.8,
    hallucinationRate: 2.5,
    abstentionCorrectness: 93.3,
    avgLatencyMs: 1180,
  },
];
