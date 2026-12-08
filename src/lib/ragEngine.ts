import type {
  Department,
  DocumentCategory,
  DocumentChunk,
  LanguageMode,
  RegulationYear,
  ScoredEvidence,
  SuggestedCalculator,
  VerifiedCitation,
} from '../types/campus.ts';

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'as', 'or', 'and',
  'if', 'it', 'its', 'this', 'that', 'these', 'those', 'what', 'when', 'where',
  'how', 'who', 'which', 'can', 'could', 'should', 'would', 'will', 'shall',
  'do', 'does', 'did', 'have', 'has', 'had', 'my', 'your', 'our', 'their', 'i',
  'we', 'you', 'they', 'he', 'she', 'about', 'into', 'than', 'then', 'there',
  'get', 'give', 'take', 'make', 'per', 'any', 'all', 'also', 'but', 'not',
  'enna', 'evlo', 'epdi', 'la', 'ku', 'da', 'ah', 'oru', 'na', 'irundha', 'venum',
  'பற்றி', 'என்ன', 'எவ்வளவு', 'மற்றும்', 'அல்லது', 'ஒரு', 'என', 'ஆகும்',
]);

/**
 * Bilingual Tamil + Tanglish to canonical English domain expansion dictionary.
 * Ensures BM25 keyword retrieval bridges Tamil script and Romanized Tanglish queries
 * onto official English Anna University regulation clauses.
 */
const BILINGUAL_SYNONYMS: Record<string, string[]> = {
  // Tamil script
  'வருகை': ['attendance', '75%', 'condonation'],
  'வருகைப்': ['attendance', '75%', 'condonation'],
  'மருத்துவ': ['medical', 'condonation', 'certificate', '65%'],
  'மருத்துவச்': ['medical', 'condonation', 'certificate'],
  'தேர்ச்சி': ['pass', 'passing', '50%', '45%'],
  'மதிப்பெண்': ['marks', 'grade', 'internal', '40', '60'],
  'மதிப்பெண்கள்': ['marks', 'grade', 'internal'],
  'செமஸ்டர்': ['semester', 'end', 'exam'],
  'தேர்வு': ['exam', 'examination', 'end', 'semester'],
  'தேர்வில்': ['exam', 'examination', 'end'],
  'பாடத்தில்': ['course', 'subject', 'passing'],
  'கட்டணம்': ['fee', 'fees', '300', '400', 'condonation'],
  'மறுகூட்டல்': ['revaluation', 'photocopy', 'review'],
  'மறுமதிப்பீடு': ['revaluation', 'photocopy', 'review'],
  'விகிதம்': ['weightage', 'internal', '40', '60', '20', '80'],
  'வித்தியாசம்': ['r2017', 'r2021', 'weightage', 'cgpa'],
  'மொத்தம்': ['total', 'credits', '165', '50%'],
  'விடுப்பு': ['leave', 'withdrawal', 'break', 'od'],
  'முயற்சி': ['attempt', 'arrear', 'attempts'],
  'முயற்சிகள்': ['attempts', 'arrear'],
  'சேர்க்கப்படுமா': ['retained', 'internal', 'arrear'],
  'எழுதலாமா': ['eligible', 'appear', 'exam', 'condonation'],
  // Tanglish / phonetic Tamil
  varugai: ['attendance', '75%'],
  maruthuva: ['medical', 'condonation'],
  therchi: ['pass', 'passing', '50%'],
  marukootal: ['revaluation', 'photocopy'],
  reval: ['revaluation', 'photocopy', '400', '300'],
  ezhudha: ['appear', 'exam', 'eligible'],
  ezhudhalama: ['eligible', 'exam', 'condonation'],
  vaanga: ['distinction', 'classification', 'cgpa', 'get'],
  kidaikuma: ['eligible', 'distinction', 'allowed'],
  kidaikum: ['allowed', 'eligible', 'maximum'],
  edutha: ['withdrawal', 'grade'],
  aaga: ['pass', 'passing'],
  pass: ['pass', 'passing', '50%', '45%'],
  arrear: ['arrear', 'reappear', 'u', 'ra'],
  arrears: ['arrear', 'reappear', 'u', 'ra'],
  od: ['od', 'on-duty', 'duty', 'hackathon'],
  aids: ['ai', 'ds', 'data', 'science', '165'],
};

