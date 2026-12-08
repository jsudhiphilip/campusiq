import {
  AlertTriangle,
  CheckCircle2,
  Play,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  BENCHMARK_QUESTIONS,
  REFERENCE_BENCHMARK_METRICS,
} from '../data/benchmarkQuestions';
import type { LanguageMode, SingleModeEval, ThreeWayEvalResult } from '../types/campus';

function MetricBar({
  value,
  max = 100,
  tone,
}: {
  value: number;
  max?: number;
  tone: 'blue' | 'emerald' | 'amber' | 'red';
}) {
  const pct = Math.min(100, Math.max(0, (value / max) * 100));
  const colorClass =
    tone === 'emerald'
      ? 'bg-emerald-600'
      : tone === 'amber'
        ? 'bg-amber-500'
        : tone === 'red'
          ? 'bg-red-600'
          : 'bg-blue-700';

  return (
    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
      <div className={`h-full ${colorClass} transition-all duration-300`} style={{ width: `${pct}%` }} />
    </div>
  );
}

function ModeResultColumn({
  title,
  subtitle,
  evalData,
  highlight,
}: {
  title: string;
  subtitle: string;
  evalData: SingleModeEval;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border p-4 space-y-3.5 flex flex-col ${
        highlight ? 'bg-blue-50/30 border-blue-300' : 'bg-white border-slate-200'
      }`}
    >
      <div className="pb-2.5 border-b border-slate-200">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {evalData.latencyMs} ms
          </span>
        </div>
        <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
      </div>

      <p className="text-xs sm:text-sm leading-relaxed text-slate-800 flex-1 whitespace-pre-line">
        {evalData.answer}
      </p>

      {evalData.citations.length > 0 && (
        <div className="pt-2 border-t border-slate-200 space-y-1 text-xs">
          <p className="font-semibold text-slate-600">Citations ({evalData.citations.length})</p>
          {evalData.citations.map((c) => (
            <p key={c.chunkId} className="font-mono text-[11px] text-slate-600">
              [{c.index}] {c.regulation} · p.{c.page} · {c.clause}{' '}
              {c.verified ? '✓ Verified' : '· Unverified'}
            </p>
          ))}
        </div>
      )}

      <dl className="pt-2.5 border-t border-slate-200 grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
        <div>
          <dt className="font-sans text-[11px] text-slate-500">Fact Coverage</dt>
          <dd className="font-semibold text-slate-900">
            {Math.round(evalData.factCoverage * 100)}%
          </dd>
        </div>
        <div>
          <dt className="font-sans text-[11px] text-slate-500">Citation Precision</dt>
          <dd className="font-semibold text-slate-900">
            {Math.round(evalData.citationPrecision * 100)}%
          </dd>
        </div>
        <div>
          <dt className="font-sans text-[11px] text-slate-500">Hallucination</dt>
          <dd
            className={`font-sans font-semibold inline-flex items-center gap-1 ${
              evalData.hallucinated ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {evalData.hallucinated ? (
              <>
                <XCircle className="w-3.5 h-3.5" />
                Detected
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                None
              </>
            )}
          </dd>
        </div>
        <div>
          <dt className="font-sans text-[11px] text-slate-500">Abstention</dt>
          <dd
            className={`font-sans font-semibold inline-flex items-center gap-1 ${
              evalData.abstentionCorrect ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {evalData.abstentionCorrect ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5" />
                Correct
              </>
            ) : (
              <>
                <ShieldAlert className="w-3.5 h-3.5" />
                Missed
              </>
            )}
          </dd>
        </div>
      </dl>
    </div>
  );
}

export function EvaluationView() {
  const [selectedQId, setSelectedQId] = useState<string>(BENCHMARK_QUESTIONS[0].id);
  const [langFilter, setLangFilter] = useState<'all' | LanguageMode | 'unanswerable'>('all');
  const [customQuery, setCustomQuery] = useState('');
  const [running, setRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [liveResults, setLiveResults] = useState<ThreeWayEvalResult[]>([]);

  const filteredQuestions = useMemo(() => {
    return BENCHMARK_QUESTIONS.filter((q) => {
      if (langFilter === 'all') return true;
      if (langFilter === 'unanswerable') return !q.answerable;
      return q.language === langFilter && q.answerable;
    });
  }, [langFilter]);

  const activeQuestion =
    BENCHMARK_QUESTIONS.find((q) => q.id === selectedQId) || BENCHMARK_QUESTIONS[0];

  const runComparison = async (payload: { questionId?: string; customQuestion?: string }) => {
    setRunning(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/evaluate/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Evaluation failed.');
      setLiveResults((prev) => [data as ThreeWayEvalResult, ...prev.slice(0, 9)]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Evaluation comparison failed.');
    } finally {
      setRunning(false);
    }
  };

  const runMiniSuite = async () => {
    const suiteIds = ['bq-01', 'bq-02', 'bq-12']; // English + Tamil + Out-of-Corpus
    setRunning(true);
    setErrorMsg(null);
    try {
      for (let i = 0; i < suiteIds.length; i++) {
        setBatchProgress(`Evaluating ${i + 1} of ${suiteIds.length} (English, தமிழ், Out-of-Corpus)…`);
        const res = await fetch('/api/evaluate/compare', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ questionId: suiteIds[i] }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Batch evaluation failed.');
        setLiveResults((prev) => [data as ThreeWayEvalResult, ...prev.slice(0, 9)]);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Batch suite error.');
    } finally {
      setBatchProgress(null);
      setRunning(false);
    }
  };

  // Live session aggregates across all runs executed in this session
  const sessionSummary = useMemo(() => {
    if (liveResults.length === 0) return null;
    const summarize = (pick: (r: ThreeWayEvalResult) => SingleModeEval) => {
      const items = liveResults.map(pick);
      const n = items.length;
      return {
        accuracy: Math.round((items.reduce((s, i) => s + i.factCoverage, 0) / n) * 100),
        citationPrecision: Math.round(
          (items.reduce((s, i) => s + i.citationPrecision, 0) / n) * 100
        ),
        hallucinationRate: Math.round(
          (items.filter((i) => i.hallucinated).length / n) * 100
        ),
        abstentionCorrect: Math.round(
          (items.filter((i) => i.abstentionCorrect).length / n) * 100
        ),
        avgLatencyMs: Math.round(items.reduce((s, i) => s + i.latencyMs, 0) / n),
      };
    };
    return {
      count: liveResults.length,
      plain: summarize((r) => r.plainLlm),
      basic: summarize((r) => r.basicRag),
      improved: summarize((r) => r.improvedRag),
    };
  }, [liveResults]);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-7 space-y-7">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-semibold text-blue-800">
            Comparative Evaluation Plan · Plain LLM vs Basic RAG vs Improved RAG
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1 tracking-tight">
            Three-Way RAG Evaluation Lab
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Benchmark answer accuracy, citation precision, hallucination rate, abstention correctness, and response latency side by side.
          </p>
        </div>

        <button
          type="button"
          disabled={running}
          onClick={runMiniSuite}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 disabled:bg-slate-400 rounded-lg whitespace-nowrap shrink-0 self-start cursor-pointer"
        >
          <Play className="w-4 h-4" />
          {batchProgress ? batchProgress : 'Run 3-Question Mini Suite'}
        </button>
      </div>

      {/* Comparative Benchmark Table (120-Question Study Protocol) */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              120-Question Benchmark Protocol Summary
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ground-truthed split: 90 answerable queries (English, Tamil, Tanglish) + 30 out-of-corpus abstention tests
            </p>
          </div>
          {sessionSummary && (
            <p className="text-xs font-mono text-blue-800 font-semibold tabular-nums">
              Live session runs: {sessionSummary.count} (Improved RAG Accuracy:{' '}
              {sessionSummary.improved.accuracy}% · Hallucination:{' '}
              {sessionSummary.improved.hallucinationRate}%)
            </p>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-2.5 pr-4">System Variant</th>
                <th className="py-2.5 px-3 w-36">Answer Accuracy</th>
                <th className="py-2.5 px-3 w-36">Citation Precision</th>
                <th className="py-2.5 px-3 w-36">Hallucination Rate</th>
                <th className="py-2.5 px-3 w-36">Abstention Correct</th>
                <th className="py-2.5 pl-3 text-right whitespace-nowrap">Avg Latency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {REFERENCE_BENCHMARK_METRICS.map((row) => (
                <tr
                  key={row.mode}
                  className={row.mode === 'improved_rag' ? 'bg-blue-50/35' : ''}
                >
                  <td className="py-3.5 pr-4">
                    <p className="font-semibold text-slate-900">{row.label}</p>
                    <p className="text-xs text-slate-500 mt-0.5 max-w-xs">{row.description}</p>
                  </td>
                  <td className="py-3.5 px-3 space-y-1.5">
                    <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                      {row.answerAccuracy.toFixed(1)}%
                    </span>
                    <MetricBar
                      value={row.answerAccuracy}
                      tone={row.mode === 'improved_rag' ? 'emerald' : 'blue'}
                    />
                  </td>
                  <td className="py-3.5 px-3 space-y-1.5">
                    <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                      {row.citationPrecision.toFixed(1)}%
                    </span>
                    <MetricBar
                      value={row.citationPrecision}
                      tone={row.mode === 'improved_rag' ? 'emerald' : 'blue'}
                    />
                  </td>
                  <td className="py-3.5 px-3 space-y-1.5">
                    <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                      {row.hallucinationRate.toFixed(1)}%
                    </span>
                    <MetricBar
                      value={row.hallucinationRate}
                      tone={row.hallucinationRate > 20 ? 'red' : row.hallucinationRate > 8 ? 'amber' : 'emerald'}
                    />
                  </td>
                  <td className="py-3.5 px-3 space-y-1.5">
                    <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                      {row.abstentionCorrectness.toFixed(1)}%
                    </span>
                    <MetricBar
                      value={row.abstentionCorrectness}
                      tone={row.mode === 'improved_rag' ? 'emerald' : 'blue'}
                    />
                  </td>
                  <td className="py-3.5 pl-3 text-right font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                    {row.avgLatencyMs} ms
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Interactive Live 3-Way Comparison Runner */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              Ground-Truthed Test Questions
            </h2>
            <span className="text-xs font-mono text-slate-500">
              {filteredQuestions.length} items
            </span>
          </div>

          <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            {[
              { id: 'all' as const, label: 'All' },
              { id: 'en' as const, label: 'English' },
              { id: 'ta' as const, label: 'தமிழ்' },
              { id: 'tanglish' as const, label: 'Tanglish' },
              { id: 'unanswerable' as const, label: 'Abstention' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setLangFilter(f.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  langFilter === f.id
                    ? 'bg-white text-blue-800 font-semibold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg max-h-[340px] overflow-y-auto">
            {filteredQuestions.map((q) => {
              const selected = q.id === selectedQId;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setSelectedQId(q.id)}
                  className={`w-full text-left p-3 transition-colors cursor-pointer ${
                    selected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500">
                    <span className="font-semibold text-blue-800">
                      {q.topic} · {q.regulation}
                    </span>
                    <span>{q.answerable ? q.language.toUpperCase() : 'EXPECT ABSTAIN'}</span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-900 mt-1 leading-snug">
                    {q.question}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-slate-200 space-y-2.5">
            <p className="text-xs text-slate-600">
              <strong className="text-slate-900">Expected Ground Truth:</strong>{' '}
              {activeQuestion.referenceAnswer}
            </p>
            <button
              type="button"
              disabled={running}
              onClick={() => runComparison({ questionId: activeQuestion.id })}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 disabled:bg-slate-400 rounded-lg cursor-pointer"
            >
              {running ? 'Running Plain LLM, Basic RAG & Improved RAG…' : 'Run 3-Way Comparison'}
            </button>
          </div>

          {/* Custom Query 3-Way Runner */}
          <div className="pt-4 border-t border-slate-200 space-y-2">
            <label htmlFor="custom-eval-query" className="block text-xs font-semibold text-slate-800">
              Or Test Any Custom Question Side-by-Side
            </label>
            <div className="flex gap-2">
              <input
                id="custom-eval-query"
                type="text"
                value={customQuery}
                onChange={(e) => setCustomQuery(e.target.value)}
                placeholder="Enter English, Tamil, or Tanglish question…"
                className="flex-1 text-xs sm:text-sm px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-700"
              />
              <button
                type="button"
                disabled={running || !customQuery.trim()}
                onClick={() => runComparison({ customQuestion: customQuery })}
                className="px-3.5 py-2 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 disabled:opacity-50 rounded-lg whitespace-nowrap cursor-pointer"
              >
                Compare
              </button>
            </div>
          </div>
        </div>

        {/* Live 3-Way Output Stage */}
        <div className="lg:col-span-7 space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 text-sm flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {liveResults.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
              <h3 className="text-base font-semibold text-slate-900">
                Ready for Live Three-Way Evaluation
              </h3>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Select any ground-truthed question on the left and click <strong>Run 3-Way Comparison</strong> to inspect Plain LLM, Basic RAG, and Improved RAG outputs side by side.
              </p>
            </div>
          ) : (
            liveResults.map((res, idx) => (
              <div
                key={`${res.questionId}-${idx}`}
                data-testid="three-way-result-card"
                className="space-y-3"
              >
                <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900">{res.question}</p>
                  <p className="text-xs font-mono text-slate-500">
                    {res.regulation} ·{' '}
                    {res.answerable
                      ? `Expected: ${res.expectedClauses.join(', ') || 'Official Clause'}`
                      : 'Out-of-Corpus (Should Abstain)'}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <ModeResultColumn
                    title="Plain LLM"
                    subtitle="No retrieval"
                    evalData={res.plainLlm}
                  />
                  <ModeResultColumn
                    title="Basic RAG"
                    subtitle="Dense retrieval only"
                    evalData={res.basicRag}
                  />
                  <ModeResultColumn
                    title="Improved RAG"
                    subtitle="Hybrid + Rerank + Verify"
                    evalData={res.improvedRag}
                    highlight
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
