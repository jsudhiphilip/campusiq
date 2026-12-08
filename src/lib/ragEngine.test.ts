import test from 'node:test';
import assert from 'node:assert/strict';
import { ANNA_UNIVERSITY_CORPUS } from '../data/annaUniversityCorpus';
import {
  detectQueryLanguage,
  detectSuggestedCalculator,
  evaluateAbstention,
  parseDocumentIntoClauseChunks,
  runHybridRetrieval,
  verifyCitations,
} from './ragEngine';

test('detectQueryLanguage accurately classifies English, Tamil script, and Tanglish', () => {
  assert.equal(detectQueryLanguage('What is the minimum attendance required in R2021?'), 'en');
  assert.equal(detectQueryLanguage('R2021-இல் குறைந்தபட்ச வருகைப் பதிவு எவ்வளவு?'), 'ta');
  assert.equal(detectQueryLanguage('R2021-la distinction vaanga CGPA evlo venum?'), 'tanglish');
});

test('Hybrid retrieval surfaces exact R2021 Clause 6.1/6.2 for English and Tamil attendance queries', () => {
  const enResults = runHybridRetrieval({
    query: 'What is the minimum attendance required for exams in R2021 and medical condonation for 68%?',
    chunks: ANNA_UNIVERSITY_CORPUS,
    regulationFilter: 'R2021',
    departmentFilter: 'All Departments',
    mode: 'improved_rag',
    topK: 4,
  });
  assert.ok(enResults.length >= 2);
  const topIds = enResults.slice(0, 3).map((r) => r.chunk.id);
  assert.ok(topIds.includes('r2021-c6.1') || topIds.includes('r2021-c6.2'));

  const taResults = runHybridRetrieval({
    query: 'R2021-இல் 68% வருகைப் பதிவு இருந்தால் மருத்துவ சான்றிதழ் கொடுத்து தேர்வு எழுதலாமா?',
    chunks: ANNA_UNIVERSITY_CORPUS,
    regulationFilter: 'R2021',
    departmentFilter: 'All Departments',
    mode: 'improved_rag',
    topK: 4,
  });
  const taTopIds = taResults.slice(0, 3).map((r) => r.chunk.id);
  assert.ok(taTopIds.includes('r2021-c6.2') || taTopIds.includes('r2021-c6.1'));
});

test('Abstention guard rejects out-of-corpus queries instead of hallucinating', () => {
  const query = 'What is the hostel mess fee refund policy for Anna University Mars satellite campus?';
  const evidence = runHybridRetrieval({
    query,
    chunks: ANNA_UNIVERSITY_CORPUS,
    regulationFilter: 'All',
    departmentFilter: 'All Departments',
    mode: 'improved_rag',
    topK: 4,
  });

  const decision = evaluateAbstention(query, evidence);
  assert.equal(decision.shouldAbstain, true);
  assert.ok(decision.reason && decision.reason.length > 10);
});

test('Programmatic citation verification confirms genuine quotes and flags fabricated snippets', () => {
  const evidence = runHybridRetrieval({
    query: 'R2021 minimum attendance 75%',
    chunks: ANNA_UNIVERSITY_CORPUS,
    regulationFilter: 'R2021',
    departmentFilter: 'All Departments',
    mode: 'improved_rag',
    topK: 3,
  });
  const target = evidence.find((e) => e.chunk.id === 'r2021-c6.1') || evidence[0];

  const good = verifyCitations(
    'Students must secure at least 75% attendance across all courses in the semester.',
    [{ chunkId: target.chunk.id, quotedSnippet: 'attend at least 75% of the classes conducted in all courses taken together' }],
    evidence
  );
  assert.equal(good.verificationStatus, 'verified');
  assert.equal(good.verifiedCitations[0].verified, true);

  const bad = verifyCitations(
    'Students receive free bicycles on Mondays.',
    [{ chunkId: target.chunk.id, quotedSnippet: 'Complimentary bicycles distributed every Monday morning at cafeteria' }],
    evidence
  );
  assert.equal(bad.verifiedCitations[0].verified, false);
});

test('Clause-aware document parser extracts clauses, pages, and metadata from raw circular text', () => {
  const raw = `--- Page 1 ---
Clause 2.1 Fee Revision for Supplementary Examinations
The examination registration fee for special supplementary theory courses is Rs. 750 per paper effective January 2026.

--- Page 2 ---
Clause 2.2 Online Portal Deadline
Applications submitted after the notified deadline incur a late fee of Rs. 500 per semester.`;

  const chunks = parseDocumentIntoClauseChunks({
    rawText: raw,
    documentTitle: 'COE Circular 2026',
    regulation: 'R2021',
    category: 'Exam Circular',
    department: 'All Departments',
    effectiveDate: 'January 2026',
  });

  assert.equal(chunks.length, 2);
  assert.equal(chunks[0].clause, 'Clause 2.1');
  assert.equal(chunks[0].page, 1);
  assert.equal(chunks[1].clause, 'Clause 2.2');
  assert.equal(chunks[1].page, 2);
});

test('detectSuggestedCalculator routes numeric intent to the matching deterministic tool', () => {
  assert.equal(detectSuggestedCalculator('How do I calculate my R2021 CGPA and percentage?')?.tool, 'cgpa');
  assert.equal(detectSuggestedCalculator('My attendance is 68%, do I need condonation?')?.tool, 'attendance');
  assert.equal(detectSuggestedCalculator('I got 28 internal marks, how much to pass arrear?')?.tool, 'arrear');
});
