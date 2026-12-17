import { test, assert, assertEqual } from './harness.js';
import {
  emptyState,
  addMetric,
  setMetricValue,
  addDream,
  setDreamTarget,
} from '../js/model.js';
import { reminders, dismiss } from '../js/reminders.js';

test('今の数字', () => {
  let s = emptyState();
  s = addMetric(s, { name: '年収', unit: '万円' });
  s = addMetric(s, { name: '使わない項目', unit: '回' });
  const mUsed = s.metrics[0].id;
  const mUnused = s.metrics[1].id;

  s = addDream(s, { title: '夢A' }, '2026-01-01');
  const dId = s.dreams[0].id;
  s = setDreamTarget(s, dId, { metricId: mUsed, value: 1000, reason: '根拠', checkedAt: '2026-01-15' }, '2026-01-15');
  s = setMetricValue(s, mUsed, 700, '2026-01-15');
  s = setMetricValue(s, mUnused, 10, '2026-01-15');

  // 6か月ちょうどの前日は出ない
  const before = reminders(s, '2026-07-14').filter((r) => r.kind === 'metric');
  assertEqual(before.length, 0, '6か月前日は出ない');

  // 6か月の日は出て、文が「年収の数字を最後に入れたのは6か月前」
  const onDay = reminders(s, '2026-07-15').filter((r) => r.kind === 'metric');
  assertEqual(onDay.length, 1, '使われている項目だけ出る');
  assertEqual(onDay[0].text, '年収の数字を最後に入れたのは6か月前');
});

test('目標の見直し', () => {
  let s = emptyState();
  s = addMetric(s, { name: '年収', unit: '万円' });
  const mId = s.metrics[0].id;
  s = addDream(s, { title: '夢A' }, '2026-01-15');
  const dId = s.dreams[0].id;
  s = setDreamTarget(s, dId, { metricId: mId, value: 1200, reason: '根拠', checkedAt: '2026-01-15' }, '2026-01-15');

  // 1年の前日は出ない
  const before = reminders(s, '2027-01-14').filter((r) => r.kind === 'target');
  assertEqual(before.length, 0, '1年の前日は出ない');

  // 1年の日は出る
  const onDay = reminders(s, '2027-01-15').filter((r) => r.kind === 'target');
  assertEqual(onDay.length, 1, '1年の日は出る');
  assert(onDay[0].text.includes('目標を見直しませんか'), '文に「目標を見直しませんか」を含む');
});

test('控え', () => {
  let s = emptyState();
  // 夢が0個なら一度も保存していなくても出ない
  assertEqual(reminders(s, '2026-01-15').filter((r) => r.kind === 'backup').length, 0);

  // 一度も保存していなくて夢が1つ以上あれば出る
  s = addDream(s, { title: '夢A' }, '2026-01-15');
  const first = reminders(s, '2026-01-15').filter((r) => r.kind === 'backup');
  assertEqual(first.length, 1, '未保存で夢があれば出る');
  assertEqual(first[0].text, '控えを保存');

  // lastBackupAt から 3か月の前日は出ない、当日は出る
  s = { ...s, lastBackupAt: '2026-01-15' };
  assertEqual(reminders(s, '2026-04-14').filter((r) => r.kind === 'backup').length, 0, '3か月前日は出ない');
  assertEqual(reminders(s, '2026-04-15').filter((r) => r.kind === 'backup').length, 1, '3か月当日は出る');
});

test('閉じた知らせ', () => {
  let s = emptyState();
  s = addMetric(s, { name: '年収', unit: '万円' });
  const mId = s.metrics[0].id;
  s = addDream(s, { title: '夢A' }, '2026-01-15');
  const dId = s.dreams[0].id;
  s = setDreamTarget(s, dId, { metricId: mId, value: 1200, reason: '根拠', checkedAt: '2026-01-15' }, '2026-01-15');
  s = setMetricValue(s, mId, 700, '2026-01-15');
  s = { ...s, lastBackupAt: '2026-01-15' };

  // 今の数字の知らせを閉じる → 6か月前日は出ない、6か月当日はまた出る
  const mRem = reminders(s, '2026-07-15').find((r) => r.kind === 'metric');
  assert(mRem, '今の数字の知らせが出ている');
  s = dismiss(s, mRem.key, '2026-07-15');
  assertEqual(reminders(s, '2026-10-15').filter((r) => r.kind === 'metric').length, 0, '閉じたあとは出ない');
  assertEqual(reminders(s, '2027-01-14').filter((r) => r.kind === 'metric').length, 0, '閉じた日から6か月前日は出ない');
  assertEqual(reminders(s, '2027-01-15').filter((r) => r.kind === 'metric').length, 1, '閉じた日から6か月でまた出る');

  // 新しい数字を入れて6か月経つとまた出る
  s = setMetricValue(s, mId, 750, '2026-07-20');
  assertEqual(reminders(s, '2027-01-19').filter((r) => r.kind === 'metric').length, 0);
  assertEqual(reminders(s, '2027-01-20').filter((r) => r.kind === 'metric').length, 1, '新しい数字の6か月後にまた出る');

  // 目標の見直しの知らせを閉じる → 1年前日は出ない、1年当日はまた出る
  const tRem = reminders(s, '2027-01-15').find((r) => r.kind === 'target');
  assert(tRem, '目標の見直しの知らせが出ている');
  s = dismiss(s, tRem.key, '2027-01-15');
  assertEqual(reminders(s, '2028-01-14').filter((r) => r.kind === 'target').length, 0, '閉じた日から1年前日は出ない');
  assertEqual(reminders(s, '2028-01-15').filter((r) => r.kind === 'target').length, 1, '閉じた日から1年でまた出る');

  // 控えの知らせを閉じる → 3か月前日は出ない、3か月当日はまた出る
  const bRem = reminders(s, '2026-04-15').find((r) => r.kind === 'backup');
  assert(bRem, '控えの知らせが出ている');
  s = dismiss(s, bRem.key, '2026-04-15');
  assertEqual(reminders(s, '2026-07-14').filter((r) => r.kind === 'backup').length, 0, '閉じた日から3か月前日は出ない');
  assertEqual(reminders(s, '2026-07-15').filter((r) => r.kind === 'backup').length, 1, '閉じた日から3か月でまた出る');

  // 控えを保存して3か月経つとまた出る
  s = { ...s, lastBackupAt: '2026-05-01' };
  assertEqual(reminders(s, '2026-07-31').filter((r) => r.kind === 'backup').length, 0);
  assertEqual(reminders(s, '2026-08-01').filter((r) => r.kind === 'backup').length, 1, '保存の3か月後にまた出る');

  // 一度も保存していない控えの知らせを 2026-01-01 に閉じる → 2026-03-31 は出ない、2026-04-01 は出る
  let sNever = emptyState();
  sNever = addDream(sNever, { title: '未保存の夢' }, '2026-01-01');
  const bNever = reminders(sNever, '2026-01-01').find((r) => r.kind === 'backup');
  assert(bNever, '未保存の控えの知らせが出ている');
  sNever = dismiss(sNever, bNever.key, '2026-01-01');
  assertEqual(reminders(sNever, '2026-03-31').filter((r) => r.kind === 'backup').length, 0, '未保存で閉じたあと3か月前日は出ない');
  assertEqual(reminders(sNever, '2026-04-01').filter((r) => r.kind === 'backup').length, 1, '未保存で閉じたあと3か月当日は出る');
});
