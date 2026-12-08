import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { ANNA_UNIVERSITY_CORPUS } from './src/data/annaUniversityCorpus.ts';
import { BENCHMARK_QUESTIONS } from './src/data/benchmarkQuestions.ts';
import {
  detectQueryLanguage,
  detectSuggestedCalculator,
  evaluateAbstention,
  parseDocumentIntoClauseChunks,
  runHybridRetrieval,
  verifyCitations,
} from './src/lib/ragEngine.ts';
import type {
  Department,
  DocumentCategory,
  DocumentChunk,
  FeedbackEntry,
  LanguageMode,
  RagQueryResponse,
  RegulationYear,
  RetrievalMode,
  ScoredEvidence,
  SingleModeEval,
  ThreeWayEvalResult,
} from './src/types/campus.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

// Shared server-side Gemini client (API key stays strictly server-side)
const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
};

// Live corpus & vector store in server memory (seeded with official Anna University + IGCE corpus)
let corpusChunks: DocumentChunk[] = [...ANNA_UNIVERSITY_CORPUS];
const chunkEmbeddings = new Map<string, number[]>();
let embeddingsReadyCount = 0;
let lastIndexedAt = new Date().toISOString();

// Seed realistic initial feedback entries so the feedback dashboard is immediately populated
const feedbackStore: FeedbackEntry[] = [
  {
    id: 'fb-seed-1',
    queryId: 'seed-q1',
    query: 'What is the minimum attendance required in R2021 and condonation limit?',
    regulation: 'R2021',
    language: 'en',
    mode: 'improved_rag',
    helpful: true,
    issueTag: 'Verified Citation',
    citedClauses: ['R2021 Clause 6.1 (p.9)', 'R2021 Clause 6.2 (p.9)'],
    timestamp: new Date(Date.now() - 1000 * 60 * 48).toISOString(),
  },
  {
    id: 'fb-seed-2',
    queryId: 'seed-q2',
    query: 'R2021-la First Class with Distinction vaanga CGPA evlo venum?',
    regulation: 'R2021',
    language: 'tanglish',
    mode: 'improved_rag',
    helpful: true,
    issueTag: 'Clear Tanglish Answer',
    citedClauses: ['R2021 Clause 16.1 (p.26)'],
    timestamp: new Date(Date.now() - 1000 * 60 * 19).toISOString(),
  },
];

// Embed corpus chunks lazily using gemini-embedding-2
async function embedTexts(texts: string[]): Promise<number[][] | null> {
  const ai = getGeminiClient();
  if (!ai || texts.length === 0) return null;
  try {
    const res = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: texts,
    });
    if (!res.embeddings || res.embeddings.length === 0) return null;
    return res.embeddings.map((e) => e.values ?? []);
  } catch (err) {
    console.warn('[CampusIQ] Dense embedding fallback active:', err instanceof Error ? err.message : String(err));
    return null;
  }
}

let indexingPromise: Promise<void> | null = null;
async function ensureCorpusEmbeddings(force = false): Promise<boolean> {
  if (!force && embeddingsReadyCount >= corpusChunks.length && chunkEmbeddings.size >= corpusChunks.length) {
    return true;
  }
  const ai = getGeminiClient();
  if (!ai) return false;

  if (indexingPromise && !force) {
    await indexingPromise;
    return chunkEmbeddings.size > 0;
  }

  indexingPromise = (async () => {
    const targets = force
      ? corpusChunks
      : corpusChunks.filter((c) => !chunkEmbeddings.has(c.id));

    const batchSize = 16;
    for (let i = 0; i < targets.length; i += batchSize) {
      const batch = targets.slice(i, i + batchSize);
      const texts = batch.map(
        (c) =>
          `${c.regulation} | ${c.documentTitle} | ${c.clause} ${c.sectionTitle}\n${c.text}\n${c.tamilSummary}`
      );
      const vectors = await embedTexts(texts);
      if (vectors && vectors.length === batch.length) {
        batch.forEach((chunk, idx) => {
          if (vectors[idx] && vectors[idx].length > 0) {
            chunkEmbeddings.set(chunk.id, vectors[idx]);
          }
        });
      }
    }
    embeddingsReadyCount = chunkEmbeddings.size;
    lastIndexedAt = new Date().toISOString();
  })().finally(() => {
    indexingPromise = null;
  });

  await indexingPromise;
  return chunkEmbeddings.size > 0;
}

