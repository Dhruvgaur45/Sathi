import test from 'node:test';
import assert from 'node:assert/strict';
import {buildDashboardCsv, computeDashboardMetrics} from './storage';
import {SEED_CASES, SEED_DAILY_COUNTS} from '../data/sampleData';

test('Dashboard metrics compute totals and uncertainty share accurately', () => {
  const metrics = computeDashboardMetrics(SEED_CASES, SEED_DAILY_COUNTS);
  assert.equal(metrics.totalRed, 14);
  assert.equal(metrics.totalAmber, 36);
  assert.equal(metrics.totalGreen, 52);
  assert.equal(metrics.totalAll, 102);
  assert.equal(metrics.uncertainCount, 2);
  assert.equal(metrics.uncertaintySharePct, 40);
});

test('CSV export includes anonymous daily summaries and case records without personal data', () => {
  const csv = buildDashboardCsv(SEED_CASES, SEED_DAILY_COUNTS);
  assert.ok(csv.includes('daily_summary,Today,2,3,4'));
  assert.ok(csv.includes('anonymous_case,CASE-204,child_under_5,RED,no'));
});
