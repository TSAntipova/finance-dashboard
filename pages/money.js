export function mount(server) {

(function cashInit() {
  'use strict';
  const cashRoot = document.getElementById('cash-page');
  const cashFields = ['account', 'party', 'article', 'direction'];
  const cashSections = ['Основная деятельность', 'Инвестиционная деятельность', 'Финансовая деятельность'];
  const cashColors = ['#527f8c','#a95168','#bd8845','#7573a3','#619479','#be6f49','#6d819d'];
  const cashNumber = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
  const cashMonthFormat = new Intl.DateTimeFormat('ru-RU', { month:'short', year:'numeric', timeZone:'UTC' });
  let cashRows = [];
  let cashVisible = [];
  let cashInvalid = '';
  let cashDetailRows = [];
  let cashDetailShown = 0;

  function cashGet(id) { return cashRoot.querySelector('#cash-' + id); }
  function cashNode(tag, label, cls) {
    const node = document.createElement(tag);
    if (label !== undefined) node.textContent = label;
    if (cls) node.className = cls;
    return node;
  }
  function cashMoney(cents) { return cashNumber.format(cents / 100) + ' ₽'; }
  function cashDay(date) { return Date.parse(date + 'T00:00:00Z'); }
  function cashMonthName(month) { return cashMonthFormat.format(cashDay(month + '-01')); }
  function cashLabel(value) { return value || 'Не указано'; }
  function cashSection(value) {
    const name = value.toLowerCase().replace(/ё/g, 'е').replace(/^\d+[.\s):–-]+/, '').trim();
    return cashSections.find(function cashFindSection(section) { return section.toLowerCase() === name; }) || cashLabel(value);
  }
  function cashSum(rows) {
    return rows.reduce(function cashAdd(total, row) { return total + row.amount; }, 0);
  }
  function cashGroup(rows, key) {
    const groups = new Map();
    for (const row of rows) {
      const name = key(row);
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push(row);
    }
    return groups;
  }
  function cashMonths(from, to) {
    const months = [];
    const date = new Date(cashDay(from.slice(0,7) + '-01'));
    while (date.toISOString().slice(0,7) <= to.slice(0,7)) {
      months.push(date.toISOString().slice(0,7));
      date.setUTCMonth(date.getUTCMonth() + 1);
    }
    return months;
  }
  function cashLoad() {
    cashGet('apply').disabled = true;
    cashGet('reload').disabled = true;
    cashGet('status').textContent = 'Загружаем операции…';
    server.withSuccessHandler(cashLoaded).withFailureHandler(cashLoadFailed).cashLoadData();
  }
  function cashLoadFailed() {
    cashLoadError('Не удалось открыть демонстрационные данные. Повторите попытку.');
  }
  function cashLoadError(message) {
    cashGet('reload').disabled = false;
    cashGet('apply').disabled = !cashRows.length;
    cashGet('status').textContent = message;
    cashGet('results').hidden = true;
  }
  function cashLoaded(result) {
    cashGet('reload').disabled = false;
    if (!result || !result.ok) {
      cashLoadError(result && result.error ? result.error.message : 'Демонстрационные данные недоступны.');
      return;
    }
    cashRows = result.data.rows.sort(function cashOrder(a,b) { return a.date.localeCompare(b.date) || a.row-b.row; });
    cashInvalid = result.data.skipped ? ' Пропущено строк: ' + result.data.skipped +
      '. Проверьте дату, сумму и вид операции. Номера первых строк: ' + result.data.invalid.join(', ') + '.' : '';
    if (!cashRows.length) {
      cashLoadError('В диапазоне нет подходящих операций.' + cashInvalid);
      return;
    }
    for (const field of cashFields) {
      const select = cashGet(field);
      const previous = select.value;
      const options = [...new Set(cashRows.map(function cashField(row) { return row[field]; }))].sort(new Intl.Collator('ru').compare);
      select.replaceChildren(new Option('Все', ''));
      for (const option of options) select.add(new Option(cashLabel(option), JSON.stringify(option)));
      select.value = [...select.options].some(function cashHasOption(option) { return option.value === previous; }) ? previous : '';
    }
    const from = cashGet('from');
    const to = cashGet('to');
    if (!to.value) to.value = cashRows[cashRows.length - 1].date;
    if (!from.value) {
      const first = new Date(cashDay(to.value.slice(0,7) + '-01'));
      first.setUTCMonth(first.getUTCMonth() - 11);
      from.value = [cashRows[0].date, first.toISOString().slice(0,10)].sort()[1];
    }
    cashGet('apply').disabled = false;
    cashRender();
  }
  function cashRender(event) {
    if (event) event.preventDefault();
    const from = cashGet('from').value;
    const to = cashGet('to').value;
    if (!from || !to || from > to || Number(to.slice(0,4)) - Number(from.slice(0,4)) > 10) {
      cashGet('status').textContent = 'Проверьте даты. Выберите период в пределах 10 лет.';
      cashGet('results').hidden = true;
      return;
    }
    const months = cashMonths(from,to);
    if (months.length > 120) {
      cashGet('status').textContent = 'Выберите не более 120 календарных месяцев.';
      cashGet('results').hidden = true;
      return;
    }
    const filters = cashFields.map(function cashSelectValue(field) { return [field,cashGet(field).value]; })
      .filter(function cashSelected(pair) { return pair[1] !== ''; })
      .map(function cashDecode(pair) { return [pair[0],JSON.parse(pair[1])]; });
    const filtered = cashRows.filter(function cashMatch(row) {
      return filters.every(function cashMatchField(pair) { return row[pair[0]] === pair[1]; });
    });
    cashVisible = filtered.filter(function cashInPeriod(row) {
      return row.type !== 'Остаток' && row.date >= from && row.date <= to;
    });
    const days = (cashDay(to)-cashDay(from))/86400000 + 1;
    const expense = cashVisible.filter(function cashExpense(row) { return row.type === 'Расход'; });
    const balance = cashBalances(filtered, months);
    const groups = cashGroup(cashVisible, function cashMonth(row) { return row.date.slice(0,7); });
    const flow = months.map(function cashMonthValue(month) { return cashSum(groups.get(month) || []); });
    const operating = expense.filter(function cashOperating(row) { return cashSection(row.section) === cashSections[0]; });
    const average = -cashSum(operating)/months.length;
    cashCards(days, expense);
    cashParties();
    cashBars(cashGet('directions'), cashRank(cashVisible, 'direction'));
    cashPlot(cashGet('month-flow'), months, flow, 'Чистый денежный поток');
    cashPlot(cashGet('balances'), months, balance.map(function cashValue(item) { return item.value; }), 'Остаток на начало месяца', average);
    cashGet('balance-caption').textContent = 'Линия: средний месячный расход по основной деятельности — ' +
      cashMoney(average) + '. ' + (filters.some(function cashAnalytic(pair) { return pair[0] !== 'account'; })
        ? 'Показан расчёт по совпавшим строкам, включая только подходящие начальные остатки. '
        : '') + '«—» в отчёте означает, что начальный остаток известен не для всех выбранных счетов.';
    cashPie(expense);
    cashReport(months, balance);
    cashGet('status').textContent = 'Операций в периоде: ' + cashVisible.length + '.' + cashInvalid;
    cashGet('results').hidden = false;
  }
  function cashCards(days, expense) {
    const net = cashSum(cashVisible);
    const spent = -cashSum(expense);
    const cards = [
      ['Чистый денежный поток', cashMoney(net), 'Приходы минус расходы'],
      ['Cash Buffer', spent ? cashNumber.format(net / (spent/days)) + ' дн.' : '—',
        spent ? 'Чистый поток / среднедневной расход за ' + days + ' календ. дн.' : 'Нет расходов в периоде']
    ];
    for (const section of cashSections) {
      const value = cashSum(cashVisible.filter(function cashInSection(row) { return cashSection(row.section) === section; }));
      cards.push([section, cashMoney(value), net ? cashNumber.format(value/net*100) + '% от чистого потока' : 'Доля не определена']);
    }
    const other = net - cashSections.reduce(function cashKnown(sum, section) {
      return sum + cashSum(cashVisible.filter(function cashInKnown(row) { return cashSection(row.section) === section; }));
    },0);
    if (other) cards.push(['Прочие разделы', cashMoney(other), net ? cashNumber.format(other/net*100) + '% от чистого потока' : 'Доля не определена']);
    cashGet('cards').replaceChildren();
    for (const [label,value,caption] of cards) {
      const card = cashNode('div',undefined,'cash-card');
      card.append(cashNode('span',label),cashNode('strong',value),cashNode('span',caption,'cash-muted'));
      cashGet('cards').append(card);
    }
  }
  function cashBalances(rows, months) {
    const accounts = cashGroup(rows.filter(function cashWithinHorizon(row) {
      return row.date.slice(0,7) <= months[months.length-1];
    }), function cashAccount(row) { return row.account; });
    const states = [...accounts.values()].map(function cashAccountState(entries) {
      return { entries, index:0, value:null, basis:[] };
    });
    return months.map(function cashOpening(month) {
      const day = month + '-01';
      let value = 0;
      let known = states.length > 0;
      const basis = [];
      for (const state of states) {
        const entries = state.entries;
        while (state.index < entries.length && entries[state.index].date <= day) {
          const date = entries[state.index].date;
          let end = state.index;
          while (end < entries.length && entries[end].date === date) end++;
          const batch = entries.slice(state.index,end);
          const snapshots = batch.filter(function cashSnapshot(row) { return row.type === 'Остаток'; });
          if (snapshots.length) {
            state.value = cashSum(snapshots);
            state.basis = snapshots.slice();
          }
          if (date === day) {
            // Операции первого числа попадут в остаток следующего месяца.
            break;
          }
          if (state.value !== null) {
            for (const row of batch) {
              if (row.type === 'Остаток') continue;
              state.value += row.amount;
              state.basis.push(row);
            }
          }
          state.index = end;
        }
        if (state.value === null && entries[0].date <= day) known = false;
        if (state.value !== null) {
          value += state.value;
          for (const row of state.basis) basis.push(row);
        }
      }
      return { value: known && basis.length ? value : null, basis };
    });
  }
  function cashRank(rows, field, absolute) {
    return [...cashGroup(rows,function cashDimension(row) { return cashLabel(row[field]); })]
      .map(function cashRankValue(pair) { const value = cashSum(pair[1]); return [pair[0],absolute ? Math.abs(value) : value]; })
      .sort(function cashRankOrder(a,b) { return Math.abs(b[1])-Math.abs(a[1]); });
  }
  function cashParties() {
    const type = cashGet('party-type').value;
    const rows = cashVisible.filter(function cashPartyOperation(row) {
      return row.type === type && !/депозит/i.test(row.account);
    });
    cashBars(cashGet('parties'), cashRank(rows,'party',true), Math.abs(cashSum(rows)));
  }
  function cashBars(container, items, total) {
    container.replaceChildren();
    if (!items.length) { container.append(cashNode('p','Нет данных.','cash-muted')); return; }
    const max = Math.max(1,items[0][1] < 0 ? -items[0][1] : items[0][1]);
    const diverging = total === undefined;
    for (const [label,value] of items) {
      const share = total ? value/total : 0;
      const item = cashNode('div',undefined,share > .30 ? 'cash-bar cash-risk' : 'cash-bar');
      const title = cashNode('div',undefined,'cash-bar-title');
      title.append(cashNode('span',label),cashNode('strong',cashMoney(value) +
        (total ? ' · ' + cashNumber.format(share*100) + '%' : '')));
      const track = cashNode('div',undefined,'cash-track');
      const fill = cashNode('span',undefined,value < 0 ? 'cash-fill cash-negative' : 'cash-fill');
      fill.style.width = (Math.abs(value)/max*(diverging ? 50 : 100)) + '%';
      if (diverging) {
        track.style.background = 'linear-gradient(90deg,#eef1f5 49.7%,#9aa5b3 49.7%,#9aa5b3 50.3%,#eef1f5 50.3%)';
        fill.style.marginLeft = (value < 0 ? 50-Math.abs(value)/max*50 : 50) + '%';
      }
      track.append(fill);
      item.append(title,track);
      container.append(item);
    }
  }
  function cashSvg(tag, attributes, label) {
    const node = document.createElementNS('http://www.w3.org/2000/svg',tag);
    for (const [key,value] of Object.entries(attributes)) node.setAttribute(key,value);
    if (label !== undefined) node.textContent = label;
    return node;
  }
  function cashPlot(container, months, values, label, average) {
    container.replaceChildren();
    const width = Math.max(390, months.length*83+104);
    const left = 94;
    const min = Math.min(0,...values.filter(Number.isFinite));
    const max = Math.max(0,...values.filter(Number.isFinite),average || 0);
    const span = max-min || 1;
    function cashY(value) { return 15 + (max-value)/span*155; }
    const svg = cashSvg('svg',{width,height:205,role:'img','aria-label':label});
    const ticks = min === max ? [0] : [min,min+span/2,max];
    for (const value of ticks) {
      const y = cashY(value);
      svg.append(cashSvg('line',{x1:left,y1:y,x2:width-8,y2:y,stroke:'#dce0e7'}));
      svg.append(cashSvg('text',{x:left-6,y:y+4,'text-anchor':'end',fill:'#535e70'},
        new Intl.NumberFormat('ru-RU',{notation:'compact',maximumFractionDigits:1}).format(value/100)));
    }
    const zero = cashY(0);
    svg.append(cashSvg('line',{x1:left,y1:zero,x2:width-8,y2:zero,stroke:'#8692a1'}));
    const step = (width-left-8)/months.length;
    months.forEach(function cashPlotMonth(month,index) {
      const value = values[index];
      const x = left + (index+.5)*step;
      if (value !== null) {
        const bar = cashSvg('rect',{x:x-15,y:Math.min(zero,cashY(value)),width:30,height:Math.max(1,Math.abs(cashY(value)-zero)),rx:2,fill:value < 0 ? '#b94a62' : '#477986'});
        bar.append(cashSvg('title',{},cashMonthName(month) + ': ' + cashMoney(value)));
        svg.append(bar);
      } else {
        svg.append(cashSvg('text',{x,y:zero-5,'text-anchor':'middle',fill:'#535e70'},'—'));
      }
      svg.append(cashSvg('text',{x,y:193,'text-anchor':'middle',fill:'#535e70'},cashMonthName(month)));
    });
    if (average !== undefined) {
      const line = cashSvg('line',{x1:left,y1:cashY(average),x2:width-8,y2:cashY(average),stroke:'#a92b45','stroke-width':2,'stroke-dasharray':'5 4'});
      line.append(cashSvg('title',{},'Среднемесячный расход: ' + cashMoney(average)));
      svg.append(line);
    }
    container.append(svg);
  }
  function cashPie(expense) {
    const container = cashGet('expenses');
    container.replaceChildren();
    const items = cashRank(expense,'article',true).filter(function cashNonzero(item) { return item[1] > 0; });
    const total = -cashSum(expense);
    if (!total) { container.append(cashNode('p','Нет расходов.','cash-muted')); return; }
    const pie = cashNode('div',undefined,'cash-pie');
    pie.setAttribute('aria-hidden','true');
    const legend = cashNode('div',undefined,'cash-bars');
    const stops = [];
    let cumulative = 0;
    items.forEach(function cashSlice(item,index) {
      const [label,value] = item;
      const color = cashColors[index % cashColors.length];
      const end = index === items.length-1 ? 100 : cumulative + value/total*100;
      stops.push(color + ' ' + cumulative + '% ' + end + '%');
      cumulative = end;
      const row = cashNode('div',undefined,'cash-bar-title');
      const name = cashNode('span');
      const marker = cashNode('span','● ');
      marker.style.color = color;
      name.append(marker,document.createTextNode(label));
      row.append(name,cashNode('strong',cashMoney(value) + ' · ' + cashNumber.format(value/total*100) + '%'));
      legend.append(row);
    });
    pie.style.background = 'conic-gradient(' + stops.join(',') + ')';
    container.append(pie,legend);
  }
  function cashHeader(table, headings) {
    const head = table.createTHead().insertRow();
    for (const label of headings) {
      const cell = cashNode('th',label);
      cell.scope = 'col';
      head.append(cell);
    }
    return table.createTBody();
  }
  function cashReport(months, balance) {
    const table = cashGet('report');
    table.replaceChildren();
    const body = cashHeader(table,['Раздел ОДДС','Вид операции','Статья',...months.map(cashMonthName)]);
    function cashReportRow(labels, entries, subtotal) {
      const line = body.insertRow();
      if (subtotal) line.className = 'cash-subtotal';
      for (const label of labels) line.insertCell().textContent = label;
      entries.forEach(function cashReportCell(entry,index) {
        const cell = line.insertCell();
        const text = entry.value === null ? '—' : cashMoney(entry.value);
        if (!entry.basis.length || entry.value === null) { cell.textContent = text; return; }
        const button = cashNode('button',text,'cash-detail-button');
        button.type = 'button';
        button.addEventListener('click',function cashShowOperations() {
          cashOpenDetail(labels.filter(Boolean).join(' · ') + ' · ' + cashMonthName(months[index]),entry.basis);
        });
        cell.append(button);
      });
    }
    function cashMonthly(rows) {
      const grouped = cashGroup(rows,function cashReportMonth(row) { return row.date.slice(0,7); });
      return months.map(function cashReportValue(month) {
        const basis = grouped.get(month) || [];
        return { value:cashSum(basis),basis };
      });
    }
    cashReportRow(['Остаток','','На начало месяца'],balance,true);
    const sections = cashGroup(cashVisible,function cashReportSection(row) { return cashSection(row.section); });
    for (const [section,rows] of [...sections].sort(function cashSectionOrder(a,b) { return a[0].localeCompare(b[0],'ru'); })) {
      cashReportRow([section,'','Итого'],cashMonthly(rows),true);
      const types = cashGroup(rows,function cashReportType(row) { return row.type; });
      for (const type of ['Приход','Расход']) {
        if (!types.has(type)) continue;
        const entries = types.get(type);
        cashReportRow(['',type,'Итого'],cashMonthly(entries),true);
        for (const [article,operations] of [...cashGroup(entries,function cashReportArticle(row) {
          return cashLabel(row.article);
        })].sort(function cashArticleOrder(a,b) { return a[0].localeCompare(b[0],'ru'); })) {
          cashReportRow(['','',article],cashMonthly(operations),false);
        }
      }
    }
  }
  function cashOpenDetail(title,rows) {
    cashDetailRows = rows.slice().sort(function cashDetailOrder(a,b) { return a.date.localeCompare(b.date) || a.row-b.row; });
    cashDetailShown = 0;
    cashGet('detail-title').textContent = title;
    const table = cashGet('detail');
    table.replaceChildren();
    cashHeader(table,['Дата','Строка','Вид','Счёт','Контрагент','Статья','Направление','Описание','Сумма']);
    cashMore();
    cashGet('dialog').showModal();
  }
  function cashMore() {
    const body = cashGet('detail').tBodies[0];
    for (const row of cashDetailRows.slice(cashDetailShown,cashDetailShown+100)) {
      const line = body.insertRow();
      for (const value of [row.date,row.row,row.type,row.account,row.party,row.article,row.direction,row.description,cashMoney(row.amount)]) {
        line.insertCell().textContent = value;
      }
    }
    cashDetailShown = body.rows.length;
    cashGet('detail-count').textContent = 'Показано ' + cashDetailShown + ' из ' + cashDetailRows.length;
    cashGet('more').hidden = cashDetailShown >= cashDetailRows.length;
  }
  function cashClose() { cashGet('dialog').close(); }

  cashGet('filters').addEventListener('submit',cashRender);
  cashGet('reload').addEventListener('click',cashLoad);
  cashGet('party-type').addEventListener('change',cashParties);
  cashGet('more').addEventListener('click',cashMore);
  cashGet('close').addEventListener('click',cashClose);
  cashLoad();
})();
}
