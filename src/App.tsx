import { useCallback, useEffect, useRef, useState } from 'react';
import { ANNA_UNIVERSITY_CORPUS } from './data/annaUniversityCorpus';
import { AssistantView } from './components/AssistantView';
import { CalculatorsView, type CalculatorSubTab } from './components/CalculatorsView';
import { DocumentsView } from './components/DocumentsView';
import { EvaluationView } from './components/EvaluationView';
import { SourcePreviewPanel } from './components/SourcePreviewPanel';
import { TopBar, type ActiveTab } from './components/TopBar';
import type {
  ChatTurn,
  Department,
  DocumentChunk,
  FeedbackEntry,
  LanguageMode,
  RagQueryResponse,
  RegulationYear,
  RetrievalMode,
} from './types/campus';

const STORAGE_TURNS_KEY = 'campusiq_turns_v1';
const STORAGE_PROFILE_KEY = 'campusiq_profile_v1';

interface StudentProfile {
  regulation: RegulationYear;
  department: Department;
  preferredLanguage: LanguageMode | 'auto';
  retrievalMode: RetrievalMode;
}

const DEFAULT_PROFILE: StudentProfile = {
  regulation: 'All',
  department: 'B.Tech AI & DS',
  preferredLanguage: 'auto',
  retrievalMode: 'improved_rag',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('assistant');
  const [calcTab, setCalcTab] = useState<CalculatorSubTab>('cgpa');

  const [corpus, setCorpus] = useState<DocumentChunk[]>(ANNA_UNIVERSITY_CORPUS);
  const [embeddingsIndexed, setEmbeddingsIndexed] = useState<number>(0);
  const [lastIndexedAt, setLastIndexedAt] = useState<string>(new Date().toISOString());
  const [feedback, setFeedback] = useState<FeedbackEntry[]>([]);

  const [profile, setProfile] = useState<StudentProfile>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_PROFILE_KEY);
      if (saved) return { ...DEFAULT_PROFILE, ...JSON.parse(saved) };
    } catch {
      // ignore storage errors
    }
    return DEFAULT_PROFILE;
  });

  const [turns, setTurns] = useState<ChatTurn[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_TURNS_KEY);
      if (saved) return JSON.parse(saved) as ChatTurn[];
    } catch {
      // ignore storage errors
    }
    return [];
  });

  const [isQueryLoading, setIsQueryLoading] = useState(false);
  const [queryError, setQueryError] = useState<string | null>(null);

  const [previewState, setPreviewState] = useState<{
    chunk: DocumentChunk | null;
    snippet?: string;
  }>({ chunk: null });

  const composerRef = useRef<HTMLTextAreaElement | null>(null);

  const fetchCorpusState = useCallback(async () => {
    try {
      const res = await fetch('/api/corpus');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.chunks)) setCorpus(data.chunks);
      if (typeof data.embeddingsIndexed === 'number') setEmbeddingsIndexed(data.embeddingsIndexed);
      if (data.lastIndexedAt) setLastIndexedAt(data.lastIndexedAt);
      if (Array.isArray(data.feedback)) setFeedback(data.feedback);
    } catch {
      // keep initial bundled corpus if server temporarily restarting
    }
  }, []);

  useEffect(() => {
    fetchCorpusState();
  }, [fetchCorpusState]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PROFILE_KEY, JSON.stringify(profile));
    } catch {
      // ignore
    }
  }, [profile]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_TURNS_KEY, JSON.stringify(turns.slice(-20)));
    } catch {
      // ignore
    }
  }, [turns]);

  const handleSubmitQuery = async (query: string, overrideReg?: RegulationYear) => {
    const regToUse = overrideReg ?? profile.regulation;
    if (overrideReg && overrideReg !== profile.regulation) {
      setProfile((p) => ({ ...p, regulation: overrideReg }));
    }

    setIsQueryLoading(true);
    setQueryError(null);

    try {
      const res = await fetch('/api/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query,
          preferredLanguage: profile.preferredLanguage,
          regulationFilter: regToUse,
          departmentFilter: profile.department,
          mode: profile.retrievalMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not retrieve answer from CampusIQ.');
      }

      const ragResponse = data as RagQueryResponse;
      const newTurn: ChatTurn = {
        id: ragResponse.queryId,
        query,
        timestamp: new Date().toISOString(),
        response: ragResponse,
      };
      setTurns((prev) => [...prev, newTurn]);
      // Refresh embeddings count if lazy indexing occurred
      fetchCorpusState();
    } catch (err) {
      setQueryError(err instanceof Error ? err.message : 'Query request failed.');
    } finally {
      setIsQueryLoading(false);
    }
  };

  const handleSubmitFeedback = async (
    turnId: string,
    helpful: boolean,
    issueTag = 'Verified Citation'
  ) => {
    const turn = turns.find((t) => t.id === turnId);
    if (!turn) return;

    const citedClauses = turn.response.citations.map(
      (c) => `${c.regulation} ${c.clause} (p.${c.page})`
    );

    setTurns((prev) =>
      prev.map((t) =>
        t.id === turnId
          ? { ...t, feedback: { helpful, issueTag, submittedAt: new Date().toISOString() } }
          : t
      )
    );

    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          queryId: turn.id,
          query: turn.query,
          regulation: turn.response.regulationFilter,
          language: turn.response.responseLanguage,
          mode: turn.response.mode,
          helpful,
          issueTag,
          citedClauses,
        }),
      });
      if (res.ok) {
        await fetchCorpusState();
      }
    } catch {
      // keep optimistic feedback state
    }
  };

  const handleInspectCitation = (chunk: DocumentChunk, snippet?: string) => {
    setPreviewState({ chunk, snippet });
  };

  const handleNewQuery = () => {
    setActiveTab('assistant');
    setPreviewState({ chunk: null });
    setTimeout(() => {
      composerRef.current?.focus();
    }, 50);
  };

  const handleOpenCalculator = (tool: CalculatorSubTab) => {
    setCalcTab(tool);
    setActiveTab('calculators');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onNewQuery={handleNewQuery}
      />

      <div className="flex-1 flex min-h-0 relative">
        <main className="flex-1 flex flex-col min-w-0">
          {activeTab === 'assistant' && (
            <AssistantView
              corpus={corpus}
              turns={turns}
              regulationFilter={profile.regulation}
              departmentFilter={profile.department}
              preferredLanguage={profile.preferredLanguage}
              retrievalMode={profile.retrievalMode}
              isLoading={isQueryLoading}
              errorMessage={queryError}
              composerRef={composerRef}
              onChangeRegulation={(regulation) => setProfile((p) => ({ ...p, regulation }))}
              onChangeDepartment={(department) => setProfile((p) => ({ ...p, department }))}
              onChangeLanguage={(preferredLanguage) =>
                setProfile((p) => ({ ...p, preferredLanguage }))
              }
              onChangeMode={(retrievalMode) => setProfile((p) => ({ ...p, retrievalMode }))}
              onSubmitQuery={handleSubmitQuery}
              onInspectCitation={handleInspectCitation}
              onOpenCalculator={handleOpenCalculator}
              onSubmitFeedback={handleSubmitFeedback}
              onClearHistory={() => setTurns([])}
            />
          )}

          {activeTab === 'calculators' && (
            <CalculatorsView
              key={calcTab}
              initialTab={calcTab}
              corpus={corpus}
              onInspectClause={(chunk) => handleInspectCitation(chunk)}
            />
          )}

          {activeTab === 'documents' && (
            <DocumentsView
              corpus={corpus}
              embeddingsIndexed={embeddingsIndexed}
              lastIndexedAt={lastIndexedAt}
              feedback={feedback}
              onInspectClause={(chunk) => handleInspectCitation(chunk)}
              onCorpusUpdated={fetchCorpusState}
            />
          )}

          {activeTab === 'evaluation' && <EvaluationView />}
        </main>

        {/* Source Page Preview Split Drawer (Desktop side panel / Mobile overlay) */}
        {previewState.chunk && (
          <>
            <div
              className="fixed inset-0 bg-slate-900/30 z-40 xl:hidden"
              onClick={() => setPreviewState({ chunk: null })}
              aria-hidden="true"
            />
            <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md xl:static xl:z-auto xl:w-[400px] xl:shrink-0 xl:h-[calc(100vh-3.5rem)] xl:sticky xl:top-14">
              <SourcePreviewPanel
                chunk={previewState.chunk}
                highlightedSnippet={previewState.snippet}
                siblingChunks={corpus}
                onSelectChunk={(chunk) => setPreviewState({ chunk })}
                onClose={() => setPreviewState({ chunk: null })}
              />
            </div>
          </>
        )}
      </div>

      {/* Quiet Institutional Footer (Only on scrollable non-chat pages) */}
      {activeTab !== 'assistant' && (
        <footer className="border-t border-slate-200 bg-white mt-auto">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
            <p>
              CampusIQ · B.Tech Artificial Intelligence &amp; Data Science · Indra Ganesan College of Engineering (Autonomous), Tiruchirappalli
            </p>
            <p>Team: Sudhi Philip J · Sanjay V S · Praveen Karthik V</p>
          </div>
        </footer>
      )}
    </div>
  );
}
