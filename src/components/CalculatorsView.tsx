import {
  AlertTriangle,
  BookOpen,
  Calculator,
  CheckCircle2,
  Plus,
  RotateCcw,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  calculateArrearAndPassing,
  calculateAttendanceEligibility,
  calculateGpaCgpa,
  type CalcRegulation,
  type CourseEntry,
  type CourseType,
  type LetterGrade,
} from '../lib/calculators';
import type { DocumentChunk } from '../types/campus';

export type CalculatorSubTab = 'cgpa' | 'attendance' | 'arrear';

interface CalculatorsViewProps {
  initialTab?: CalculatorSubTab;
  corpus: DocumentChunk[];
  onInspectClause: (chunk: DocumentChunk) => void;
}

const DEFAULT_AIDS_COURSES: CourseEntry[] = [
  { id: 'c1', code: 'AD3501', title: 'Deep Learning', credits: 3, grade: 'A+' },
  { id: 'c2', code: 'CW3551', title: 'Data & Information Security', credits: 3, grade: 'A' },
  { id: 'c3', code: 'CS3551', title: 'Distributed Computing', credits: 3, grade: 'A+' },
  { id: 'c4', code: 'CCS334', title: 'Big Data Analytics', credits: 3, grade: 'O' },
  { id: 'c5', code: 'PE-I', title: 'Professional Elective I (Text & Speech)', credits: 3, grade: 'A' },
  { id: 'c6', code: 'AD3511', title: 'Deep Learning Laboratory', credits: 2, grade: 'O' },
];

const GRADES_R2021: LetterGrade[] = ['O', 'A+', 'A', 'B+', 'B', 'C', 'U', 'SA', 'W'];
const GRADES_R2017: LetterGrade[] = ['O', 'A+', 'A', 'B+', 'B', 'RA', 'SA', 'W'];

