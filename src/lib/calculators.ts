export type CalcRegulation = 'R2021' | 'R2017';

export type LetterGradeR2021 = 'O' | 'A+' | 'A' | 'B+' | 'B' | 'C' | 'U' | 'SA' | 'W';
export type LetterGradeR2017 = 'O' | 'A+' | 'A' | 'B+' | 'B' | 'RA' | 'SA' | 'W';
export type LetterGrade = LetterGradeR2021 | LetterGradeR2017;

export interface CourseEntry {
  id: string;
  code: string;
  title: string;
  credits: number;
  grade: LetterGrade;
}

export interface CgpaInput {
  regulation: CalcRegulation;
  courses: CourseEntry[];
  priorCgpa?: number;
  priorCredits?: number;
  hasArrearHistory?: boolean;
  hadShortageOrMalpractice?: boolean;
  completionYears?: number;
}

export interface CgpaResult {
  semesterGpa: number;
  cumulativeCgpa: number;
  equivalentPercentage: number;
  semesterPassedCredits: number;
  semesterFailedCredits: number;
  totalPassedCredits: number;
  classification: 'First Class with Distinction' | 'First Class' | 'Second Class' | 'In Progress / Not Eligible';
  classificationReason: string;
  citedClause: string;
}

export const GRADE_POINTS_R2021: Record<LetterGradeR2021, number> = {
  O: 10,
  'A+': 9,
  A: 8,
  'B+': 7,
  B: 6,
  C: 5,
  U: 0,
  SA: 0,
  W: 0,
};

export const GRADE_POINTS_R2017: Record<LetterGradeR2017, number> = {
  O: 10,
  'A+': 9,
  A: 8,
  'B+': 7,
  B: 6,
  RA: 0,
  SA: 0,
  W: 0,
};

export function getGradePoint(grade: LetterGrade, regulation: CalcRegulation): number {
  if (regulation === 'R2017') {
    if (grade === 'C') return 6; // R2017 maps 50-60 directly to B=6
    if (grade === 'U') return 0;
    return GRADE_POINTS_R2017[grade as LetterGradeR2017] ?? 0;
  }
  if (grade === 'RA') return 0;
  return GRADE_POINTS_R2021[grade as LetterGradeR2021] ?? 0;
}

export function isPassingGrade(grade: LetterGrade): boolean {
  return grade !== 'U' && grade !== 'RA' && grade !== 'SA' && grade !== 'W';
}

