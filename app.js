const numberFormat = new Intl.NumberFormat('ko-KR');
const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
const SVG_NS = 'http://www.w3.org/2000/svg';

function formatEok(amountKrw) {
  return `${(amountKrw / 1e8).toFixed(2)}억`;
}

function formatPercent(part, total) {
  return `${((part / total) * 100).toFixed(1)}%`;
}

function connectTabs(list, onChange) {
  if (!list) return null;
  const tabs = $$('[role="tab"]', list);
  const select = (tab, focus = false) => {
    tabs.forEach((item) => {
      const selected = item === tab;
      item.setAttribute('aria-selected', String(selected));
      item.tabIndex = selected ? 0 : -1;
    });
    onChange(tab);
    if (focus) tab.focus();
  };

  list.addEventListener('click', (event) => {
    const tab = event.target.closest('[role="tab"]');
    if (tab && list.contains(tab) && !tab.disabled) select(tab);
  });

  list.addEventListener('keydown', (event) => {
    const index = tabs.indexOf(event.target);
    if (index < 0) return;
    let next;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % tabs.length;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + tabs.length) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    if (next !== undefined) {
      event.preventDefault();
      if (!tabs[next].disabled) select(tabs[next], true);
    }
  });
  return { select };
}

function describeArc(cx, cy, r, startAngle, endAngle) {
  const rad = (deg) => ((deg - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(rad(startAngle));
  const y1 = cy + r * Math.sin(rad(startAngle));
  const x2 = cx + r * Math.cos(rad(endAngle));
  const y2 = cy + r * Math.sin(rad(endAngle));
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

function renderSgaLegend(legendEl, breakdown, total) {
  if (!legendEl) return;
  legendEl.replaceChildren();
  for (const item of breakdown) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'legend-button';
    btn.dataset.sgaId = item.id;
    btn.setAttribute('aria-pressed', 'false');

    const name = document.createElement('span');
    name.className = 'legend-name';
    const swatch = document.createElement('i');
    swatch.className = 'swatch';
    swatch.style.background = item.color;
    name.append(swatch, document.createTextNode(item.label));

    const figure = document.createElement('span');
    figure.className = 'legend-figure';
    const pct = document.createElement('small');
    pct.textContent = formatPercent(item.amountKrw, total);
    figure.append(document.createTextNode(`${formatEok(item.amountKrw)} `), pct);

    btn.append(name, figure);
    legendEl.appendChild(btn);
  }
}

function initFinancialSection(data) {
  const yearMap = new Map(data.financials.years.map((y) => [String(y.year), y]));
  const summaryPanel = $('#fs-summary-panel');
  const yearTabs = $('#fs-year-tabs');

  const renderYear = (yearKey, tabId) => {
    const y = yearMap.get(yearKey);
    if (!y || !summaryPanel) return;
    if (tabId) summaryPanel.setAttribute('aria-labelledby', tabId);

    const grossMargin = ((y.grossProfit / y.revenue) * 100).toFixed(1);
    const invOrLiabLabel = y.inventory > 0 ? '기말재고' : '자본총계';
    const invOrLiabVal = y.inventory > 0 ? formatEok(y.inventory) : formatEok(y.equity);
    const sub4 = `총자산 ${formatEok(y.assets)}`;

    summaryPanel.replaceChildren();
    const cards = [
      { label: '매출액', val: formatEok(y.revenue), sub: `${numberFormat.format(y.revenue)}원` },
      { label: '매출총이익', val: formatEok(y.grossProfit), sub: `매출총이익률 ${grossMargin}%` },
      { label: '영업이익', val: formatEok(y.operatingProfit), sub: `당기순익 ${formatEok(y.netIncome)}` },
      { label: invOrLiabLabel, val: invOrLiabVal, sub: sub4 },
    ];
    for (const c of cards) {
      const box = document.createElement('div');
      box.className = 'fs-metric';
      const s = document.createElement('span');
      s.textContent = c.label;
      const st = document.createElement('strong');
      st.textContent = c.val;
      const sm = document.createElement('small');
      sm.textContent = c.sub;
      box.append(s, st, sm);
      summaryPanel.appendChild(box);
    }
  };

  connectTabs(yearTabs, (tab) => renderYear(tab.dataset.year, tab.id));

  // Hydrate legend and render interactive SVG donut for 2023 SGA breakdown
  const donutEl = $('#sga-donut');
  const svg = donutEl ? $('.donut-svg', donutEl) : null;
  const legend = $('#sga-legend');
  const centerLabel = $('#donut-center-label');
  const centerValue = $('#donut-center-value');
  const centerSub = $('#donut-center-sub');
  const noteEl = $('#sga-insight-note');
  const defaultNote = noteEl ? noteEl.innerHTML : '';

  if (legend) {
    renderSgaLegend(legend, data.financials.sga2023Breakdown, data.financials.sga2023Total);
  }

  if (svg && legend) {
    svg.replaceChildren();
    const total = data.financials.sga2023Total;
    let angle = 0;
    const paths = new Map();
    for (const item of data.financials.sga2023Breakdown) {
      const sweep = (item.amountKrw / total) * 360;
      const gap = Math.min(1.5, sweep * 0.15);
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', describeArc(110, 110, 82, angle + gap, angle + sweep - gap));
      path.setAttribute('stroke', item.color);
      path.setAttribute('stroke-width', '26');
      path.setAttribute('stroke-linecap', 'butt');
      path.setAttribute('fill', 'none');
      path.setAttribute('class', 'donut-arc');
      path.dataset.sgaId = item.id;
      svg.appendChild(path);
      paths.set(item.id, path);
      angle += sweep;
    }

    let selectedId = null;
    const setSelection = (id) => {
      selectedId = selectedId === id ? null : id;
      $$('.legend-button', legend).forEach((btn) => {
        btn.setAttribute('aria-pressed', String(btn.dataset.sgaId === selectedId));
      });
      paths.forEach((p, key) => {
        p.classList.toggle('is-dim', Boolean(selectedId && key !== selectedId));
      });

      if (!selectedId) {
        centerLabel.textContent = '2023 판관비 합계';
        centerValue.textContent = formatEok(total);
        centerSub.textContent = `${numberFormat.format(total)}원`;
        if (noteEl) noteEl.innerHTML = defaultNote;
      } else {
        const found = data.financials.sga2023Breakdown.find((x) => x.id === selectedId);
        if (found) {
          centerLabel.textContent = found.label;
          centerValue.textContent = formatPercent(found.amountKrw, total);
          centerSub.textContent = `${numberFormat.format(found.amountKrw)}원`;
          if (noteEl) noteEl.textContent = `${found.label}: ${found.lever}`;
        }
      }
    };

    legend.addEventListener('click', (e) => {
      const btn = e.target.closest('.legend-button');
      if (btn) setSelection(btn.dataset.sgaId);
    });
    svg.addEventListener('click', (e) => {
      const arc = e.target.closest('.donut-arc');
      if (arc) setSelection(arc.dataset.sgaId);
    });
  }
}

const PARTNER_COLORS = {
  partner_h: '#173f34',
  partner_k: '#2b6351',
  partner_c: '#e89862',
  partner_e: '#547f70',
  partner_j: '#1d3967',
  partner_d: '#84a98c',
  partner_s: '#b87d4b',
};

function initJunePartnerAudit(data) {
  const bar = $('#june-partner-bar');
  const list = $('#june-partner-list');
  const auditNote = $('#audit-note');
  if (!bar || !list || !auditNote) return;

  const rec = data.scrapOperations.juneReconciliation;
  const sales = data.scrapOperations.salesShipment;
  const totalSupply = rec.totalSupplyKrw;
  const partnerMap = new Map(rec.partners.map((p) => [p.id, p]));

  // Hydrate bar and partner list from JSON (single source of truth)
  bar.replaceChildren();
  list.replaceChildren();
  for (const p of rec.partners) {
    const shortName = p.code.split(' (')[0];
    const seg = document.createElement('span');
    seg.dataset.partner = p.id;
    seg.style.width = `${((p.supplyKrw / totalSupply) * 100).toFixed(2)}%`;
    seg.style.background = PARTNER_COLORS[p.id] || '#173f34';
    seg.title = `${shortName} ${numberFormat.format(p.supplyKrw)}원`;
    bar.appendChild(seg);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'partner-chip';
    btn.dataset.partner = p.id;
    btn.setAttribute('aria-pressed', 'false');
    const nameEl = document.createElement('span');
    nameEl.textContent = `${shortName} (${p.invoices}건)`;
    const amtEl = document.createElement('strong');
    amtEl.textContent = `${numberFormat.format(p.supplyKrw)}원`;
    btn.append(nameEl, amtEl);
    list.appendChild(btn);
  }

  const salesChip = document.createElement('div');
  salesChip.className = 'partner-chip is-sales';
  const sLabel = document.createElement('span');
  sLabel.textContent = `제강 출하 (${sales.trades}건·${(sales.weightKg / 1000).toFixed(1)}t)`;
  const sAmt = document.createElement('strong');
  sAmt.textContent = `${numberFormat.format(sales.supplyKrw)}원`;
  salesChip.append(sLabel, sAmt);
  list.appendChild(salesChip);

  const defaultAuditHtml = auditNote.innerHTML;
  let activePartner = null;

  const togglePartner = (partnerId) => {
    if (!partnerMap.has(partnerId)) return;
    activePartner = activePartner === partnerId ? null : partnerId;

    $$('span[data-partner]', bar).forEach((seg) => {
      seg.classList.toggle('is-dim', Boolean(activePartner && seg.dataset.partner !== activePartner));
    });
    $$('button.partner-chip[data-partner]', list).forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.partner === activePartner));
    });

    if (!activePartner) {
      auditNote.innerHTML = defaultAuditHtml;
    } else {
      const p = partnerMap.get(activePartner);
      auditNote.textContent = `${p.code} · 세금계산서 ${p.invoices}건 · 공급가액 ${numberFormat.format(p.supplyKrw)}원 (비중 ${formatPercent(p.supplyKrw, totalSupply)} / VAT포함 ${numberFormat.format(p.grossKrw)}원) · ${p.type}`;
    }
  };

  bar.addEventListener('click', (e) => {
    const seg = e.target.closest('span[data-partner]');
    if (seg) togglePartner(seg.dataset.partner);
  });
  list.addEventListener('click', (e) => {
    const btn = e.target.closest('button.partner-chip[data-partner]');
    if (btn) togglePartner(btn.dataset.partner);
  });
}