export function CalculatorsView({
  initialTab = 'cgpa',
  corpus,
  onInspectClause,
}: CalculatorsViewProps) {
  const [subTab, setSubTab] = useState<CalculatorSubTab>(initialTab);

  // ---- GPA / CGPA State ----
  const [cgpaReg, setCgpaReg] = useState<CalcRegulation>('R2021');
  const [courses, setCourses] = useState<CourseEntry[]>(DEFAULT_AIDS_COURSES);
  const [priorCgpa, setPriorCgpa] = useState<string>('8.45');
  const [priorCredits, setPriorCredits] = useState<string>('86');
  const [hasArrearHistory, setHasArrearHistory] = useState(false);
  const [hadSaOrMalpractice, setHadSaOrMalpractice] = useState(false);
  const [completionYears, setCompletionYears] = useState<string>('4');

  // ---- Attendance State ----
  const [conductedHours, setConductedHours] = useState<string>('100');
  const [attendedHours, setAttendedHours] = useState<string>('72');
  const [approvedOdHours, setApprovedOdHours] = useState<string>('0');
  const [remainingHours, setRemainingHours] = useState<string>('24');
  const [hasMedicalProof, setHasMedicalProof] = useState(true);

  // ---- Arrear / Passing State ----
  const [arrearReg, setArrearReg] = useState<CalcRegulation>('R2021');
  const [courseType, setCourseType] = useState<CourseType>('theory');
  const [internalMarks, setInternalMarks] = useState<string>('30');
  const [endSemMarks, setEndSemMarks] = useState<string>('48');
  const [arrearAttempt, setArrearAttempt] = useState<string>('0');

  const cgpaResult = useMemo(
    () =>
      calculateGpaCgpa({
        regulation: cgpaReg,
        courses,
        priorCgpa: parseFloat(priorCgpa) || 0,
        priorCredits: parseFloat(priorCredits) || 0,
        hasArrearHistory,
        hadShortageOrMalpractice: hadSaOrMalpractice,
        completionYears: parseFloat(completionYears) || 4,
      }),
    [cgpaReg, courses, priorCgpa, priorCredits, hasArrearHistory, hadSaOrMalpractice, completionYears]
  );

  const attendanceResult = useMemo(
    () =>
      calculateAttendanceEligibility({
        conductedHours: parseInt(conductedHours, 10) || 0,
        attendedHours: parseInt(attendedHours, 10) || 0,
        approvedOdHours: parseInt(approvedOdHours, 10) || 0,
        remainingHours: parseInt(remainingHours, 10) || 0,
        hasMedicalOrSportsProof: hasMedicalProof,
      }),
    [conductedHours, attendedHours, approvedOdHours, remainingHours, hasMedicalProof]
  );

  const arrearResult = useMemo(
    () =>
      calculateArrearAndPassing({
        regulation: arrearReg,
        courseType,
        internalMarks: parseFloat(internalMarks) || 0,
        endSemMarksOutOf100: parseFloat(endSemMarks) || 0,
        arrearAttemptNumber: parseInt(arrearAttempt, 10) || 0,
      }),
    [arrearReg, courseType, internalMarks, endSemMarks, arrearAttempt]
  );

  const handleOpenChunkById = (chunkId: string) => {
    const found = corpus.find((c) => c.id === chunkId);
    if (found) onInspectClause(found);
  };

  const addCourse = () => {
    setCourses((prev) => [
      ...prev,
      {
        id: `c-${Date.now()}`,
        code: `SUB${prev.length + 1}`,
        title: `Course ${prev.length + 1}`,
        credits: 3,
        grade: 'A',
      },
    ]);
  };

  const updateCourse = (id: string, patch: Partial<CourseEntry>) => {
    setCourses((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const removeCourse = (id: string) => {
    setCourses((prev) => prev.filter((c) => c.id !== id));
  };

  const gradeOptions = cgpaReg === 'R2021' ? GRADES_R2021 : GRADES_R2017;

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-7 space-y-6">
      {/* Header + Segmented Tool Switcher */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-semibold text-blue-800">
            Deterministic Academic Tools · Zero LLM Math Guessing
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1 tracking-tight">
            Anna University Calculators
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Exact rule-based calculations grounded directly in Regulations 2021 &amp; 2017 clauses.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Calculator tools"
          className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 self-start"
        >
          {[
            { id: 'cgpa' as const, label: 'GPA & CGPA' },
            { id: 'attendance' as const, label: 'Attendance' },
            { id: 'arrear' as const, label: 'Arrear & Passing' },
          ].map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setSubTab(tab.id)}
                className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-blue-800 font-semibold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ==================== TAB 1: GPA & CGPA CALCULATOR ==================== */}
      {subTab === 'cgpa' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Current Semester Courses
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pre-loaded with B.Tech AI &amp; DS Semester V credits · Edit grades or add courses
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="cgpa-regulation" className="text-xs font-medium text-slate-600">
                  Regulation
                </label>
                <select
                  id="cgpa-regulation"
                  value={cgpaReg}
                  onChange={(e) => setCgpaReg(e.target.value as CalcRegulation)}
                  className="text-xs font-medium bg-slate-50 border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900 focus:outline-none focus:border-blue-700"
                >
                  <option value="R2021">R2021 (10-pt + C grade)</option>
                  <option value="R2017">R2017 (No C grade, 7.0 First Class)</option>
                </select>
                <button
                  type="button"
                  onClick={() => setCourses(DEFAULT_AIDS_COURSES)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th className="py-2 pr-3">Code</th>
                    <th className="py-2 pr-3">Course Title</th>
                    <th className="py-2 px-2 w-24 text-right">Credits</th>
                    <th className="py-2 px-2 w-28">Grade</th>
                    <th className="py-2 pl-2 w-10 text-right">
                      <span className="sr-only">Remove</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {courses.map((course, idx) => (
                    <tr key={course.id} className="hover:bg-slate-50/70">
                      <td className="py-2 pr-2">
                        <input
                          type="text"
                          aria-label={`Course ${idx + 1} code`}
                          value={course.code}
                          onChange={(e) => updateCourse(course.id, { code: e.target.value })}
                          className="w-24 font-mono text-xs px-2 py-1.5 border border-slate-200 rounded-md bg-white text-slate-900 focus:outline-none focus:border-blue-700"
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          type="text"
                          aria-label={`Course ${idx + 1} title`}
                          value={course.title}
                          onChange={(e) => updateCourse(course.id, { title: e.target.value })}
                          className="w-full min-w-[160px] text-sm px-2.5 py-1.5 border border-slate-200 rounded-md bg-white text-slate-900 focus:outline-none focus:border-blue-700"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          min={1}
                          max={10}
                          step={0.5}
                          aria-label={`Course ${idx + 1} credits`}
                          value={course.credits}
                          onChange={(e) =>
                            updateCourse(course.id, { credits: parseFloat(e.target.value) || 0 })
                          }
                          className="w-20 text-right font-mono tabular-nums text-sm px-2 py-1.5 border border-slate-200 rounded-md bg-white text-slate-900 focus:outline-none focus:border-blue-700"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <select
                          aria-label={`Course ${idx + 1} grade`}
                          value={course.grade}
                          onChange={(e) =>
                            updateCourse(course.id, { grade: e.target.value as LetterGrade })
                          }
                          className="w-24 font-mono text-sm px-2 py-1.5 border border-slate-200 rounded-md bg-white text-slate-900 focus:outline-none focus:border-blue-700"
                        >
                          {gradeOptions.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 pl-2 text-right">
                        <button
                          type="button"
                          onClick={() => removeCourse(course.id)}
                          aria-label={`Remove ${course.title}`}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <button
              type="button"
              onClick={addCourse}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Course
            </button>

            {/* Prior Semesters & Classification Constraints */}
            <div className="pt-5 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="prior-cgpa" className="block text-xs font-medium text-slate-700 mb-1">
                  Prior Semesters CGPA
                </label>
                <input
                  id="prior-cgpa"
                  type="number"
                  step="0.01"
                  min={0}
                  max={10}
                  value={priorCgpa}
                  onChange={(e) => setPriorCgpa(e.target.value)}
                  className="w-full font-mono tabular-nums text-sm px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-700"
                />
              </div>
              <div>
                <label htmlFor="prior-credits" className="block text-xs font-medium text-slate-700 mb-1">
                  Prior Passed Credits
                </label>
                <input
                  id="prior-credits"
                  type="number"
                  min={0}
                  max={200}
                  value={priorCredits}
                  onChange={(e) => setPriorCredits(e.target.value)}
                  className="w-full font-mono tabular-nums text-sm px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-700"
                />
              </div>
              <div>
                <label htmlFor="completion-years" className="block text-xs font-medium text-slate-700 mb-1">
                  Completion Duration (Years)
                </label>
                <input
                  id="completion-years"
                  type="number"
                  min={3}
                  max={7}
                  value={completionYears}
                  onChange={(e) => setCompletionYears(e.target.value)}
                  className="w-full font-mono tabular-nums text-sm px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-700"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-5 pt-1 text-sm text-slate-700">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasArrearHistory}
                  onChange={(e) => setHasArrearHistory(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                />
                <span>History of arrears in earlier semesters</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hadSaOrMalpractice}
                  onChange={(e) => setHadSaOrMalpractice(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                />
                <span>Shortage of Attendance (SA) or malpractice record</span>
              </label>
            </div>
          </div>

          {/* Results Summary Column */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Computed Outcome</h2>
              <Calculator className="w-4 h-4 text-blue-700" />
            </div>

            <div className="grid grid-cols-2 gap-4 py-3 border-y border-slate-200">
              <div>
                <p className="text-xs text-slate-500">Semester GPA</p>
                <p
                  data-testid="semester-gpa-value"
                  className="text-3xl font-bold font-mono tabular-nums text-slate-900 mt-1"
                >
                  {cgpaResult.semesterGpa.toFixed(2)}
                </p>
                <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                  {cgpaResult.semesterPassedCredits} passed cr
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Cumulative CGPA</p>
                <p
                  data-testid="cumulative-cgpa-value"
                  className="text-3xl font-bold font-mono tabular-nums text-blue-800 mt-1"
                >
                  {cgpaResult.cumulativeCgpa.toFixed(2)}
                </p>
                <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                  {cgpaResult.equivalentPercentage.toFixed(1)}% equiv.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-500">Degree Classification</p>
              <p
                data-testid="degree-classification-value"
                className="text-lg font-bold text-slate-900"
              >
                {cgpaResult.classification}
              </p>
              <p className="text-xs leading-relaxed text-slate-600">
                {cgpaResult.classificationReason}
              </p>
            </div>

            <div className="pt-4 border-t border-slate-200 space-y-2">
              <p className="text-xs text-slate-500 font-mono">{cgpaResult.citedClause}</p>
              <button
                type="button"
                onClick={() =>
                  handleOpenChunkById(cgpaReg === 'R2021' ? 'r2021-c16.1' : 'r2017-c16.1')
                }
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-800 hover:underline cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Verify Clause 16.1 in Official Source
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: ATTENDANCE & CONDONATION ==================== */}
      {subTab === 'attendance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Semester Attendance Inputs
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Standard Anna University semester runs 540 periods (75 working days) · Evaluated under R2021 Clauses 6.1–6.3
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="att-conducted" className="block text-xs font-medium text-slate-700 mb-1">
                  Total Hours Conducted So Far
                </label>
                <input
                  id="att-conducted"
                  type="number"
                  min={1}
                  max={600}
                  value={conductedHours}
                  onChange={(e) => setConductedHours(e.target.value)}
                  className="w-full font-mono tabular-nums text-sm px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-700"
                />
              </div>
              <div>
                <label htmlFor="att-attended" className="block text-xs font-medium text-slate-700 mb-1">
                  Hours Physically Attended
                </label>
                <input
                  id="att-attended"
                  type="number"
                  min={0}
                  max={600}
                  value={attendedHours}
                  onChange={(e) => setAttendedHours(e.target.value)}
                  className="w-full font-mono tabular-nums text-sm px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-700"
                />
              </div>
              <div>
                <label htmlFor="att-od" className="block text-xs font-medium text-slate-700 mb-1">
                  Approved On-Duty (OD) Hours
                </label>
                <input
                  id="att-od"
                  type="number"
                  min={0}
                  max={100}
                  value={approvedOdHours}
                  onChange={(e) => setApprovedOdHours(e.target.value)}
                  className="w-full font-mono tabular-nums text-sm px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-700"
                />
              </div>
              <div>
                <label htmlFor="att-remaining" className="block text-xs font-medium text-slate-700 mb-1">
                  Remaining Scheduled Hours This Semester
                </label>
                <input
                  id="att-remaining"
                  type="number"
                  min={0}
                  max={400}
                  value={remainingHours}
                  onChange={(e) => setRemainingHours(e.target.value)}
                  className="w-full font-mono tabular-nums text-sm px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-700"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={hasMedicalProof}
                onChange={(e) => setHasMedicalProof(e.target.checked)}
                className="rounded border-slate-300 text-blue-700 focus:ring-blue-700"
              />
              <span>Valid medical certificate / university sports participation proof available</span>
            </label>

            {/* Visual Threshold Gauge */}
            <div className="pt-4 border-t border-slate-200 space-y-2">
              <div className="relative h-4 text-[11px] text-slate-500 font-mono tabular-nums">
                <span className="absolute left-0">0%</span>
                <span className="absolute -translate-x-1/2 font-semibold text-amber-700" style={{ left: '65%' }}>
                  65%
                </span>
                <span className="absolute -translate-x-1/2 font-semibold text-blue-800" style={{ left: '75%' }}>
                  75%
                </span>
                <span className="absolute right-0">100%</span>
              </div>
              <div className="relative h-3 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                <div
                  className={`h-full transition-all duration-200 ${
                    attendanceResult.status === 'Eligible'
                      ? 'bg-emerald-600'
                      : attendanceResult.status === 'Condonation Eligible'
                        ? 'bg-amber-500'
                        : 'bg-red-600'
                  }`}
                  style={{ width: `${Math.min(100, attendanceResult.currentPercentage)}%` }}
                />
                <div
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 w-0.5 bg-amber-700"
                  style={{ left: '65%' }}
                />
                <div
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 w-0.5 bg-blue-900"
                  style={{ left: '75%' }}
                />
              </div>
              <p className="text-xs text-slate-500">
                65% Condonation floor (medical/sports proof required) · 75% Regular exam eligibility
              </p>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Eligibility Verdict</h2>
              {attendanceResult.status === 'Eligible' && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" />
                  Eligible
                </span>
              )}
              {attendanceResult.status === 'Condonation Eligible' && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                  <AlertTriangle className="w-4 h-4" />
                  Condonation Band
                </span>
              )}
              {attendanceResult.status === 'Prevented (SA)' && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                  <XCircle className="w-4 h-4" />
                  Prevented (SA)
                </span>
              )}
            </div>

            <div className="py-3 border-y border-slate-200 flex items-baseline justify-between">
              <div>
                <p className="text-xs text-slate-500">Current Attendance</p>
                <p
                  data-testid="attendance-percent-value"
                  className="text-4xl font-bold font-mono tabular-nums text-slate-900 mt-1"
                >
                  {attendanceResult.currentPercentage.toFixed(2)}%
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">Max Projected</p>
                <p className="text-xl font-semibold font-mono tabular-nums text-blue-800 mt-1">
                  {attendanceResult.projectedMaxPercentage.toFixed(2)}%
                </p>
              </div>
            </div>

            <p data-testid="attendance-status-detail" className="text-sm leading-relaxed text-slate-700">
              {attendanceResult.statusDetail}
            </p>

            <dl className="grid grid-cols-2 gap-3 text-xs pt-2">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                <dt className="text-slate-500">Consecutive hours for 75%</dt>
                <dd className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {attendanceResult.classesNeededFor75}
                </dd>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                <dt className="text-slate-500">Safe future absences</dt>
                <dd className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {attendanceResult.maxAdditionalAbsencesFor75}
                </dd>
              </div>
            </dl>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
              <span className="text-xs text-slate-500 font-mono">
                {attendanceResult.citedClause}
              </span>
              <button
                type="button"
                onClick={() => handleOpenChunkById('r2021-c6.2')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-800 hover:underline cursor-pointer shrink-0"
              >
                <BookOpen className="w-3.5 h-3.5" />
                View Clause
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: ARREAR & PASSING MINIMUM ==================== */}
      {subTab === 'arrear' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Passing Minimum &amp; Arrear Attempt Simulator
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Enforces R2021 Clause 13.1 (45% End-Sem + 50% Total) and Clause 13.2 (Internal retained for 2 arrear attempts)
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="arrear-reg" className="block text-xs font-medium text-slate-700 mb-1">
                  Regulation
                </label>
                <select
                  id="arrear-reg"
                  value={arrearReg}
                  onChange={(e) => setArrearReg(e.target.value as CalcRegulation)}
                  className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-700"
                >
                  <option value="R2021">R2021 (40/60 Theory · 45% End-Sem min)</option>
                  <option value="R2017">R2017 (20/80 · 50% End-Sem min)</option>
                </select>
              </div>
              <div>
                <label htmlFor="course-type" className="block text-xs font-medium text-slate-700 mb-1">
                  Course Type
                </label>
                <select
                  id="course-type"
                  value={courseType}
                  onChange={(e) => setCourseType(e.target.value as CourseType)}
                  disabled={arrearReg === 'R2017'}
                  className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100 focus:outline-none focus:border-blue-700"
                >
                  <option value="theory">Theory (40 CIA / 60 End-Sem)</option>
                  <option value="lab">Laboratory (60 CIA / 40 End-Sem)</option>
                  <option value="integrated">Integrated Theory + Lab (50 / 50)</option>
                </select>
              </div>
              <div>
                <label htmlFor="internal-marks" className="block text-xs font-medium text-slate-700 mb-1">
                  Internal Assessment Marks (out of {arrearResult.maxInternal})
                </label>
                <input
                  id="internal-marks"
                  type="number"
                  min={0}
                  max={arrearResult.maxInternal}
                  value={internalMarks}
                  onChange={(e) => setInternalMarks(e.target.value)}
                  className="w-full font-mono tabular-nums text-sm px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-700"
                />
              </div>
              <div>
                <label htmlFor="endsem-marks" className="block text-xs font-medium text-slate-700 mb-1">
                  End-Semester Exam Marks (raw out of 100)
                </label>
                <input
                  id="endsem-marks"
                  type="number"
                  min={0}
                  max={100}
                  value={endSemMarks}
                  onChange={(e) => setEndSemMarks(e.target.value)}
                  className="w-full font-mono tabular-nums text-sm px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-700"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="arrear-attempt" className="block text-xs font-medium text-slate-700 mb-1">
                  Examination Attempt Number
                </label>
                <select
                  id="arrear-attempt"
                  value={arrearAttempt}
                  onChange={(e) => setArrearAttempt(e.target.value)}
                  className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-700"
                >
                  <option value="0">Regular First Attempt</option>
                  <option value="1">1st Arrear Attempt (Internal Marks Retained)</option>
                  <option value="2">2nd Arrear Attempt (Internal Marks Retained)</option>
                  <option value="3">3rd+ Arrear Attempt (100% End-Sem Evaluated, 50% Pass)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Result Determination</h2>
              {arrearResult.passed ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" />
                  Passed · Grade {arrearResult.awardedGrade}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                  <XCircle className="w-4 h-4" />
                  Arrear · Grade {arrearResult.awardedGrade}
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3 py-3 border-y border-slate-200 font-mono tabular-nums">
              <div>
                <p className="text-xs font-sans text-slate-500">Internal Used</p>
                <p className="text-xl font-bold text-slate-900 mt-0.5">
                  {arrearResult.effectiveInternal}
                </p>
              </div>
              <div>
                <p className="text-xs font-sans text-slate-500">Scaled End-Sem</p>
                <p className="text-xl font-bold text-slate-900 mt-0.5">
                  {arrearResult.scaledEndSem}
                </p>
              </div>
              <div>
                <p className="text-xs font-sans text-slate-500">Total / 100</p>
                <p
                  data-testid="arrear-total-marks"
                  className={`text-xl font-bold mt-0.5 ${
                    arrearResult.passed ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {arrearResult.totalMarks}
                </p>
              </div>
            </div>

            <p data-testid="arrear-verdict" className="text-sm leading-relaxed text-slate-700">
              {arrearResult.verdictSummary}
            </p>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 flex items-center justify-between text-xs">
              <span className="text-slate-600">Minimum End-Sem raw score needed to pass</span>
              <span className="font-mono font-bold tabular-nums text-blue-800 text-sm">
                {arrearResult.minEndSemRawRequired} / 100
              </span>
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
              <span className="text-xs text-slate-500 font-mono">{arrearResult.citedClause}</span>
              <button
                type="button"
                onClick={() => handleOpenChunkById('r2021-c13.1')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-800 hover:underline cursor-pointer shrink-0"
              >
                <BookOpen className="w-3.5 h-3.5" />
                View Clause
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