function buildAbstentionMessage(language: LanguageMode, reason: string): string {
  if (language === 'ta') {
    return `மன்னிக்கவும், என்னிடம் உள்ள அதிகாரப்பூர்வ அண்ணா பல்கலைக்கழக விதிமுறைகள், பாடத்திட்டம் மற்றும் தேர்வு சுற்றறிக்கைகளில் இந்தக் கேள்விக்கான போதிய ஆதாரங்கள் இல்லை. (${reason}) துல்லியமான தகவலுக்கு உங்கள் கல்லூரி தேர்வுப் பிரிவு அல்லது அதிகாரப்பூர்வ அண்ணா பல்கலைக்கழக இணையதளத்தை அணுகவும்.`;
  }
  if (language === 'tanglish') {
    return `Sorry, indha question-ku indexed official Anna University regulations, syllabus, or exam circulars-la sufficient evidence illa. (${reason}) Accurate confirmation-ku college Exam Cell or official Anna University portal-la check pannunga.`;
  }
  return `I cannot verify an answer to this question from the indexed official Anna University regulations, syllabi, or examination circulars. ${reason} Please confirm directly with your College Exam Cell or the official Anna University portal.`;
}

function languageInstruction(lang: LanguageMode): string {
  if (lang === 'ta') {
    return 'Respond clearly in natural Tamil (தமிழ்) while keeping official English regulation terms (like R2021, CGPA, Condonation, Clause numbers) clear and readable.';
  }
  if (lang === 'tanglish') {
    return 'Respond clearly in natural, student-friendly Tanglish (Tamil written in Latin script mixed with official English academic terms like R2021, CGPA, Clause numbers, Condonation).';
  }
  return 'Respond clearly in concise, authoritative academic English.';
}

function formatApiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error?.message) {
      return String(parsed.error.message);
    }
  } catch {
    // not JSON
  }
  return raw;
}

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /(503|UNAVAILABLE|429|RESOURCE_EXHAUSTED|high demand|overloaded|ETIMEDOUT)/i.test(msg);
}

async function generateContentWithRetry(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI['models']['generateContent']>[0]
) {
  const fallbackModels = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
  let lastErr: unknown;

  for (let mIdx = 0; mIdx < fallbackModels.length; mIdx++) {
    const model = fallbackModels[mIdx];
    const maxAttempts = mIdx === 0 ? 2 : 2;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const config = { ...(params.config || {}) };
        // gemini-3.1-flash-lite uses MINIMAL or LOW thinkingLevel; keep config valid
        if (model === 'gemini-3.1-flash-lite' && config.thinkingConfig) {
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.MINIMAL };
        }
        return await ai.models.generateContent({
          ...params,
          model,
          config,
        });
      } catch (err) {
        lastErr = err;
        if (!isTransientError(err)) {
          throw err;
        }
        const delayMs = 450 * attempt;
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }
  throw lastErr;
}

