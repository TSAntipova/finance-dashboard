import { cashRows, period, profitRows, snapshots } from './demo-data.js?v=2';

const ok = data => ({ ok: true, data, error: null });
const error = message => ({ ok: false, data: null, error: { message } });
const sum = rows => rows.reduce((total, row) => total + row.amount, 0);
const between = (row, start, end) => row.date >= start && row.date <= end;
const ratio = (numerator, denominator) => denominator ? numerator / denominator : null;
const dayCount = (start, end) => (Date.parse(end) - Date.parse(start)) / 86400000 + 1;

function dateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function cashLoadData() {
  return ok({ rows: cashRows.slice(), skipped: 0, invalid: [] });
}

function capitalLoadData() {
  return ok({ snapshots });
}

function profitLoadData(request) {
  const start = request == null ? period.start : request.startDate;
  const end = request == null ? period.end : request.endDate;
  if (!dateKey(start) || !dateKey(end) || start > end) {
    return error('Укажите корректный период: дата начала не позднее даты окончания.');
  }
  const months = (Number(end.slice(0, 4)) - Number(start.slice(0, 4))) * 12 +
    Number(end.slice(5, 7)) - Number(start.slice(5, 7)) + 1;
  if (months > 120) return error('Выберите период не длиннее 120 календарных месяцев.');
  return ok({ start, end, rows: profitRows.filter(row => between(row, start, end)), skipped: 0, unclassified: 0 });
}

function previous(date) {
  return [...snapshots].reverse().find(item => item.date <= date);
}

function averageBalance(opening, closing, field, label) {
  return {
    startDate: opening?.date ?? null, endDate: closing.date,
    startValue: opening?.[field] ?? null, endValue: closing[field],
    average: opening ? (opening[field] + closing[field]) / 2 : null,
    error: opening ? null : label + ': начальный остаток отсутствует.'
  };
}

function turnover(balance, flow, days) {
  const times = balance.error || flow === null ? null : (balance.average ? flow / balance.average : 0);
  return { ...balance, times, days: times === null ? null : times ? days / times : 0 };
}

function profitMetrics(rows) {
  const totals = Array(8).fill(0);
  for (const row of rows) totals[row.category] += row.amount;
  const revenue = totals[1];
  const gross = revenue + totals[2] + totals[3];
  const net = gross + totals[4] + totals[5] + totals[6] + totals[7];
  return {
    revenue, gross, net, cost: totals[2],
    grossMargin: ratio(gross, revenue), netMargin: ratio(net, revenue)
  };
}

function directions(rows) {
  const totals = new Map();
  for (const row of rows) totals.set(row.direction, (totals.get(row.direction) || 0) + row.amount);
  return [...totals];
}

function monthlyReports(start, end, cash, profit) {
  const months = [];
  for (let month = 1; month <= Number(end.slice(5, 7)); month++) {
    const date = start.slice(0, 4) + '-' + String(month).padStart(2, '0');
    const monthCash = cash.filter(row => row.date.startsWith(date));
    const monthProfit = profit.filter(row => row.date.startsWith(date));
    months.push({
      date, cash: monthCash.length ? sum(monthCash) : null,
      profit: monthProfit.length ? profitMetrics(monthProfit) : null,
      cashDirections: directions(monthCash),
      grossDirections: directions(monthProfit.filter(row => row.category <= 3))
    });
  }
  return months;
}

function dashboardLoadData(request) {
  const requestedEnd = request == null ? period.end : request.endDate;
  if (!dateKey(requestedEnd)) return error('Укажите корректную дату окончания периода.');
  const closing = previous(requestedEnd);
  if (!closing) return error('На выбранную дату и ранее нет отчётного среза.');
  const end = closing.date;
  const start = end.slice(0, 4) + '-01-01';
  const days = dayCount(start, end);
  const cash = cashRows.filter(row => row.type !== 'Остаток' && between(row, start, end));
  const profit = profitRows.filter(row => between(row, start, end));
  const warnings = [];
  if (requestedEnd > end) warnings.push('Последний срез раньше выбранной даты. Операции после ' + end + ' не входят в расчёт.');
  if (!cash.length) warnings.push('Деньги: нет операций за расчётный период.');
  if (!profit.length) warnings.push('Прибыль: нет операций за расчётный период.');

  const opening = previous(start);
  const equity = averageBalance(opening, closing, 'equity', 'Собственный капитал');
  const receivables = averageBalance(opening, closing, 'receivables', 'Дебиторская задолженность');
  const payables = averageBalance(opening, closing, 'payables', 'Кредиторская задолженность');
  const netCash = cash.length ? sum(cash) : null;
  const operatingExpense = -sum(cash.filter(row => row.type === 'Расход' && row.section === 'Основная деятельность'));
  const metrics = profit.length ? profitMetrics(profit) : null;
  const fraction = equity.error || !metrics ? null : equity.average ? metrics.net / equity.average : 0;

  return ok({
    snapshotDate: end, requestedEnd, period: { start, end, days }, warnings,
    netCash, cashBuffer: operatingExpense ? netCash / (operatingExpense / days) : null,
    liquidity: closing.liquidity, equity: closing.equity,
    netProfit: metrics?.net ?? null, netMargin: metrics?.netMargin ?? null,
    grossMargin: metrics?.grossMargin ?? null,
    roe: { ...equity, periodStart: start, periodEnd: end, fraction, percent: fraction === null ? null : fraction * 100 },
    receivableTurnover: turnover(receivables, metrics?.revenue ?? null, days),
    payableTurnover: turnover(payables, metrics ? Math.abs(metrics.cost) : null, days),
    history: snapshots.filter(item => between(item, start, end)),
    monthly: monthlyReports(start, end, cash, profit)
  });
}

export const demoReports = Object.freeze({ cashLoadData, capitalLoadData, profitLoadData, dashboardLoadData });