function initStrategySection(data, explorerControls) {
  const tabs = $('#strategy-tabs');
  const trackMap = new Map(data.tracks.map((t) => [t.id, t]));
  const kickerEl = $('#track-kicker');
  const titleEl = $('#track-title');
  const ownerEl = $('#track-owner');
  const summaryEl = $('#track-summary');
  const kpisEl = $('#track-kpis');
  const delivEl = $('#track-deliverables');
  const timelineEl = $('#track-timeline');
  const linkEl = $('#track-related-link');

  const renderTrack = (trackId, tabId) => {
    const t = trackMap.get(trackId);
    if (!t) return;
    const panel = $('#strategy-panel');
    if (panel && tabId) panel.setAttribute('aria-labelledby', tabId);

    kickerEl.textContent = t.kicker;
    titleEl.textContent = t.title;
    ownerEl.textContent = t.owner;
    summaryEl.textContent = t.summary;
    timelineEl.textContent = t.timeline;

    kpisEl.replaceChildren(...t.kpis.map((text) => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    }));
    delivEl.replaceChildren(...t.deliverables.map((text) => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    }));

    linkEl.textContent = `${t.relatedLabel} →`;
    linkEl.dataset.targetGroup = t.relatedTab;
  };

  connectTabs(tabs, (tab) => renderTrack(tab.dataset.track, tab.id));

  // Ensure initial active tab syncs #track-related-link dataset right on load
  if (tabs) {
    const initialTab = $('[role="tab"][aria-selected="true"]', tabs) || $('[role="tab"]', tabs);
    if (initialTab) renderTrack(initialTab.dataset.track, initialTab.id);
  }

  if (linkEl) {
    linkEl.addEventListener('click', () => {
      const targetGroup = linkEl.dataset.targetGroup;
      if (targetGroup && explorerControls) {
        const expTab = $(`#explorer-tabs [data-group="${targetGroup}"]`);
        if (expTab) explorerControls.select(expTab);
      }
    });
  }
}

