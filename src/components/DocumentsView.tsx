import {
  BookOpen,
  CheckCircle2,
  Download,
  FileUp,
  RefreshCw,
  Search,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  Department,
  DocumentCategory,
  DocumentChunk,
  FeedbackEntry,
  RegulationYear,
} from '../types/campus';

interface DocumentsViewProps {
  corpus: DocumentChunk[];
  embeddingsIndexed: number;
  lastIndexedAt: string;
  feedback: FeedbackEntry[];
  onInspectClause: (chunk: DocumentChunk) => void;
  onCorpusUpdated: () => Promise<void>;
}

type DocSubTab = 'corpus' | 'ingest' | 'feedback';

const SAMPLE_CIRCULAR_TEXT = `--- Page 1 ---
Clause 1.1 Anna University April/May 2026 Examination Fee Schedule
The examination registration fee for Regulations 2021 regular and arrear theory courses is Rs. 200 per paper, and Rs. 250 per practical laboratory course. The statement of marks and provisional certificate fee for final-year semester VIII candidates is Rs. 1,500.

--- Page 2 ---
Clause 1.2 Hall Ticket Download & Biometric Verification
Students who satisfy the 75% attendance requirement or hold approved medical condonation (65% to 74%) may download hall tickets via the COE portal 5 days prior to the first theory exam. Identity verification with college ID card is mandatory at the exam hall.`;

