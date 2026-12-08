import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  History,
  Send,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';
import { SAMPLE_QUERIES } from '../data/annaUniversityCorpus';
import type {
  ChatTurn,
  Department,
  DocumentChunk,
  LanguageMode,
  RagQueryResponse,
  RegulationYear,
  RetrievalMode,
} from '../types/campus';
import type { CalculatorSubTab } from './CalculatorsView';

interface AssistantViewProps {
  corpus: DocumentChunk[];
  turns: ChatTurn[];
  regulationFilter: RegulationYear;
  departmentFilter: Department;
  preferredLanguage: LanguageMode | 'auto';
  retrievalMode: RetrievalMode;
  isLoading: boolean;
  errorMessage: string | null;
  composerRef: React.RefObject<HTMLTextAreaElement | null>;
  onChangeRegulation: (reg: RegulationYear) => void;
  onChangeDepartment: (dept: Department) => void;
  onChangeLanguage: (lang: LanguageMode | 'auto') => void;
  onChangeMode: (mode: RetrievalMode) => void;
  onSubmitQuery: (query: string, overrideReg?: RegulationYear) => void;
  onInspectCitation: (chunk: DocumentChunk, snippet?: string) => void;
  onOpenCalculator: (tool: CalculatorSubTab) => void;
  onSubmitFeedback: (turnId: string, helpful: boolean, issueTag?: string) => void;
  onClearHistory: () => void;
}

const DEPARTMENTS: Department[] = [
  'All Departments',
  'B.Tech AI & DS',
  'B.E. CSE',
  'B.E. ECE',
  'B.E. Mech',
];

function renderAnswerWithInlineCitations(
  answer: string,
  citations: RagQueryResponse['citations'],
  corpus: DocumentChunk[],
  onInspect: (chunk: DocumentChunk, snippet?: string) => void
) {
  const parts = answer.split(/(\[\d+\])/g);
  return parts.map((part, idx) => {
    const match = part.match(/^\[(\d+)\]$/);
    if (!match) {
      return <Fragment key={idx}>{part}</Fragment>;
    }
    const citNum = parseInt(match[1], 10);
    const citation = citations.find((c) => c.index === citNum);
    if (!citation) {
      return (
        <span key={idx} className="font-mono text-xs text-slate-500">
          {part}
        </span>
      );
    }
    const chunk = corpus.find((c) => c.id === citation.chunkId);
    return (
      <button
        key={idx}
        type="button"
        onClick={() => chunk && onInspect(chunk, citation.quotedSnippet)}
        title={`${citation.documentTitle} — ${citation.clause} (Page ${citation.page})`}
        className="inline-flex items-center justify-center mx-0.5 px-1.5 py-0.5 text-xs font-mono font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-sm align-baseline transition-colors cursor-pointer"
      >
        [{citNum}]
      </button>
    );
  });
}