function hydrateStrategyBands(data) {
  // 1. Youth Timeline
  const timelineGrid = $('#youth-timeline-grid');
  if (timelineGrid && Array.isArray(data.youthTimeline)) {
    timelineGrid.replaceChildren();
    for (const step of data.youthTimeline) {
      const card = document.createElement('div');
      card.className = 'timeline-step';
      const phase = document.createElement('span');
      phase.className = 'step-phase';
      phase.textContent = step.phase;
      const title = document.createElement('strong');
      title.textContent = step.title;
      const desc = document.createElement('p');
      desc.textContent = step.detail;
      card.append(phase, title, desc);
      timelineGrid.appendChild(card);
    }
  }

  // 2. 3-Axis Portfolio
  const portfolioGrid = $('#portfolio-grid');
  if (portfolioGrid && Array.isArray(data.portfolio3Axis)) {
    portfolioGrid.replaceChildren();
    for (const axis of data.portfolio3Axis) {
      const card = document.createElement('article');
      card.className = `portfolio-card is-${axis.accent}`;
      const top = document.createElement('div');
      top.className = 'portfolio-top';
      const entity = document.createElement('strong');
      entity.textContent = axis.entity;
      const win = document.createElement('span');
      win.className = 'portfolio-window';
      win.textContent = axis.window;
      top.append(entity, win);

      const headline = document.createElement('h4');
      headline.textContent = axis.headline;
      const desc = document.createElement('p');
      desc.textContent = axis.description;

      const ul = document.createElement('ul');
      ul.className = 'portfolio-metrics';
      for (const m of axis.metrics) {
        const li = document.createElement('li');
        li.textContent = m;
        ul.appendChild(li);
      }
      card.append(top, headline, desc, ul);
      portfolioGrid.appendChild(card);
    }
  }

  // 3. 90-Day Validation
  const validationGrid = $('#validation-grid');
  if (validationGrid && Array.isArray(data.validation90d)) {
    validationGrid.replaceChildren();
    for (const phase of data.validation90d) {
      const card = document.createElement('div');
      card.className = 'validation-card';
      const head = document.createElement('div');
      head.className = 'validation-head';
      const label = document.createElement('span');
      label.className = 'validation-phase';
      label.textContent = phase.phase;
      const budget = document.createElement('span');
      budget.className = 'validation-budget';
      budget.textContent = phase.budget;
      head.append(label, budget);

      const title = document.createElement('strong');
      title.textContent = phase.title;
      const goal = document.createElement('p');
      goal.textContent = phase.goal;
      const owners = document.createElement('small');
      owners.textContent = phase.owners;
      card.append(head, title, goal, owners);
      validationGrid.appendChild(card);
    }
  }

  // 4. Cross-check Cautions
  const checkList = $('#crosscheck-list');
  if (checkList && Array.isArray(data.crossCheckNotes)) {
    const sourceMap = new Map(data.sources.map((s) => [s.id, s]));
    checkList.replaceChildren();
    for (const note of data.crossCheckNotes) {
      const item = document.createElement('div');
      item.className = 'crosscheck-item';
      const tag = document.createElement('span');
      tag.className = 'crosscheck-tag';
      tag.textContent = note.tag;
      const body = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = note.title;
      const p = document.createElement('p');
      p.textContent = note.detail;
      body.append(strong, p);
      const src = sourceMap.get(note.sourceId);
      if (src) {
        const a = document.createElement('a');
        a.href = src.url;
        if (src.url.startsWith('http')) {
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
        }
        a.textContent = `${src.number} 근거 ↗`;
        body.appendChild(a);
      }
      item.append(tag, body);
      checkList.appendChild(item);
    }
  }

  // 5. Round 1 Idea Meeting Summary
  const m = data.meeting1Round;
  if (!m) return;

  const stressBody = $('#meeting-stress-body');
  if (stressBody && Array.isArray(m.stressTests)) {
    stressBody.replaceChildren();
    for (const row of m.stressTests) {
      const tr = document.createElement('tr');
      const tdItem = document.createElement('td');
      tdItem.textContent = row.item;
      const tdRisk = document.createElement('td');
      tdRisk.textContent = row.hiddenRisk;
      const tdDown = document.createElement('td');
      tdDown.className = 'is-downside';
      tdDown.textContent = row.downside;
      const tdGate = document.createElement('td');
      tdGate.textContent = row.gate;
      tr.append(tdItem, tdRisk, tdDown, tdGate);
      stressBody.appendChild(tr);
    }
  }

  const doList = $('#meeting-do-list');
  if (doList && Array.isArray(m.doTop3)) {
    doList.replaceChildren(...m.doTop3.map((txt) => {
      const li = document.createElement('li');
      li.textContent = txt;
      return li;
    }));
  }

  const dontList = $('#meeting-dont-list');
  if (dontList && Array.isArray(m.dontTop3)) {
    dontList.replaceChildren(...m.dontTop3.map((txt) => {
      const li = document.createElement('li');
      li.textContent = txt;
      return li;
    }));
  }

  const bannedList = $('#meeting-banned-list');
  if (bannedList && Array.isArray(m.bannedClaims)) {
    bannedList.replaceChildren();
    for (const b of m.bannedClaims) {
      const row = document.createElement('div');
      row.className = 'banned-row';
      const bad = document.createElement('span');
      bad.className = 'banned-bad';
      bad.textContent = b.bad;
      const arrow = document.createElement('span');
      arrow.className = 'banned-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '→';
      const safe = document.createElement('span');
      safe.className = 'banned-safe';
      safe.textContent = b.safe;
      row.append(bad, arrow, safe);
      bannedList.appendChild(row);
    }
  }

  const tmplList = $('#meeting-templates');
  if (tmplList && Array.isArray(m.safeTemplates)) {
    tmplList.replaceChildren();
    m.safeTemplates.forEach((tpl, idx) => {
      const details = document.createElement('details');
      details.className = 'template-card';
      if (idx === 0) details.open = true;

      const summary = document.createElement('summary');
      const titleSpan = document.createElement('span');
      titleSpan.textContent = tpl.title;
      const tag = document.createElement('span');
      tag.className = 'template-tag';
      tag.textContent = tpl.tag;
      summary.append(titleSpan, tag);

      const wrap = document.createElement('div');
      wrap.className = 'template-body-wrap';
      const pre = document.createElement('pre');
      pre.className = 'template-pre';
      pre.textContent = tpl.body;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'copy-btn';
      btn.textContent = '문구 복사';
      btn.addEventListener('click', async () => {
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(tpl.body);
          } else {
            const ta = document.createElement('textarea');
            ta.value = tpl.body;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
          }
          btn.textContent = '복사 완료';
          btn.classList.add('is-copied');
          setTimeout(() => {
            btn.textContent = '문구 복사';
            btn.classList.remove('is-copied');
          }, 1800);
        } catch {
          btn.textContent = '직접 선택해 복사';
        }
      });

      wrap.append(pre, btn);
      details.append(summary, wrap);
      tmplList.appendChild(details);
    });
  }
}