export function DocumentsView({
  corpus,
  embeddingsIndexed,
  lastIndexedAt,
  feedback,
  onInspectClause,
  onCorpusUpdated,
}: DocumentsViewProps) {
  const [subTab, setSubTab] = useState<DocSubTab>('corpus');

  // Search & filter state
  const [search, setSearch] = useState('');
  const [regFilter, setRegFilter] = useState<RegulationYear>('All');
  const [catFilter, setCatFilter] = useState<'All' | DocumentCategory>('All');
  const [reindexing, setReindexing] = useState(false);
  const [reindexMsg, setReindexMsg] = useState<string | null>(null);

  // Ingestion form state
  const [docTitle, setDocTitle] = useState('');
  const [docReg, setDocReg] = useState<Exclude<RegulationYear, 'All'>>('R2021');
  const [docCategory, setDocCategory] = useState<DocumentCategory>('Exam Circular');
  const [docDept, setDocDept] = useState<Department>('All Departments');
  const [docDate, setDocDate] = useState('March 2026');
  const [rawText, setRawText] = useState('');
  const [pdfBase64, setPdfBase64] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [ingesting, setIngesting] = useState(false);
  const [ingestStatus, setIngestStatus] = useState<{ type: 'ok' | 'err'; message: string } | null>(
    null
  );

  // Feedback filter state
  const [fbFilter, setFbFilter] = useState<'all' | 'helpful' | 'flagged'>('all');

  const filteredChunks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return corpus.filter((c) => {
      if (regFilter !== 'All' && c.regulation !== regFilter) return false;
      if (catFilter !== 'All' && c.category !== catFilter) return false;
      if (!q) return true;
      return (
        c.documentTitle.toLowerCase().includes(q) ||
        c.clause.toLowerCase().includes(q) ||
        c.sectionTitle.toLowerCase().includes(q) ||
        c.text.toLowerCase().includes(q) ||
        c.tamilSummary.toLowerCase().includes(q)
      );
    });
  }, [corpus, search, regFilter, catFilter]);

  const filteredFeedback = useMemo(() => {
    return feedback.filter((f) => {
      if (fbFilter === 'helpful') return f.helpful;
      if (fbFilter === 'flagged') return !f.helpful;
      return true;
    });
  }, [feedback, fbFilter]);

  const handleReindex = async () => {
    setReindexing(true);
    setReindexMsg(null);
    try {
      const res = await fetch('/api/documents/reindex', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Re-indexing failed.');
      await onCorpusUpdated();
      setReindexMsg(
        `Re-indexed ${data.reindexedChunks} clauses (${data.embeddingsIndexed} dense vectors) in ${data.durationMs} ms.`
      );
    } catch (err) {
      setReindexMsg(err instanceof Error ? err.message : 'Re-indexing error.');
    } finally {
      setReindexing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadedFileName(file.name);
    if (!docTitle) {
      setDocTitle(file.name.replace(/\.[^/.]+$/, ''));
    }

    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const b64 = result.includes(',') ? result.split(',')[1] : result;
        setPdfBase64(b64);
        setRawText('');
      };
      reader.readAsDataURL(file);
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        setRawText(String(reader.result || ''));
        setPdfBase64(null);
      };
      reader.readAsText(file);
    }
  };

  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    setIngestStatus(null);
    if (!docTitle.trim()) {
      setIngestStatus({ type: 'err', message: 'Enter an official document title.' });
      return;
    }
    if (!rawText.trim() && !pdfBase64) {
      setIngestStatus({
        type: 'err',
        message: 'Paste official regulation/circular text or attach a .pdf / .txt / .md file.',
      });
      return;
    }

    setIngesting(true);
    try {
      const res = await fetch('/api/documents/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentTitle: docTitle,
          regulation: docReg,
          category: docCategory,
          department: docDept,
          effectiveDate: docDate,
          rawText: rawText || undefined,
          pdfBase64: pdfBase64 || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to ingest document.');
      await onCorpusUpdated();
      setIngestStatus({
        type: 'ok',
        message: `Parsed and indexed ${data.addedChunks.length} clause chunks into the live corpus (Total: ${data.totalChunks} clauses).`,
      });
      setDocTitle('');
      setRawText('');
      setPdfBase64(null);
      setUploadedFileName(null);
    } catch (err) {
      setIngestStatus({
        type: 'err',
        message: err instanceof Error ? err.message : 'Document ingestion failed.',
      });
    } finally {
      setIngesting(false);
    }
  };

  const handleDeleteCustom = async (documentId: string) => {
    await fetch(`/api/documents/${encodeURIComponent(documentId)}`, { method: 'DELETE' });
    await onCorpusUpdated();
  };

  const handleExportFeedback = () => {
    const blob = new Blob([JSON.stringify(feedback, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'campusiq-feedback-log.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-7 space-y-6">
      {/* Header + Sub-tabs */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-semibold text-blue-800">
            Module 1 Document Pipeline &amp; Admin Console
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1 tracking-tight">
            Official Documents &amp; Index
          </h1>
          <p className="text-sm text-slate-600 mt-1 font-mono tabular-nums">
            {corpus.length} clause chunks · {embeddingsIndexed} dense vectors · Last indexed{' '}
            {new Date(lastIndexedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Document console sections"
          className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 self-start"
        >
          {[
            { id: 'corpus' as const, label: `Indexed Clauses (${corpus.length})` },
            { id: 'ingest' as const, label: 'Ingest Document' },
            { id: 'feedback' as const, label: `Feedback (${feedback.length})` },
          ].map((t) => (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={subTab === t.id}
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === t.id
                  ? 'bg-white text-blue-800 font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ==================== SUB-TAB 1: INDEXED CORPUS ==================== */}
      {subTab === 'corpus' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row items-stretch md:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <label htmlFor="corpus-search" className="sr-only">
                Search official clauses
              </label>
              <input
                id="corpus-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by clause number, keyword, English or தமிழ்…"
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-700"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter corpus by regulation"
                value={regFilter}
                onChange={(e) => setRegFilter(e.target.value as RegulationYear)}
                className="text-xs font-medium px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-800"
              >
                <option value="All">All Regulations</option>
                <option value="R2021">R2021</option>
                <option value="R2017">R2017</option>
                <option value="R2025">R2025 (IGCE)</option>
              </select>

              <select
                aria-label="Filter corpus by category"
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value as 'All' | DocumentCategory)}
                className="text-xs font-medium px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-800"
              >
                <option value="All">All Categories</option>
                <option value="Regulation">Regulation</option>
                <option value="Syllabus">Syllabus</option>
                <option value="Exam Circular">Exam Circular</option>
                <option value="Autonomous Guide">Autonomous Guide</option>
              </select>

              <button
                type="button"
                disabled={reindexing}
                onClick={handleReindex}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 disabled:bg-slate-400 rounded-lg whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${reindexing ? 'animate-spin' : ''}`} />
                {reindexing ? 'Re-indexing…' : 'Re-index Corpus'}
              </button>
            </div>
          </div>

          {reindexMsg && (
            <div
              role="status"
              className="px-4 py-2.5 text-xs font-medium bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {reindexMsg}
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {filteredChunks.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="text-sm font-medium text-slate-900">No clauses match your filter.</p>
                <p className="text-xs text-slate-500">
                  Clear search criteria or ingest a new official circular in the Ingest Document tab.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-4">Clause &amp; Section</th>
                      <th className="py-2.5 px-3">Official Document</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Reg / Page</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Effective</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredChunks.map((chunk) => (
                      <tr key={chunk.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 max-w-md">
                          <p className="font-mono text-xs font-semibold text-blue-800">
                            {chunk.clause}
                            {chunk.isCustom ? ' · Custom' : ''}
                          </p>
                          <p className="font-medium text-slate-900 mt-0.5">{chunk.sectionTitle}</p>
                          <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{chunk.text}</p>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-700 max-w-xs">
                          <p className="font-medium text-slate-800">{chunk.documentTitle}</p>
                          <p className="text-slate-500 mt-0.5">
                            {chunk.category} · {chunk.department}
                          </p>
                        </td>
                        <td className="py-3 px-3 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                          {chunk.regulation} · p.{chunk.page}
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                          {chunk.effectiveDate}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onInspectClause(chunk)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-50 border border-blue-200 rounded-md cursor-pointer"
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              Inspect
                            </button>
                            {chunk.isCustom && (
                              <button
                                type="button"
                                aria-label={`Delete custom document ${chunk.documentTitle}`}
                                onClick={() => handleDeleteCustom(chunk.documentId)}
                                className="p-1.5 text-slate-400 hover:text-red-600 rounded-md cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== SUB-TAB 2: DOCUMENT INGESTION ==================== */}
      {subTab === 'ingest' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleIngest}
            className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Ingest Official Regulation, Syllabus, or Circular
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Splits PDFs (with OCR) or text into clause-aware chunks with regulation, page, and effective-date metadata.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDocTitle('COE Examination Fee & Hall Ticket Circular 2026');
                  setDocReg('R2021');
                  setDocCategory('Exam Circular');
                  setDocDate('March 2026');
                  setRawText(SAMPLE_CIRCULAR_TEXT);
                  setPdfBase64(null);
                  setUploadedFileName(null);
                }}
                className="text-xs font-semibold text-blue-800 hover:underline cursor-pointer"
              >
                Load Sample 2026 Circular
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="ingest-title" className="block text-xs font-medium text-slate-700 mb-1">
                  Official Document Title
                </label>
                <input
                  id="ingest-title"
                  type="text"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="e.g., COE Circular: April/May 2026 Examination Fee Schedule"
                  className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-700"
                />
              </div>

              <div>
                <label htmlFor="ingest-reg" className="block text-xs font-medium text-slate-700 mb-1">
                  Regulation Year
                </label>
                <select
                  id="ingest-reg"
                  value={docReg}
                  onChange={(e) => setDocReg(e.target.value as Exclude<RegulationYear, 'All'>)}
                  className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-700"
                >
                  <option value="R2021">R2021</option>
                  <option value="R2017">R2017</option>
                  <option value="R2025">R2025 (IGCE Autonomous)</option>
                </select>
              </div>

              <div>
                <label htmlFor="ingest-cat" className="block text-xs font-medium text-slate-700 mb-1">
                  Document Category
                </label>
                <select
                  id="ingest-cat"
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value as DocumentCategory)}
                  className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-700"
                >
                  <option value="Exam Circular">Exam Circular</option>
                  <option value="Regulation">Regulation</option>
                  <option value="Syllabus">Syllabus</option>
                  <option value="Autonomous Guide">Autonomous Guide</option>
                </select>
              </div>

              <div>
                <label htmlFor="ingest-dept" className="block text-xs font-medium text-slate-700 mb-1">
                  Applicable Department
                </label>
                <select
                  id="ingest-dept"
                  value={docDept}
                  onChange={(e) => setDocDept(e.target.value as Department)}
                  className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-700"
                >
                  <option value="All Departments">All Departments</option>
                  <option value="B.Tech AI & DS">B.Tech AI &amp; DS</option>
                  <option value="B.E. CSE">B.E. CSE</option>
                  <option value="B.E. ECE">B.E. ECE</option>
                  <option value="B.E. Mech">B.E. Mech</option>
                </select>
              </div>

              <div>
                <label htmlFor="ingest-date" className="block text-xs font-medium text-slate-700 mb-1">
                  Effective Date
                </label>
                <input
                  id="ingest-date"
                  type="text"
                  value={docDate}
                  onChange={(e) => setDocDate(e.target.value)}
                  placeholder="e.g., March 2026"
                  className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-700"
                />
              </div>
            </div>

            <div>
              <label htmlFor="ingest-file" className="block text-xs font-medium text-slate-700 mb-1.5">
                Upload PDF (with OCR) or Text/Markdown File
              </label>
              <label
                htmlFor="ingest-file"
                className="flex items-center justify-between gap-3 px-4 py-3 border border-dashed border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100/70 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 text-xs text-slate-700">
                  <FileUp className="w-4 h-4 text-blue-700" />
                  {uploadedFileName
                    ? `Selected: ${uploadedFileName}`
                    : 'Choose .pdf, .txt, or .md official document'}
                </span>
                <span className="text-xs font-semibold text-blue-800">Browse</span>
              </label>
              <input
                id="ingest-file"
                type="file"
                accept=".pdf,.txt,.md"
                onChange={handleFileChange}
                className="sr-only"
              />
            </div>

            <div>
              <label htmlFor="ingest-raw-text" className="block text-xs font-medium text-slate-700 mb-1">
                Or Paste Official Clause Text Directly
              </label>
              <textarea
                id="ingest-raw-text"
                rows={7}
                value={rawText}
                onChange={(e) => {
                  setRawText(e.target.value);
                  setPdfBase64(null);
                }}
                placeholder="Format with optional '--- Page 1 ---' and 'Clause 1.1 Heading' lines for automatic clause splitting…"
                className="w-full font-mono text-xs leading-relaxed p-3 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-700"
              />
            </div>

            {ingestStatus && (
              <div
                role="status"
                data-testid="ingest-status-banner"
                className={`px-4 py-3 text-xs font-medium rounded-lg border ${
                  ingestStatus.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                {ingestStatus.message}
              </div>
            )}

            <button
              type="submit"
              disabled={ingesting}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 disabled:bg-slate-400 rounded-lg cursor-pointer"
            >
              {ingesting ? 'Parsing & Indexing Clauses…' : 'Parse & Index Document'}
            </button>
          </form>

          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs text-slate-600 leading-relaxed">
            <h3 className="text-sm font-semibold text-slate-900">How Clause-Aware Chunking Works</h3>
            <ol className="list-decimal pl-4 space-y-2">
              <li>
                <strong>PDF &amp; Scan OCR:</strong> Uploaded PDFs are extracted with page markers and clause headings preserved.
              </li>
              <li>
                <strong>Clause Splitting:</strong> Text is segmented along <span className="font-mono text-slate-800">Clause X.Y</span> or <span className="font-mono text-slate-800">Section X.Y</span> boundaries so policy thresholds never split mid-sentence.
              </li>
              <li>
                <strong>Dual Indexing:</strong> Each chunk is indexed in both the bilingual BM25 keyword store and the dense embedding index for immediate citation-verified querying.
              </li>
            </ol>
          </div>
        </div>
      )}

      {/* ==================== SUB-TAB 3: STUDENT FEEDBACK LOG ==================== */}
      {subTab === 'feedback' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
              {[
                { id: 'all' as const, label: 'All' },
                { id: 'helpful' as const, label: 'Helpful' },
                { id: 'flagged' as const, label: 'Reported Issues' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFbFilter(opt.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    fbFilter === opt.id
                      ? 'bg-white text-blue-800 font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportFeedback}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {filteredFeedback.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No feedback entries match this filter yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredFeedback.map((entry) => (
                  <div
                    key={entry.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="text-sm font-medium text-slate-900">{entry.query}</p>
                      <p className="text-xs text-slate-500 font-mono">
                        {entry.regulation} · {entry.language.toUpperCase()} · {entry.mode} ·{' '}
                        {entry.citedClauses.length > 0
                          ? entry.citedClauses.join(', ')
                          : 'No citations'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          entry.helpful ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {entry.helpful ? (
                          <ThumbsUp className="w-3.5 h-3.5" />
                        ) : (
                          <ThumbsDown className="w-3.5 h-3.5" />
                        )}
                        {entry.issueTag}
                      </span>
                      <span className="text-slate-400 font-mono tabular-nums">
                        {new Date(entry.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