const TANGLISH_MARKERS = new Set([
  'enna', 'evlo', 'epdi', 'venum', 'kidaikuma', 'kidaikum', 'aaguma', 'irundha',
  'ezhudha', 'ezhudhalama', 'vaanga', 'edutha', 'panna', 'podhuma', 'sollunga',
  'la', 'ku', 'varugai', 'therchi', 'marukootal', 'aaga', 'mudiyuma', 'illana',
]);

export function detectQueryLanguage(query: string): LanguageMode {
  const tamilChars = (query.match(/[\u0B80-\u0BFF]/g) || []).length;
  if (tamilChars >= 3) {
    return 'ta';
  }
  const lowerWords = query
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let tanglishHits = 0;
  for (const w of lowerWords) {
    if (TANGLISH_MARKERS.has(w) || w.endsWith('-la') || w.endsWith('-ku')) {
      tanglishHits++;
    }
  }
  if (tanglishHits >= 1) {
    return 'tanglish';
  }
  return 'en';
}

export function tokenizeBilingual(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/r[\s-]?2021/g, ' r2021 ')
    .replace(/r[\s-]?2017/g, ' r2017 ')
    .replace(/r[\s-]?2025/g, ' r2025 ')
    .replace(/(\d+)\s*%/g, ' $1% $1 ')
    .replace(/[^\p{L}\p{N}%.\s-]/gu, ' ');

  const rawTokens = cleaned.split(/\s+/).filter(Boolean);
  const expanded: string[] = [];

  for (const raw of rawTokens) {
    // Strip common Tanglish suffixes like "r2021-la" -> "r2021"
    const parts = raw.split('-').filter(Boolean);
    for (const part of parts) {
      if (part.length === 0) continue;
      const stripped = part.replace(/^\.+|\.+$/g, '');
      if (!stripped || STOP_WORDS.has(stripped)) continue;
      expanded.push(stripped);

      const syn = BILINGUAL_SYNONYMS[stripped];
      if (syn) {
        for (const s of syn) expanded.push(s);
      } else {
        // Prefix match for Tamil agglutinative forms (e.g., வருகைப், மருத்துவச்)
        for (const [key, vals] of Object.entries(BILINGUAL_SYNONYMS)) {
          if (key.length >= 4 && stripped.startsWith(key)) {
            for (const v of vals) expanded.push(v);
            break;
          }
        }
      }
    }
  }
  return expanded;
}

/**
 * Okapi BM25 scorer over clause-aware document chunks.
 */
export function scoreBm25(
  query: string,
  chunks: DocumentChunk[],
  k1 = 1.5,
  b = 0.75
): Map<string, { score: number; matchedTerms: string[] }> {
  const queryTokens = Array.from(new Set(tokenizeBilingual(query)));
  const results = new Map<string, { score: number; matchedTerms: string[] }>();

  if (queryTokens.length === 0 || chunks.length === 0) {
    for (const c of chunks) results.set(c.id, { score: 0, matchedTerms: [] });
    return results;
  }

  const docTokenMap = new Map<string, string[]>();
  const docFreq = new Map<string, number>();
  let totalLen = 0;

  for (const chunk of chunks) {
    const combined = [
      chunk.documentTitle,
      chunk.regulation,
      chunk.clause,
      chunk.sectionTitle,
      chunk.keywords.join(' '),
      chunk.tamilSummary,
      chunk.text,
    ].join(' ');
    const tokens = tokenizeBilingual(combined);
    docTokenMap.set(chunk.id, tokens);
    totalLen += tokens.length;

    const unique = new Set(tokens);
    for (const term of unique) {
      docFreq.set(term, (docFreq.get(term) || 0) + 1);
    }
  }

  const avgdl = totalLen / chunks.length || 1;
  const N = chunks.length;

  for (const chunk of chunks) {
    const tokens = docTokenMap.get(chunk.id) || [];
    const dl = tokens.length || 1;
    const tfMap = new Map<string, number>();
    for (const t of tokens) tfMap.set(t, (tfMap.get(t) || 0) + 1);

    let score = 0;
    const matchedTerms: string[] = [];

    for (const qTerm of queryTokens) {
      const tf = tfMap.get(qTerm) || 0;
      if (tf === 0) continue;
      matchedTerms.push(qTerm);
      const df = docFreq.get(qTerm) || 0;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      const denom = tf + k1 * (1 - b + b * (dl / avgdl));
      score += idf * ((tf * (k1 + 1)) / denom);
    }

    results.set(chunk.id, { score, matchedTerms });
  }

  return results;
}