function hydrateSourcesList(data) {
  const list = $('#sources-list');
  if (!list || !Array.isArray(data.sources)) return;
  list.replaceChildren();
  for (const s of data.sources) {
    const a = document.createElement('a');
    a.id = `source-${s.id}`;
    a.href = s.url;
    if (s.url.startsWith('http')) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    const num = document.createElement('span');
    num.className = 'source-number';
    num.textContent = s.number;

    const info = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = s.title;
    const meta = document.createElement('span');
    meta.textContent = s.meta;
    info.append(title, meta);

    const kind = document.createElement('span');
    kind.className = 'source-kind';
    kind.textContent = s.kind;

    const arrow = document.createElement('span');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '↗';

    a.append(num, info, kind, arrow);
    list.appendChild(a);
  }
}

function initExplorerSection(data) {
  const tabs = $('#explorer-tabs');
  const groupMap = new Map(data.explorerGroups.map((g) => [g.id, g]));
  const sourceMap = new Map(data.sources.map((s) => [s.id, s]));

  const titleEl = $('#explorer-title');
  const subEl = $('#explorer-subtitle');
  const countEl = $('#explorer-count');
  const scaleLegendEl = $('#explorer-scale-legend');
  const listEl = $('#explorer-list');
  const noteEl = $('#explorer-note');
  const panelEl = $('#explorer-panel');

  const renderGroup = (groupId, tabId) => {
    const group = groupMap.get(groupId);
    if (!group || !listEl) return;
    if (panelEl && tabId) panelEl.setAttribute('aria-labelledby', tabId);

    titleEl.textContent = group.label;
    subEl.textContent = group.subtitle;
    countEl.textContent = `${group.sampleCount}개 검증 항목`;
    noteEl.textContent = group.note;

    if (scaleLegendEl) {
      const legendLabels = {
        unit_price: 'kg당 단가',
        per_trip: '건당 정산 운임',
        monthly_total: '월 합계 금액',
        rnd_budget: 'R&D 예산(5,200만)',
        op_cost: 'DX 실비 · SaaS',
        grant_est: '출연 · 인증 · 협력 R&D',
        public_pool: '전체 공고 예산',
        loan_cap: '기업·건당 보증/융자 한도',
        free_channel: '저가 · 자체 운영',
        pilot_budget: '소액 · 현장 파일럿',
      };
      const seen = new Set();
      scaleLegendEl.replaceChildren();
      for (const item of group.items) {
        if (seen.has(item.scaleType)) continue;
        seen.add(item.scaleType);
        const chip = document.createElement('span');
        chip.className = 'scale-chip';
        chip.dataset.scale = item.scaleType;
        const dot = document.createElement('i');
        chip.append(dot, document.createTextNode(legendLabels[item.scaleType] || item.scaleLabel));
        scaleLegendEl.appendChild(chip);
      }
    }

    listEl.replaceChildren();
    group.items.forEach((item, idx) => {
      const row = document.createElement('div');
      row.className = 'price-row';

      const detailId = `exp-detail-${group.id}-${idx}`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'price-row-toggle';
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-controls', detailId);

      const nameWrap = document.createElement('span');
      nameWrap.className = 'price-name-wrap';
      const nameSpan = document.createElement('span');
      nameSpan.className = 'price-name';
      nameSpan.textContent = item.name;
      const scaleBadge = document.createElement('span');
      scaleBadge.className = 'price-scale';
      scaleBadge.dataset.scale = item.scaleType;
      scaleBadge.textContent = item.scaleLabel;
      nameWrap.append(nameSpan, scaleBadge);

      const barWrap = document.createElement('span');
      barWrap.className = 'price-bar-wrap';
      const track = document.createElement('span');
      track.className = 'price-track';
      const fill = document.createElement('span');
      fill.className = 'price-fill';
      fill.dataset.scale = item.scaleType;
      fill.style.width = `${item.barPercent}%`;
      track.appendChild(fill);
      const val = document.createElement('span');
      val.className = 'price-val';
      val.textContent = item.displayValue;
      barWrap.append(track, val);

      const tag = document.createElement('span');
      tag.className = 'price-tag';
      tag.textContent = item.tag;

      btn.append(nameWrap, barWrap, tag);

      const detail = document.createElement('div');
      detail.id = detailId;
      detail.className = 'price-detail';
      detail.hidden = true;

      const p = document.createElement('p');
      p.textContent = item.detail;
      detail.appendChild(p);

      const src = sourceMap.get(item.sourceId);
      if (src) {
        const link = document.createElement('a');
        link.href = src.url;
        if (src.url.startsWith('http')) {
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
        }
        link.textContent = `근거: ${src.title} ↗`;
        detail.appendChild(link);
      }

      btn.addEventListener('click', () => {
        const expanded = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', String(!expanded));
        detail.hidden = expanded;
      });

      row.append(btn, detail);
      listEl.appendChild(row);
    });
  };

  renderGroup('scrap_unit', 'exp-tab-scrap');
  return connectTabs(tabs, (tab) => renderGroup(tab.dataset.group, tab.id));
}

