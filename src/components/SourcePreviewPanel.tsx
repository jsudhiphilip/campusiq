import { BookOpen, CheckCircle2, FileText, X } from 'lucide-react';
import type { DocumentChunk } from '../types/campus';

interface SourcePreviewPanelProps {
  chunk: DocumentChunk | null;
  highlightedSnippet?: string;
  siblingChunks: DocumentChunk[];
  onSelectChunk: (chunk: DocumentChunk) => void;
  onClose: () => void;
}

function renderHighlightedText(fullText: string, snippet?: string) {
  if (!snippet || snippet.trim().length < 12) {
    return <span>{fullText}</span>;
  }
  const cleanSnippet = snippet.trim().replace(/[….]*$/, '');
  const idx = fullText.toLowerCase().indexOf(cleanSnippet.toLowerCase().slice(0, 40));
  if (idx === -1) {
    return <span>{fullText}</span>;
  }
  const end = Math.min(fullText.length, idx + cleanSnippet.length);
  return (
    <>
      <span>{fullText.slice(0, idx)}</span>
      <mark className="bg-amber-100 text-slate-950 px-0.5 rounded-xs">
        {fullText.slice(idx, end)}
      </mark>
      <span>{fullText.slice(end)}</span>
    </>
  );
}

export function SourcePreviewPanel({
  chunk,
  highlightedSnippet,
  siblingChunks,
  onSelectChunk,
  onClose,
}: SourcePreviewPanelProps) {
  if (!chunk) return null;

  const sameDocSiblings = siblingChunks
    .filter((c) => c.documentId === chunk.documentId && c.id !== chunk.id)
    .slice(0, 4);

  return (
    <aside
      aria-label="Official source page preview"
      className="h-full flex flex-col bg-white border-l border-slate-200"
    >
      <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-blue-800">Official Source Page Preview</p>
          <h2 className="text-sm font-semibold text-slate-900 mt-0.5 leading-snug">
            {chunk.documentTitle}
          </h2>
          <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            {chunk.regulation} · Page {chunk.page} · {chunk.clause} · Effective {chunk.effectiveDate}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close source page preview"
          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
        {/* Simulated Official Handbook Page Sheet */}
        <article className="bg-[#FAFBFD] border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-500 border-b border-slate-200 pb-2.5">
            <span className="font-medium text-slate-700">{chunk.category}</span>
            <span className="font-mono tabular-nums">Page {chunk.page}</span>
          </div>

          <div>
            <p className="text-xs font-mono font-semibold text-blue-800">{chunk.clause}</p>
            <h3 className="text-base font-semibold text-slate-900 mt-0.5">
              {chunk.sectionTitle}
            </h3>
          </div>

          <p className="text-sm leading-relaxed text-slate-800">
            {renderHighlightedText(chunk.text, highlightedSnippet)}
          </p>

          {chunk.tamilSummary && (
            <div className="pt-3 border-t border-slate-200">
              <p className="text-xs font-semibold text-slate-600 mb-1">
                தமிழ் சுருக்கம் (Tamil Summary)
              </p>
              <p className="text-sm leading-relaxed text-slate-700">{chunk.tamilSummary}</p>
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Clause indexed
            </span>
            <span aria-hidden="true">·</span>
            <span>Dept: {chunk.department}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">ID: {chunk.id}</span>
          </div>
        </article>

        {/* Related Clauses in the Same Official Document */}
        {sameDocSiblings.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold text-slate-600 mb-2.5 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-slate-400" />
              Adjacent Clauses in This Document
            </h4>
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white">
              {sameDocSiblings.map((sib) => (
                <button
                  key={sib.id}
                  type="button"
                  onClick={() => onSelectChunk(sib)}
                  className="w-full text-left px-3.5 py-3 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 font-mono tabular-nums">
                    <span className="font-semibold text-blue-800">{sib.clause}</span>
                    <span>Page {sib.page}</span>
                  </div>
                  <p className="text-sm font-medium text-slate-900 mt-0.5 line-clamp-1">
                    {sib.sectionTitle}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="text-xs text-slate-500 flex items-start gap-2 pt-2 border-t border-slate-200">
          <FileText className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
          <p>
            Designed as an academic guide. Verify consequential exam, condonation, or graduation decisions against the signed official Anna University circular or College Exam Cell notice.
          </p>
        </div>
      </div>
    </aside>
  );
}
