(function () {
  'use strict';

  const APP_VERSION = 'v1.2.2';
  const STORAGE_KEY = 'suishouji_expenses_v1';
  const SETTINGS_KEY = 'suishouji_settings_v1';
  const INIT_KEY = 'suishouji_initialized_v1';
  const TOKEN_KEY = 'suishouji_cloud_token_v1';

  const THEMES = [
    {
      id: 'blue',
      name: '蔚蓝',
      accent: '#2563EB',
      dark: '#1D4ED8',
      soft: 'rgba(37, 99, 235, 0.11)',
      grad: 'linear-gradient(135deg, #2563EB 0%, #4F46E5 100%)',
      shadow: 'rgba(37, 99, 235, 0.28)',
      ring: 'rgba(37, 99, 235, 0.35)',
      border: 'rgba(37, 99, 235, 0.24)',
      toast: '#60A5FA'
    },
    {
      id: 'obsidian',
      name: '曜石黑',
      accent: '#1F2937',
      dark: '#111827',
      soft: 'rgba(31, 41, 55, 0.09)',
      grad: 'linear-gradient(135deg, #27272A 0%, #111827 100%)',
      shadow: 'rgba(17, 24, 39, 0.26)',
      ring: 'rgba(31, 41, 55, 0.3)',
      border: 'rgba(31, 41, 55, 0.2)',
      toast: '#D1D5DB'
    },
    {
      id: 'coral',
      name: '暖橘',
      accent: '#F97316',
      dark: '#EA580C',
      soft: 'rgba(249, 115, 22, 0.12)',
      grad: 'linear-gradient(135deg, #FB923C 0%, #EA580C 100%)',
      shadow: 'rgba(249, 115, 22, 0.28)',
      ring: 'rgba(249, 115, 22, 0.35)',
      border: 'rgba(249, 115, 22, 0.24)',
      toast: '#FDBA74'
    },
    {
      id: 'violet',
      name: '暮紫',
      accent: '#7C3AED',
      dark: '#6D28D9',
      soft: 'rgba(124, 58, 237, 0.11)',
      grad: 'linear-gradient(135deg, #8B5CF6 0%, #6366F1 100%)',
      shadow: 'rgba(124, 58, 237, 0.28)',
      ring: 'rgba(124, 58, 237, 0.35)',
      border: 'rgba(124, 58, 237, 0.24)',
      toast: '#C4B5FD'
    },
    {
      id: 'rose',
      name: '樱粉',
      accent: '#EC4899',
      dark: '#DB2777',
      soft: 'rgba(236, 72, 153, 0.11)',
      grad: 'linear-gradient(135deg, #F472B6 0%, #E11D48 100%)',
      shadow: 'rgba(236, 72, 153, 0.26)',
      ring: 'rgba(236, 72, 153, 0.35)',
      border: 'rgba(236, 72, 153, 0.24)',
      toast: '#F9A8D4'
    },
    {
      id: 'emerald',
      name: '翡翠',
      accent: '#10B981',
      dark: '#059669',
      soft: 'rgba(16, 185, 129, 0.12)',
      grad: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
      shadow: 'rgba(16, 185, 129, 0.26)',
      ring: 'rgba(16, 185, 129, 0.35)',
      border: 'rgba(16, 185, 129, 0.24)',
      toast: '#34D399'
    }
  ];

  function applyTheme(themeId) {
    const theme = THEMES.find((t) => t.id === themeId) || THEMES[0];
    const root = document.documentElement.style;
    root.setProperty('--accent', theme.accent);
    root.setProperty('--accent-dark', theme.dark);
    root.setProperty('--accent-soft', theme.soft);
    root.setProperty('--accent-grad', theme.grad);
    root.setProperty('--accent-shadow', theme.shadow);
    root.setProperty('--accent-ring', theme.ring);
    root.setProperty('--accent-border', theme.border);
    root.setProperty('--accent-toast', theme.toast);
    return theme.id;
  }

  // ---------- Helpers ----------
  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function toDateStr(d) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function getTodayStr() {
    return toDateStr(new Date());
  }

  function getOffsetDateStr(offsetDays) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return toDateStr(d);
  }

  function formatMoney(n) {
    const val = Number(n) || 0;
    return val.toLocaleString('zh-CN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function formatMoneyShort(n) {
    const val = Number(n) || 0;
    return Number.isInteger(val) ? String(val) : val.toFixed(2).replace(/0$/, '');
  }

  function formatDateHeading(dateStr) {
    const today = getTodayStr();
    const yesterday = getOffsetDateStr(-1);
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    if (dateStr === today) return `今天 · ${m}月${d}日`;
    if (dateStr === yesterday) return `昨天 · ${m}月${d}日`;
    const yearPrefix = y !== new Date().getFullYear() ? `${y}年` : '';
    return `${yearPrefix}${m}月${d}日 ${weekdays[dt.getDay()]}`;
  }

  async function safeReadJson(res) {
    const text = await res.text();
    try {
      return text ? JSON.parse(text) : {};
    } catch (_) {
      return { error: `服务器返回异常 (${res.status})` };
    }
  }

  function generateId() {
    return `exp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ---------- Storage ----------
  function loadExpenses() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (_) {
      // ignore
    }
    if (!localStorage.getItem(INIT_KEY)) {
      const seed = [
        { id: generateId(), name: '午饭 · 牛肉面', price: 28, category: 'food', date: getTodayStr(), note: '', createdAt: Date.now() - 3600_000 },
        { id: generateId(), name: '瑞幸咖啡', price: 19.9, category: 'drink', date: getTodayStr(), note: '', createdAt: Date.now() - 7200_000 },
        { id: generateId(), name: '打车', price: 34.5, category: 'transport', date: getOffsetDateStr(-1), note: '', createdAt: Date.now() - 86400_000 },
        { id: generateId(), name: '超市买水果', price: 52, category: 'groceries', date: getOffsetDateStr(-1), note: '', createdAt: Date.now() - 90000_000 }
      ];
      localStorage.setItem(INIT_KEY, '1');
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    return [];
  }

  function saveExpenses() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.expenses));
    scheduleCloudSync();
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) return { budget: 0, theme: 'blue', ...JSON.parse(raw) };
    } catch (_) {
      // ignore
    }
    return { budget: 0, theme: 'blue' };
  }

  function saveSettings() {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
    scheduleCloudSync();
  }

  // ---------- State ----------
  const now = new Date();
  const state = {
    expenses: loadExpenses(),
    settings: loadSettings(),
    view: 'list', // 'list' | 'stats'
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    pickerYear: now.getFullYear(),
    search: '',
    categoryFilter: 'all',
    selectedQuickCategory: null,
    editingCategory: 'food',
    voiceParsed: null,
    lastAddedId: null,
    openSwipeEl: null,
    undoItem: null,
    toastTimer: null,
    cloud: {
      available: false,
      authRequired: false,
      authenticated: false,
      user: null,
      ocrConfigured: false,
      asrConfigured: false,
      model: '',
      asrModel: '',
      token: localStorage.getItem(TOKEN_KEY) || '',
      syncing: false,
      lastSyncAt: 0,
      syncTimer: null
    },
    ocrItems: []
  };

  // ---------- DOM Refs ----------
  const $ = (id) => document.getElementById(id);
  const dom = {
    currentMonthLabel: $('currentMonthLabel'),
    monthPickerBtn: $('monthPickerBtn'),
    tabList: $('tabList'),
    tabStats: $('tabStats'),
    profileBtn: $('profileBtn'),
    headerAvatar: $('headerAvatar'),
    headerUserName: $('headerUserName'),
    openProfileFromSettingsBtn: $('openProfileFromSettingsBtn'),
    settingsBtn: $('settingsBtn'),
    viewList: $('viewList'),
    viewStats: $('viewStats'),
    monthTotal: $('monthTotal'),
    todayTotal: $('todayTotal'),
    monthCount: $('monthCount'),
    budgetBarWrap: $('budgetBarWrap'),
    budgetText: $('budgetText'),
    budgetPercent: $('budgetPercent'),
    budgetFill: $('budgetFill'),
    searchInput: $('searchInput'),
    clearSearchBtn: $('clearSearchBtn'),
    categoryFilterChips: $('categoryFilterChips'),
    expenseList: $('expenseList'),
    emptyState: $('emptyState'),
    statsMonthTotal: $('statsMonthTotal'),
    statsDailyAvg: $('statsDailyAvg'),
    donutChart: $('donutChart'),
    categoryBreakdown: $('categoryBreakdown'),
    dailyBarChart: $('dailyBarChart'),
    statsPeakDay: $('statsPeakDay'),
    topExpenses: $('topExpenses'),
    quickChips: $('quickChips'),
    quickForm: $('quickForm'),
    quickName: $('quickName'),
    quickPrice: $('quickPrice'),
    parsePreview: $('parsePreview'),
    parsePreviewText: $('parsePreviewText'),
    voiceTriggerBtn: $('voiceTriggerBtn'),
    ocrTriggerBtn: $('ocrTriggerBtn'),
    ocrFileInput: $('ocrFileInput'),
    ocrSheet: $('ocrSheet'),
    ocrStatusText: $('ocrStatusText'),
    ocrChooseBtn: $('ocrChooseBtn'),
    ocrDemoBtn: $('ocrDemoBtn'),
    ocrResultWrap: $('ocrResultWrap'),
    ocrCheckAll: $('ocrCheckAll'),
    ocrSelectedCount: $('ocrSelectedCount'),
    ocrSelectedSum: $('ocrSelectedSum'),
    ocrItemsList: $('ocrItemsList'),
    ocrConfirmBtn: $('ocrConfirmBtn'),
    cloudStatusDesc: $('cloudStatusDesc'),
    versionBadge: $('versionBadge'),
    syncDot: $('syncDot'),
    versionText: $('versionText'),
    pullCloudBtn: $('pullCloudBtn'),
    pushCloudBtn: $('pushCloudBtn'),
    logoutCloudBtn: $('logoutCloudBtn'),
    lockSheet: $('lockSheet'),
    lockForm: $('lockForm'),
    lockUsername: $('lockUsername'),
    lockPasswordInput: $('lockPasswordInput'),
    lockError: $('lockError'),
    toast: $('toast'),
    toastText: $('toastText'),
    toastAction: $('toastAction'),
    sheetBackdrop: $('sheetBackdrop'),
    voiceSheet: $('voiceSheet'),
    voiceRecordBtn: $('voiceRecordBtn'),
    voiceWave: $('voiceWave'),
    voiceStatusText: $('voiceStatusText'),
    voiceTranscript: $('voiceTranscript'),
    voiceParsedCard: $('voiceParsedCard'),
    parsedCatIcon: $('parsedCatIcon'),
    parsedName: $('parsedName'),
    parsedCatName: $('parsedCatName'),
    parsedPrice: $('parsedPrice'),
    voiceEditBtn: $('voiceEditBtn'),
    voiceConfirmBtn: $('voiceConfirmBtn'),
    editSheet: $('editSheet'),
    editSheetTitle: $('editSheetTitle'),
    editForm: $('editForm'),
    editId: $('editId'),
    editPrice: $('editPrice'),
    editName: $('editName'),
    editCategoryGrid: $('editCategoryGrid'),
    editDate: $('editDate'),
    editNote: $('editNote'),
    deleteItemBtn: $('deleteItemBtn'),
    monthSheet: $('monthSheet'),
    prevYearBtn: $('prevYearBtn'),
    nextYearBtn: $('nextYearBtn'),
    pickerYearLabel: $('pickerYearLabel'),
    monthGrid: $('monthGrid'),
    settingsSheet: $('settingsSheet'),
    budgetInput: $('budgetInput'),
    themeSwatchGrid: $('themeSwatchGrid'),
    exportCsvBtn: $('exportCsvBtn'),
    exportJsonBtn: $('exportJsonBtn'),
    importJsonInput: $('importJsonInput'),
    clearAllBtn: $('clearAllBtn')
  };

  // ---------- Toast ----------
  function showToast(text, actionLabel, onAction) {
    clearTimeout(state.toastTimer);
    dom.toastText.textContent = text;
    if (actionLabel && onAction) {
      dom.toastAction.textContent = actionLabel;
      dom.toastAction.classList.remove('hidden');
      dom.toastAction.onclick = () => {
        onAction();
        hideToast();
      };
    } else {
      dom.toastAction.classList.add('hidden');
      dom.toastAction.onclick = null;
    }
    dom.toast.classList.remove('hidden');
    state.toastTimer = setTimeout(hideToast, actionLabel ? 4200 : 2200);
  }

  function hideToast() {
    dom.toast.classList.add('hidden');
    clearTimeout(state.toastTimer);
  }

  // ---------- Sheets ----------
  function openSheet(sheetEl) {
    closeAllSheets(true);
    dom.sheetBackdrop.classList.remove('hidden');
    sheetEl.classList.remove('hidden');
  }

  function closeAllSheets(keepBackdrop) {
    [dom.voiceSheet, dom.editSheet, dom.monthSheet, dom.settingsSheet, dom.ocrSheet, dom.lockSheet].forEach((s) => {
      if (s) s.classList.add('hidden');
    });
    if (!keepBackdrop) {
      dom.sheetBackdrop.classList.add('hidden');
    }
    try {
      if (window.VoiceAdapter && window.VoiceAdapter.isListening()) {
        window.VoiceAdapter.stop();
      }
      stopCloudRecording(true);
    } catch (_) {
      // ignore
    }
    try {
      setVoiceListeningUI(false);
    } catch (_) {
      // ignore
    }
  }

  // ---------- Filtering & Computations ----------
  function getMonthKey(y, m) {
    return `${y}-${pad2(m)}`;
  }

  function getMonthExpenses() {
    const key = getMonthKey(state.year, state.month);
    return state.expenses
      .filter((item) => item.date && item.date.startsWith(key))
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return (b.createdAt || 0) - (a.createdAt || 0);
      });
  }

  function getFilteredExpenses(monthItems) {
    const kw = state.search.trim().toLowerCase();
    return monthItems.filter((item) => {
      if (state.categoryFilter !== 'all' && item.category !== state.categoryFilter) {
        return false;
      }
      if (kw) {
        const cat = ExpenseParser.getCategory(item.category);
        const hay = `${item.name} ${item.note || ''} ${cat.name}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }

  // ---------- Render ----------
  function render() {
    dom.currentMonthLabel.textContent = `${state.year}年${state.month}月`;
    const monthItems = getMonthExpenses();

    renderCategoryFilters();
    renderQuickChips();
    renderSummary(monthItems);

    if (state.view === 'list') {
      dom.viewList.classList.remove('hidden');
      dom.viewStats.classList.add('hidden');
      renderList(monthItems);
    } else {
      dom.viewList.classList.add('hidden');
      dom.viewStats.classList.remove('hidden');
      renderStats(monthItems);
    }
  }

  function renderSummary(monthItems) {
    const total = monthItems.reduce((sum, i) => sum + Number(i.price || 0), 0);
    const todayStr = getTodayStr();
    const todaySum = state.expenses
      .filter((i) => i.date === todayStr)
      .reduce((sum, i) => sum + Number(i.price || 0), 0);

    dom.monthTotal.textContent = formatMoney(total);
    dom.todayTotal.textContent = `¥${formatMoney(todaySum)}`;
    dom.monthCount.textContent = `${monthItems.length} 笔`;

    const budget = Number(state.settings.budget || 0);
    if (budget > 0) {
      dom.budgetBarWrap.classList.remove('hidden');
      const pct = Math.round((total / budget) * 100);
      const remain = budget - total;
      dom.budgetText.textContent =
        remain >= 0
          ? `预算 ¥${formatMoneyShort(budget)} · 剩 ¥${formatMoneyShort(remain)}`
          : `预算 ¥${formatMoneyShort(budget)} · 超支 ¥${formatMoneyShort(Math.abs(remain))}`;
      dom.budgetPercent.textContent = `${pct}%`;
      dom.budgetFill.style.width = `${Math.min(100, pct)}%`;
      dom.budgetFill.className = 'budget-fill' + (pct > 100 ? ' over' : pct >= 80 ? ' warn' : '');
    } else {
      dom.budgetBarWrap.classList.add('hidden');
    }
  }

  function renderCategoryFilters() {
    const items = [{ id: 'all', name: '全部' }, ...ExpenseParser.CATEGORIES.map((c) => ({ id: c.id, name: `${c.emoji} ${c.name}` }))];
    dom.categoryFilterChips.innerHTML = items
      .map(
        (c) =>
          `<button type="button" class="filter-chip${state.categoryFilter === c.id ? ' active' : ''}" data-cat="${c.id}">${escapeHtml(c.name)}</button>`
      )
      .join('');
  }

  function renderQuickChips() {
    dom.quickChips.innerHTML = ExpenseParser.CATEGORIES.map((c) => {
      const active = state.selectedQuickCategory === c.id ? ' active' : '';
      return `<button type="button" class="q-chip${active}" data-quick-cat="${c.id}"><span>${c.emoji}</span><span>${c.name}</span></button>`;
    }).join('');
  }

  function renderList(monthItems) {
    const filtered = getFilteredExpenses(monthItems);
    if (filtered.length === 0) {
      dom.expenseList.innerHTML = '';
      dom.emptyState.classList.remove('hidden');
      return;
    }
    dom.emptyState.classList.add('hidden');

    const groups = new Map();
    for (const item of filtered) {
      if (!groups.has(item.date)) groups.set(item.date, []);
      groups.get(item.date).push(item);
    }

    const html = [...groups.entries()]
      .map(([date, list]) => {
        const daySum = list.reduce((s, i) => s + Number(i.price || 0), 0);
        const rows = list
          .map((item) => {
            const cat = ExpenseParser.getCategory(item.category);
            const justAdded = item.id === state.lastAddedId ? ' just-added' : '';
            const sub = item.note ? `${cat.name} · ${item.note}` : cat.name;
            return `
              <div class="expense-row-wrap${justAdded}" data-id="${escapeHtml(item.id)}">
                <button class="swipe-delete-btn" type="button" data-del-id="${escapeHtml(item.id)}">删除</button>
                <div class="expense-row" data-edit-id="${escapeHtml(item.id)}">
                  <div class="expense-left">
                    <div class="cat-badge">${cat.emoji}</div>
                    <div class="expense-meta">
                      <div class="expense-name">${escapeHtml(item.name)}</div>
                      <div class="expense-sub">${escapeHtml(sub)}</div>
                    </div>
                  </div>
                  <div class="expense-right">
                    <div class="expense-price">${formatMoney(item.price)}</div>
                    <button class="pc-row-del" type="button" data-del-id="${escapeHtml(item.id)}" title="删除这笔记录" aria-label="删除">×</button>
                  </div>
                </div>
              </div>`;
          })
          .join('');
        return `
          <div class="day-group">
            <div class="day-header">
              <span>${formatDateHeading(date)}</span>
              <span class="day-total">¥${formatMoney(daySum)}</span>
            </div>
            <div class="day-card">${rows}</div>
          </div>`;
      })
      .join('');

    dom.expenseList.innerHTML = html;
    state.lastAddedId = null;
    state.openSwipeEl = null;
    bindSwipeRows();
  }

  function bindSwipeRows() {
    const rows = dom.expenseList.querySelectorAll('.expense-row');
    rows.forEach((row) => {
      let startX = 0;
      let startY = 0;
      let currentX = 0;
      let dragging = false;
      let moved = false;

      row.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        currentX = 0;
        dragging = false;
        moved = false;
        if (state.openSwipeEl && state.openSwipeEl !== row) {
          state.openSwipeEl.style.transform = 'translateX(0)';
          state.openSwipeEl = null;
        }
      }, { passive: true });

      row.addEventListener('touchmove', (e) => {
        const dx = e.touches[0].clientX - startX;
        const dy = e.touches[0].clientY - startY;
        if (!dragging) {
          if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
            dragging = true;
            row.classList.add('dragging');
          } else {
            return;
          }
        }
        moved = true;
        const clamped = Math.max(-84, Math.min(0, dx));
        currentX = clamped;
        row.style.transform = `translateX(${clamped}px)`;
      }, { passive: true });

      row.addEventListener('touchend', () => {
        row.classList.remove('dragging');
        if (!dragging) return;
        if (currentX < -42) {
          row.style.transform = 'translateX(-78px)';
          state.openSwipeEl = row;
        } else {
          row.style.transform = 'translateX(0)';
          if (state.openSwipeEl === row) state.openSwipeEl = null;
        }
        if (moved) {
          row.dataset.skipClick = '1';
          setTimeout(() => delete row.dataset.skipClick, 250);
        }
      });
    });
  }

  function renderStats(monthItems) {
    const total = monthItems.reduce((s, i) => s + Number(i.price || 0), 0);
    dom.statsMonthTotal.textContent = formatMoney(total);

    const daysInMonth = new Date(state.year, state.month, 0).getDate();
    const currentDate = new Date();
    const isCurrentMonth = state.year === currentDate.getFullYear() && state.month === currentDate.getMonth() + 1;
    const elapsedDays = isCurrentMonth ? Math.max(1, currentDate.getDate()) : daysInMonth;
    dom.statsDailyAvg.textContent = `¥${formatMoney(total / elapsedDays)}`;

    // Category breakdown
    const catTotals = new Map();
    for (const item of monthItems) {
      catTotals.set(item.category, (catTotals.get(item.category) || 0) + Number(item.price || 0));
    }
    const sortedCats = [...catTotals.entries()]
      .map(([id, value]) => ({ ...ExpenseParser.getCategory(id), value }))
      .sort((a, b) => b.value - a.value);

    // SVG Donut
    const radius = 64;
    const circumference = 2 * Math.PI * radius;
    if (total <= 0) {
      dom.donutChart.innerHTML = `
        <svg viewBox="0 0 160 160">
          <circle cx="80" cy="80" r="${radius}" fill="none" stroke="#E5E5EA" stroke-width="20"></circle>
        </svg>
        <div class="donut-center">
          <span class="donut-center-label">暂无数据</span>
          <span class="donut-center-val">¥0</span>
        </div>`;
      dom.categoryBreakdown.innerHTML = '';
    } else {
      let offset = 0;
      const segments = sortedCats
        .map((c) => {
          const frac = c.value / total;
          const dash = Math.max(0, frac * circumference - (sortedCats.length > 1 ? 2 : 0));
          const el = `<circle cx="80" cy="80" r="${radius}" fill="none" stroke="${c.color}" stroke-width="20" stroke-dasharray="${dash} ${circumference}" stroke-dashoffset="${-offset}"></circle>`;
          offset += frac * circumference;
          return el;
        })
        .join('');

      dom.donutChart.innerHTML = `
        <svg viewBox="0 0 160 160">${segments}</svg>
        <div class="donut-center">
          <span class="donut-center-label">${sortedCats[0].name}最高</span>
          <span class="donut-center-val">${Math.round((sortedCats[0].value / total) * 100)}%</span>
        </div>`;

      dom.categoryBreakdown.innerHTML = sortedCats
        .map((c) => {
          const pct = Math.round((c.value / total) * 100);
          return `
            <div class="cat-stat-row">
              <div class="cat-stat-top">
                <span class="cat-stat-name">${c.emoji} ${c.name} <span class="cat-stat-pct">${pct}%</span></span>
                <span class="cat-stat-val">¥${formatMoney(c.value)}</span>
              </div>
              <div class="cat-bar-track">
                <div class="cat-bar-fill" style="width:${Math.max(3, pct)}%;background:${c.color}"></div>
              </div>
            </div>`;
        })
        .join('');
    }

    // Daily bar chart
    const dailyTotals = Array(daysInMonth).fill(0);
    for (const item of monthItems) {
      const day = Number((item.date || '').split('-')[2]);
      if (day >= 1 && day <= daysInMonth) {
        dailyTotals[day - 1] += Number(item.price || 0);
      }
    }
    const maxDay = Math.max(...dailyTotals, 0);
    const peakIdx = maxDay > 0 ? dailyTotals.indexOf(maxDay) : -1;
    dom.statsPeakDay.textContent = peakIdx >= 0 ? `最高 ${peakIdx + 1}日 ¥${formatMoneyShort(maxDay)}` : '';

    dom.dailyBarChart.innerHTML = dailyTotals
      .map((val, idx) => {
        const hPct = maxDay > 0 ? Math.max(4, Math.round((val / maxDay) * 86)) : 0;
        const showLbl = idx === 0 || (idx + 1) % 5 === 0 || idx === daysInMonth - 1;
        const cls = val <= 0 ? 'zero' : idx === peakIdx ? 'peak' : '';
        return `
          <div class="daily-col" title="${idx + 1}日 ¥${formatMoney(val)}">
            <div class="daily-bar ${cls}" style="height:${hPct}%"></div>
            <span class="daily-lbl">${showLbl ? idx + 1 : ''}</span>
          </div>`;
      })
      .join('');

    // Top 5 expenses
    const top5 = [...monthItems].sort((a, b) => Number(b.price) - Number(a.price)).slice(0, 5);
    if (top5.length === 0) {
      dom.topExpenses.innerHTML = '<div class="empty-desc" style="text-align:center;padding:12px 0">本月还没有记录</div>';
    } else {
      dom.topExpenses.innerHTML = top5
        .map((item, i) => {
          const cat = ExpenseParser.getCategory(item.category);
          return `
            <div class="top-item">
              <div class="top-rank ${i === 0 ? 'r1' : ''}">${i + 1}</div>
              <div class="top-info">
                <div class="top-name">${cat.emoji} ${escapeHtml(item.name)}</div>
                <div class="top-date">${formatDateHeading(item.date)}</div>
              </div>
              <div class="top-val">¥${formatMoney(item.price)}</div>
            </div>`;
        })
        .join('');
    }
  }

  // ---------- Add / Update / Delete ----------
  function addExpense({ name, price, category, date, note }) {
    const numPrice = Math.round(Number(price) * 100) / 100;
    if (!Number.isFinite(numPrice) || numPrice <= 0) {
      showToast('请输入正确的价格');
      return false;
    }
    const cleanName = String(name || '').trim() || '日常支出';
    const currentDate = new Date();
    const recordDate = date || (state.year === currentDate.getFullYear() && state.month === currentDate.getMonth() + 1 ? getTodayStr() : `${state.year}-${pad2(state.month)}-01`);
    const item = {
      id: generateId(),
      name: cleanName,
      price: numPrice,
      category: category || ExpenseParser.detectCategory(cleanName),
      date: recordDate,
      note: String(note || '').trim(),
      createdAt: Date.now()
    };
    state.expenses.unshift(item);
    state.lastAddedId = item.id;
    saveExpenses();

    // Ensure user sees the newly added item's month
    const [ry, rm] = recordDate.split('-').map(Number);
    state.year = ry;
    state.month = rm;
    render();
    const dateNote = recordDate !== getTodayStr() ? `（${Number(recordDate.split('-')[1])}月${Number(recordDate.split('-')[2])}日）` : '';
    showToast(`已记：${item.name} ¥${formatMoneyShort(item.price)}${dateNote}`);
    return true;
  }

  function deleteExpense(id) {
    const idx = state.expenses.findIndex((i) => i.id === id);
    if (idx === -1) return;
    const [removed] = state.expenses.splice(idx, 1);
    saveExpenses();
    render();
    showToast(`已删除「${removed.name}」`, '撤销', () => {
      state.expenses.splice(Math.min(idx, state.expenses.length), 0, removed);
      saveExpenses();
      render();
    });
  }

  // ---------- Quick Entry Smart Preview ----------
  function updateParsePreview() {
    const nameRaw = dom.quickName.value.trim();
    const priceRaw = dom.quickPrice.value.trim();
    if (!nameRaw || priceRaw) {
      if (state.selectedQuickCategory) {
        const cat = ExpenseParser.getCategory(state.selectedQuickCategory);
        dom.parsePreviewText.textContent = `已选分类：${cat.emoji} ${cat.name}`;
        dom.parsePreview.classList.remove('hidden');
      } else {
        dom.parsePreview.classList.add('hidden');
      }
      return;
    }
    const parsed = ExpenseParser.parseExpenseText(nameRaw);
    if (parsed && parsed.price > 0) {
      const effectiveCatId = state.selectedQuickCategory || parsed.category;
      const cat = ExpenseParser.getCategory(effectiveCatId);
      const modeLabel = state.selectedQuickCategory ? '手动分类' : '自动识别';
      const datePart = parsed.dateLabel && parsed.date !== getTodayStr() ? ` · ${parsed.dateLabel}` : '';
      dom.parsePreviewText.textContent = `${cat.emoji} ${parsed.name} · ¥${formatMoneyShort(parsed.price)}${datePart}（${modeLabel}）`;
      dom.parsePreview.classList.remove('hidden');
    } else if (state.selectedQuickCategory) {
      const cat = ExpenseParser.getCategory(state.selectedQuickCategory);
      dom.parsePreviewText.textContent = `已选分类：${cat.emoji} ${cat.name}`;
      dom.parsePreview.classList.remove('hidden');
    } else {
      dom.parsePreview.classList.add('hidden');
    }
  }

  // ---------- Edit Sheet ----------
  function renderEditCategoryGrid() {
    dom.editCategoryGrid.innerHTML = ExpenseParser.CATEGORIES.map(
      (c) => `
        <button type="button" class="cat-pick${state.editingCategory === c.id ? ' active' : ''}" data-pick-cat="${c.id}">
          <span class="emoji">${c.emoji}</span>
          <span>${c.name}</span>
        </button>`
    ).join('');
  }

  function openEditSheet(item) {
    const isExisting = Boolean(item && item.id);
    dom.editSheetTitle.textContent = isExisting ? '编辑记录' : '确认记一笔';
    dom.editId.value = isExisting ? item.id : '';
    dom.editName.value = item.name || '';
    dom.editPrice.value = item.price ? String(item.price) : '';
    dom.editDate.value = item.date || getTodayStr();
    dom.editNote.value = item.note || '';
    state.editingCategory = item.category || ExpenseParser.detectCategory(item.name || '');
    dom.deleteItemBtn.classList.toggle('hidden', !isExisting);
    renderEditCategoryGrid();
    openSheet(dom.editSheet);
  }

  // ---------- Voice Sheet ----------
  function setVoiceListeningUI(active) {
    dom.voiceRecordBtn.classList.toggle('listening', active);
    dom.voiceWave.classList.toggle('active', active);
  }

  function updateVoiceParsed(text) {
    const parsed = ExpenseParser.parseExpenseText(text);
    state.voiceParsed = parsed;
    if (parsed) {
      const cat = ExpenseParser.getCategory(parsed.category);
      dom.parsedCatIcon.textContent = cat.emoji;
      dom.parsedName.textContent = parsed.name;
      const dateSuffix = parsed.dateLabel ? ` · ${parsed.dateLabel}` : ' · 今天';
      dom.parsedCatName.textContent = `${cat.name}${dateSuffix}`;
      dom.parsedPrice.textContent = `¥${formatMoney(parsed.price)}`;
      dom.voiceParsedCard.classList.remove('hidden');
    } else {
      dom.voiceParsedCard.classList.add('hidden');
    }
  }

  function openVoiceSheet() {
    if (state.cloud.asrConfigured) {
      dom.voiceStatusText.textContent = '点一下开始说话，再点一次自动转文字';
    } else {
      dom.voiceStatusText.textContent = window.VoiceAdapter.isSupported()
        ? '点击麦克风说出花销和金额'
        : '点下方文本框，使用输入法麦克风听写';
    }
    updateVoiceParsed(dom.voiceTranscript.value);
    openSheet(dom.voiceSheet);
  }

  // ---------- Month Picker ----------
  function renderMonthPicker() {
    dom.pickerYearLabel.textContent = `${state.pickerYear}年`;
    dom.monthGrid.innerHTML = Array.from({ length: 12 }, (_, i) => {
      const m = i + 1;
      const active = state.pickerYear === state.year && m === state.month;
      return `<button type="button" class="month-cell${active ? ' active' : ''}" data-month="${m}">${m}月</button>`;
    }).join('');
  }

  // ---------- Export / Import ----------
  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportCsv() {
    const header = '\uFEFF日期,花销名称,价格,分类,备注\n';
    const rows = state.expenses
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((i) => {
        const cat = ExpenseParser.getCategory(i.category).name;
        const safe = (v) => `"${String(v || '').replace(/"/g, '""')}"`;
        return [i.date, safe(i.name), Number(i.price).toFixed(2), safe(cat), safe(i.note)].join(',');
      })
      .join('\n');
    downloadFile(`随手记_${getTodayStr()}.csv`, header + rows, 'text/csv;charset=utf-8');
    showToast('已导出 CSV 表格');
  }

  function exportJson() {
    const payload = {
      app: 'suishouji',
      exportedAt: new Date().toISOString(),
      settings: state.settings,
      expenses: state.expenses
    };
    downloadFile(`随手记备份_${getTodayStr()}.json`, JSON.stringify(payload, null, 2), 'application/json');
    showToast('已导出 JSON 备份');
  }

  // ---------- Event Binding ----------
  function bindEvents() {
    // Segmented Tabs
    dom.tabList.addEventListener('click', () => {
      state.view = 'list';
      dom.tabList.classList.add('active');
      dom.tabStats.classList.remove('active');
      dom.tabList.setAttribute('aria-selected', 'true');
      dom.tabStats.setAttribute('aria-selected', 'false');
      render();
    });

    dom.tabStats.addEventListener('click', () => {
      state.view = 'stats';
      dom.tabStats.classList.add('active');
      dom.tabList.classList.remove('active');
      dom.tabStats.setAttribute('aria-selected', 'true');
      dom.tabList.setAttribute('aria-selected', 'false');
      render();
    });

    // Month Picker
    dom.monthPickerBtn.addEventListener('click', () => {
      state.pickerYear = state.year;
      renderMonthPicker();
      openSheet(dom.monthSheet);
    });
    dom.prevYearBtn.addEventListener('click', () => {
      state.pickerYear -= 1;
      renderMonthPicker();
    });
    dom.nextYearBtn.addEventListener('click', () => {
      state.pickerYear += 1;
      renderMonthPicker();
    });
    dom.monthGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-month]');
      if (!btn) return;
      state.year = state.pickerYear;
      state.month = Number(btn.dataset.month);
      closeAllSheets();
      render();
    });

    // Search
    dom.searchInput.addEventListener('input', () => {
      state.search = dom.searchInput.value;
      dom.clearSearchBtn.classList.toggle('hidden', !state.search);
      renderList(getMonthExpenses());
    });
    dom.clearSearchBtn.addEventListener('click', () => {
      state.search = '';
      dom.searchInput.value = '';
      dom.clearSearchBtn.classList.add('hidden');
      renderList(getMonthExpenses());
    });

    // Category filter chips
    dom.categoryFilterChips.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cat]');
      if (!btn) return;
      state.categoryFilter = btn.dataset.cat;
      render();
    });

    // Expense list click (edit / swipe delete)
    dom.expenseList.addEventListener('click', (e) => {
      const delBtn = e.target.closest('[data-del-id]');
      if (delBtn) {
        deleteExpense(delBtn.dataset.delId);
        return;
      }
      const row = e.target.closest('[data-edit-id]');
      if (row) {
        if (row.dataset.skipClick) return;
        const item = state.expenses.find((i) => i.id === row.dataset.editId);
        if (item) openEditSheet(item);
      }
    });

    // Quick category chips (manual selection takes priority over auto-detect)
    dom.quickChips.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-quick-cat]');
      if (!btn) return;
      const catId = btn.dataset.quickCat;
      state.selectedQuickCategory = state.selectedQuickCategory === catId ? null : catId;
      renderQuickChips();
      updateParsePreview();
    });

    // Quick entry inputs
    dom.quickName.addEventListener('input', updateParsePreview);
    dom.quickPrice.addEventListener('input', () => {
      // Allow only digits & one dot
      dom.quickPrice.value = dom.quickPrice.value
        .replace(/[^\d.]/g, '')
        .replace(/(\..*)\./g, '$1');
      updateParsePreview();
    });

    dom.quickForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const rawName = dom.quickName.value.trim();
      const rawPrice = dom.quickPrice.value.trim();

      let name = rawName;
      let price = rawPrice ? parseFloat(rawPrice) : null;
      let category = state.selectedQuickCategory || null;
      let date = null;

      if (rawName && !rawPrice) {
        const parsed = ExpenseParser.parseExpenseText(rawName);
        if (parsed) {
          name = parsed.name;
          price = parsed.price;
          date = parsed.date || null;
          // 优先使用用户手选分类；未手选时才使用自动拆分识别出的分类
          if (!category) {
            category = parsed.category;
          }
        }
      } else if (rawName && rawPrice) {
        // 分开填了金额时，也尝试识别名称里的日期（如「昨天午饭」+「28」）
        const dateInfo = ExpenseParser.parseDateFromText(rawName);
        if (dateInfo) {
          date = dateInfo.date;
          const stripped = (rawName.slice(0, dateInfo.start) + ' ' + rawName.slice(dateInfo.end)).replace(/\s+/g, ' ').trim();
          if (stripped) name = stripped;
        }
      }

      if (!price || price <= 0) {
        showToast('请输入价格，或在左侧输入「午饭 28」');
        (rawName ? dom.quickPrice : dom.quickName).focus();
        return;
      }

      if (addExpense({ name: name || '日常支出', price, category, date })) {
        dom.quickName.value = '';
        dom.quickPrice.value = '';
        state.selectedQuickCategory = null;
        renderQuickChips();
        dom.parsePreview.classList.add('hidden');
        dom.quickName.blur();
        dom.quickPrice.blur();
      }
    });

    // Voice Trigger & Sheet
    dom.voiceTriggerBtn.addEventListener('click', openVoiceSheet);

    dom.voiceRecordBtn.addEventListener('click', () => {
      // 优先使用云端免费 SenseVoiceSmall 录音转写（兼容 iPhone Safari 与桌面 PWA，不卡死）
      if (state.cloud.asrConfigured && navigator.mediaDevices && window.MediaRecorder) {
        if (cloudRecorder && cloudRecorder.state === 'recording') {
          stopCloudRecording(false);
        } else {
          startCloudRecording();
        }
        return;
      }

      if (window.VoiceAdapter.isListening()) {
        window.VoiceAdapter.stop();
        setVoiceListeningUI(false);
        dom.voiceStatusText.textContent = '已停止录音';
        return;
      }

      setVoiceListeningUI(true);
      dom.voiceStatusText.textContent = '正在聆听，请说出花销和价格…';

      window.VoiceAdapter.start({
        onPartial(text) {
          dom.voiceTranscript.value = text;
          updateVoiceParsed(text);
        },
        onResult(text) {
          dom.voiceTranscript.value = text;
          updateVoiceParsed(text);
          dom.voiceStatusText.textContent = '识别完成，请确认';
        },
        onError(msg) {
          dom.voiceStatusText.textContent = msg;
        },
        onEnd() {
          setVoiceListeningUI(false);
        }
      });
    });

    dom.voiceTranscript.addEventListener('input', () => {
      updateVoiceParsed(dom.voiceTranscript.value);
    });

    dom.voiceSheet.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-phrase]');
      if (!chip) return;
      dom.voiceTranscript.value = chip.dataset.phrase;
      updateVoiceParsed(chip.dataset.phrase);
      dom.voiceStatusText.textContent = '已解析示例语音文本';
    });

    dom.voiceConfirmBtn.addEventListener('click', () => {
      if (!state.voiceParsed) return;
      const ok = addExpense({
        name: state.voiceParsed.name,
        price: state.voiceParsed.price,
        category: state.voiceParsed.category,
        date: state.voiceParsed.date || getTodayStr()
      });
      if (ok) {
        dom.voiceTranscript.value = '';
        state.voiceParsed = null;
        closeAllSheets();
      }
    });

    dom.voiceEditBtn.addEventListener('click', () => {
      if (!state.voiceParsed) return;
      const data = { ...state.voiceParsed, date: state.voiceParsed.date || getTodayStr() };
      dom.voiceTranscript.value = '';
      state.voiceParsed = null;
      openEditSheet(data);
    });

    // Edit Sheet
    dom.editCategoryGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pick-cat]');
      if (!btn) return;
      state.editingCategory = btn.dataset.pickCat;
      renderEditCategoryGrid();
    });

    dom.editPrice.addEventListener('input', () => {
      dom.editPrice.value = dom.editPrice.value
        .replace(/[^\d.]/g, '')
        .replace(/(\..*)\./g, '$1');
    });

    dom.editForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const id = dom.editId.value;
      const name = dom.editName.value.trim();
      const price = Math.round(parseFloat(dom.editPrice.value) * 100) / 100;
      const date = dom.editDate.value || getTodayStr();
      const note = dom.editNote.value.trim();
      const category = state.editingCategory;

      if (!name || !Number.isFinite(price) || price <= 0) {
        showToast('请填写正确的花销和价格');
        return;
      }

      if (id) {
        const idx = state.expenses.findIndex((i) => i.id === id);
        if (idx !== -1) {
          state.expenses[idx] = { ...state.expenses[idx], name, price, category, date, note };
          const [ry, rm] = date.split('-').map(Number);
          const movedMonth = ry !== state.year || rm !== state.month;
          state.year = ry;
          state.month = rm;
          saveExpenses();
          render();
          closeAllSheets();
          showToast(movedMonth ? `已保存并切换到 ${ry}年${rm}月` : '已保存修改');
        }
      } else {
        if (addExpense({ name, price, category, date, note })) {
          closeAllSheets();
        }
      }
    });

    dom.deleteItemBtn.addEventListener('click', () => {
      const id = dom.editId.value;
      closeAllSheets();
      if (id) deleteExpense(id);
    });

    // Settings Sheet
    dom.settingsBtn.addEventListener('click', () => {
      dom.budgetInput.value = state.settings.budget > 0 ? String(state.settings.budget) : '';
      renderThemeSwatches();
      updateCloudStatusUI();
      openSheet(dom.settingsSheet);
    });

    dom.pullCloudBtn.addEventListener('click', async () => {
      if (!confirm('从云端拉取会用服务器最新数据覆盖本机当前列表，确定继续吗？')) return;
      const ok = await pullCloudData(true);
      if (ok) {
        showToast('已从云端拉取最新数据');
        closeAllSheets();
      }
    });

    dom.pushCloudBtn.addEventListener('click', () => {
      if (!confirm(`上传本机当前 ${state.expenses.length} 条记录到云端（将覆盖云端旧数据），确定继续吗？`)) return;
      pushCloudData(true);
    });

    if (dom.versionBadge) {
      dom.versionBadge.addEventListener('click', () => {
        if (!state.cloud.available) {
          showToast(`当前版本 ${APP_VERSION} · 本地模式`);
          return;
        }
        const timeStr = state.cloud.lastSyncAt
          ? new Date(state.cloud.lastSyncAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
          : '尚未同步';
        showToast(`${APP_VERSION} · 云端同步 ${timeStr}`);
      });
    }

    dom.logoutCloudBtn.addEventListener('click', async () => {
      clearTimeout(state.cloud.syncTimer);
      try {
        await fetch('./api/account/logout', { method: 'POST', credentials: 'same-origin' });
      } catch (_) {}
      state.cloud.token = '';
      state.cloud.authenticated = false;
      localStorage.removeItem(TOKEN_KEY);
      closeAllSheets();
      openSheet(dom.lockSheet);
    });

    if (dom.profileBtn) {
      dom.profileBtn.addEventListener('click', () => {
        if (state.cloud.available && state.cloud.authRequired && !isAuthedClient()) {
          openSheet(dom.lockSheet);
          return;
        }
        if (accountModal) accountModal.open(state.cloud.user);
      });
    }

    if (dom.openProfileFromSettingsBtn) {
      dom.openProfileFromSettingsBtn.addEventListener('click', () => {
        closeAllSheets();
        if (accountModal) accountModal.open(state.cloud.user);
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (state.cloud.available && state.cloud.authRequired && !isAuthedClient() && !dom.lockSheet.classList.contains('hidden')) {
          return;
        }
        closeAllSheets();
      }
    });

    const lockEyeBtn = $('lockEyeBtn');
    if (lockEyeBtn && dom.lockPasswordInput) {
      lockEyeBtn.addEventListener('click', () => {
        const hidden = dom.lockPasswordInput.type === 'password';
        dom.lockPasswordInput.type = hidden ? 'text' : 'password';
        lockEyeBtn.textContent = hidden ? '隐藏' : '显示';
      });
    }

    // Unified account lock form
    dom.lockForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      dom.lockError.classList.add('hidden');
      const username = dom.lockUsername ? dom.lockUsername.value.trim() : 'cangyue';
      const password = dom.lockPasswordInput.value;
      try {
        const res = await fetch('./api/account/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ username, password })
        });
        const data = await safeReadJson(res);
        if (!res.ok) {
          dom.lockError.textContent = data.error || '用户名或密码不正确';
          dom.lockError.classList.remove('hidden');
          return;
        }
        state.cloud.token = data.token || '';
        state.cloud.authenticated = true;
        if (data.user) renderUserIdentity(data.user);
        localStorage.setItem(TOKEN_KEY, state.cloud.token);
        dom.lockPasswordInput.value = '';
        closeAllSheets();
        await pullCloudData();
        showToast('已登录并同步云端账本');
      } catch (_) {
        dom.lockError.textContent = '网络错误，请稍后重试';
        dom.lockError.classList.remove('hidden');
      }
    });

    // OCR Order Screenshot Import
    dom.ocrTriggerBtn.addEventListener('click', () => {
      if (state.cloud.available && state.cloud.authRequired && !isAuthedClient()) {
        openSheet(dom.lockSheet);
        return;
      }
      dom.ocrStatusText.textContent = state.cloud.ocrConfigured
        ? '支持一次多选最多 12 张订单截图，逐张识别后自动合并去重。'
        : '云端识别暂未就绪，你也可以点「示例预览」体验批量确认界面。';
      dom.ocrChooseBtn.textContent = state.ocrItems.length > 0 ? '继续添加截图' : '选择截图（可多选）';
      openSheet(dom.ocrSheet);
    });

    dom.ocrChooseBtn.addEventListener('click', () => {
      if (!state.cloud.ocrConfigured) {
        showToast('云端识别服务尚未配置');
        return;
      }
      dom.ocrFileInput.click();
    });

    dom.ocrFileInput.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []).slice(0, 12);
      dom.ocrFileInput.value = '';
      if (files.length === 0) return;
      await handleOcrUpload(files);
    });

    dom.ocrDemoBtn.addEventListener('click', () => {
      state.ocrItems = [
        { checked: true, name: '瑞幸生椰拿铁', price: 19.9, date: getTodayStr(), category: 'drink' },
        { checked: true, name: '羽毛球场地费', price: 68, date: getTodayStr(), category: 'sports' },
        { checked: true, name: '猫粮 2kg', price: 129.5, date: getOffsetDateStr(-1), category: 'pets' }
      ];
      dom.ocrStatusText.textContent = '这是示例识别结果，你可以取消勾选、修改名称/价格/分类后一键记入：';
      renderOcrResults();
    });

    dom.ocrCheckAll.addEventListener('change', () => {
      const checked = dom.ocrCheckAll.checked;
      state.ocrItems.forEach((it) => { it.checked = checked; });
      renderOcrResults();
    });

    dom.ocrItemsList.addEventListener('input', (e) => {
      const row = e.target.closest('[data-ocr-idx]');
      if (!row) return;
      const idx = Number(row.dataset.ocrIdx);
      const item = state.ocrItems[idx];
      if (!item) return;
      if (e.target.classList.contains('ocr-edit-name')) {
        item.name = e.target.value;
      } else if (e.target.classList.contains('ocr-edit-price')) {
        const val = parseFloat(e.target.value);
        item.price = Number.isFinite(val) ? val : 0;
        updateOcrSummary();
      }
    });

    dom.ocrItemsList.addEventListener('change', (e) => {
      const row = e.target.closest('[data-ocr-idx]');
      if (!row) return;
      const idx = Number(row.dataset.ocrIdx);
      const item = state.ocrItems[idx];
      if (!item) return;
      if (e.target.classList.contains('ocr-item-check')) {
        item.checked = e.target.checked;
        updateOcrSummary();
      } else if (e.target.classList.contains('ocr-edit-cat')) {
        item.category = e.target.value;
      } else if (e.target.classList.contains('ocr-edit-date')) {
        item.date = e.target.value || getTodayStr();
      }
    });

    dom.ocrConfirmBtn.addEventListener('click', () => {
      const selected = state.ocrItems.filter((i) => i.checked && Number(i.price) > 0);
      if (selected.length === 0) {
        showToast('请至少勾选一笔有效订单');
        return;
      }
      const nowTs = Date.now();
      selected.forEach((it, idx) => {
        state.expenses.unshift({
          id: generateId(),
          name: String(it.name || '').trim() || '订单支出',
          price: Math.round(Number(it.price) * 100) / 100,
          category: it.category || 'other',
          date: it.date || getTodayStr(),
          note: '',
          createdAt: nowTs + idx
        });
      });
      localStorage.setItem(INIT_KEY, '1');
      // 切换到所导入订单里最新的月份，方便用户立刻看到结果
      const latestDate = selected
        .map((it) => it.date || getTodayStr())
        .sort()
        .pop();
      if (latestDate && /^\d{4}-\d{2}-\d{2}$/.test(latestDate)) {
        const [ry, rm] = latestDate.split('-').map(Number);
        state.year = ry;
        state.month = rm;
      }
      saveExpenses();
      state.ocrItems = [];
      dom.ocrResultWrap.classList.add('hidden');
      closeAllSheets();
      render();
      showToast(`已批量记入 ${selected.length} 笔订单`);
    });

    dom.themeSwatchGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-theme]');
      if (!btn) return;
      state.settings.theme = applyTheme(btn.dataset.theme);
      saveSettings();
      renderThemeSwatches();
    });

    const updateBudgetFromInput = () => {
      const val = Math.max(0, Number(dom.budgetInput.value) || 0);
      state.settings.budget = val;
      saveSettings();
      renderSummary(getMonthExpenses());
    };
    dom.budgetInput.addEventListener('change', updateBudgetFromInput);
    dom.budgetInput.addEventListener('input', () => {
      const val = Math.max(0, Number(dom.budgetInput.value) || 0);
      state.settings.budget = val;
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
      renderSummary(getMonthExpenses());
      scheduleCloudSync();
    });

    dom.exportCsvBtn.addEventListener('click', exportCsv);
    dom.exportJsonBtn.addEventListener('click', exportJson);

    dom.importJsonInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(String(reader.result));
          const list = Array.isArray(data) ? data : data.expenses;
          if (!Array.isArray(list)) throw new Error('invalid');
          state.expenses = list.filter((i) => i && i.name && Number(i.price) > 0 && i.date);
          if (data.settings && typeof data.settings === 'object') {
            state.settings = { ...state.settings, ...data.settings };
          }
          localStorage.setItem(INIT_KEY, '1');
          clearTimeout(state.cloud.syncTimer);
          saveExpenses();
          saveSettings();
          render();
          closeAllSheets();
          showToast(`已导入 ${state.expenses.length} 条记录`);
        } catch (_) {
          showToast('备份文件格式不正确');
        }
      };
      reader.readAsText(file);
      dom.importJsonInput.value = '';
    });

    dom.clearAllBtn.addEventListener('click', () => {
      if (!confirm('确定要清空全部记账记录吗？此操作无法撤销，建议先导出备份。')) return;
      state.expenses = [];
      localStorage.setItem(INIT_KEY, '1');
      saveExpenses();
      render();
      closeAllSheets();
      showToast('已清空全部数据');
    });

    // Close sheets (locked screen cannot be bypassed by tapping backdrop)
    dom.sheetBackdrop.addEventListener('click', () => {
      if (state.cloud.available && state.cloud.authRequired && !isAuthedClient() && !dom.lockSheet.classList.contains('hidden')) {
        return;
      }
      closeAllSheets();
    });
    document.querySelectorAll('[data-close-sheet]').forEach((btn) => {
      btn.addEventListener('click', () => closeAllSheets());
    });
  }

  function renderThemeSwatches() {
    const activeId = state.settings.theme || 'blue';
    dom.themeSwatchGrid.innerHTML = THEMES.map(
      (t) => `
        <button type="button" class="theme-swatch${t.id === activeId ? ' active' : ''}" data-theme="${t.id}">
          <span class="swatch-dot" style="background:${t.grad}"></span>
          <span>${t.name}</span>
        </button>`
    ).join('');
  }

  // ---------- Unified Account UI & Cloud Sync ----------
  function isAuthedClient() {
    return Boolean(state.cloud.authenticated || state.cloud.token);
  }

  function renderUserIdentity(user) {
    state.cloud.user = user || state.cloud.user || { username: 'cangyue', displayName: '香布布', avatar: '', bio: '' };
    const u = state.cloud.user;
    if (window.UnifiedAccountUI && dom.headerAvatar) {
      dom.headerAvatar.innerHTML = window.UnifiedAccountUI.renderAvatarHtml(u, 24);
    }
    if (dom.headerUserName) {
      dom.headerUserName.textContent = u.displayName || u.username || '香布布';
    }
  }

  const accountModal = window.UnifiedAccountUI
    ? window.UnifiedAccountUI.createAccountModal({
        currentAppId: 'money',
        getToken: () => state.cloud.token,
        setToken: (t) => {
          state.cloud.token = t || '';
          if (t) localStorage.setItem(TOKEN_KEY, t);
          else localStorage.removeItem(TOKEN_KEY);
        },
        onUserUpdated: (u) => renderUserIdentity(u),
        onLogout: () => {
          clearTimeout(state.cloud.syncTimer);
          state.cloud.authenticated = false;
          state.cloud.token = '';
          localStorage.removeItem(TOKEN_KEY);
          openSheet(dom.lockSheet);
        },
        onToast: (msg) => showToast(msg),
      })
    : null;

  function authHeaders(extra = {}) {
    const h = { ...extra };
    if (state.cloud.token) h.Authorization = `Bearer ${state.cloud.token}`;
    return h;
  }

  function setSyncDot(status) {
    if (!dom.syncDot) return;
    dom.syncDot.className = 'sync-dot' + (status ? ` ${status}` : '');
  }

  function updateCloudStatusUI() {
    if (dom.versionText) dom.versionText.textContent = APP_VERSION;
    if (!dom.cloudStatusDesc) return;
    if (!state.cloud.available) {
      dom.cloudStatusDesc.textContent = `${APP_VERSION} · 本地模式`;
      setSyncDot('');
      dom.pullCloudBtn.classList.add('hidden');
      dom.pushCloudBtn.classList.add('hidden');
      dom.logoutCloudBtn.classList.add('hidden');
      return;
    }
    const timeStr = state.cloud.lastSyncAt
      ? new Date(state.cloud.lastSyncAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
      : '未同步';
    dom.cloudStatusDesc.textContent = `${APP_VERSION} · 上次 ${timeStr}（本机 ${state.expenses.length} 笔）`;
    setSyncDot(state.cloud.syncing ? 'syncing' : state.cloud.lastSyncAt ? 'synced' : '');
    dom.pullCloudBtn.classList.remove('hidden');
    dom.pushCloudBtn.classList.remove('hidden');
    dom.logoutCloudBtn.classList.toggle('hidden', !state.cloud.authRequired);
  }

  async function initCloud() {
    try {
      const res = await fetch('./api/health', { headers: authHeaders(), credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) return;
      const health = await res.json();
      if (!health || health.mode !== 'cloud') return;
      state.cloud.available = true;
      state.cloud.authRequired = Boolean(health.authRequired);
      state.cloud.authenticated = Boolean(health.authenticated);
      if (health.user) renderUserIdentity(health.user);
      state.cloud.ocrConfigured = Boolean(health.ocrConfigured);
      state.cloud.asrConfigured = Boolean(health.asrConfigured);
      state.cloud.model = health.model || '';
      state.cloud.asrModel = health.asrModel || '';
      updateCloudStatusUI();

      if (state.cloud.authRequired && !isAuthedClient()) {
        openSheet(dom.lockSheet);
        return;
      }
      await pullCloudData();
    } catch (_) {
      // Static mode (GitHub Pages / local preview)
    }
  }

  async function pullCloudData(manual) {
    if (!state.cloud.available) return false;
    // 取消待发送的防抖上传，避免拉取后被旧本地状态覆盖
    clearTimeout(state.cloud.syncTimer);
    try {
      const res = await fetch('./api/data', { headers: authHeaders(), credentials: 'same-origin', cache: 'no-store' });
      if (res.status === 401) {
        state.cloud.authenticated = false;
        state.cloud.token = '';
        localStorage.removeItem(TOKEN_KEY);
        openSheet(dom.lockSheet);
        return false;
      }
      if (!res.ok) throw new Error('pull failed');
      const data = await res.json();
      const cloudExpenses = Array.isArray(data.expenses) ? data.expenses : [];
      if (manual || cloudExpenses.length > 0 || Number(data.updatedAt || 0) > 0) {
        state.expenses = cloudExpenses;
        if (data.settings && typeof data.settings === 'object') {
          state.settings = { ...state.settings, ...data.settings };
          state.settings.theme = applyTheme(state.settings.theme);
        }
        localStorage.setItem(INIT_KEY, '1');
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state.expenses));
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
        state.cloud.lastSyncAt = Number(data.updatedAt || Date.now());
        render();
      } else if (state.expenses.length > 0) {
        await pushCloudData(false);
      }
      updateCloudStatusUI();
      return true;
    } catch (_) {
      if (manual) showToast('拉取失败，请检查网络');
      return false;
    }
  }

  function scheduleCloudSync() {
    if (!state.cloud.available) return;
    if (state.cloud.authRequired && !isAuthedClient()) return;
    setSyncDot('syncing');
    clearTimeout(state.cloud.syncTimer);
    state.cloud.syncTimer = setTimeout(() => pushCloudData(false), 600);
  }

  async function pushCloudData(manual) {
    if (!state.cloud.available) return;
    if (state.cloud.authRequired && !isAuthedClient()) {
      if (manual) openSheet(dom.lockSheet);
      return;
    }
    state.cloud.syncing = true;
    setSyncDot('syncing');
    try {
      const res = await fetch('./api/data', {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'same-origin',
        body: JSON.stringify({ expenses: state.expenses, settings: state.settings })
      });
      if (res.status === 401) {
        state.cloud.syncing = false;
        state.cloud.authenticated = false;
        state.cloud.token = '';
        localStorage.removeItem(TOKEN_KEY);
        setSyncDot('error');
        openSheet(dom.lockSheet);
        return;
      }
      if (!res.ok) throw new Error('sync failed');
      const data = await res.json();
      state.cloud.syncing = false;
      state.cloud.lastSyncAt = Number(data.updatedAt || Date.now());
      updateCloudStatusUI();
      if (manual) showToast('已同步到云服务器');
    } catch (_) {
      state.cloud.syncing = false;
      setSyncDot('error');
      if (manual) showToast('同步失败，数据已先保存在本机');
    }
  }

  // ---------- Cloud ASR Recording (SiliconFlow SenseVoiceSmall) ----------
  let cloudRecorder = null;
  let cloudStream = null;
  let cloudChunks = [];
  let cloudRecTimer = null;
  let cloudRecSec = 0;
  let cloudRecCancelled = false;

  function pickRecorderMimeType() {
    if (!window.MediaRecorder || typeof MediaRecorder.isTypeSupported !== 'function') return '';
    const candidates = [
      'audio/mp4',
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus'
    ];
    return candidates.find((t) => MediaRecorder.isTypeSupported(t)) || '';
  }

  function releaseCloudStream() {
    clearInterval(cloudRecTimer);
    cloudRecTimer = null;
    if (cloudStream) {
      cloudStream.getTracks().forEach((t) => {
        try { t.stop(); } catch (_) {}
      });
      cloudStream = null;
    }
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('音频读取失败'));
      reader.readAsDataURL(blob);
    });
  }

  async function startCloudRecording() {
    if (state.cloud.authRequired && !isAuthedClient()) {
      openSheet(dom.lockSheet);
      return;
    }
    cloudRecCancelled = false;
    cloudChunks = [];
    cloudRecSec = 0;

    try {
      cloudStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (_) {
      dom.voiceStatusText.textContent = '未获得麦克风权限，请在手机设置中允许访问麦克风。';
      setVoiceListeningUI(false);
      return;
    }

    try {
      const mimeType = pickRecorderMimeType();
      cloudRecorder = mimeType
        ? new MediaRecorder(cloudStream, { mimeType })
        : new MediaRecorder(cloudStream);

      const usedMime = cloudRecorder.mimeType || mimeType || 'audio/mp4';

      cloudRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) cloudChunks.push(ev.data);
      };

      cloudRecorder.onstop = async () => {
        releaseCloudStream();
        setVoiceListeningUI(false);
        const cancelled = cloudRecCancelled;
        const chunks = cloudChunks.slice();
        cloudChunks = [];
        cloudRecorder = null;
        if (cancelled || chunks.length === 0) return;

        dom.voiceStatusText.textContent = '正在识别语音…';
        try {
          const blob = new Blob(chunks, { type: usedMime });
          const audioBase64 = await blobToBase64(blob);
          const res = await fetch('./api/asr', {
            method: 'POST',
            headers: authHeaders({ 'Content-Type': 'application/json' }),
            credentials: 'same-origin',
            body: JSON.stringify({ audioBase64, mimeType: usedMime })
          });
          const data = await safeReadJson(res);
          if (res.status === 401) {
            state.cloud.token = '';
            localStorage.removeItem(TOKEN_KEY);
            openSheet(dom.lockSheet);
            return;
          }
          if (!res.ok) throw new Error(data.error || '识别失败');
          const text = String(data.text || '').trim();
          if (!text) {
            dom.voiceStatusText.textContent = '没听清，请再说一遍';
            return;
          }
          dom.voiceTranscript.value = text;
          updateVoiceParsed(text);
          dom.voiceStatusText.textContent = '识别完成，请确认';
        } catch (err) {
          dom.voiceStatusText.textContent = `识别失败：${err.message}`;
        }
      };

      cloudRecorder.start();
      setVoiceListeningUI(true);
      dom.voiceStatusText.textContent = '正在录音 0s…（再点一下结束识别）';
      cloudRecTimer = setInterval(() => {
        cloudRecSec += 1;
        dom.voiceStatusText.textContent = `正在录音 ${cloudRecSec}s…（再点一下结束识别）`;
        if (cloudRecSec >= 20) {
          stopCloudRecording(false);
        }
      }, 1000);
    } catch (_) {
      releaseCloudStream();
      setVoiceListeningUI(false);
      dom.voiceStatusText.textContent = '启动录音失败，请点下方文本框使用输入法麦克风。';
    }
  }

  function stopCloudRecording(cancel) {
    cloudRecCancelled = Boolean(cancel);
    clearInterval(cloudRecTimer);
    cloudRecTimer = null;
    if (cloudRecorder && cloudRecorder.state === 'recording') {
      try {
        cloudRecorder.stop();
        return;
      } catch (_) {
        // fallback cleanup below
      }
    }
    releaseCloudStream();
    cloudRecorder = null;
    setVoiceListeningUI(false);
  }

  // ---------- OCR Image Compression & Rendering ----------
  function compressImageToDataUrl(file, maxWidth = 1600, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        let { width, height } = img;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('图片读取失败'));
      };
      img.src = url;
    });
  }

  async function handleOcrUpload(files) {
    const total = files.length;
    const seen = new Set(
      state.ocrItems.map((it) => `${it.date}|${Number(it.price).toFixed(2)}|${String(it.name || '').toLowerCase().replace(/\s+/g, '')}`)
    );
    let addedCount = 0;
    const failMessages = [];

    dom.ocrChooseBtn.disabled = true;

    for (let i = 0; i < total; i++) {
      dom.ocrStatusText.textContent = `正在识别第 ${i + 1} / ${total} 张截图…（已识别 ${state.ocrItems.length} 笔）`;
      try {
        const dataUrl = await compressImageToDataUrl(files[i]);
        const res = await fetch('./api/ocr-orders', {
          method: 'POST',
          headers: authHeaders({ 'Content-Type': 'application/json' }),
          credentials: 'same-origin',
          body: JSON.stringify({ images: [{ dataUrl }] })
        });
        const data = await safeReadJson(res);
        if (res.status === 401) {
          state.cloud.token = '';
          localStorage.removeItem(TOKEN_KEY);
          dom.ocrChooseBtn.disabled = false;
          openSheet(dom.lockSheet);
          return;
        }
        if (!res.ok) {
          throw new Error(data.error || '识别失败');
        }
        const items = Array.isArray(data.items) ? data.items : [];
        for (const it of items) {
          const price = Math.round(Number(it.price) * 100) / 100;
          if (!Number.isFinite(price) || price <= 0) continue;
          const key = `${it.date}|${price.toFixed(2)}|${String(it.name || '').toLowerCase().replace(/\s+/g, '')}`;
          if (seen.has(key)) continue;
          seen.add(key);
          state.ocrItems.push({ ...it, price, checked: true });
          addedCount += 1;
        }
        renderOcrResults();
      } catch (err) {
        failMessages.push(`第 ${i + 1} 张失败`);
      }
      // 轻微间隔避免触发免费模型并发/频率限制
      if (i < total - 1) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }

    dom.ocrChooseBtn.disabled = false;
    dom.ocrChooseBtn.textContent = state.ocrItems.length > 0 ? '继续添加截图' : '选择截图（可多选）';

    if (state.ocrItems.length === 0) {
      dom.ocrStatusText.textContent = failMessages.length > 0
        ? `识别失败（${failMessages.join('、')}），请重试。`
        : '未识别到有效已付款订单，请换更清晰的截图重试。';
      return;
    }

    const failTip = failMessages.length > 0 ? `（${failMessages.length} 张未成功）` : '';
    const addTip = addedCount > 0 ? `本次新增 ${addedCount} 笔，` : '';
    dom.ocrStatusText.textContent = `${addTip}当前共 ${state.ocrItems.length} 笔订单${failTip}，确认无误后点「一键记入」：`;
  }

  function updateOcrSummary() {
    const selected = state.ocrItems.filter((i) => i.checked && Number(i.price) > 0);
    const sum = selected.reduce((s, i) => s + Number(i.price || 0), 0);
    dom.ocrSelectedCount.textContent = String(selected.length);
    dom.ocrSelectedSum.textContent = `¥${formatMoney(sum)}`;
    dom.ocrCheckAll.checked = state.ocrItems.length > 0 && selected.length === state.ocrItems.length;
    dom.ocrConfirmBtn.textContent = `一键记入所选订单（${selected.length} 笔）`;
  }

  function renderOcrResults() {
    if (state.ocrItems.length === 0) {
      dom.ocrResultWrap.classList.add('hidden');
      return;
    }
    dom.ocrResultWrap.classList.remove('hidden');
    const catOptions = ExpenseParser.CATEGORIES.map(
      (c) => `<option value="${c.id}">${c.emoji} ${c.name}</option>`
    ).join('');
    dom.ocrItemsList.innerHTML = state.ocrItems
      .map(
        (it, idx) => {
          const safeCat = ExpenseParser.getCategory(it.category).id;
          return `
          <div class="ocr-item-card" data-ocr-idx="${idx}">
            <input class="ocr-item-check" type="checkbox"${it.checked ? ' checked' : ''} />
            <div class="ocr-item-main">
              <div class="ocr-item-row">
                <input class="ocr-edit-name" type="text" value="${escapeHtml(it.name)}" />
                <input class="ocr-edit-price" type="number" step="0.01" inputmode="decimal" value="${it.price}" />
              </div>
              <div class="ocr-edit-meta">
                <select class="ocr-edit-cat" data-val="${safeCat}">${catOptions.replace(`value="${safeCat}"`, `value="${safeCat}" selected`)}</select>
                <input class="ocr-edit-date" type="date" value="${escapeHtml(it.date)}" />
              </div>
            </div>
          </div>`;
        }
      )
      .join('');
    updateOcrSummary();
  }

  // ---------- Register Service Worker ----------
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // ---------- Mobile Soft-Keyboard Viewport Lift ----------
  function syncKeyboardViewport() {
    const vv = window.visualViewport;
    if (!vv) return;
    const layoutH = window.innerHeight || document.documentElement.clientHeight || 0;
    const rawOffset = Math.max(0, Math.round(layoutH - (vv.height + vv.offsetTop)));
    const kbOpen = layoutH - vv.height > 80;
    document.documentElement.style.setProperty('--kb-offset', `${kbOpen ? rawOffset : 0}px`);
    document.documentElement.style.setProperty('--vv-height', `${Math.round(vv.height)}px`);
    document.documentElement.classList.toggle('kb-open', kbOpen);
  }

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncKeyboardViewport);
    window.visualViewport.addEventListener('scroll', syncKeyboardViewport);
  }

  document.addEventListener('focusin', (e) => {
    const t = e.target;
    if (!t || !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    if (['checkbox', 'radio', 'file', 'button', 'submit'].includes(String(t.type || '').toLowerCase())) return;
    syncKeyboardViewport();
    setTimeout(() => {
      syncKeyboardViewport();
      if (window.innerWidth < 960 && document.activeElement === t) {
        try { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (_) {}
      }
    }, 150);
    setTimeout(() => {
      syncKeyboardViewport();
      if (window.innerWidth < 960 && document.activeElement === t) {
        try { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (_) {}
      }
    }, 360);
  });

  document.addEventListener('focusout', () => {
    setTimeout(syncKeyboardViewport, 130);
    setTimeout(syncKeyboardViewport, 320);
  });

  // ---------- Init ----------
  state.settings.theme = applyTheme(state.settings.theme);
  renderUserIdentity(state.cloud.user);
  syncKeyboardViewport();
  bindEvents();
  render();
  initCloud();
})();