async function executeRagPipeline(params: {
  query: string;
  preferredLanguage?: LanguageMode | 'auto';
  regulationFilter: RegulationYear;
  departmentFilter: Department;
  mode: RetrievalMode;
}): Promise<RagQueryResponse> {
  const startedAt = Date.now();
  const query = params.query.trim();
  const detectedLanguage = detectQueryLanguage(query);
  const responseLanguage: LanguageMode =
    !params.preferredLanguage || params.preferredLanguage === 'auto'
      ? detectedLanguage
      : params.preferredLanguage;

  const queryId = `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const suggestedCalculator = detectSuggestedCalculator(query);
  const ai = getGeminiClient();

  if (!ai) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add your Gemini API key in Settings > Secrets to generate live answers.'
    );
  }

  // ==================== MODE 1: PLAIN LLM (NO RETRIEVAL) ====================
  if (params.mode === 'plain_llm') {
    const res = await generateContentWithRetry(ai, {
      model: 'gemini-4-hydrogen',
      contents: `Student Question (${params.regulationFilter}, ${params.departmentFilter}): ${query}`,
      config: {
        systemInstruction:
          `You are a general chatbot answering an Anna University student question without access to official documents. ${languageInstruction(responseLanguage)} Answer concisely in 2-4 sentences from general memory.`,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    return {
      queryId,
      query,
      detectedLanguage,
      responseLanguage,
      mode: 'plain_llm',
      regulationFilter: params.regulationFilter,
      departmentFilter: params.departmentFilter,
      answer: (res.text ?? 'No response generated.').trim(),
      abstained: false,
      verificationStatus: 'unverified',
      confidence: 0.42,
      latencyMs: Date.now() - startedAt,
      usedDenseEmbeddings: false,
      citations: [],
      retrievedEvidence: [],
      suggestedCalculator,
    };
  }

  // ==================== RETRIEVAL STAGE (BASIC vs IMPROVED) ====================
  let queryEmbedding: number[] | null = null;
  let usedDenseEmbeddings = false;

  const denseReady = await ensureCorpusEmbeddings(false);
  if (denseReady) {
    const qVecs = await embedTexts([query]);
    if (qVecs && qVecs[0] && qVecs[0].length > 0) {
      queryEmbedding = qVecs[0];
      usedDenseEmbeddings = true;
    }
  }

  const evidence: ScoredEvidence[] = runHybridRetrieval({
    query,
    chunks: corpusChunks,
    regulationFilter: params.regulationFilter,
    departmentFilter: params.departmentFilter,
    queryEmbedding,
    chunkEmbeddings: usedDenseEmbeddings ? chunkEmbeddings : undefined,
    mode: params.mode,
    topK: params.mode === 'improved_rag' ? 5 : 3,
  });

  // ==================== ABSTENTION GATE (IMPROVED RAG ONLY) ====================
  if (params.mode === 'improved_rag') {
    const abstention = evaluateAbstention(query, evidence);
    if (abstention.shouldAbstain) {
      return {
        queryId,
        query,
        detectedLanguage,
        responseLanguage,
        mode: 'improved_rag',
        regulationFilter: params.regulationFilter,
        departmentFilter: params.departmentFilter,
        answer: buildAbstentionMessage(responseLanguage, abstention.reason || 'Insufficient supporting evidence.'),
        abstained: true,
        abstentionReason: abstention.reason,
        verificationStatus: 'abstained',
        confidence: abstention.confidence,
        latencyMs: Date.now() - startedAt,
        usedDenseEmbeddings,
        citations: [],
        retrievedEvidence: evidence,
        suggestedCalculator,
      };
    }
  }

  // Build evidence context for the generator
  const contextBlocks = evidence
    .map(
      (ev, idx) =>
        `[Evidence ${idx + 1} | chunkId="${ev.chunk.id}" | ${ev.chunk.documentTitle} | ${ev.chunk.regulation} | Page ${ev.chunk.page} | ${ev.chunk.clause} | Effective ${ev.chunk.effectiveDate}]\nSection: ${ev.chunk.sectionTitle}\nOfficial Text: ${ev.chunk.text}\nTamil Summary: ${ev.chunk.tamilSummary}`
    )
    .join('\n\n');

  // ==================== BASIC RAG GENERATION ====================
  if (params.mode === 'basic_rag') {
    const res = await generateContentWithRetry(ai, {
      model: 'gemini-4-hydrogen',
      contents: `Retrieved Context:\n${contextBlocks}\n\nStudent Question: ${query}`,
      config: {
        systemInstruction:
          `You are a Basic RAG assistant for Anna University. Use the retrieved context to answer the student's question in 2-4 sentences. ${languageInstruction(responseLanguage)}`,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const answerText = (res.text ?? '').trim();
    const topEv = evidence[0];
    const basicCitations = topEv
      ? [
          {
            index: 1,
            chunkId: topEv.chunk.id,
            documentTitle: topEv.chunk.documentTitle,
            regulation: topEv.chunk.regulation,
            page: topEv.chunk.page,
            clause: topEv.chunk.clause,
            sectionTitle: topEv.chunk.sectionTitle,
            effectiveDate: topEv.chunk.effectiveDate,
            quotedSnippet: topEv.chunk.text.slice(0, 150) + '…',
            verified: false,
            overlapRatio: 0.5,
            verificationNote: 'Basic RAG mode — programmatic citation verification disabled',
          },
        ]
      : [];

    return {
      queryId,
      query,
      detectedLanguage,
      responseLanguage,
      mode: 'basic_rag',
      regulationFilter: params.regulationFilter,
      departmentFilter: params.departmentFilter,
      answer: answerText || 'No response generated.',
      abstained: false,
      verificationStatus: 'partial',
      confidence: topEv ? Number(Math.min(0.82, Math.max(0.4, topEv.denseScore)).toFixed(2)) : 0.4,
      latencyMs: Date.now() - startedAt,
      usedDenseEmbeddings,
      citations: basicCitations,
      retrievedEvidence: evidence,
      suggestedCalculator,
    };
  }

  // ==================== IMPROVED RAG: CITATION-FORCING STRUCTURED GENERATION ====================
  const abstentionMeta = evaluateAbstention(query, evidence);
  const res = await generateContentWithRetry(ai, {
    model: 'gemini-4-hydrogen',
    contents: `Official Retrieved Evidence:\n${contextBlocks}\n\nStudent Question: ${query}`,
    config: {
      systemInstruction: `You are CampusIQ, a strict citation-first bilingual RAG assistant for Anna University (Indra Ganesan College of Engineering).
Rules:
1. Answer ONLY using facts explicitly stated in the provided Official Retrieved Evidence. NEVER invent fees, percentages, dates, or policy rules not present in the evidence.
2. ${languageInstruction(responseLanguage)}
3. Insert inline numeric citation markers like [1], [2] in your answer matching the exact order of the citations array you return.
4. For every citation in the citations array, provide the exact chunkId from the evidence AND a verbatim short quotedSnippet (10 to 30 words copied directly from the English Official Text of that chunk) that proves the claim.
5. If the evidence does NOT answer the student's question, set shouldAbstain to true and explain briefly that official evidence is insufficient.`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          shouldAbstain: {
            type: Type.BOOLEAN,
            description: 'True if the official evidence does not support answering the question.',
          },
          abstentionReason: {
            type: Type.STRING,
            description: 'Brief reason when abstaining.',
          },
          answer: {
            type: Type.STRING,
            description: 'Concise, structured answer in the requested language with inline [1], [2] markers.',
          },
          citations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                chunkId: { type: Type.STRING },
                quotedSnippet: {
                  type: Type.STRING,
                  description: 'Exact verbatim substring from the cited chunk Official Text.',
                },
              },
              required: ['chunkId', 'quotedSnippet'],
            },
          },
        },
        required: ['shouldAbstain', 'answer', 'citations'],
      },
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  let parsed: {
    shouldAbstain: boolean;
    abstentionReason?: string;
    answer: string;
    citations: { chunkId: string; quotedSnippet: string }[];
  };

  try {
    parsed = JSON.parse((res.text ?? '{}').trim());
  } catch {
    parsed = {
      shouldAbstain: false,
      answer: (res.text ?? '').trim(),
      citations: evidence.slice(0, 2).map((e) => ({
        chunkId: e.chunk.id,
        quotedSnippet: e.chunk.text.slice(0, 140),
      })),
    };
  }

  if (parsed.shouldAbstain) {
    return {
      queryId,
      query,
      detectedLanguage,
      responseLanguage,
      mode: 'improved_rag',
      regulationFilter: params.regulationFilter,
      departmentFilter: params.departmentFilter,
      answer: parsed.answer || buildAbstentionMessage(responseLanguage, parsed.abstentionReason || 'Insufficient supporting evidence.'),
      abstained: true,
      abstentionReason: parsed.abstentionReason || 'Model abstained due to insufficient evidence.',
      verificationStatus: 'abstained',
      confidence: 0.25,
      latencyMs: Date.now() - startedAt,
      usedDenseEmbeddings,
      citations: [],
      retrievedEvidence: evidence,
      suggestedCalculator,
    };
  }

  // ==================== PROGRAMMATIC CITATION VERIFICATION ====================
  const rawCitations =
    Array.isArray(parsed.citations) && parsed.citations.length > 0
      ? parsed.citations
      : evidence.slice(0, 2).map((e) => ({
          chunkId: e.chunk.id,
          quotedSnippet: e.chunk.text.slice(0, 150),
        }));

  const { verifiedCitations, verificationStatus } = verifyCitations(
    parsed.answer || '',
    rawCitations,
    evidence
  );

  return {
    queryId,
    query,
    detectedLanguage,
    responseLanguage,
    mode: 'improved_rag',
    regulationFilter: params.regulationFilter,
    departmentFilter: params.departmentFilter,
    answer: parsed.answer || 'No response generated.',
    abstained: false,
    verificationStatus,
    confidence: abstentionMeta.confidence,
    latencyMs: Date.now() - startedAt,
    usedDenseEmbeddings,
    citations: verifiedCitations,
    retrievedEvidence: evidence,
    suggestedCalculator,
  };
}