export function calculateGpaCgpa(input: CgpaInput): CgpaResult {
  const {
    regulation,
    courses,
    priorCgpa = 0,
    priorCredits = 0,
    hasArrearHistory = false,
    hadShortageOrMalpractice = false,
    completionYears = 4,
  } = input;

  let semWeighted = 0;
  let semPassedCredits = 0;
  let semFailedCredits = 0;
  let anyCurrentArrear = false;
  let anyCurrentSa = false;

  for (const course of courses) {
    const credits = Math.max(0, Number(course.credits) || 0);
    if (credits <= 0) continue;

    if (course.grade === 'U' || course.grade === 'RA') {
      anyCurrentArrear = true;
      semFailedCredits += credits;
      continue;
    }
    if (course.grade === 'SA') {
      anyCurrentSa = true;
      semFailedCredits += credits;
      continue;
    }
    if (course.grade === 'W') {
      // Withdrawal excluded from GPA and not counted as arrear per Clause 18.2
      continue;
    }

    const gp = getGradePoint(course.grade, regulation);
    semWeighted += credits * gp;
    semPassedCredits += credits;
  }

  const semesterGpa = semPassedCredits > 0 ? Number((semWeighted / semPassedCredits).toFixed(2)) : 0;

  const validPriorCredits = Math.max(0, Number(priorCredits) || 0);
  const validPriorCgpa = Math.min(10, Math.max(0, Number(priorCgpa) || 0));
  const totalPassedCredits = semPassedCredits + validPriorCredits;
  const totalWeighted = semWeighted + validPriorCgpa * validPriorCredits;
  const cumulativeCgpa = totalPassedCredits > 0 ? Number((totalWeighted / totalPassedCredits).toFixed(2)) : 0;
  const equivalentPercentage = Number((cumulativeCgpa * 10).toFixed(2));

  const firstClassThreshold = regulation === 'R2017' ? 7.0 : 6.5;
  const anyArrear = hasArrearHistory || anyCurrentArrear;
  const anyDisqualifier = hadShortageOrMalpractice || anyCurrentSa;

  let classification: CgpaResult['classification'];
  let classificationReason: string;

  if (totalPassedCredits === 0) {
    classification = 'In Progress / Not Eligible';
    classificationReason = 'Add at least one passed course with positive credits to compute classification.';
  } else if (
    cumulativeCgpa >= 8.5 &&
    !anyArrear &&
    !anyDisqualifier &&
    completionYears <= 4
  ) {
    classification = 'First Class with Distinction';
    classificationReason = `Meets ${regulation} Clause 16.1: CGPA ${cumulativeCgpa.toFixed(2)} >= 8.50, first-appearance pass across all courses within 4 years, and no SA or malpractice record.`;
  } else if (cumulativeCgpa >= firstClassThreshold && completionYears <= 5) {
    classification = 'First Class';
    if (cumulativeCgpa >= 8.5 && (anyArrear || anyDisqualifier || completionYears > 4)) {
      classificationReason = `CGPA is ${cumulativeCgpa.toFixed(2)} (>= 8.50), but Distinction requires zero arrears, no SA/malpractice, and 4-year completion. Awarded First Class (>= ${firstClassThreshold.toFixed(2)}).`;
    } else {
      classificationReason = `Meets ${regulation} Clause 16.1 First Class threshold (CGPA ${cumulativeCgpa.toFixed(2)} >= ${firstClassThreshold.toFixed(2)} within 5 years).`;
    }
  } else {
    classification = 'Second Class';
    classificationReason =
      completionYears > 5
        ? `Programme duration (${completionYears} years) exceeds the 5-year limit for First Class under ${regulation} Clause 16.1.`
        : `CGPA ${cumulativeCgpa.toFixed(2)} is below the ${regulation} First Class minimum of ${firstClassThreshold.toFixed(2)}.`;
  }

  return {
    semesterGpa,
    cumulativeCgpa,
    equivalentPercentage,
    semesterPassedCredits: semPassedCredits,
    semesterFailedCredits: semFailedCredits,
    totalPassedCredits,
    classification,
    classificationReason,
    citedClause: `${regulation} Clauses 14.1, 14.2 & 16.1 (COE CGPA × 10 Formula)`,
  };
}

// ==================== ATTENDANCE & CONDONATION CALCULATOR ====================

export interface AttendanceInput {
  conductedHours: number;
  attendedHours: number;
  remainingHours?: number;
  approvedOdHours?: number;
  hasMedicalOrSportsProof?: boolean;
}

export interface AttendanceResult {
  effectiveAttended: number;
  currentPercentage: number;
  status: 'Eligible' | 'Condonation Eligible' | 'Prevented (SA)';
  statusDetail: string;
  classesNeededFor75: number;
  classesNeededFor65: number;
  maxAdditionalAbsencesFor75: number;
  projectedMaxPercentage: number;
  canReach75WithRemaining: boolean;
  citedClause: string;
}