function initMarginSimulator() {
  const grossEl = $('#sim-gross-kg');
  const tareEl = $('#sim-tare-kg');
  const buyEl = $('#sim-buy-price');
  const sellEl = $('#sim-sell-price');
  const freightEl = $('#sim-freight');
  const feeSaveEl = $('#sim-fee-save');

  if (!grossEl || !tareEl || !buyEl || !sellEl || !freightEl || !feeSaveEl) return;

  const netMarginEl = $('#sim-net-margin');
  const spreadTextEl = $('#sim-spread-text');
  const netKgEl = $('#sim-net-kg');
  const buySupplyEl = $('#sim-buy-supply');
  const buyVatEl = $('#sim-buy-vat');
  const sellSupplyEl = $('#sim-sell-supply');
  const improvedEl = $('#sim-improved-margin');
  const hintEl = $('#sim-hint');
  const warningEl = $('#sim-warning');
  const defaultHint = hintEl ? hintEl.textContent : '';

  const presets = {
    jun_lot: {
      gross: 32000, tare: 16670, buy: 194, sell: 225, freight: 320000, feeSave: 0,
      hint: defaultHint,
    },
    jun_month: {
      gross: 375000, tare: 191030, buy: 194, sell: 225, freight: 2550000, feeSave: 0,
      hint: '참고: 6월 실측 가중평균은 193.74원/kg(35,642,900원)이며 정수 입력(194원)과 47,280원 단수 차이가 있습니다. 출하(185,480kg)는 매입 대비 +1,510kg 많아 별도 확인이 필요합니다.',
    },
    direct_mkt: {
      gross: 375000, tare: 191030, buy: 194, sell: 225, freight: 2550000, feeSave: 12,
      hint: '시뮬레이션: 직유입 마케팅으로 kg당 중개수수료 12원 절감 가정(외부 브로커 비용 구조 검증용 예시).',
    },
  };

  const presetBtns = $$('.preset-btn');
  const clearActivePreset = () => {
    presetBtns.forEach((b) => {
      b.classList.remove('is-active');
      b.setAttribute('aria-pressed', 'false');
    });
    if (hintEl) hintEl.textContent = defaultHint;
  };

  const calculate = () => {
    const gross = Math.max(0, Number(grossEl.value) || 0);
    const tare = Math.max(0, Number(tareEl.value) || 0);
    const netKg = Math.max(0, gross - tare);
    const buyPrice = Math.max(0, Number(buyEl.value) || 0);
    const sellPrice = Math.max(0, Number(sellEl.value) || 0);
    const freight = Math.max(0, Number(freightEl.value) || 0);
    const feeSave = Math.max(0, Number(feeSaveEl.value) || 0);

    const buySupply = Math.round(netKg * buyPrice);
    const buyVat = Math.round(buySupply * 1.1);
    const sellSupply = Math.round(netKg * sellPrice);
    const netMargin = sellSupply - buySupply - freight;
    const feeBonus = Math.round(netKg * feeSave);
    const improvedMargin = netMargin + feeBonus;
    const perKg = netKg > 0 ? (netMargin / netKg).toFixed(1) : '0.0';

    netMarginEl.textContent = `${numberFormat.format(netMargin)}원`;
    spreadTextEl.textContent = `실수량 ${numberFormat.format(netKg)} kg · 순스프레드 ${Number(perKg) >= 0 ? '+' : ''}${perKg}원/kg`;
    netKgEl.textContent = `${numberFormat.format(netKg)} kg`;
    buySupplyEl.textContent = `${numberFormat.format(buySupply)}원`;
    buyVatEl.textContent = `${numberFormat.format(buyVat)}원`;
    sellSupplyEl.textContent = `${numberFormat.format(sellSupply)}원`;
    improvedEl.textContent = `${numberFormat.format(improvedMargin)}원 (+${numberFormat.format(feeBonus)}원)`;

    if (warningEl) {
      if (gross > 0 && tare >= gross) {
        warningEl.textContent = '주의: 공차 + 감량이 총중량 이상이어서 실수량이 0 kg으로 계산되었습니다.';
        warningEl.hidden = false;
      } else {
        warningEl.textContent = '';
        warningEl.hidden = true;
      }
    }
  };

  [grossEl, tareEl, buyEl, sellEl, freightEl, feeSaveEl].forEach((input) => {
    input.addEventListener('input', () => {
      clearActivePreset();
      calculate();
    });
  });

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = presets[btn.dataset.preset];
      if (!p) return;
      presetBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      grossEl.value = p.gross;
      tareEl.value = p.tare;
      buyEl.value = p.buy;
      sellEl.value = p.sell;
      freightEl.value = p.freight;
      feeSaveEl.value = p.feeSave;
      if (hintEl) hintEl.textContent = p.hint;
      calculate();
    });
  });

  calculate();
}