export function AssistantView({
  corpus,
  turns,
  regulationFilter,
  departmentFilter,
  preferredLanguage,
  retrievalMode,
  isLoading,
  errorMessage,
  composerRef,
  onChangeRegulation,
  onChangeDepartment,
  onChangeLanguage,
  onChangeMode,
  onSubmitQuery,
  onInspectCitation,
  onOpenCalculator,
  onSubmitFeedback,
  onClearHistory,
}: AssistantViewProps) {
  const [draft, setDraft] = useState('');
  const [expandedPipeline, setExpandedPipeline] = useState<Record<string, boolean>>({});
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (turns.length > 0) {
      feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [turns.length, isLoading]);

  const handleSend = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || isLoading) return;
    setDraft('');
    onSubmitQuery(trimmed);
  };

  const handleRunSample = (query: string, reg: RegulationYear) => {
    if (isLoading) return;
    setDraft('');
    onSubmitQuery(query, reg);
  };

  const togglePipeline = (turnId: string) => {
    setExpandedPipeline((prev) => ({ ...prev, [turnId]: !prev[turnId] }));
  };

  const renderFilterControls = () => (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold text-slate-900 mb-2">Response Language</p>
        <div
          role="group"
          aria-label="Response language preference"
          className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200"
        >
          {[
            { id: 'auto' as const, label: 'Auto' },
            { id: 'en' as const, label: 'English' },
            { id: 'ta' as const, label: 'தமிழ்' },
            { id: 'tanglish' as const, label: 'Tanglish' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeLanguage(opt.id)}
              aria-pressed={preferredLanguage === opt.id}
              className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                preferredLanguage === opt.id
                  ? 'bg-white text-blue-800 font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label htmlFor="profile-regulation" className="block text-xs font-semibold text-slate-900 mb-1.5">
          Regulation Filter
        </label>
        <select
          id="profile-regulation"
          value={regulationFilter}
          onChange={(e) => onChangeRegulation(e.target.value as RegulationYear)}
          className="w-full text-xs font-medium px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-blue-700"
        >
          <option value="All">All Regulations</option>
          <option value="R2021">R2021 · Anna University</option>
          <option value="R2017">R2017 · Anna University</option>
          <option value="R2025">R2025 · IGCE Autonomous</option>
        </select>
      </div>

      <div>
        <label htmlFor="profile-department" className="block text-xs font-semibold text-slate-900 mb-1.5">
          Department &amp; Programme
        </label>
        <select
          id="profile-department"
          value={departmentFilter}
          onChange={(e) => onChangeDepartment(e.target.value as Department)}
          className="w-full text-xs font-medium px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-blue-700"
        >
          {DEPARTMENTS.map((dept) => (
            <option key={dept} value={dept}>
              {dept}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="profile-mode" className="block text-xs font-semibold text-slate-900 mb-1.5">
          Retrieval Engine
        </label>
        <select
          id="profile-mode"
          value={retrievalMode}
          onChange={(e) => onChangeMode(e.target.value as RetrievalMode)}
          className="w-full text-xs font-medium px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-blue-700"
        >
          <option value="improved_rag">Improved RAG (Hybrid)</option>
          <option value="basic_rag">Basic RAG (Dense Only)</option>
          <option value="plain_llm">Plain LLM (No Retrieval)</option>
        </select>
      </div>

      <div className="pt-4 border-t border-slate-200">
        <p className="text-xs font-semibold text-slate-900 mb-2">Sample Bilingual Queries</p>
        <div className="space-y-1.5">
          {SAMPLE_QUERIES.map((sq) => (
            <button
              key={sq.id}
              type="button"
              disabled={isLoading}
              onClick={() => handleRunSample(sq.query, sq.regulation)}
              className="w-full text-left px-2.5 py-2 rounded-lg border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 transition-colors cursor-pointer disabled:opacity-50"
            >
              <span className="block text-[11px] font-medium text-blue-800">{sq.tag}</span>
              <span className="block text-xs text-slate-700 mt-0.5 line-clamp-2 leading-snug">
                {sq.label}
              </span>
            </button>
          ))}
        </div>
      </div>

      {turns.length > 0 && (
        <div className="pt-4 border-t border-slate-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5">
              <History className="w-3.5 h-3.5 text-slate-400" />
              Session Queries ({turns.length})
            </span>
            <button
              type="button"
              onClick={onClearHistory}
              className="text-xs text-slate-500 hover:text-red-700 cursor-pointer"
            >
              Clear
            </button>
          </div>
          <ul className="space-y-1 max-h-32 overflow-y-auto text-xs text-slate-600">
            {turns.map((t) => (
              <li key={t.id} className="truncate py-0.5">
                {t.query}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 lg:h-[calc(100vh-3.5rem)] max-w-[1440px] w-full mx-auto">
      {/* Left Student Profile & Retrieval Filter Sidebar (Desktop) */}
      <aside
        aria-label="Student profile and query filters"
        className="hidden lg:block w-[272px] shrink-0 bg-white border-r border-slate-200 p-5 overflow-y-auto"
      >
        {renderFilterControls()}
      </aside>

      {/* Main Conversation Stage */}
      <section className="flex-1 flex flex-col min-w-0 bg-[#F8FAFC]">
        {/* Mobile Filter Bar */}
        <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between gap-2">
          <p className="text-xs text-slate-600 truncate">
            {regulationFilter} · {departmentFilter} ·{' '}
            {preferredLanguage === 'auto' ? 'Auto Lang' : preferredLanguage.toUpperCase()}
          </p>
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            aria-expanded={mobileFiltersOpen}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Filters
          </button>
        </div>

        {mobileFiltersOpen && (
          <div className="lg:hidden bg-white border-b border-slate-200 p-4">
            {renderFilterControls()}
          </div>
        )}

        {/* Chat Messages Feed */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
          <div className="max-w-3xl mx-auto space-y-6">
            {turns.length === 0 && !isLoading && (
              <div className="py-8 sm:py-12 space-y-8">
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-blue-800">
                    Indra Ganesan College of Engineering · B.Tech AI &amp; DS · Anna University
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight leading-tight">
                    Citation-first guidance for Anna University regulations, syllabi, and exam rules
                  </h1>
                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                    Ask in English, தமிழ், or Tanglish. CampusIQ searches indexed official clauses using hybrid BM25 + dense retrieval, verifies every citation against source text, and abstains when official evidence is insufficient.
                  </p>
                </div>

                {/* Starter Query Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {SAMPLE_QUERIES.slice(0, 4).map((sq) => (
                    <button
                      key={sq.id}
                      type="button"
                      onClick={() => handleRunSample(sq.query, sq.regulation)}
                      className="text-left p-4 bg-white border border-slate-200 hover:border-blue-400 rounded-xl transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span className="font-semibold text-blue-800">{sq.tag}</span>
                        <span className="font-mono">{sq.regulation}</span>
                      </div>
                      <p className="text-sm font-medium text-slate-900 mt-1.5 leading-snug group-hover:text-blue-900">
                        {sq.query}
                      </p>
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 pt-2 border-t border-slate-200">
                  <span>{corpus.length} official clauses indexed</span>
                  <span aria-hidden="true">·</span>
                  <span>Regulations 2021, 2017 &amp; IGCE R2025</span>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => handleRunSample(SAMPLE_QUERIES[4].query, 'All')}
                    className="font-semibold text-blue-800 hover:underline cursor-pointer"
                  >
                    Try out-of-corpus abstention check
                  </button>
                </div>
              </div>
            )}

            {/* Rendered Conversation Turns */}
            {turns.map((turn) => {
              const res = turn.response;
              const pipelineOpen = Boolean(expandedPipeline[turn.id]);

              return (
                <article key={turn.id} className="space-y-3" data-testid="chat-turn">
                  {/* User Query Bubble */}
                  <div className="flex justify-end">
                    <div className="max-w-[85%] bg-blue-900 text-white rounded-xl rounded-tr-xs px-4 py-3 text-sm leading-relaxed">
                      <p>{turn.query}</p>
                      <p className="text-[11px] text-blue-200 mt-1.5 font-mono">
                        {res.regulationFilter} · {res.departmentFilter} · Detected:{' '}
                        {res.detectedLanguage === 'ta'
                          ? 'தமிழ்'
                          : res.detectedLanguage === 'tanglish'
                            ? 'Tanglish'
                            : 'English'}
                      </p>
                    </div>
                  </div>

                  {/* Assistant Grounded Answer Card */}
                  <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                    {/* Verification Status Strip (Icon + Text, Zero Pill Clutter) */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 text-xs">
                      <div className="flex items-center gap-2">
                        {res.verificationStatus === 'verified' && (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                            <ShieldCheck className="w-4 h-4" />
                            Citations Verified
                          </span>
                        )}
                        {res.verificationStatus === 'partial' && (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700">
                            <AlertTriangle className="w-4 h-4" />
                            Partially Verified
                          </span>
                        )}
                        {res.verificationStatus === 'abstained' && (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-red-700">
                            <ShieldAlert className="w-4 h-4" />
                            Abstained — Insufficient Official Evidence
                          </span>
                        )}
                        {res.verificationStatus === 'unverified' && (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
                            <AlertTriangle className="w-4 h-4" />
                            Unverified (Plain LLM — No Retrieval)
                          </span>
                        )}
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-slate-500">
                          {res.mode === 'improved_rag'
                            ? 'Improved RAG'
                            : res.mode === 'basic_rag'
                              ? 'Basic RAG'
                              : 'Plain LLM'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-slate-500 font-mono tabular-nums">
                        <span>Confidence {Math.round(res.confidence * 100)}%</span>
                        <span aria-hidden="true">·</span>
                        <span>{res.latencyMs} ms</span>
                      </div>
                    </div>

                    {/* Answer Prose with Interactive [1] [2] Citations */}
                    <div
                      data-testid="assistant-answer-text"
                      className="text-sm sm:text-[15px] leading-relaxed text-slate-800 whitespace-pre-line"
                    >
                      {renderAnswerWithInlineCitations(
                        res.answer,
                        res.citations,
                        corpus,
                        onInspectCitation
                      )}
                    </div>

                    {/* Verified Source Citations List */}
                    {res.citations.length > 0 && (
                      <div className="pt-3 border-t border-slate-100 space-y-2">
                        <p className="text-xs font-semibold text-slate-600">
                          Official Evidence &amp; Citation Verification
                        </p>
                        <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                          {res.citations.map((cit) => {
                            const chunk = corpus.find((c) => c.id === cit.chunkId);
                            return (
                              <div
                                key={`${turn.id}-${cit.chunkId}`}
                                className="p-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5"
                              >
                                <div className="space-y-1 min-w-0">
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                                    <span className="font-mono font-semibold text-blue-800">
                                      [{cit.index}]
                                    </span>
                                    <span className="font-semibold text-slate-900">
                                      {cit.documentTitle}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-500 font-mono tabular-nums">
                                    {cit.regulation} · Page {cit.page} · {cit.clause} · Effective{' '}
                                    {cit.effectiveDate}
                                  </p>
                                  <p className="text-xs text-slate-600 italic line-clamp-2">
                                    “{cit.quotedSnippet}”
                                  </p>
                                  <p
                                    className={`text-[11px] font-medium inline-flex items-center gap-1 ${
                                      cit.verified ? 'text-emerald-700' : 'text-amber-700'
                                    }`}
                                  >
                                    {cit.verified ? (
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                    ) : (
                                      <AlertTriangle className="w-3.5 h-3.5" />
                                    )}
                                    {cit.verificationNote}
                                  </p>
                                </div>
                                {chunk && (
                                  <button
                                    type="button"
                                    onClick={() => onInspectCitation(chunk, cit.quotedSnippet)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-50 border border-blue-200 rounded-md whitespace-nowrap shrink-0 self-start cursor-pointer"
                                  >
                                    <BookOpen className="w-3.5 h-3.5" />
                                    View Source Page
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Deterministic Calculator Handoff Suggestion */}
                    {res.suggestedCalculator && (
                      <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 bg-slate-50 border border-slate-200 rounded-lg">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <Calculator className="w-4 h-4 text-blue-800 shrink-0 mt-0.5" />
                          <div className="text-xs">
                            <p className="font-semibold text-slate-900">
                              Deterministic Calculator Recommended
                            </p>
                            <p className="text-slate-600 mt-0.5">
                              {res.suggestedCalculator.reason}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenCalculator(res.suggestedCalculator!.tool)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-blue-800 bg-white border border-blue-200 hover:bg-blue-50 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {res.suggestedCalculator.label}
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {/* Bottom Controls: Pipeline Inspector Toggle + Student Feedback */}
                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                      {res.retrievedEvidence.length > 0 ? (
                        <button
                          type="button"
                          aria-expanded={pipelineOpen}
                          onClick={() => togglePipeline(turn.id)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          {pipelineOpen ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                          Inspect retrieval scores ({res.retrievedEvidence.length} candidates)
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">No passages retrieved</span>
                      )}

                      <div className="flex items-center gap-2 text-xs">
                        {turn.feedback ? (
                          <span
                            data-testid="feedback-recorded"
                            className="text-emerald-700 font-medium"
                          >
                            Feedback saved ({turn.feedback.helpful ? 'Helpful' : 'Flagged'})
                          </span>
                        ) : (
                          <>
                            <span className="text-slate-500">Was this accurate?</span>
                            <button
                              type="button"
                              aria-label="Mark answer helpful"
                              onClick={() => onSubmitFeedback(turn.id, true, 'Verified Citation')}
                              className="inline-flex items-center gap-1 px-2 py-1 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 border border-slate-200 rounded-md cursor-pointer"
                            >
                              <ThumbsUp className="w-3.5 h-3.5" />
                              Yes
                            </button>
                            <button
                              type="button"
                              aria-label="Report answer issue"
                              onClick={() => onSubmitFeedback(turn.id, false, 'Wrong or Missing Clause')}
                              className="inline-flex items-center gap-1 px-2 py-1 text-slate-600 hover:text-red-700 hover:bg-red-50 border border-slate-200 rounded-md cursor-pointer"
                            >
                              <ThumbsDown className="w-3.5 h-3.5" />
                              Report
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Collapsible Hybrid Retrieval Telemetry Table */}
                    {pipelineOpen && res.retrievedEvidence.length > 0 && (
                      <div className="pt-2 overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 text-slate-500">
                              <th className="py-1.5 pr-3">Clause</th>
                              <th className="py-1.5 px-2 text-right font-mono">BM25</th>
                              <th className="py-1.5 px-2 text-right font-mono">
                                {res.usedDenseEmbeddings ? 'Dense (Embed-2)' : 'Dense'}
                              </th>
                              <th className="py-1.5 px-2 text-right font-mono">RRF</th>
                              <th className="py-1.5 pl-2 text-right font-mono">Rerank</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                            {res.retrievedEvidence.map((ev) => (
                              <tr key={ev.chunk.id} className="hover:bg-slate-50">
                                <td className="py-1.5 pr-3 font-sans">
                                  <button
                                    type="button"
                                    onClick={() => onInspectCitation(ev.chunk)}
                                    className="text-left text-blue-800 hover:underline font-medium cursor-pointer"
                                  >
                                    {ev.chunk.regulation} {ev.chunk.clause} — {ev.chunk.sectionTitle}
                                  </button>
                                </td>
                                <td className="py-1.5 px-2 text-right text-slate-700">
                                  {ev.bm25Score.toFixed(2)}
                                </td>
                                <td className="py-1.5 px-2 text-right text-slate-700">
                                  {ev.denseScore.toFixed(3)}
                                </td>
                                <td className="py-1.5 px-2 text-right text-slate-700">
                                  {ev.rrfScore.toFixed(4)}
                                </td>
                                <td className="py-1.5 pl-2 text-right font-semibold text-slate-900">
                                  {ev.rerankScore.toFixed(3)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}

            {isLoading && (
              <div
                role="status"
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
              >
                <p className="text-xs font-semibold text-blue-800">
                  Running hybrid BM25 + dense retrieval, reranking, and citation verification…
                </p>
                <div className="space-y-2 animate-pulse">
                  <div className="h-3.5 bg-slate-200 rounded w-11/12" />
                  <div className="h-3.5 bg-slate-200 rounded w-4/5" />
                  <div className="h-3.5 bg-slate-100 rounded w-2/3" />
                </div>
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm flex items-start gap-2.5"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div ref={feedEndRef} />
          </div>
        </div>

        {/* Sticky Query Composer */}
        <div className="bg-white border-t border-slate-200 px-4 sm:px-8 py-3.5">
          <form onSubmit={handleSend} className="max-w-3xl mx-auto space-y-2">
            <label htmlFor="campusiq-query-input" className="sr-only">
              Ask an Anna University regulation, syllabus, or exam question
            </label>
            <div className="flex items-stretch gap-2.5">
              <textarea
                id="campusiq-query-input"
                ref={composerRef}
                rows={2}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="Ask about R2021/R2017 attendance, arrears, CGPA, revaluation, or syllabus in English, தமிழ், or Tanglish…"
                className="flex-1 resize-none text-sm px-3.5 py-2.5 border border-slate-300 rounded-xl bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-700"
              />
              <button
                type="submit"
                disabled={isLoading || !draft.trim()}
                className="px-5 py-2.5 inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 disabled:bg-slate-200 disabled:text-slate-500 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                Ask
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Academic guide only — verify consequential attendance, revaluation, or graduation decisions against official Anna University documents.
            </p>
          </form>
        </div>
      </section>
    </div>
  );
}
