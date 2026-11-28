// Independent illustrative values. The reporting period matches the source dashboard.
export const period = { start: '2023-01-01', end: '2023-06-30' };
const periods = [
  { end: '2023-01-31', sales: 3920, production: 2070, collections: 3720, payments: 2175 },
  { end: '2023-02-28', sales: 4270, production: 2270, collections: 4070, payments: 2325 },
  { end: '2023-03-31', sales: 4050, production: 2190, collections: 4360, payments: 2405 },
  { end: '2023-04-30', sales: 4930, production: 2450, collections: 4540, payments: 2660 },
  { end: '2023-05-31', sales: 4710, production: 2400, collections: 5100, payments: 2640 },
  { end: '2023-06-30', sales: 5380, production: 2710, collections: 5190, payments: 2860 }
];
const cents = thousands => Math.round(thousands * 100000);
const operating = 'Основная деятельность';
const investing = 'Инвестиционная деятельность';
const financing = 'Финансовая деятельность';
const account = 'Расчётный счёт № 1';
const reserve = 'Расчётный счёт № 2';
const renovation = 'Ремонт';
const construction = 'Стройка';
const general = 'Общие расходы';

export const cashRows = [];
export const profitRows = [];
export const snapshots = [];

function cash(date, amount, type, accountName, party, article, direction, section = operating) {
  cashRows.push({
    row: cashRows.length + 2, date, amount: cents(amount), type,
    account: accountName, party, article, direction, section, description: ''
  });
}

function profit(date, amount, category, article, section, direction = general, project = 'Общие операции') {
  profitRows.push({
    date, amount: cents(amount), expense: amount < 0, category, article,
    section: category + '. ' + section, direction, project
  });
}

function snapshot(date, balance, equipment, inventory, receivables, payables, shortLoan, longLoan) {
  const assets = balance + equipment + inventory + receivables;
  const shortTerm = payables + shortLoan;
  const liabilities = shortTerm + longLoan;
  const equity = assets - liabilities;
  const currentAssets = balance + inventory + receivables;
  const parts = pairs => pairs.map(([name, value]) => [name, cents(value)]);
  snapshots.push({
    date, assets: cents(assets), equity: cents(equity), liabilities: cents(liabilities),
    currentAssets: cents(currentAssets), shortTerm: cents(shortTerm),
    receivables: cents(receivables), payables: cents(payables),
    liquidity: currentAssets / shortTerm, autonomy: equity / assets,
    assetParts: parts([['Основные средства', equipment], ['Запасы', inventory],
      ['Дебиторская задолженность', receivables], ['Денежные средства', balance]]),
    liabilityParts: parts([['Капитал', equity], ['Долгосрочные обязательства', longLoan],
      ['Краткосрочные обязательства', shortLoan], ['Кредиторская задолженность', payables]])
  });
}

const openingCash = 2210;
cash('2022-12-31', 1760, 'Остаток', account, '', 'Начальный остаток', '');
cash('2022-12-31', 450, 'Остаток', reserve, '', 'Начальный остаток', '');
snapshot('2022-12-31', openingCash, 3210, 970, 1830, 1430, 920, 1630);

for (const [i, item] of periods.entries()) {
  const month = item.end.slice(0, 7);
  const date = day => month + '-' + day;
  cash(date('01'), Math.round(item.collections * 0.64), 'Приход', account, 'Покупатель 01', 'Оплата покупателей', construction);
  cash(date('12'), Math.round(item.collections * 0.36), 'Приход', reserve, 'Покупатель 02', 'Оплата покупателей', renovation);
  cash(date('06'), -Math.round(item.payments * 0.73), 'Расход', account, 'Поставщик 01', 'Оплата поставщикам', construction);
  cash(date('16'), -Math.round(item.payments * 0.27), 'Расход', reserve, 'Поставщик 02', 'Оплата поставщикам', renovation);
  cash(date('21'), -640 - i * 31, 'Расход', account, 'Персонал', 'Оплата труда', general);
  cash(item.end, -345 - i * 27, 'Расход', account, 'Арендодатель 01', 'Аренда и обслуживание', general);
  if (i === 2 || i === 4) {
    cash(date('25'), i === 2 ? -380 : -470, 'Расход', account, 'Поставщик 03', 'Покупка оборудования', general, investing);
  }
  if (i === 1) cash(date('20'), 640, 'Приход', account, 'Банк 01', 'Получение займа', general, financing);
  if (i > 1) cash(date('26'), -165, 'Расход', account, 'Банк 01', 'Погашение займа', general, financing);

  const constructionProject = i < 3 ? 'Проект А' : 'Проект Б';
  const renovationProject = i < 3 ? 'Проект В' : 'Проект Г';
  profit(date('01'), Math.round(item.sales * 0.62), 1, 'Выручка от продаж', 'Выручка', construction, constructionProject);
  profit(date('12'), Math.round(item.sales * 0.38), 1, 'Выручка от услуг', 'Выручка', renovation, renovationProject);
  profit(date('07'), -Math.round(item.production * 0.72), 2, 'Себестоимость продаж', 'Себестоимость', construction, constructionProject);
  profit(date('18'), -Math.round(item.production * 0.28), 2, 'Себестоимость услуг', 'Себестоимость', renovation, renovationProject);
  profit(date('20'), -175 - i * 13, 3, 'Переменные затраты', 'Переменные расходы', construction, constructionProject);
  profit(date('22'), -235 - i * 21, 4, 'Продвижение', 'Коммерческие расходы');
  profit(date('25'), -630 - i * 36, 5, 'Офис и управление', 'Управленческие расходы');
  profit(date('27'), i === 3 ? 72 : -56 - i * 4, 6, 'Прочие операции', 'Прочие доходы и расходы');
  profit(item.end, -78 - i * 18, 7, 'Налоги', 'Налоги');

  const balance = cashRows.reduce((sum, row) => sum + row.amount, 0) / cents(1);
  snapshot(item.end, balance, 3210 + i * 83, 970 + i * 42,
    1900 + i * 103 - (i % 2) * 41, 1460 + i * 74 - (i % 3) * 26,
    920 + (i > 0 ? 420 - i * 58 : 0), 1630 - i * 48);
}
