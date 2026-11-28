export function mount(server) {

(function dashboardInit() {
  'use strict';
  const dashboardRoot = document.getElementById('dashboard-page');
  const dashboardNumber = new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
  const dashboardSmall = new Intl.NumberFormat('ru-RU',{maximumSignificantDigits:3});
  const dashboardPercent = new Intl.NumberFormat('ru-RU',{style:'percent',maximumFractionDigits:2});
  const dashboardMonth = new Intl.DateTimeFormat('ru-RU',{month:'short',timeZone:'UTC'});
  const dashboardColors = ['#467986','#ad536c','#ac7838','#7664a0','#508669','#ba694b','#5273a4'];
  let dashboardRequest = 0;

  function dashboardGet(id) { return dashboardRoot.querySelector('#dashboard-' + id); }
  function dashboardNode(tag,text,cls) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  function dashboardDay(date) { return date ? date.split('-').reverse().join('.') : '—'; }
  function dashboardMoney(value) { return value === null ? '—' : dashboardNumber.format(value/100) + ' ₽'; }
  function dashboardMillions(value) { return dashboardSmall.format(value/100000000) + ' млн ₽'; }
  function dashboardRate(value) { return value === null ? '—' : dashboardPercent.format(value); }
  function dashboardValue(value,unit) { return value === null ? '—' : dashboardNumber.format(value) + (unit || ''); }

  function dashboardLoad(event) {
    if (event) event.preventDefault();
    const endDate = dashboardGet('end').value;
    const token = ++dashboardRequest;
    dashboardGet('refresh').disabled = true;
    dashboardGet('results').hidden = true;
    dashboardGet('status').textContent = 'Загружаем отчётные данные…';
    server.withSuccessHandler(function dashboardLoaded(result) {
      if (token !== dashboardRequest) return;
      dashboardGet('refresh').disabled = false;
      if (!result || !result.ok) {
        dashboardGet('status').textContent = result && result.error ? result.error.message : 'Демонстрационные данные недоступны.';
        return;
      }
      if (!dashboardGet('end').value) dashboardGet('end').value = result.data.requestedEnd;
      dashboardRender(result.data);
    }).withFailureHandler(function dashboardFailed() {
      if (token !== dashboardRequest) return;
      dashboardGet('refresh').disabled = false;
      dashboardGet('status').textContent = 'Не удалось открыть демонстрационные данные. Повторите попытку.';
    }).dashboardLoadData(endDate ? {endDate} : null);
  }
  function dashboardDates(item) {
    return 'Срезы: ' + dashboardDay(item.startDate) + ' → ' + dashboardDay(item.endDate);
  }
  function dashboardCards(data) {
    const rec = data.receivableTurnover;
    const pay = data.payableTurnover;
    const rows = [
      ['Чистый денежный поток',dashboardMoney(data.netCash),'',data.netCash > 0 ? 'dashboard-positive' : data.netCash < 0 ? 'dashboard-negative' : ''],
      ['Cash Buffer',dashboardValue(data.cashBuffer,' дн.'),'По среднедневным расходам основной деятельности'],
      ['Коэффициент текущей ликвидности',dashboardValue(data.liquidity),'Норма 1,5–2'],
      ['Чистая прибыль',dashboardMoney(data.netProfit)],
      ['Рентабельность по ЧП',dashboardRate(data.netMargin)],
      ['MR валовой прибыли',dashboardRate(data.grossMargin)],
      ['Собственный капитал',dashboardMoney(data.equity)],
      ['ROE',dashboardRate(data.roe.fraction),dashboardDates(data.roe) + ' · доля ' + dashboardValue(data.roe.fraction),'',data.roe.error],
      ['Оборачиваемость ДЗ',rec.times === null ? '—' : dashboardValue(rec.times,' раз') + ' · ' + dashboardValue(rec.days,' дн.'),dashboardDates(rec),'',rec.error],
      ['Оборачиваемость КЗ',pay.times === null ? '—' : dashboardValue(pay.times,' раз') + ' · ' + dashboardValue(pay.days,' дн.'),dashboardDates(pay),'',pay.error]
    ];
    const cards = dashboardGet('cards');
    cards.replaceChildren();
    for (const [label,value,note,cls,error] of rows) {
      const card = dashboardNode('div',undefined,'dashboard-card');
      card.append(dashboardNode('span',label),dashboardNode('strong',value,cls));
      if (note) card.append(dashboardNode('p',note,'dashboard-note'));
      if (error) card.append(dashboardNode('p',error,'dashboard-error'));
      cards.append(card);
    }
  }
  function dashboardRender(data) {
    const meta = dashboardGet('meta');
    meta.replaceChildren(dashboardNode('h2','Срез капитала на ' + dashboardDay(data.snapshotDate)),
      dashboardNode('p','Период для денег и прибыли: ' + dashboardDay(data.period.start) + ' — ' +
        dashboardDay(data.period.end) + ' · ' + data.period.days + ' календ. дн.'));
    const warnings = dashboardGet('warnings');
    warnings.replaceChildren(...data.warnings.map(function dashboardWarning(message) { return dashboardNode('li',message); }));
    warnings.hidden = !data.warnings.length;
    dashboardCards(data);

    const months = data.monthly.map(function dashboardMonthLabel(item) {
      return dashboardMonth.format(new Date(item.date + '-01T00:00:00Z'));
    });
    const dates = data.history.map(function dashboardHistoryLabel(item) { return dashboardDay(item.date); });
    const cash = data.monthly.map(function dashboardCash(item) { return item.cash; });
    dashboardChart('cash',months,[],{label:'Чистый денежный поток',values:cash},false,false);
    dashboardChart('cash-directions',months,dashboardDirections(data.monthly,'cashDirections'),null,false,false);
    dashboardCombo('revenue','Выручка','MR валовой прибыли','revenue','grossMargin',months,data.monthly);
    dashboardChart('gross',months,dashboardDirections(data.monthly,'grossDirections'),null,true,false);
    dashboardCombo('net','Чистая прибыль','Рентабельность по ЧП','net','netMargin',months,data.monthly);
    for (const [id,label] of [['receivables','Дебиторская задолженность'],['payables','Кредиторская задолженность']]) {
      const values = data.history.map(function dashboardDebt(item) { return item[id]; });
      dashboardChart(id,dates,[{label,values}],null,false,false,true);
    }
    const funding = data.history.map(function dashboardFunding(item) {
      const total = item.equity + item.liabilities;
      return item.equity !== null && item.liabilities !== null && item.equity >= 0 &&
        item.liabilities >= 0 && total > 0 ? [item.equity/total,item.liabilities/total] : [null,null];
    });
    dashboardChart('funding',dates,[
      {label:'Капитал',values:funding.map(function dashboardEquity(item) { return item[0]; })},
      {label:'Обязательства',values:funding.map(function dashboardLiabilities(item) { return item[1]; })}
    ],null,true,true);
    if (funding.some(function dashboardFundingGap(item) { return item[0] === null; })) {
      dashboardGet('funding').append(dashboardNode('p','Доли доступны при неотрицательных значениях капитала и обязательств и положительном итоге.','dashboard-note'));
    }
    dashboardChart('autonomy',dates,[],{label:'Собственный капитал / активы',
      values:data.history.map(function dashboardAutonomy(item) { return item.autonomy; })},false,true);
    dashboardGet('status').textContent = '';
    dashboardGet('results').hidden = false;
  }
  function dashboardCombo(id,label,lineLabel,field,rate,labels,months) {
    dashboardChart(id,labels,[{label,values:months.map(function dashboardBarValue(item) {
      return item.profit ? item.profit[field] : null;
    })}],{label:lineLabel,values:months.map(function dashboardRateValue(item) {
      return item.profit ? item.profit[rate] : null;
    })},false,false);
  }
  function dashboardDirections(months,field) {
    const maps = months.map(function dashboardMap(month) { return new Map(month[field]); });
    const keys = new Set();
    for (const map of maps) for (const key of map.keys()) keys.add(key);
    return [...keys].sort(new Intl.Collator('ru').compare).map(function dashboardSeries(key) {
      return {label:key || 'Направление не указано',values:maps.map(function dashboardDirectionValue(map) {
        return map.has(key) ? map.get(key) : null;
      })};
    });
  }
  function dashboardSvg(tag,attrs,label) {
    const element = document.createElementNS('http://www.w3.org/2000/svg',tag);
    for (const [key,value] of Object.entries(attrs)) element.setAttribute(key,value);
    if (label !== undefined) element.textContent = label;
    return element;
  }
  function dashboardBounds(series,stack) {
    let min = 0;
    let max = 0;
    if (series.length) for (let i=0;i<series[0].values.length;i++) {
      let positive = 0;
      let negative = 0;
      for (const item of series) {
        const value = item.values[i] || 0;
        if (!stack) { min = Math.min(min,value); max = Math.max(max,value); }
        else if (value >= 0) positive += value;
        else negative += value;
      }
      min = Math.min(min,negative);
      max = Math.max(max,positive);
    }
    return [min,max === min ? min+1 : max];
  }
  function dashboardChart(id,labels,series,line,stack,percent,showValues) {
    const container = dashboardGet(id);
    container.replaceChildren();
    const all = line ? [...series,line] : series;
    if (!all.some(function dashboardHasSeries(item) { return item.values.some(Number.isFinite); })) {
      container.append(dashboardNode('p','Нет данных за период.','dashboard-note'));
      return;
    }
    const dual = Boolean(line && series.length);
    const format = percent ? dashboardRate : dashboardMillions;
    const lineFormat = dual ? dashboardRate : format;
    const legend = dashboardNode('div',undefined,'dashboard-legend');
    all.forEach(function dashboardLegend(item,index) {
      const tag = dashboardNode('span');
      const color = dashboardNode('i',undefined,'dashboard-swatch');
      color.style.background = item === line ? '#a92b45' : dashboardColors[index%dashboardColors.length];
      tag.append(color,document.createTextNode(item.label));
      legend.append(tag);
    });
    const [min,max] = id === 'funding' ? [0,1] : dashboardBounds(dual ? series : all,stack);
    const [lineMin,lineMax] = dual ? dashboardBounds([line],false) : [min,max];
    const left = 96;
    const right = dual ? 72 : 14;
    const step = !stack && series.length > 1 ? Math.max(82,series.length*15+10) : 86;
    const width = Math.max(390,left+right+labels.length*step);
    const plotRight = width-right;
    const dx = (plotRight-left)/labels.length;
    const svg = dashboardSvg('svg',{width,height:240,role:'group','aria-label':container.parentElement.querySelector('h3').textContent});
    const detail = dashboardNode('p','','dashboard-note dashboard-detail');
    detail.setAttribute('aria-live','polite');
    function dashboardY(value) { return 25+(max-value)/(max-min)*165; }
    function dashboardLineY(value) { return 25+(lineMax-value)/(lineMax-lineMin)*165; }
    function dashboardHint(mark,text) {
      mark.setAttribute('tabindex','0');
      mark.setAttribute('aria-label',text);
      mark.append(dashboardSvg('title',{},text));
      function dashboardShowHint() { detail.textContent = text; }
      mark.addEventListener('focus',dashboardShowHint);
      mark.addEventListener('pointerenter',dashboardShowHint);
      mark.addEventListener('click',dashboardShowHint);
    }
    for (let i=0;i<=4;i++) {
      const fraction = i/4;
      const y = 25+fraction*165;
      svg.append(dashboardSvg('line',{x1:left,x2:plotRight,y1:y,y2:y,stroke:'#dce0e7'}));
      svg.append(dashboardSvg('text',{x:left-5,y:y+4,'text-anchor':'end',fill:'#535e70'},format(max-fraction*(max-min))));
      if (dual) svg.append(dashboardSvg('text',{x:plotRight+5,y:y+4,fill:'#a92b45'},dashboardRate(lineMax-fraction*(lineMax-lineMin))));
    }
    svg.append(dashboardSvg('line',{x1:left,x2:plotRight,y1:dashboardY(0),y2:dashboardY(0),stroke:'#8d98aa'}));
    let previous = null;
    const overlay = dashboardSvg('g',{});
    labels.forEach(function dashboardPlotLabel(label,index) {
      const x = left+(index+.5)*dx;
      let positive = 0;
      let negative = 0;
      const barWidth = stack ? 32 : Math.min(32,(dx-10)/Math.max(1,series.length));
      series.forEach(function dashboardBar(item,seriesIndex) {
        const value = item.values[index];
        if (value === null) return;
        const base = stack ? (value >= 0 ? positive : negative) : 0;
        const top = base+value;
        if (stack && value >= 0) positive = top;
        if (stack && value < 0) negative = top;
        const barX = stack ? x-barWidth/2 : x+(seriesIndex-series.length/2)*barWidth;
        const bar = dashboardSvg('rect',{x:barX,y:Math.min(dashboardY(base),dashboardY(top)),
          width:Math.max(1,barWidth-1),height:Math.max(1,Math.abs(dashboardY(top)-dashboardY(base))),
          fill:dashboardColors[seriesIndex%dashboardColors.length]});
        const text = id === 'funding' ? label + ' · ' + series.map(function dashboardFundingShare(part) {
          return part.label + ': ' + dashboardRate(part.values[index]);
        }).join(' · ') : label + ' · ' + item.label + ': ' + format(value);
        dashboardHint(bar,text);
        svg.append(bar);
        if (showValues) svg.append(dashboardSvg('text',{x,y:dashboardY(top)+(value < 0 ? 13 : -5),
          'text-anchor':'middle',fill:'#535e70'},format(value)));
      });
      svg.append(dashboardSvg('text',{x,y:220,'text-anchor':'middle',fill:'#535e70'},label));
      if (!line) return;
      const value = line.values[index];
      if (value === null) { previous = null; return; }
      const y = dashboardLineY(value);
      if (previous) overlay.append(dashboardSvg('line',{x1:previous.x,x2:x,y1:previous.y,y2:y,stroke:'#a92b45','stroke-width':2}));
      const dot = dashboardSvg('circle',{cx:x,cy:y,r:4,fill:'#a92b45'});
      dashboardHint(dot,label + ' · ' + line.label + ': ' + lineFormat(value));
      overlay.append(dot);
      previous = {x,y};
    });
    svg.append(overlay);
    const scroll = dashboardNode('div',undefined,'dashboard-scroll');
    scroll.append(svg);
    container.append(legend,scroll,detail);
  }

  dashboardGet('filter').addEventListener('submit',dashboardLoad);
  dashboardGet('end').addEventListener('change',dashboardLoad);
  dashboardLoad();
})();
}