export function calculateAttendanceEligibility(input: AttendanceInput): AttendanceResult {
  const conducted = Math.max(0, Math.floor(Number(input.conductedHours) || 0));
  const rawAttended = Math.max(0, Math.floor(Number(input.attendedHours) || 0));
  const odHours = Math.max(0, Math.floor(Number(input.approvedOdHours) || 0));
  const remaining = Math.max(0, Math.floor(Number(input.remainingHours) || 0));
  const hasProof = Boolean(input.hasMedicalOrSportsProof);

  const effectiveAttended = Math.min(conducted, rawAttended + odHours);
  const currentPercentage =
    conducted > 0 ? Number(((effectiveAttended / conducted) * 100).toFixed(2)) : 0;

  // Exact consecutive classes needed to reach threshold T:
  // (effectiveAttended + x) / (conducted + x) >= T  =>  x >= (T * conducted - effectiveAttended) / (1 - T)
  const calcNeeded = (threshold: number): number => {
    if (conducted === 0) return 0;
    if (effectiveAttended / conducted >= threshold) return 0;
    return Math.ceil((threshold * conducted - effectiveAttended) / (1 - threshold));
  };

  const classesNeededFor75 = calcNeeded(0.75);
  const classesNeededFor65 = calcNeeded(0.65);

  // Max additional consecutive absences while staying >= 75%:
  // effectiveAttended / (conducted + y) >= 0.75  =>  y <= (effectiveAttended / 0.75) - conducted
  const maxAdditionalAbsencesFor75 =
    conducted > 0 && effectiveAttended / conducted >= 0.75
      ? Math.floor(effectiveAttended / 0.75 - conducted)
      : 0;

  const projectedTotal = conducted + remaining;
  const projectedMaxPercentage =
    projectedTotal > 0
      ? Number((((effectiveAttended + remaining) / projectedTotal) * 100).toFixed(2))
      : currentPercentage;
  const canReach75WithRemaining = projectedMaxPercentage >= 75;

  let status: AttendanceResult['status'];
  let statusDetail: string;

  if (conducted === 0) {
    status = 'Prevented (SA)';
    statusDetail = 'Enter total conducted hours to check Anna University attendance eligibility.';
  } else if (currentPercentage >= 75) {
    status = 'Eligible';
    statusDetail = `At ${currentPercentage.toFixed(2)}%, you satisfy the R2021 Clause 6.1 minimum 75% attendance requirement for End Semester Examinations.`;
  } else if (currentPercentage >= 65) {
    status = 'Condonation Eligible';
    statusDetail = hasProof
      ? `At ${currentPercentage.toFixed(2)}% (65%–74%), you are eligible to apply for Condonation under R2021 Clause 6.2 with your medical/sports certificate, HoD & Principal attestation, and prescribed condonation fee.`
      : `At ${currentPercentage.toFixed(2)}% (65%–74%), you fall in the Condonation band (R2021 Clause 6.2). Valid medical or sports proof attested by HoD & Principal plus condonation fee is required—otherwise attend ${classesNeededFor75} consecutive hours to reach 75%.`;
  } else {
    status = 'Prevented (SA)';
    statusDetail = `At ${currentPercentage.toFixed(2)}% (below 65%), R2021 Clause 6.3 prevents exam appearance (SA grade) and requires repeating the semester. You need ${classesNeededFor65} consecutive hours to reach the 65% condonation floor or ${classesNeededFor75} hours to reach 75%.`;
  }

  return {
    effectiveAttended,
    currentPercentage,
    status,
    statusDetail,
    classesNeededFor75,
    classesNeededFor65,
    maxAdditionalAbsencesFor75,
    projectedMaxPercentage,
    canReach75WithRemaining,
    citedClause: 'R2021 Clauses 6.1, 6.2 & 6.3 (Pages 9–10)',
  };
}

// ==================== ARREAR & PASSING MINIMUM CALCULATOR ====================

export type CourseType = 'theory' | 'lab' | 'integrated';

export interface ArrearPassingInput {
  regulation: CalcRegulation;
  courseType: CourseType;
  internalMarks: number;
  endSemMarksOutOf100: number;
  arrearAttemptNumber: number; // 0 = regular first attempt, 1 = 1st arrear, 2 = 2nd arrear, 3+ = 3rd+ arrear
}

export interface ArrearPassingResult {
  maxInternal: number;
  maxEndSemScaled: number;
  effectiveInternal: number;
  scaledEndSem: number;
  totalMarks: number;
  passed: boolean;
  awardedGrade: LetterGrade;
  minEndSemRawRequired: number;
  endSemMeetsMinimum: boolean;
  totalMeetsMinimum: boolean;
  internalRetained: boolean;
  verdictSummary: string;
  citedClause: string;
}