function initNavigation() {
  const toggle = $('.menu-toggle');
  const mobileMenu = $('#mobile-menu');
  if (toggle && mobileMenu) {
    const closeMenu = (restoreFocus = false) => {
      const wasOpen = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', 'false');
      mobileMenu.hidden = true;
      if (wasOpen && restoreFocus) toggle.focus();
    };
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!open));
      mobileMenu.hidden = open;
    });
    $$('a', mobileMenu).forEach((a) => a.addEventListener('click', () => closeMenu(false)));
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        closeMenu(true);
      }
    });
    if (window.matchMedia) {
      const mq = window.matchMedia('(min-width: 901px)');
      const onChange = (e) => { if (e.matches) closeMenu(false); };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
    }
  }

  const navLinks = $$('.desktop-nav a');
  const sections = navLinks.map((a) => $(a.getAttribute('href'))).filter(Boolean);
  if ('IntersectionObserver' in window && sections.length) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            navLinks.forEach((a) => {
              const match = a.getAttribute('href') === `#${entry.target.id}`;
              if (match) a.setAttribute('aria-current', 'location');
              else a.removeAttribute('aria-current');
            });
          }
        });
      },
      { rootMargin: '-35% 0px -55% 0px' }
    );
    sections.forEach((sec) => observer.observe(sec));
  }
}

function showLoadError() {
  const listEl = $('#explorer-list');
  if (!listEl) return;
  const box = document.createElement('div');
  box.className = 'load-error-box';
  box.setAttribute('role', 'alert');
  const title = document.createElement('strong');
  title.textContent = '동적 데이터(content/research-data.json)를 불러오지 못했습니다.';
  const body = document.createElement('p');
  body.textContent = 'file:// 직접 열람 시 브라우저 보안 정책으로 JSON 로드가 차단됩니다. 정적 HTTP 서버(예: python3 -m http.server 8080 --directory dist)로 접속해 주세요.';
  box.append(title, body);
  listEl.replaceChildren(box);
}

async function boot() {
  initNavigation();
  initMarginSimulator();

  try {
    const res = await fetch('content/research-data.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    initFinancialSection(data);
    initJunePartnerAudit(data);
    hydrateStrategyBands(data);
    hydrateSourcesList(data);
    const explorerControls = initExplorerSection(data);
    initStrategySection(data, explorerControls);
  } catch (err) {
    console.error('Failed to load research-data.json:', err);
    showLoadError();
  }
}

document.addEventListener('DOMContentLoaded', boot);
