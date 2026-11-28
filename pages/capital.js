export function mount(server) {

(function capitalInit() {
  'use strict';
  const capitalRoot = document.getElementById('capital-page');
  const capitalMoneyFormat = new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB',maximumFractionDigits:2,minimumFractionDigits:0});
  const capitalNumber = new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
  const capitalPercent = new Intl.NumberFormat('ru-RU',{style:'percent',maximumFractionDigits:1});
  const capitalCompact = new Intl.NumberFormat('ru-RU',{notation:'compact',maximumFractionDigits:1});
  const capitalColors = ['#467986','#ad536c','#ac7838','#7664a0','#508669','#ba694b','#5273a4','#856182'];
  let capitalData = [];

  function capitalGet(id) { return capitalRoot.querySelector('#capital-' + id); }
  function capitalNode(tag,text,cls) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  function capitalMoney(value) { return value === null ? '—' : capitalMoneyFormat.format(value/100); }
  function capitalRatio(value) { return value === null ? '—' : capitalNumber.format(value); }
  function capitalDay(key) { return key.split('-').reverse().join('.'); }
  function capitalMessage(container,text) { container.replaceChildren(capitalNode('p',text,'capital-note')); }

  function capitalLoad(event) {
    if (event) event.preventDefault();
    capitalGet('refresh').disabled = true;
    capitalGet('status').textContent = 'Загружаем отчётные срезы…';
    capitalGet('results').hidden = true;
    server.withSuccessHandler(capitalLoaded).withFailureHandler(capitalFailed).capitalLoadData();
  }
  function capitalFailed() {
    capitalGet('refresh').disabled = false;
    capitalGet('status').textContent = 'Не удалось открыть демонстрационные данные. Повторите попытку.';
  }
  function capitalLoaded(result) {
    capitalGet('refresh').disabled = false;
    if (!result || !result.ok) {
      capitalData = [];
      capitalGet('status').textContent = result && result.error ? result.error.message : 'Демонстрационные данные недоступны.';
      return;
    }
    capitalData = result.data.snapshots;
    if (!capitalData.length) {
      capitalGet('status').textContent = 'В демонстрационном наборе нет отчётных срезов.';
      return;
    }
    if (!capitalGet('from').value) capitalGet('from').value = capitalData[0].date;
    if (!capitalGet('to').value) capitalGet('to').value = capitalData[capitalData.length-1].date;
    capitalRender();
  }
  function capitalPeriod(rows,from,to) {
    const beforeEnd = rows.filter(function capitalBefore(row) { return row.date <= to; });
    return {
      snapshot:beforeEnd[beforeEnd.length-1] || null,
      history:beforeEnd.filter(function capitalAfter(row) { return row.date >= from; })
    };
  }
  function capitalRender() {
    if (!capitalData.length || capitalGet('refresh').disabled) return;
    const from = capitalGet('from').value;
    const to = capitalGet('to').value;
    if (!from || !to || from > to) {
      capitalGet('results').hidden = true;
      capitalGet('status').textContent = 'Укажите обе даты. Дата начала должна быть не позже даты окончания.';
      return;
    }

    const {snapshot,history} = capitalPeriod(capitalData,from,to);
    capitalGet('snapshot').textContent = snapshot ? 'Баланс на ' + capitalDay(snapshot.date) : 'Баланс на выбранную дату отсутствует';
    const status = ['Отчётных дат в периоде: ' + history.length + '.'];
    if (snapshot && snapshot.date !== to) status.push('На дату «по» использован последний доступный срез от ' + capitalDay(snapshot.date) + '.');
    if (!snapshot) status.push('На дату «по» и ранее отчётных срезов нет.');
    capitalGet('status').textContent = status.join(' ');

    capitalCards(snapshot);
    capitalPie('assets',snapshot && snapshot.assetParts);
    capitalPie('liabilities',snapshot && snapshot.liabilityParts);
    capitalTrend('receivables',history,'receivables',capitalMoney,function capitalMoneyTick(value) { return capitalCompact.format(value/100) + ' ₽'; });
    capitalTrend('payables',history,'payables',capitalMoney,function capitalMoneyTick(value) { return capitalCompact.format(value/100) + ' ₽'; });
    capitalTrend('liquidity',history,'liquidity',capitalRatio,capitalRatio);
    capitalTrend('autonomy',history,'autonomy',capitalRatio,capitalRatio);
    capitalFunding(history);
    capitalGet('results').hidden = false;
  }
  function capitalCards(item) {
    const cards = [
      ['Собственный капитал',capitalMoney(item ? item.equity : null)],
      ['Коэффициент текущей ликвидности',capitalRatio(item ? item.liquidity : null),'Норма 1,5–2'],
      ['Коэффициент финансовой независимости',capitalRatio(item ? item.autonomy : null)]
    ];
    const container = capitalGet('cards');
    container.replaceChildren();
    for (const [title,value,note] of cards) {
      const card = capitalNode('div',undefined,'capital-card');
      card.append(capitalNode('span',title),capitalNode('strong',value));
      if (note) card.append(capitalNode('span',note,'capital-note'));
      container.append(card);
    }
  }
  function capitalLegendRow(label,value,color) {
    const row = capitalNode('div',undefined,'capital-legend-row');
    const title = capitalNode('span');
    const swatch = capitalNode('i',undefined,'capital-swatch');
    swatch.style.background = color;
    title.append(swatch,document.createTextNode(label));
    row.append(title,capitalNode('strong',value));
    return row;
  }
  function capitalPie(id,parts) {
    const container = capitalGet(id);
    if (!parts || !parts.length) { capitalMessage(container,'Нет данных для среза.'); return; }
    const items = parts.slice().sort(function capitalRank(a,b) { return Math.abs(b[1])-Math.abs(a[1]); });
    const total = items.reduce(function capitalTotal(sum,item) { return sum+item[1]; },0);
    const valid = total > 0 && items.every(function capitalPositive(item) { return item[1] >= 0; });
    const legend = capitalNode('div',undefined,'capital-legend');
    const stops = [];
    let cumulative = 0;
    items.forEach(function capitalSlice(item,index) {
      const [name,value] = item;
      const color = capitalColors[index % capitalColors.length];
      legend.append(capitalLegendRow(name || 'Раздел 3 не указан',
        capitalMoney(value) + (valid ? ' · ' + capitalPercent.format(value/total) : ''),color));
      if (valid && value > 0) {
        const next = Math.min(100,cumulative+value/total*100);
        stops.push(color + ' ' + cumulative + '% ' + next + '%');
        cumulative = next;
      }
    });
    container.replaceChildren();
    if (valid) {
      const pie = capitalNode('div',undefined,'capital-pie');
      pie.style.background = 'conic-gradient(' + stops.join(',') + ')';
      pie.setAttribute('aria-hidden','true');
      container.append(pie);
    } else {
      container.append(capitalNode('p','Круговая диаграмма доступна при положительном итоге и неотрицательных долях. Суммы показаны ниже.','capital-note'));
    }
    container.append(legend);
  }
  function capitalSvg(tag,attrs,text) {
    const node = document.createElementNS('http://www.w3.org/2000/svg',tag);
    for (const [name,value] of Object.entries(attrs)) node.setAttribute(name,value);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function capitalPlot(container,history,min,max,format) {
    const left = 78;
    const step = 88;
    const width = Math.max(340,left+history.length*step+12);
    const right = width-12;
    const svg = capitalSvg('svg',{width,height:220,role:'group','aria-label':container.parentElement.querySelector('h3').textContent});
    function capitalY(value) { return 15+(max-value)/(max-min)*160; }
    function capitalX(index) { return left+(index+.5)*(right-left)/history.length; }
    for (let i=0;i<=4;i++) {
      const value = max-i*(max-min)/4;
      const y = capitalY(value);
      svg.append(capitalSvg('line',{x1:left,x2:right,y1:y,y2:y,stroke:'#dce0e7'}));
      svg.append(capitalSvg('text',{x:left-6,y:y+4,'text-anchor':'end',fill:'#535e70'},format(value)));
    }
    history.forEach(function capitalAxisLabel(item,index) {
      svg.append(capitalSvg('text',{x:capitalX(index),y:199,'text-anchor':'middle',fill:'#535e70'},capitalDay(item.date)));
    });
    const scroll = capitalNode('div',undefined,'capital-scroll');
    scroll.append(svg);
    container.append(scroll);
    return {svg,x:capitalX,y:capitalY};
  }
  function capitalTooltip(node,text) {
    node.setAttribute('tabindex','0');
    node.setAttribute('class','capital-target');
    node.setAttribute('aria-label',text);
    node.append(capitalSvg('title',{},text));
  }
  function capitalTrend(id,history,field,format,tick) {
    const container = capitalGet(id);
    const values = history.map(function capitalTrendValue(item) { return item[field]; });
    if (!values.some(Number.isFinite)) { capitalMessage(container,'Нет значений на отчётные даты выбранного периода.'); return; }
    container.replaceChildren();
    let min = 0;
    let max = 0;
    for (const value of values) {
      if (value === null) continue;
      min = Math.min(min,value);
      max = Math.max(max,value);
    }
    if (min === max) max = field === 'liquidity' || field === 'autonomy' ? 1 : 100;
    const plot = capitalPlot(container,history,min,max,tick);
    let previous = null;
    history.forEach(function capitalTrendPoint(item,index) {
      const x = plot.x(index);
      const value = values[index];
      if (value === null) {
        previous = null;
        plot.svg.append(capitalSvg('text',{x,y:189,'text-anchor':'middle',fill:'#535e70'},'—'));
        return;
      }
      const y = plot.y(value);
      if (previous) plot.svg.append(capitalSvg('line',{x1:previous.x,x2:x,y1:previous.y,y2:y,stroke:'#467986','stroke-width':2}));
      const dot = capitalSvg('circle',{cx:x,cy:y,r:4,fill:'#467986'});
      capitalTooltip(dot,capitalDay(item.date) + ': ' + format(value));
      plot.svg.append(dot);
      previous = {x,y};
    });
  }
  function capitalFunding(history) {
    const container = capitalGet('funding');
    if (!history.length) { capitalMessage(container,'В периоде нет отчётных дат.'); return; }
    container.replaceChildren();
    const legend = capitalNode('div',undefined,'capital-legend');
    legend.append(capitalLegendRow('Капитал','',capitalColors[0]),capitalLegendRow('Обязательства','',capitalColors[1]));
    container.append(legend);
    const plot = capitalPlot(container,history,0,1,function capitalPercentTick(value) { return capitalPercent.format(value); });
    let unavailable = 0;
    history.forEach(function capitalStack(item,index) {
      const x = plot.x(index);
      const total = item.equity+item.liabilities;
      if (item.equity === null || item.liabilities === null || item.equity < 0 || item.liabilities < 0 || total <= 0) {
        unavailable++;
        const marker = capitalSvg('text',{x,y:100,'text-anchor':'middle',fill:'#535e70'},'—');
        capitalTooltip(marker,capitalDay(item.date) + ': капитал ' + capitalMoney(item.equity) + ', обязательства ' + capitalMoney(item.liabilities));
        plot.svg.append(marker);
        return;
      }
      const equity = item.equity/total;
      const group = capitalSvg('g',{});
      capitalTooltip(group,capitalDay(item.date) + ' · капитал ' + capitalPercent.format(equity) +
        ' (' + capitalMoney(item.equity) + '), обязательства ' + capitalPercent.format(1-equity) + ' (' + capitalMoney(item.liabilities) + ')');
      for (const [base,top,color] of [[0,equity,capitalColors[0]],[equity,1,capitalColors[1]]]) {
        group.append(capitalSvg('rect',{x:x-15,y:plot.y(top),width:30,height:plot.y(base)-plot.y(top),fill:color}));
      }
      plot.svg.append(group);
    });
    if (unavailable) container.append(capitalNode('p','«—» означает, что одна из сумм отсутствует, отрицательна или общий итог равен нулю.','capital-note'));
  }

  capitalGet('filters').addEventListener('submit',capitalLoad);
  capitalGet('from').addEventListener('change',capitalRender);
  capitalGet('to').addEventListener('change',capitalRender);
  capitalLoad();
})();
}