/**
 * Deterministic lightweight character-trigram + token hashed embedding vector
 * used as fallback dense vector when live Gemini Embedding vectors are unavailable
 * or during deterministic unit tests.
 */
export function buildDeterministicVector(text: string, dims = 128): number[] {
  const vec = new Array<number>(dims).fill(0);
  const tokens = tokenizeBilingual(text);

  const hashStr = (str: string): number => {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  };

  for (const tok of tokens) {
    const idx = hashStr(tok) % dims;
    vec[idx] += 2.0;
    if (tok.length >= 4) {
      for (let i = 0; i <= tok.length - 3; i++) {
        const tri = tok.slice(i, i + 3);
        vec[hashStr(tri) % dims] += 0.35;
      }
    }
  }

  const norm = Math.sqrt(vec.reduce((acc, v) => acc + v * v, 0));
  if (norm > 0) {
    for (let i = 0; i < dims; i++) vec[i] /= norm;
  }
  return vec;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a || !b || a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export interface HybridRetrievalOptions {
  query: string;
  chunks: DocumentChunk[];
  regulationFilter: RegulationYear;
  departmentFilter: Department;
  queryEmbedding?: number[] | null;
  chunkEmbeddings?: Map<string, number[]>;
  mode: 'improved_rag' | 'basic_rag';
  topK?: number;
}

/**
 * Executes Metadata Filtering -> BM25 + Dense Vector Retrieval -> Reciprocal Rank Fusion (RRF) -> Cross-Encoder Style Reranking.
 */
export function runHybridRetrieval(options: HybridRetrievalOptions): ScoredEvidence[] {
  const {
    query,
    chunks,
    regulationFilter,
    departmentFilter,
    queryEmbedding,
    chunkEmbeddings,
    mode,
    topK = 5,
  } = options;

  // 1. Metadata filter (regulation & department)
  const filtered = chunks.filter((c) => {
    const regOk = regulationFilter === 'All' || c.regulation === regulationFilter;
    const deptOk =
      departmentFilter === 'All Departments' ||
      c.department === 'All Departments' ||
      c.department === departmentFilter;
    return regOk && deptOk;
  });

  const pool = filtered.length > 0 ? filtered : chunks;
  if (pool.length === 0) return [];

  // 2. BM25 scores
  const bm25Map = scoreBm25(query, pool);

  // 3. Dense similarity scores (real Gemini embeddings when provided, else deterministic hashed embeddings)
  const useExternalDense =
    Boolean(queryEmbedding && queryEmbedding.length > 0) &&
    Boolean(chunkEmbeddings && chunkEmbeddings.size > 0);
  const fallbackQueryVec = useExternalDense ? null : buildDeterministicVector(query);

  const denseMap = new Map<string, number>();
  for (const chunk of pool) {
    let sim = 0;
    if (useExternalDense && queryEmbedding && chunkEmbeddings?.has(chunk.id)) {
      sim = Math.max(0, cosineSimilarity(queryEmbedding, chunkEmbeddings.get(chunk.id)!));
    } else if (fallbackQueryVec) {
      const chunkVec = buildDeterministicVector(
        `${chunk.sectionTitle} ${chunk.keywords.join(' ')} ${chunk.text} ${chunk.tamilSummary}`
      );
      sim = Math.max(0, cosineSimilarity(fallbackQueryVec, chunkVec));
    }
    denseMap.set(chunk.id, sim);
  }

  // Basic RAG mode: dense retrieval only, no BM25 fusion or reranking
  if (mode === 'basic_rag') {
    const denseOnly = pool
      .map((chunk): ScoredEvidence => {
        const denseScore = denseMap.get(chunk.id) || 0;
        const bm25Info = bm25Map.get(chunk.id) || { score: 0, matchedTerms: [] };
        return {
          chunk,
          bm25Score: Number(bm25Info.score.toFixed(3)),
          denseScore: Number(denseScore.toFixed(3)),
          rrfScore: 0,
          rerankScore: Number(denseScore.toFixed(3)),
          finalScore: Number(denseScore.toFixed(3)),
          matchedTerms: bm25Info.matchedTerms,
        };
      })
      .sort((a, b) => b.denseScore - a.denseScore);
    return denseOnly.slice(0, topK);
  }

  // 4. Reciprocal Rank Fusion (RRF, k = 60)
  const bm25Sorted = [...pool].sort(
    (a, b) => (bm25Map.get(b.id)?.score || 0) - (bm25Map.get(a.id)?.score || 0)
  );
  const denseSorted = [...pool].sort(
    (a, b) => (denseMap.get(b.id) || 0) - (denseMap.get(a.id) || 0)
  );

  const bm25Rank = new Map<string, number>();
  bm25Sorted.forEach((c, idx) => bm25Rank.set(c.id, idx + 1));

  const denseRank = new Map<string, number>();
  denseSorted.forEach((c, idx) => denseRank.set(c.id, idx + 1));

  const RRF_K = 60;
  const maxBm25 = Math.max(
    0.001,
    ...pool.map((c) => bm25Map.get(c.id)?.score || 0)
  );

  // 5. Cross-encoder inspired multi-signal reranker
  const queryLower = query.toLowerCase();
  const queryTerms = Array.from(new Set(tokenizeBilingual(query)));
  const queryNumbers = new Set(queryLower.match(/\d+(\.\d+)?%?/g) || []);

  const scored: ScoredEvidence[] = pool.map((chunk) => {
    const bm25Info = bm25Map.get(chunk.id) || { score: 0, matchedTerms: [] };
    const denseScore = denseMap.get(chunk.id) || 0;
    const rrfScore =
      1 / (RRF_K + (bm25Rank.get(chunk.id) || pool.length)) +
      1 / (RRF_K + (denseRank.get(chunk.id) || pool.length));

    const normBm25 = bm25Info.score / maxBm25;

    // Cross-encoder lexical-structural salience features:
    const titleLower = `${chunk.sectionTitle} ${chunk.clause}`.toLowerCase();
    const bodyLower = `${chunk.text} ${chunk.tamilSummary}`.toLowerCase();
    const matchedInTitle = bm25Info.matchedTerms.filter((t) => titleLower.includes(t)).length;
    const termCoverage =
      queryTerms.length > 0 ? Math.min(1, bm25Info.matchedTerms.length / Math.min(queryTerms.length, 6)) : 0;

    let numericBonus = 0;
    for (const num of queryNumbers) {
      if (bodyLower.includes(num)) numericBonus += 0.08;
    }

    // Explicit regulation mention boost inside query
    let regMentionBonus = 0;
    if (queryLower.includes(chunk.regulation.toLowerCase())) {
      regMentionBonus = 0.14;
    }

    // Domain keyword hit boost
    const keywordHits = chunk.keywords.filter((kw) =>
      queryLower.includes(kw.toLowerCase()) || bm25Info.matchedTerms.includes(kw.toLowerCase())
    ).length;
    const keywordBonus = Math.min(0.18, keywordHits * 0.06);

    const titleBonus = Math.min(0.16, matchedInTitle * 0.06);

    // Reranker score combines calibrated dense, normalized BM25, term coverage, and structural signals
    // Penalize zero lexical match strongly when BM25 is zero (prevents out-of-corpus hallucinations!)
    const rawRerank =
      0.38 * denseScore +
      0.28 * normBm25 +
      0.20 * termCoverage +
      titleBonus +
      keywordBonus +
      Math.min(0.14, numericBonus) +
      regMentionBonus;

    const rerankScore = bm25Info.matchedTerms.length === 0 ? rawRerank * 0.35 : Math.min(1, rawRerank);

    // Normalize RRF into [0, 1] roughly (max RRF is 2/61 ≈ 0.0328)
    const normRrf = Math.min(1, rrfScore / (2 / (RRF_K + 1)));
    const finalScore = Number((0.65 * rerankScore + 0.35 * normRrf).toFixed(3));

    return {
      chunk,
      bm25Score: Number(bm25Info.score.toFixed(3)),
      denseScore: Number(denseScore.toFixed(3)),
      rrfScore: Number(rrfScore.toFixed(4)),
      rerankScore: Number(rerankScore.toFixed(3)),
      finalScore,
      matchedTerms: bm25Info.matchedTerms,
    };
  });

  scored.sort((a, b) => b.finalScore - a.finalScore);
  return scored.slice(0, topK);
}

/**
 * Abstention guard: determines whether retrieved evidence is strong enough to answer.
 * Prevents hallucination on out-of-corpus questions (e.g., hostel mess menu, bus pass dates, Mars campus).
 */
export function evaluateAbstention(
  query: string,
  evidence: ScoredEvidence[]
): { shouldAbstain: boolean; reason?: string; confidence: number } {
  if (evidence.length === 0) {
    return {
      shouldAbstain: true,
      reason: 'No indexed documents matched your current regulation/department filter.',
      confidence: 0,
    };
  }

  const top = evidence[0];
  const queryLower = query.toLowerCase();
  const topCorpusText = `${top.chunk.documentTitle} ${top.chunk.sectionTitle} ${top.chunk.text} ${top.chunk.tamilSummary}`.toLowerCase();

  // Explicit out-of-scope entities not covered in Anna University academic regulations/syllabi
  // unless an administrator explicitly ingests a circular containing those terms.
  const outOfScopeKeywords = [
    'hostel', 'mess', 'bus pass', 'laptop', 'mars', 'drone', 'canteen',
    'parking', 'wifi password', 'uniform', 'scholarship bank', 'shuttle',
    'ஹாஸ்டல்', 'லேப்டாப்', 'பஸ் பாஸ்',
  ];
  const hitOutOfScope = outOfScopeKeywords.filter((kw) => queryLower.includes(kw));
  const unsupportedOutOfScope = hitOutOfScope.filter((kw) => !topCorpusText.includes(kw));

  if (unsupportedOutOfScope.length > 0) {
    return {
      shouldAbstain: true,
      reason: `No indexed official Anna University regulation, syllabus, or circular contains policy rules for "${unsupportedOutOfScope.join(', ')}".`,
      confidence: Math.min(0.22, Number((top.rerankScore * 0.35).toFixed(2))),
    };
  }

  // Filter out generic regulation labels when measuring genuine topical alignment
  const genericWords = new Set([
    'r2021', 'r2017', 'r2025', 'anna', 'university', 'igce', 'regulation',
    'regulations', 'rule', 'rules', 'policy', 'campus', 'students', 'student',
    'college', 'date', 'dates',
  ]);
  const queryTopicalTokens = Array.from(new Set(tokenizeBilingual(query))).filter(
    (t) => !genericWords.has(t)
  );
  const topicalMatches = top.matchedTerms.filter((t) => !genericWords.has(t));
  const topicalCoverage =
    queryTopicalTokens.length > 0 ? topicalMatches.length / queryTopicalTokens.length : 0;

  if (top.bm25Score < 1.2 || topicalMatches.length === 0) {
    return {
      shouldAbstain: true,
      reason: 'Insufficient supporting evidence found in the indexed official clauses to verify an answer.',
      confidence: Math.min(0.32, Number((top.rerankScore * 0.5).toFixed(2))),
    };
  }

  if (queryTopicalTokens.length >= 4 && topicalCoverage < 0.25 && top.bm25Score < 4.5) {
    return {
      shouldAbstain: true,
      reason: 'Most concepts in the question do not appear in any indexed official regulation or circular.',
      confidence: Math.min(0.34, Number((top.rerankScore * 0.55).toFixed(2))),
    };
  }

  if (top.rerankScore < 0.34 && top.bm25Score < 3.0) {
    return {
      shouldAbstain: true,
      reason: 'Retrieved passages have weak relevance to the query; abstaining to avoid inventing policy details.',
      confidence: Number((top.rerankScore * 0.7).toFixed(2)),
    };
  }

  const confidence = Math.min(
    0.98,
    Math.max(0.55, Number((0.45 + top.rerankScore * 0.52).toFixed(2)))
  );
  return { shouldAbstain: false, confidence };
}

/**
 * Programmatic Citation Verification (Trust Layer):
 * Verifies that every cited passage exists in the retrieved evidence and that
 * the quoted snippet / factual claims genuinely appear in the official source text.
 */
export function verifyCitations(
  answerText: string,
  rawCitations: { chunkId: string; quotedSnippet: string }[],
  retrievedEvidence: ScoredEvidence[]
): {
  verifiedCitations: VerifiedCitation[];
  verificationStatus: 'verified' | 'partial' | 'unverified';
} {
  const chunkLookup = new Map<string, DocumentChunk>();
  for (const ev of retrievedEvidence) {
    chunkLookup.set(ev.chunk.id, ev.chunk);
  }

  const verifiedCitations: VerifiedCitation[] = [];
  const seen = new Set<string>();

  rawCitations.forEach((raw) => {
    if (seen.has(raw.chunkId)) return;
    const chunk = chunkLookup.get(raw.chunkId);
    if (!chunk) return;
    seen.add(raw.chunkId);

    const sourceTokens = new Set(
      tokenizeBilingual(`${chunk.text} ${chunk.tamilSummary} ${chunk.sectionTitle} ${chunk.clause}`)
    );
    const snippetTokens = tokenizeBilingual(raw.quotedSnippet || '');
    const answerTokens = tokenizeBilingual(answerText);

    // Check literal substring or high token overlap against official source text
    const cleanSource = chunk.text.toLowerCase().replace(/\s+/g, ' ');
    const cleanSnippet = (raw.quotedSnippet || '').toLowerCase().replace(/\s+/g, ' ').trim();
    const isDirectSubstring =
      cleanSnippet.length >= 16 && cleanSource.includes(cleanSnippet.slice(0, Math.min(48, cleanSnippet.length)));

    let overlapCount = 0;
    const basisTokens = snippetTokens.length >= 3 ? snippetTokens : answerTokens;
    for (const tok of basisTokens) {
      if (sourceTokens.has(tok)) overlapCount++;
    }
    const overlapRatio =
      basisTokens.length > 0 ? Number((overlapCount / basisTokens.length).toFixed(2)) : 0;

    const verified = isDirectSubstring || overlapRatio >= 0.45;
    const verificationNote = isDirectSubstring
      ? 'Exact passage quote verified in official source text'
      : verified
        ? `Supporting evidence verified (${Math.round(overlapRatio * 100)}% lexical overlap with clause)`
        : 'Flagged: low direct lexical overlap with cited source passage';

    verifiedCitations.push({
      index: verifiedCitations.length + 1,
      chunkId: chunk.id,
      documentTitle: chunk.documentTitle,
      regulation: chunk.regulation,
      page: chunk.page,
      clause: chunk.clause,
      sectionTitle: chunk.sectionTitle,
      effectiveDate: chunk.effectiveDate,
      quotedSnippet:
        raw.quotedSnippet && raw.quotedSnippet.trim().length > 10
          ? raw.quotedSnippet.trim()
          : chunk.text.slice(0, 170) + (chunk.text.length > 170 ? '…' : ''),
      verified,
      overlapRatio: isDirectSubstring ? 1 : overlapRatio,
      verificationNote,
    });
  });

  if (verifiedCitations.length === 0) {
    return { verifiedCitations: [], verificationStatus: 'unverified' };
  }

  const verifiedCount = verifiedCitations.filter((c) => c.verified).length;
  const verificationStatus =
    verifiedCount === verifiedCitations.length
      ? 'verified'
      : verifiedCount > 0
        ? 'partial'
        : 'unverified';

  return { verifiedCitations, verificationStatus };
}

/**
 * Detects whether a student query would benefit from one of the deterministic numeric calculators.
 */
export function detectSuggestedCalculator(query: string): SuggestedCalculator | undefined {
  const q = query.toLowerCase();
  if (/(cgpa|gpa|percentage|grade point|distinction|first class)/.test(q)) {
    return {
      tool: 'cgpa',
      label: 'Open GPA & CGPA Calculator',
      reason: 'Use the deterministic calculator for exact credit-weighted GPA, CGPA, and degree classification.',
    };
  }
  if (/(attendance|condonation|65%|75%|varugai|shortage|od|absent|hours)/.test(q)) {
    return {
      tool: 'attendance',
      label: 'Open Attendance & Condonation Calculator',
      reason: 'Compute exact attendance percentage and consecutive classes needed to reach 75% or 65%.',
    };
  }
  if (/(arrear|pass mark|passing|internal|45%|50%|reappear|revaluation|fail)/.test(q)) {
    return {
      tool: 'arrear',
      label: 'Open Arrear & Passing Calculator',
      reason: 'Verify exact End-Semester minimum marks required given your Internal Assessment score.',
    };
  }
  return undefined;
}

/**
 * Clause-aware document chunker (Module 1: Document Pipeline).
 * Splits official regulation / circular text along Clause / Section / numbered headings
 * and attaches regulation, page, clause, and effective-date metadata.
 */
export function parseDocumentIntoClauseChunks(params: {
  rawText: string;
  documentTitle: string;
  regulation: Exclude<RegulationYear, 'All'>;
  category: DocumentCategory;
  department: Department;
  effectiveDate: string;
}): DocumentChunk[] {
  const { rawText, documentTitle, regulation, category, department, effectiveDate } = params;
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const docId = `custom-${Date.now()}`;
  // Split on lines starting with Clause X.Y, Section X.Y, or numbered headings like "1.2 Title"
  const lines = normalized.split('\n');
  const blocks: { clause: string; sectionTitle: string; textLines: string[]; page: number }[] = [];

  const headingRegex = /^(?:(?:Clause|Section|Circular\s+Sec|Rule|Article)\s+([0-9]+(?:\.[0-9]+)*)[:.\-\s]*(.*)|([0-9]+\.[0-9]+)\s+(.+))$/i;
  const pageMarkerRegex = /^---?\s*Page\s+(\d+)\s*---?$/i;

  let currentPage = 1;
  let currentBlock: { clause: string; sectionTitle: string; textLines: string[]; page: number } | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (currentBlock && currentBlock.textLines.length > 0 && currentBlock.textLines.join(' ').length > 650) {
        blocks.push(currentBlock);
        currentBlock = null;
      }
      continue;
    }

    const pageMatch = line.match(pageMarkerRegex);
    if (pageMatch) {
      currentPage = Math.max(1, parseInt(pageMatch[1], 10));
      continue;
    }

    const headMatch = line.match(headingRegex);
    if (headMatch) {
      if (currentBlock && currentBlock.textLines.length > 0) {
        blocks.push(currentBlock);
      }
      const clauseNum = headMatch[1] || headMatch[3];
      const title = (headMatch[2] || headMatch[4] || 'Official Provision').trim();
      currentBlock = {
        clause: `Clause ${clauseNum}`,
        sectionTitle: title || `Clause ${clauseNum}`,
        textLines: [],
        page: currentPage,
      };
    } else {
      if (!currentBlock) {
        currentBlock = {
          clause: `Section ${blocks.length + 1}`,
          sectionTitle: line.slice(0, 72),
          textLines: [line],
          page: currentPage,
        };
      } else {
        currentBlock.textLines.push(line);
      }
    }
  }

  if (currentBlock && currentBlock.textLines.length > 0) {
    blocks.push(currentBlock);
  }

  return blocks.map((b, idx) => {
    const text = b.textLines.join(' ').trim();
    const keywords = Array.from(new Set(tokenizeBilingual(`${b.sectionTitle} ${text}`))).slice(0, 14);
    return {
      id: `${docId}-c${idx + 1}`,
      documentId: docId,
      documentTitle: documentTitle.trim() || 'Uploaded Official Document',
      regulation,
      category,
      department,
      page: b.page,
      clause: b.clause,
      sectionTitle: b.sectionTitle,
      effectiveDate: effectiveDate.trim() || 'Current Academic Year',
      text,
      tamilSummary: `${regulation} (${b.clause}): ${b.sectionTitle}`,
      keywords,
      isCustom: true,
    };
  });
}
