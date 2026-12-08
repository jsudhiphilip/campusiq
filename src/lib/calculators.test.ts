import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateArrearAndPassing,
  calculateAttendanceEligibility,
  calculateGpaCgpa,
} from './calculators';

test('R2021 GPA/CGPA computes weighted average, percentage, and Distinction correctly', () => {
  const result = calculateGpaCgpa({
    regulation: 'R2021',
    courses: [
      { id: '1', code: 'AD3501', title: 'Deep Learning', credits: 3, grade: 'O' },
      { id: '2', code: 'CS3551', title: 'Distributed Computing', credits: 3, grade: 'A+' },
      { id: '3', code: 'CCS334', title: 'Big Data Analytics', credits: 3, grade: 'A' },
      { id: '4', code: 'AD3511', title: 'Deep Learning Lab', credits: 2, grade: 'O' },
    ],
    priorCgpa: 8.8,
    priorCredits: 80,
    hasArrearHistory: false,
    completionYears: 4,
  });

  // (3*10 + 3*9 + 3*8 + 2*10) / 11 = 101 / 11 = 9.18
  assert.equal(result.semesterGpa, 9.18);
  assert.equal(result.semesterPassedCredits, 11);
  // (101 + 8.8*80) / 91 = 805 / 91 = 8.85
  assert.equal(result.cumulativeCgpa, 8.85);
  assert.equal(result.equivalentPercentage, 88.5);
  assert.equal(result.classification, 'First Class with Distinction');
});

test('Arrear history downgrades CGPA >= 8.50 from Distinction to First Class', () => {
  const result = calculateGpaCgpa({
    regulation: 'R2021',
    courses: [
      { id: '1', code: 'AD3501', title: 'Deep Learning', credits: 4, grade: 'O' },
    ],
    priorCgpa: 8.6,
    priorCredits: 40,
    hasArrearHistory: true,
    completionYears: 4,
  });

  assert.equal(result.classification, 'First Class');
});

test('R2017 requires 7.00 CGPA for First Class whereas R2021 requires 6.50', () => {
  const courses = [{ id: '1', code: 'CS8451', title: 'Algorithms', credits: 4, grade: 'B+' as const }];
  const r2017 = calculateGpaCgpa({
    regulation: 'R2017',
    courses,
    priorCgpa: 6.7,
    priorCredits: 60,
  });
  const r2021 = calculateGpaCgpa({
    regulation: 'R2021',
    courses,
    priorCgpa: 6.7,
    priorCredits: 60,
  });

  assert.equal(r2017.classification, 'Second Class');
  assert.equal(r2021.classification, 'First Class');
});

test('Attendance calculator classifies >=75%, 65-74% condonation, and <65% SA accurately', () => {
  const eligible = calculateAttendanceEligibility({
    conductedHours: 100,
    attendedHours: 80,
  });
  assert.equal(eligible.status, 'Eligible');
  assert.equal(eligible.classesNeededFor75, 0);
  // 80 / (100 + y) >= 0.75 => 80 / 0.75 - 100 = 6.66 => 6 safe absences
  assert.equal(eligible.maxAdditionalAbsencesFor75, 6);

  const condonation = calculateAttendanceEligibility({
    conductedHours: 100,
    attendedHours: 68,
    hasMedicalOrSportsProof: true,
  });
  assert.equal(condonation.status, 'Condonation Eligible');
  // (68 + x) / (100 + x) >= 0.75 => x >= (75 - 68) / 0.25 = 28
  assert.equal(condonation.classesNeededFor75, 28);

  const prevented = calculateAttendanceEligibility({
    conductedHours: 100,
    attendedHours: 60,
  });
  assert.equal(prevented.status, 'Prevented (SA)');
  // (60 + x) / (100 + x) >= 0.65 => x >= (65 - 60) / 0.35 = 14.28 => 15
  assert.equal(prevented.classesNeededFor65, 15);
});

test('R2021 passing minimum enforces both 45% End-Sem and 50% Aggregate, plus 3rd arrear rule', () => {
  // High internal (36/40) but low End-Sem (40/100 -> 24/60; total 60/100) must still FAIL
  const failEndSem = calculateArrearAndPassing({
    regulation: 'R2021',
    courseType: 'theory',
    internalMarks: 36,
    endSemMarksOutOf100: 40,
    arrearAttemptNumber: 0,
  });
  assert.equal(failEndSem.passed, false);
  assert.equal(failEndSem.endSemMeetsMinimum, false);
  assert.equal(failEndSem.totalMeetsMinimum, true);
  assert.equal(failEndSem.awardedGrade, 'U');

  // 3rd arrear attempt drops internal marks and evaluates 100% End-Sem with 50% pass floor
  const thirdAttemptPass = calculateArrearAndPassing({
    regulation: 'R2021',
    courseType: 'theory',
    internalMarks: 10,
    endSemMarksOutOf100: 54,
    arrearAttemptNumber: 3,
  });
  assert.equal(thirdAttemptPass.internalRetained, false);
  assert.equal(thirdAttemptPass.passed, true);
  assert.equal(thirdAttemptPass.totalMarks, 54);
  assert.equal(thirdAttemptPass.awardedGrade, 'C');
});