export function calculateArrearAndPassing(input: ArrearPassingInput): ArrearPassingResult {
  const { regulation, courseType, arrearAttemptNumber } = input;

  // R2021 Clause 13.2: From 3rd arrear attempt onward, internal marks are dropped; 100% End-Sem evaluated with 50% pass minimum
  const isThirdPlusArrear = regulation === 'R2021' && arrearAttemptNumber >= 3;

  let maxInternal = 40;
  let maxEndSemScaled = 60;
  if (regulation === 'R2017') {
    maxInternal = 20;
    maxEndSemScaled = 80;
  } else if (courseType === 'lab') {
    maxInternal = 60;
    maxEndSemScaled = 40;
  } else if (courseType === 'integrated') {
    maxInternal = 50;
    maxEndSemScaled = 50;
  }

  const clampedInternal = Math.min(maxInternal, Math.max(0, Number(input.internalMarks) || 0));
  const clampedEndSemRaw = Math.min(100, Math.max(0, Number(input.endSemMarksOutOf100) || 0));

  const endSemMinPercent = isThirdPlusArrear ? 50 : regulation === 'R2017' ? 50 : 45;
  const totalMinPercent = 50;

  const effectiveInternal = isThirdPlusArrear ? 0 : clampedInternal;
  const scaledEndSem = isThirdPlusArrear
    ? clampedEndSemRaw
    : Number(((clampedEndSemRaw / 100) * maxEndSemScaled).toFixed(2));
  const totalMarks = Number((effectiveInternal + scaledEndSem).toFixed(2));

  const endSemMeetsMinimum = clampedEndSemRaw >= endSemMinPercent;
  const totalMeetsMinimum = totalMarks >= totalMinPercent;
  const passed = endSemMeetsMinimum && totalMeetsMinimum;

  // Compute minimum raw End-Sem score (out of 100) required to pass given current internal marks
  const rawNeededForTotal = isThirdPlusArrear
    ? 50
    : Math.ceil(((totalMinPercent - clampedInternal) / maxEndSemScaled) * 100);
  const minEndSemRawRequired = Math.min(100, Math.max(endSemMinPercent, rawNeededForTotal));

  let awardedGrade: LetterGrade;
  if (!passed) {
    awardedGrade = regulation === 'R2017' ? 'RA' : 'U';
  } else if (totalMarks >= 91) {
    awardedGrade = 'O';
  } else if (totalMarks >= 81) {
    awardedGrade = 'A+';
  } else if (totalMarks >= 71) {
    awardedGrade = 'A';
  } else if (totalMarks >= 61) {
    awardedGrade = 'B+';
  } else if (regulation === 'R2017') {
    awardedGrade = 'B';
  } else if (totalMarks >= 56) {
    awardedGrade = 'B';
  } else {
    awardedGrade = 'C';
  }

  let verdictSummary: string;
  if (passed) {
    verdictSummary = isThirdPlusArrear
      ? `Passed on Arrear Attempt #${arrearAttemptNumber} (100% End-Sem mode under R2021 Clause 13.2) with ${totalMarks.toFixed(1)}/100 (Grade ${awardedGrade}).`
      : `Passed with ${totalMarks.toFixed(1)}/100 (Grade ${awardedGrade}). Both End-Semester (>= ${endSemMinPercent}%) and Aggregate (>= 50%) minima are met.`;
  } else if (!endSemMeetsMinimum && !totalMeetsMinimum) {
    verdictSummary = `Re-appearance (${awardedGrade}): End-Semester mark (${clampedEndSemRaw}/100) is below the ${endSemMinPercent}% minimum AND total (${totalMarks.toFixed(1)}/100) is below 50%. You need at least ${minEndSemRawRequired}/100 in the End-Semester exam to pass.`;
  } else if (!endSemMeetsMinimum) {
    verdictSummary = `Re-appearance (${awardedGrade}): Even though total is ${totalMarks.toFixed(1)}/100, End-Semester score (${clampedEndSemRaw}/100) is below the mandatory ${endSemMinPercent}% floor (${regulation} Clause 13.1).`;
  } else {
    verdictSummary = `Re-appearance (${awardedGrade}): End-Semester score (${clampedEndSemRaw}/100) meets ${endSemMinPercent}%, but combined total (${totalMarks.toFixed(1)}/100) is below 50%. You need ${minEndSemRawRequired}/100 in End-Sem with your current internals.`;
  }

  return {
    maxInternal,
    maxEndSemScaled,
    effectiveInternal,
    scaledEndSem,
    totalMarks,
    passed,
    awardedGrade,
    minEndSemRawRequired,
    endSemMeetsMinimum,
    totalMeetsMinimum,
    internalRetained: !isThirdPlusArrear,
    verdictSummary,
    citedClause: isThirdPlusArrear
      ? 'R2021 Clause 13.2 (Page 19 — 3rd+ Arrear Attempt Rule)'
      : `${regulation} Clauses 10.1, 13.1 & 14.1`,
  };
}