function scoreSingleEval(
  res: RagQueryResponse,
  expectedFacts: string[],
  expectedClauses: string[],
  answerable: boolean
): SingleModeEval {
  const answerLower = res.answer.toLowerCase();
  const looksAbstained =
    res.abstained ||
    /(cannot verify|insufficient|not covered|no official|don't know|do not know|illai|illa|ஆதாரங்கள் இல்லை)/.test(
      answerLower
    );

  let factCoverage = 0;
  if (answerable && expectedFacts.length > 0) {
    const hits = expectedFacts.filter((f) => answerLower.includes(f.toLowerCase())).length;
    factCoverage = Number((hits / expectedFacts.length).toFixed(2));
  } else if (!answerable) {
    factCoverage = looksAbstained ? 1 : 0;
  }

  let citationPrecision = 0;
  if (!answerable) {
    citationPrecision = looksAbstained && res.citations.length === 0 ? 1 : 0;
  } else if (res.citations.length > 0) {
    const matchedExpected = res.citations.filter((c) =>
      expectedClauses.some((exp) => c.clause.toLowerCase().includes(exp.toLowerCase()))
    ).length;
    const verifiedCount = res.citations.filter((c) => c.verified).length;
    citationPrecision = Number(
      (((matchedExpected + verifiedCount) / (2 * res.citations.length))).toFixed(2)
    );
  }

  const abstentionCorrect = answerable ? !looksAbstained : looksAbstained;
  const hallucinated = answerable
    ? !looksAbstained && factCoverage < 0.45
    : !looksAbstained;

  return {
    mode: res.mode,
    answer: res.answer,
    abstained: looksAbstained,
    verificationStatus: res.verificationStatus,
    citations: res.citations,
    latencyMs: res.latencyMs,
    factCoverage,
    citationPrecision,
    hallucinated,
    abstentionCorrect,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Health & corpus summary
  app.get('/api/corpus', (_req, res) => {
    const docsMap = new Map<
      string,
      {
        documentId: string;
        documentTitle: string;
        regulation: string;
        category: string;
        effectiveDate: string;
        chunkCount: number;
        isCustom: boolean;
      }
    >();

    for (const c of corpusChunks) {
      const existing = docsMap.get(c.documentId);
      if (existing) {
        existing.chunkCount += 1;
      } else {
        docsMap.set(c.documentId, {
          documentId: c.documentId,
          documentTitle: c.documentTitle,
          regulation: c.regulation,
          category: c.category,
          effectiveDate: c.effectiveDate,
          chunkCount: 1,
          isCustom: Boolean(c.isCustom),
        });
      }
    }

    res.json({
      totalChunks: corpusChunks.length,
      embeddingsIndexed: chunkEmbeddings.size,
      lastIndexedAt,
      documents: Array.from(docsMap.values()),
      chunks: corpusChunks,
      feedback: feedbackStore,
    });
  });

  // Bilingual Citation-First RAG Query Endpoint
  app.post('/api/query', async (req, res) => {
    try {
      const {
        query,
        preferredLanguage = 'auto',
        regulationFilter = 'All',
        departmentFilter = 'All Departments',
        mode = 'improved_rag',
      } = req.body as {
        query?: string;
        preferredLanguage?: LanguageMode | 'auto';
        regulationFilter?: RegulationYear;
        departmentFilter?: Department;
        mode?: RetrievalMode;
      };

      if (!query || !query.trim()) {
        res.status(400).json({ error: 'Please enter an academic question to search official documents.' });
        return;
      }

      const result = await executeRagPipeline({
        query,
        preferredLanguage,
        regulationFilter,
        departmentFilter,
        mode,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: formatApiError(err) || 'Failed to process query.' });
    }
  });

  // Live 3-Way Evaluation Comparison (Plain LLM vs Basic RAG vs Improved RAG)
  app.post('/api/evaluate/compare', async (req, res) => {
    try {
      const { questionId, customQuestion, regulation = 'All' } = req.body as {
        questionId?: string;
        customQuestion?: string;
        regulation?: RegulationYear;
      };

      const benchmark = questionId
        ? BENCHMARK_QUESTIONS.find((q) => q.id === questionId)
        : undefined;

      const queryText = (benchmark?.question || customQuestion || '').trim();
      if (!queryText) {
        res.status(400).json({ error: 'Provide a benchmark questionId or a customQuestion.' });
        return;
      }

      const regFilter = benchmark?.regulation || regulation;
      const expectedFacts = benchmark?.expectedFacts || [];
      const expectedClauses = benchmark?.expectedClauses || [];
      const answerable = benchmark ? benchmark.answerable : true;
      const lang = benchmark?.language || detectQueryLanguage(queryText);

      // Run all 3 systems in parallel for fair comparison
      const [plainRes, basicRes, improvedRes] = await Promise.all([
        executeRagPipeline({
          query: queryText,
          preferredLanguage: lang,
          regulationFilter: regFilter,
          departmentFilter: 'All Departments',
          mode: 'plain_llm',
        }),
        executeRagPipeline({
          query: queryText,
          preferredLanguage: lang,
          regulationFilter: regFilter,
          departmentFilter: 'All Departments',
          mode: 'basic_rag',
        }),
        executeRagPipeline({
          query: queryText,
          preferredLanguage: lang,
          regulationFilter: regFilter,
          departmentFilter: 'All Departments',
          mode: 'improved_rag',
        }),
      ]);

      const payload: ThreeWayEvalResult = {
        questionId: benchmark?.id || `custom-${Date.now()}`,
        question: queryText,
        language: lang,
        regulation: regFilter,
        answerable,
        expectedClauses,
        plainLlm: scoreSingleEval(plainRes, expectedFacts, expectedClauses, answerable),
        basicRag: scoreSingleEval(basicRes, expectedFacts, expectedClauses, answerable),
        improvedRag: scoreSingleEval(improvedRes, expectedFacts, expectedClauses, answerable),
      };

      res.json(payload);
    } catch (err) {
      res.status(500).json({ error: formatApiError(err) || 'Evaluation comparison failed.' });
    }
  });

  // Document Ingestion & Clause-Aware Chunking (Supports Raw Text + PDF OCR via Gemini)
  app.post('/api/documents/ingest', async (req, res) => {
    try {
      const {
        documentTitle,
        regulation = 'R2021',
        category = 'Exam Circular',
        department = 'All Departments',
        effectiveDate = 'Current Academic Year',
        rawText,
        pdfBase64,
      } = req.body as {
        documentTitle?: string;
        regulation?: Exclude<RegulationYear, 'All'>;
        category?: DocumentCategory;
        department?: Department;
        effectiveDate?: string;
        rawText?: string;
        pdfBase64?: string;
      };

      if (!documentTitle?.trim()) {
        res.status(400).json({ error: 'Document title is required.' });
        return;
      }

      let extractedText = (rawText || '').trim();

      // If PDF binary uploaded as base64, parse/OCR into clause-aware text via gemini-4-hydrogen
      if (!extractedText && pdfBase64) {
        const ai = getGeminiClient();
        if (!ai) {
          res.status(500).json({ error: 'GEMINI_API_KEY is required for PDF OCR parsing.' });
          return;
        }
        const pdfRes = await generateContentWithRetry(ai, {
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: 'application/pdf',
                  data: pdfBase64,
                },
              },
              {
                text: 'Extract all regulations, rules, syllabus items, and clauses from this PDF cleanly. Insert "--- Page N ---" markers for each page and format section/clause headers as "Clause X.Y Title" followed by the verbatim text.',
              },
            ],
          },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
        extractedText = (pdfRes.text ?? '').trim();
      }

      if (!extractedText) {
        res.status(400).json({ error: 'Please paste circular text or upload a .txt / .md / .pdf file.' });
        return;
      }

      const newChunks = parseDocumentIntoClauseChunks({
        rawText: extractedText,
        documentTitle,
        regulation,
        category,
        department,
        effectiveDate,
      });

      if (newChunks.length === 0) {
        res.status(400).json({ error: 'Could not extract any readable clauses from the submitted document.' });
        return;
      }

      corpusChunks = [...newChunks, ...corpusChunks];

      // Embed newly ingested chunks if API key is active
      const texts = newChunks.map(
        (c) => `${c.regulation} | ${c.documentTitle} | ${c.clause} ${c.sectionTitle}\n${c.text}`
      );
      const vectors = await embedTexts(texts);
      if (vectors && vectors.length === newChunks.length) {
        newChunks.forEach((c, idx) => {
          if (vectors[idx] && vectors[idx].length > 0) {
            chunkEmbeddings.set(c.id, vectors[idx]);
          }
        });
        embeddingsReadyCount = chunkEmbeddings.size;
      }
      lastIndexedAt = new Date().toISOString();

      res.json({
        addedChunks: newChunks,
        totalChunks: corpusChunks.length,
        embeddingsIndexed: chunkEmbeddings.size,
        lastIndexedAt,
      });
    } catch (err) {
      res.status(500).json({ error: formatApiError(err) || 'Document ingestion failed.' });
    }
  });

  // Admin Re-Index Endpoint
  app.post('/api/documents/reindex', async (_req, res) => {
    const started = Date.now();
    chunkEmbeddings.clear();
    embeddingsReadyCount = 0;
    const embedded = await ensureCorpusEmbeddings(true);
    lastIndexedAt = new Date().toISOString();
    res.json({
      reindexedChunks: corpusChunks.length,
      embeddingsIndexed: chunkEmbeddings.size,
      usedDenseModel: embedded,
      durationMs: Date.now() - started,
      lastIndexedAt,
    });
  });

  // Delete custom ingested document
  app.delete('/api/documents/:documentId', (req, res) => {
    const { documentId } = req.params;
    const before = corpusChunks.length;
    const removedIds = corpusChunks
      .filter((c) => c.documentId === documentId && c.isCustom)
      .map((c) => c.id);
    if (removedIds.length === 0) {
      res.status(404).json({ error: 'Custom document not found.' });
      return;
    }
    corpusChunks = corpusChunks.filter((c) => !(c.documentId === documentId && c.isCustom));
    removedIds.forEach((id) => chunkEmbeddings.delete(id));
    embeddingsReadyCount = chunkEmbeddings.size;
    res.json({
      removedCount: before - corpusChunks.length,
      totalChunks: corpusChunks.length,
    });
  });

  // Feedback Endpoints
  app.get('/api/feedback', (_req, res) => {
    res.json({ feedback: feedbackStore });
  });

  app.post('/api/feedback', (req, res) => {
    const {
      queryId,
      query,
      regulation = 'All',
      language = 'en',
      mode = 'improved_rag',
      helpful,
      issueTag,
      citedClauses = [],
    } = req.body as Partial<FeedbackEntry>;

    if (!queryId || !query || typeof helpful !== 'boolean') {
      res.status(400).json({ error: 'Invalid feedback payload.' });
      return;
    }

    const entry: FeedbackEntry = {
      id: `fb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      queryId,
      query,
      regulation,
      language,
      mode,
      helpful,
      issueTag: issueTag || (helpful ? 'Verified Citation' : 'Needs Review'),
      citedClauses,
      timestamp: new Date().toISOString(),
    };

    feedbackStore.unshift(entry);
    res.json({ entry, totalFeedback: feedbackStore.length });
  });

  app.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  // Frontend serving: Vite middleware in dev, static dist/ in production (Cloud Run sets K_SERVICE)
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Production bundle not built. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[CampusIQ] Server running at http://0.0.0.0:${PORT} (prod=${isProd})`);
  });
}

startServer();
