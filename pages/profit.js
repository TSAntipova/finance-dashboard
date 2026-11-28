export function mount(server, signal) {

(function profitInit() {
  'use strict';
  const profitRoot = document.getElementById('profit-page');
  const profitFields = ['project','direction','article','section'];
  const profitColors = ['#467986','#ae4c63','#a36e27','#7566a1','#44846a','#bc6744','#4568a1','#815974'];
  const profitCurrency = new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB',maximumFractionDigits:2,minimumFractionDigits:0});
  const profitCompact = new Intl.NumberFormat('ru-RU',{notation:'compact',maximumFractionDigits:1});
  const profitPercent = new Intl.NumberFormat('ru-RU',{style:'percent',maximumFractionDigits:1});
  const profitMonth = new Intl.DateTimeFormat('ru-RU',{month:'short',year:'numeric',timeZone:'UTC'});
  const profitCollator = new Intl.Collator('ru',{numeric:true});
  let profitData = null;
  let profitRequest = 0;

  function profitGet(id) { return profitRoot.querySelector('#profit-' + id); }
  function profitNode(tag,text,cls) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  function profitMoney(cents) { return profitCurrency.format(cents / 100); }
  function profitRatio(numerator,denominator) { return denominator ? numerator/denominator : null; }
  function profitRate(value) { return value === null ? '—' : profitPercent.format(value); }
  function profitLabel(value) { return value || 'Не указано'; }

  function profitLoad(request) {
    const token = ++profitRequest;
    profitData = null;
    profitGet('results').hidden = true;
    profitGet('status').textContent = 'Загружаем данные…';
    server.withSuccessHandler(function profitLoaded(result) {
      if (token !== profitRequest) return;
      if (!result || !result.ok) {
        profitGet('status').textContent = result && result.error ? result.error.message : 'Демонстрационные данные недоступны.';
        return;
      }
      profitData = result.data;
      profitGet('start').value = profitData.start;
      profitGet('end').value = profitData.end;
      profitPopulate();
      profitRender();
    }).withFailureHandler(function profitFailed() {
      if (token === profitRequest) profitGet('status').textContent = 'Не удалось открыть демонстрационные данные. Повторите попытку.';
    }).profitLoadData(request);
  }
  function profitChangeDates(event) {
    if (event.type === 'submit') event.preventDefault();
    const startDate = profitGet('start').value;
    const endDate = profitGet('end').value;
    if (event.type === 'submit' && !startDate && !endDate && !profitData) {
      profitLoad(null);
      return;
    }
    if (!startDate || !endDate || startDate > endDate) {
      ++profitRequest;
      profitData = null;
      profitGet('results').hidden = true;
      profitGet('status').textContent = 'Укажите обе даты. Начало периода должно быть не позже окончания.';
      return;
    }
    profitLoad({startDate,endDate});
  }
  function profitSelection(field) {
    return new Set([...profitGet(field).querySelectorAll('input:checked')]
      .map(function profitChecked(input) { return input.value; }));
  }
  function profitPopulate() {
    for (const field of profitFields) {
      const container = profitGet(field);
      const selected = profitSelection(field);
      const options = new Set(profitData.rows.map(function profitOptionValue(row) { return row[field]; }));
      for (const value of selected) options.add(value);
      container.replaceChildren();
      for (const value of [...options].sort(profitCollator.compare)) {
        const label = profitNode('label',undefined,'profit-option');
        const input = profitNode('input');
        input.type = 'checkbox';
        input.value = value;
        input.checked = selected.has(value);
        label.append(input,profitNode('span',profitLabel(value)));
        container.append(label);
      }
      if (!options.size) container.append(profitNode('p','Нет вариантов','profit-note'));
    }
  }
  function profitReset() {
    for (const field of profitFields) {
      const list = profitGet(field);
      for (const input of list.querySelectorAll('input')) input.checked = false;
      list.parentElement.open = false;
    }
    if (profitData) profitPopulate();
    profitRender();
  }
  function profitMetrics(rows) {
    const sums = Array(8).fill(0);
    let expenses = 0;
    let fixed = 0;
    for (const row of rows) {
      sums[row.category] += row.amount;
      if (row.expense) {
        expenses -= row.amount;
        if (row.category === 4 || row.category === 5) fixed -= row.amount;
      }
    }
    const revenue = sums[1];
    const gross = revenue + sums[2] + sums[3];
    const net = gross + sums[4] + sums[5] + sums[6] + sums[7];
    return {
      revenue, gross, net, cost:sums[2],
      costShare:profitRatio(Math.abs(sums[2]),revenue),
      grossRate:profitRatio(gross,revenue),
      fixedShare:profitRatio(fixed,expenses),
      netRate:profitRatio(net,revenue)
    };
  }
  function profitGroup(rows,key) {
    const groups = new Map();
    for (const row of rows) {
      const value = key(row);
      if (!groups.has(value)) groups.set(value,[]);
      groups.get(value).push(row);
    }
    return groups;
  }
  function profitPeriods(start,end) {
    const months = [];
    const date = new Date(start.slice(0,7) + '-01T00:00:00Z');
    while (date.toISOString().slice(0,7) <= end.slice(0,7) && date.getUTCFullYear() <= 9999) {
      const key = date.toISOString().slice(0,7);
      months.push({key,label:profitMonth.format(date)});
      date.setUTCMonth(date.getUTCMonth()+1);
    }
    return months;
  }
  function profitRender() {
    if (!profitData) return;
    const filters = profitFields.map(function profitFilter(field) {
      const selected = profitSelection(field);
      profitGet(field).parentElement.querySelector('summary').textContent = selected.size ? 'Выбрано: ' + selected.size : 'Все';
      return [field,selected];
    });
    const rows = profitData.rows.filter(function profitMatch(row) {
      return filters.every(function profitMatchField(pair) { return !pair[1].size || pair[1].has(row[pair[0]]); });
    });
    profitCards(profitMetrics(rows));
    const periods = profitPeriods(profitData.start,profitData.end);
    const monthGroups = profitGroup(rows,function profitRowMonth(row) { return row.date.slice(0,7); });
    const monthly = periods.map(function profitMonthly(period) { return profitMetrics(monthGroups.get(period.key) || []); });
    profitChart('revenue',periods,[{
      label:'Выручка',color:profitColors[0],values:monthly.map(function profitRevenue(item) { return item.revenue; })
    }],{label:'MR по валовой прибыли',values:monthly.map(function profitGrossRate(item) { return item.grossRate; })});
    profitChart('net',periods,[{
      label:'Чистая прибыль',color:profitColors[0],values:monthly.map(function profitNet(item) { return item.net; })
    }],{label:'Рентабельность по ЧП',values:monthly.map(function profitNetRate(item) { return item.netRate; })});
    profitDirections(rows,periods);
    profitProjects('construction','стройка',rows);
    profitProjects('renovation','ремонт',rows);

    const warnings = [];
    if (profitData.skipped) warnings.push('Пропущено строк с ошибкой в дате, сумме или виде операции: ' + profitData.skipped + '.');
    if (profitData.unclassified) warnings.push('Строк в периоде без номера раздела 1–7: ' + profitData.unclassified + '. Их расходы входят в знаменатель доли постоянных затрат.');
    profitGet('status').textContent = (rows.length ? 'Операций по фильтрам: ' + rows.length + '.' : 'По выбранным условиям операций нет.') + ' ' + warnings.join(' ');
    profitGet('results').hidden = false;
  }
  function profitCards(metrics) {
    const cards = [
      ['Выручка',profitMoney(metrics.revenue)],
      ['Себестоимость',profitMoney(metrics.cost),'Доля в выручке: ' + profitRate(metrics.costShare)],
      ['MR по валовой прибыли',profitRate(metrics.grossRate)],
      ['Доля постоянных затрат',profitRate(metrics.fixedShare),'Коммерческие и административные расходы'],
      ['Чистая прибыль',profitMoney(metrics.net)],
      ['Рентабельность по ЧП',profitRate(metrics.netRate)]
    ];
    const container = profitGet('cards');
    container.replaceChildren();
    for (const [label,value,note] of cards) {
      const card = profitNode('div',undefined,'profit-card');
      card.append(profitNode('span',label),profitNode('strong',value));
      if (note) card.append(profitNode('span',note,'profit-note'));
      container.append(card);
    }
  }
  function profitDirections(rows,periods) {
    const groups = profitGroup(rows.filter(function profitGrossCategory(row) { return row.category >= 1 && row.category <= 3; }),
      function profitDirection(row) { return row.direction; });
    const directions = [...groups.keys()].sort(profitCollator.compare);
    const series = directions.map(function profitDirectionSeries(direction,index) {
      const months = profitGroup(groups.get(direction),function profitDirectionMonth(row) { return row.date.slice(0,7); });
      return {
        label:profitLabel(direction),color:profitColors[index % profitColors.length],
        metrics:periods.map(function profitDirectionMetrics(period) { return profitMetrics(months.get(period.key) || []); })
      };
    });
    for (const [id,key] of [['revenue-directions','revenue'],['gross-directions','gross']]) {
      profitChart(id,periods,series.map(function profitStackSeries(item) {
        return {
          label:item.label,color:item.color,
          values:item.metrics.map(function profitStackValue(metric) { return metric[key]; })
        };
      }));
    }
  }
  function profitSvg(tag,attrs,text) {
    const element = document.createElementNS('http://www.w3.org/2000/svg',tag);
    for (const [key,value] of Object.entries(attrs)) element.setAttribute(key,value);
    if (text !== undefined) element.textContent = text;
    return element;
  }
  function profitChart(id,periods,series,line) {
    const container = profitGet(id);
    container.replaceChildren();
    if (!series.length) { container.append(profitNode('p','Нет данных','profit-note')); return; }

    const legend = profitNode('div',undefined,'profit-legend');
    for (const item of line ? [...series,{label:line.label,color:'#a92b45'}] : series) {
      const entry = profitNode('span');
      const swatch = profitNode('i');
      swatch.style.background = item.color;
      entry.append(swatch,document.createTextNode(item.label));
      legend.append(entry);
    }

    const step = 64;
    const left = 70;
    const right = line ? 74 : 12;
    const width = Math.max(360,left + right + periods.length*step);
    const plotRight = width - right;
    const columnWidth = (plotRight-left)/periods.length;
    const height = 216;
    let min = 0;
    let max = 0;
    for (let i=0;i<periods.length;i++) {
      let positive = 0;
      let negative = 0;
      for (const item of series) {
        const value = item.values[i];
        if (value >= 0) positive += value;
        else negative += value;
      }
      min = Math.min(min,negative);
      max = Math.max(max,positive);
    }
    if (max === min) max = min + 100;

    let rateMin = 0;
    let rateMax = 0;
    if (line) {
      for (const value of line.values) {
        if (value === null) continue;
        rateMin = Math.min(rateMin,value);
        rateMax = Math.max(rateMax,value);
      }
    }
    if (rateMin === rateMax) rateMax = rateMin+1;

    const svg = profitSvg('svg',{width,height,role:'img','aria-label':container.parentElement.querySelector('h3').textContent});
    function profitY(value) { return 14 + (max-value)/(max-min)*162; }
    function profitLineY(value) { return 14 + (rateMax-value)/(rateMax-rateMin)*162; }
    for (let i=0;i<=4;i++) {
      const fraction = i/4;
      const y = 14 + fraction*162;
      svg.append(profitSvg('line',{x1:left,x2:plotRight,y1:y,y2:y,stroke:'#e0e4eb'}));
      svg.append(profitSvg('text',{x:left-6,y:y+4,'text-anchor':'end',fill:'#535e70'},
        profitCompact.format((max-fraction*(max-min))/100) + ' ₽'));
      if (line) svg.append(profitSvg('text',{x:plotRight+6,y:y+4,fill:'#a92b45'},
        profitPercent.format(rateMax-fraction*(rateMax-rateMin))));
    }
    svg.append(profitSvg('line',{x1:left,x2:plotRight,y1:profitY(0),y2:profitY(0),stroke:'#8d98aa'}));

    let previous = null;
    const overlay = profitSvg('g',{});
    periods.forEach(function profitDrawMonth(period,index) {
      const x = left+(index+.5)*columnWidth;
      let positive = 0;
      let negative = 0;
      for (const item of series) {
        const value = item.values[index];
        if (!value) continue;
        const base = value > 0 ? positive : negative;
        const top = base + value;
        if (value > 0) positive = top;
        else negative = top;
        const bar = profitSvg('rect',{
          x:x-15,y:Math.min(profitY(base),profitY(top)),width:30,
          height:Math.abs(profitY(base)-profitY(top)),fill:item.color
        });
        bar.append(profitSvg('title',{},period.label + ' · ' + item.label + ': ' + profitMoney(value)));
        svg.append(bar);
      }
      svg.append(profitSvg('text',{x,y:199,'text-anchor':'middle',fill:'#535e70'},period.label));
      if (!line) return;
      const rate = line.values[index];
      if (rate === null) { previous = null; return; }
      const y = profitLineY(rate);
      if (previous) overlay.append(profitSvg('line',{x1:previous.x,x2:x,y1:previous.y,y2:y,stroke:'#a92b45','stroke-width':2}));
      const dot = profitSvg('circle',{cx:x,cy:y,r:3.5,fill:'#a92b45'});
      dot.append(profitSvg('title',{},period.label + ' · ' + line.label + ': ' + profitRate(rate)));
      overlay.append(dot);
      previous = {x,y};
    });
    svg.append(overlay);
    const scroll = profitNode('div',undefined,'profit-scroll');
    scroll.append(svg);
    container.append(legend,scroll);
  }
  function profitProjects(id,direction,rows) {
    const container = profitGet(id);
    container.replaceChildren();
    const projects = profitGroup(rows.filter(function profitProjectRow(row) {
      return row.project && row.direction.toLowerCase() === direction && row.category >= 1 && row.category <= 3;
    }),function profitProjectName(row) { return row.project; });
    const items = [...projects].map(function profitProjectMetrics(pair) {
      const metric = profitMetrics(pair[1]);
      return {name:pair[0],revenue:metric.revenue,gross:metric.gross,rate:metric.grossRate ?? 0};
    }).sort(function profitSortProjects(a,b) { return b.rate-a.rate || profitCollator.compare(a.name,b.name); });
    if (!items.length) { container.append(profitNode('p','Нет операций по проектам','profit-note')); return; }

    const table = profitNode('table',undefined,'profit-table');
    const head = table.createTHead().insertRow();
    for (const title of ['Наименование проекта','Выручка','Валовая прибыль','Рентабельность']) {
      const cell = profitNode('th',title);
      cell.scope = 'col';
      head.append(cell);
    }
    const body = table.createTBody();
    for (const item of items) {
      const row = body.insertRow();
      for (const value of [item.name,profitMoney(item.revenue),profitMoney(item.gross),profitRate(item.rate)]) {
        row.insertCell().textContent = value;
      }
    }
    container.append(table);
  }
  function profitFilterChange(event) {
    if (event.target.matches('.profit-option input')) profitRender();
  }
  function profitCloseDropdowns(event) {
    for (const details of profitRoot.querySelectorAll('.profit-dropdown[open]')) {
      if (!details.contains(event.target)) details.open = false;
    }
  }

  profitGet('filters').addEventListener('submit',profitChangeDates);
  profitGet('start').addEventListener('change',profitChangeDates);
  profitGet('end').addEventListener('change',profitChangeDates);
  profitGet('reset').addEventListener('click',profitReset);
  profitGet('filters').addEventListener('change',profitFilterChange);
  document.addEventListener('click',profitCloseDropdowns,{signal});
  profitLoad(null);
})();
}
