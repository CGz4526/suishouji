/**
 * 统一账号与个人资料前端组件（四应用共享：生活总控 / 随手记 / 念记）
 * 提供：头像渲染、自定义头像裁剪上传、昵称与个性签名编辑、四端同步改密、快捷跨应用切换
 */
(function (global) {
  'use strict';

  const AVATAR_PRESETS = [
    { value: 'https://gtworkout.top/assets/avatar-bubu.jpg', label: '香布布' },
    { value: 'https://gtworkout.top/assets/avatar-yier.jpg', label: '笨一二' },
    { value: '🏋️', label: '力量' },
    { value: '🔥', label: '燃脂' },
    { value: '⚡', label: '闪电' },
    { value: '🎯', label: '专注' },
    { value: '🌟', label: '星辰' },
    { value: '🌊', label: '海浪' },
    { value: '🏔️', label: '山峰' },
    { value: '🐱', label: '猫咪' },
  ];

  const APPS = [
    { id: 'home', name: '总控台', icon: '🌌', url: 'https://home.gtworkout.top' },
    { id: 'workout', name: '健身', icon: '🏋️', url: 'https://gtworkout.top' },
    { id: 'money', name: '随手记', icon: '🪙', url: 'https://money.gtworkout.top' },
    { id: 'todo', name: '念记', icon: '⚡', url: 'https://todo.gtworkout.top' },
  ];

  function resolveAvatarUrl(avatar) {
    const v = String(avatar || '').trim();
    if (!v) return '';
    if (v.startsWith('/assets/')) return `https://gtworkout.top${v}`;
    return v;
  }

  function isImageAvatar(avatar) {
    const v = resolveAvatarUrl(avatar);
    return Boolean(v && (v.startsWith('http://') || v.startsWith('https://') || v.startsWith('/u/') || v.startsWith('data:image/')));
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderAvatarHtml(user, sizePx = 32) {
    const name = (user && (user.displayName || user.username)) || 'cangyue';
    const raw = user && user.avatar ? String(user.avatar).trim() : '';
    const resolved = resolveAvatarUrl(raw);
    const style = `width:${sizePx}px;height:${sizePx}px;`;
    if (isImageAvatar(raw)) {
      return `<span class="ua-avatar" style="${style}"><img src="${escapeHtml(resolved)}" alt="${escapeHtml(name)}" /></span>`;
    }
    const label = raw || name.slice(0, 1).toUpperCase();
    return `<span class="ua-avatar ua-avatar-text" style="${style}font-size:${Math.round(sizePx * 0.48)}px">${escapeHtml(label)}</span>`;
  }

  function compressAvatarFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('读取图片失败'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('无法解析该图片'));
        img.onload = () => {
          const size = 256;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          const minSide = Math.min(img.width, img.height);
          const sx = Math.floor((img.width - minSide) / 2);
          const sy = Math.floor((img.height - minSide) / 2);
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          resolve(canvas.toDataURL('image/jpeg', 0.86));
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  function injectStyles() {
    if (document.getElementById('ua-modal-styles')) return;
    const style = document.createElement('style');
    style.id = 'ua-modal-styles';
    style.textContent = `
      .ua-avatar{display:inline-flex;align-items:center;justify-content:center;border-radius:50%;overflow:hidden;flex-shrink:0;background:rgba(99,102,241,0.16);border:1.5px solid rgba(128,128,128,0.22);user-select:none}
      .ua-avatar img{width:100%;height:100%;object-fit:cover;display:block}
      .ua-avatar-text{font-weight:700;line-height:1}
      .ua-backdrop{position:fixed;inset:0;z-index:9000;background:rgba(8,12,20,0.58);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:16px;animation:uaFade .18s ease}
      .ua-backdrop[hidden]{display:none!important}
      @keyframes uaFade{from{opacity:0}to{opacity:1}}
      .ua-modal{width:min(480px,100%);max-height:90dvh;overflow-y:auto;border-radius:22px;padding:22px;background:var(--surface,var(--bg-elevated,#181c26));color:var(--text,var(--ink-1,#f3f5f9));border:1px solid var(--border-strong,var(--glass-border-strong,rgba(148,163,184,0.22)));box-shadow:0 24px 60px rgba(0,0,0,0.38);font-family:inherit}
      .ua-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px}
      .ua-head h3{margin:0;font-size:1.08rem;font-weight:750;letter-spacing:-0.02em}
      .ua-close{width:32px;height:32px;border-radius:50%;border:1px solid rgba(148,163,184,0.24);background:transparent;color:inherit;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;font-size:15px}
      .ua-close:hover{background:rgba(148,163,184,0.14)}
      .ua-hero{display:flex;align-items:center;gap:14px;padding:14px;border-radius:16px;background:rgba(148,163,184,0.09);border:1px solid rgba(148,163,184,0.14);margin-bottom:16px}
      .ua-hero-meta{min-width:0;flex:1}
      .ua-hero-name{font-size:1rem;font-weight:750;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .ua-hero-sub{font-size:0.77rem;opacity:0.72;margin-top:2px}
      .ua-tabs{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;border-radius:12px;background:rgba(148,163,184,0.12);margin-bottom:16px}
      .ua-tab{border:none;background:transparent;color:inherit;opacity:0.72;padding:8px 12px;border-radius:9px;font-size:0.84rem;font-weight:650;cursor:pointer;transition:all .16s ease}
      .ua-tab.active{background:var(--accent,var(--todo,#2563eb));color:#fff;opacity:1}
      .ua-field{display:flex;flex-direction:column;gap:6px;margin-bottom:13px}
      .ua-field label{font-size:0.78rem;font-weight:650;opacity:0.78}
      .ua-input{width:100%;height:42px;padding:0 13px;border-radius:12px;border:1px solid rgba(148,163,184,0.28);background:rgba(148,163,184,0.08);color:inherit;font-size:0.9rem;outline:none;box-sizing:border-box}
      .ua-input:focus{border-color:var(--accent,var(--todo,#3b82f6))}
      .ua-presets{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}
      .ua-preset-btn{width:40px;height:40px;border-radius:50%;border:2px solid transparent;background:rgba(148,163,184,0.12);padding:0;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;overflow:hidden;font-size:18px;transition:transform .14s ease,border-color .14s ease}
      .ua-preset-btn img{width:100%;height:100%;object-fit:cover}
      .ua-preset-btn.active{border-color:var(--accent,var(--todo,#3b82f6));transform:scale(1.06)}
      .ua-upload-row{display:flex;align-items:center;gap:10px;margin-top:8px}
      .ua-btn{height:40px;padding:0 16px;border-radius:12px;border:none;font-size:0.86rem;font-weight:650;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;transition:opacity .15s ease,transform .12s ease}
      .ua-btn:active{transform:scale(0.97)}
      .ua-btn:disabled{opacity:0.5;cursor:wait}
      .ua-btn-primary{background:var(--accent,var(--todo,#2563eb));color:#fff;width:100%}
      .ua-btn-ghost{background:rgba(148,163,184,0.14);color:inherit}
      .ua-btn-danger{background:rgba(239,68,68,0.14);color:#ef4444}
      .ua-msg{font-size:0.8rem;min-height:18px;margin-bottom:10px}
      .ua-msg.err{color:#ef4444}
      .ua-msg.ok{color:#10b981}
      .ua-apps{margin-top:16px;padding-top:14px;border-top:1px solid rgba(148,163,184,0.18)}
      .ua-apps-title{font-size:0.75rem;font-weight:650;opacity:0.65;margin-bottom:8px}
      .ua-apps-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
      .ua-app-link{display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 4px;border-radius:12px;text-decoration:none;color:inherit;background:rgba(148,163,184,0.09);border:1px solid rgba(148,163,184,0.12);font-size:0.74rem;font-weight:600;transition:background .15s ease}
      .ua-app-link:hover{background:rgba(148,163,184,0.18)}
      .ua-app-link.current{border-color:var(--accent,var(--todo,#3b82f6));background:rgba(59,130,246,0.12)}
      .ua-footer-row{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:14px;padding-top:12px;border-top:1px solid rgba(148,163,184,0.16)}
      @media (max-width: 767px){
        .ua-input{font-size:16px}
      }
      @media (max-width: 520px){
        .ua-backdrop{align-items:flex-end;padding:0}
        .ua-modal{border-radius:24px 24px 0 0;max-height:92dvh;padding:18px 16px calc(20px + env(safe-area-inset-bottom,0px))}
      }
      :root.ua-kb-open .ua-backdrop{align-items:flex-end!important;padding-bottom:var(--ua-kb-offset,0px)!important}
      :root.ua-kb-open .ua-modal{max-height:calc(var(--ua-vv-height,92dvh) - 12px)!important}
    `;
    document.head.appendChild(style);
  }

  function createAccountModal(options = {}) {
    injectStyles();
    const currentAppId = options.currentAppId || 'home';
    const getToken = options.getToken || (() => '');
    const setToken = options.setToken || (() => {});
    const onUserUpdated = options.onUserUpdated || (() => {});
    const onLogout = options.onLogout || (() => {});
    const onToast = options.onToast || (() => {});

    let currentUser = null;
    let draftAvatar = '';
    let activePanel = 'profile'; // 'profile' | 'password'

    const backdrop = document.createElement('div');
    backdrop.className = 'ua-backdrop';
    backdrop.hidden = true;
    backdrop.innerHTML = `
      <div class="ua-modal" role="dialog" aria-modal="true" aria-label="个人资料与统一账号">
        <div class="ua-head">
          <h3>个人资料与统一账号</h3>
          <button type="button" class="ua-close" data-ua-close aria-label="关闭">✕</button>
        </div>

        <div class="ua-hero">
          <div id="uaHeroAvatar"></div>
          <div class="ua-hero-meta">
            <div id="uaHeroName" class="ua-hero-name">香布布</div>
            <div id="uaHeroSub" class="ua-hero-sub">@cangyue · 四应用统一账号</div>
          </div>
        </div>

        <div class="ua-tabs">
          <button type="button" class="ua-tab active" data-ua-tab="profile">个性资料</button>
          <button type="button" class="ua-tab" data-ua-tab="password">修改密码</button>
        </div>

        <form id="uaProfileForm">
          <div class="ua-field">
            <label>头像（支持上传自定义照片或选预设）</label>
            <div class="ua-presets" id="uaPresets"></div>
            <div class="ua-upload-row">
              <label class="ua-btn ua-btn-ghost" style="height:34px;padding:0 12px;font-size:0.78rem;cursor:pointer">
                📷 上传本地头像
                <input id="uaAvatarFile" type="file" accept="image/jpeg,image/png,image/webp" hidden />
              </label>
              <span id="uaUploadHint" style="font-size:0.74rem;opacity:0.65">自动裁剪为 256×256 并同步至四端</span>
            </div>
          </div>

          <div class="ua-field">
            <label for="uaDisplayName">昵称</label>
            <input id="uaDisplayName" class="ua-input" type="text" maxlength="32" placeholder="输入显示昵称" required />
          </div>

          <div class="ua-field">
            <label for="uaBio">个性签名</label>
            <input id="uaBio" class="ua-input" type="text" maxlength="80" placeholder="写一句给自己看的话…" />
          </div>

          <div id="uaProfileMsg" class="ua-msg"></div>
          <button type="submit" id="uaProfileSaveBtn" class="ua-btn ua-btn-primary">保存资料（同步四应用）</button>
        </form>

        <form id="uaPwdForm" hidden>
          <div class="ua-field">
            <label for="uaCurPwd">当前密码</label>
            <input id="uaCurPwd" class="ua-input" type="password" autocomplete="current-password" placeholder="请输入当前密码" required />
          </div>
          <div class="ua-field">
            <label for="uaNewPwd">新密码（至少 6 位）</label>
            <input id="uaNewPwd" class="ua-input" type="password" autocomplete="new-password" minlength="6" placeholder="请输入新密码" required />
          </div>
          <div class="ua-field">
            <label for="uaConfirmPwd">确认新密码</label>
            <input id="uaConfirmPwd" class="ua-input" type="password" autocomplete="new-password" minlength="6" placeholder="再次输入新密码" required />
          </div>
          <div id="uaPwdMsg" class="ua-msg"></div>
          <button type="submit" id="uaPwdSaveBtn" class="ua-btn ua-btn-primary">更新统一密码（四应用生效）</button>
        </form>

        <div class="ua-apps">
          <div class="ua-apps-title">统一账号已覆盖应用</div>
          <div class="ua-apps-grid">
            ${APPS.map(
              (a) =>
                `<a href="${a.url}" class="ua-app-link${a.id === currentAppId ? ' current' : ''}" ${a.id === currentAppId ? '' : 'target="_blank" rel="noopener"'}>
                  <span style="font-size:1.15rem">${a.icon}</span>
                  <span>${a.name}</span>
                </a>`
            ).join('')}
          </div>
        </div>

        <div class="ua-footer-row">
          <span style="font-size:0.74rem;opacity:0.65">登录状态在 *.gtworkout.top 下自动共享</span>
          <button type="button" id="uaLogoutBtn" class="ua-btn ua-btn-danger" style="height:34px;padding:0 13px;font-size:0.78rem">退出登录</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const q = (sel) => backdrop.querySelector(sel);

    async function accountFetch(url, opts = {}) {
      const headers = { ...(opts.headers || {}) };
      const tk = getToken();
      if (tk) headers.Authorization = `Bearer ${tk}`;
      if (opts.body && typeof opts.body === 'object') {
        headers['Content-Type'] = 'application/json';
        opts.body = JSON.stringify(opts.body);
      }
      const res = await fetch(url, { ...opts, headers, credentials: 'same-origin' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `请求失败 (${res.status})`);
      return data;
    }

    function syncPreview() {
      const previewUser = {
        ...(currentUser || { username: 'cangyue' }),
        displayName: q('#uaDisplayName').value.trim() || (currentUser && currentUser.username) || 'cangyue',
        avatar: draftAvatar,
        bio: q('#uaBio').value.trim(),
      };
      q('#uaHeroAvatar').innerHTML = renderAvatarHtml(previewUser, 54);
      q('#uaHeroName').textContent = previewUser.displayName;
      q('#uaHeroSub').textContent = `@${previewUser.username}${previewUser.bio ? ` · ${previewUser.bio}` : ' · 四应用统一账号'}`;

      q('#uaPresets').innerHTML = AVATAR_PRESETS.map((p) => {
        const active = draftAvatar === p.value || resolveAvatarUrl(draftAvatar) === resolveAvatarUrl(p.value);
        const inner = isImageAvatar(p.value)
          ? `<img src="${escapeHtml(resolveAvatarUrl(p.value))}" alt="${escapeHtml(p.label)}" />`
          : escapeHtml(p.value);
        return `<button type="button" class="ua-preset-btn${active ? ' active' : ''}" data-preset="${escapeHtml(p.value)}" title="${escapeHtml(p.label)}">${inner}</button>`;
      }).join('');
    }

    function switchPanel(tab) {
      activePanel = tab;
      backdrop.querySelectorAll('[data-ua-tab]').forEach((b) => b.classList.toggle('active', b.dataset.uaTab === tab));
      q('#uaProfileForm').hidden = tab !== 'profile';
      q('#uaPwdForm').hidden = tab !== 'password';
      q('#uaProfileMsg').textContent = '';
      q('#uaPwdMsg').textContent = '';
    }

    function syncUaViewport() {
      const vv = window.visualViewport;
      if (!vv) return;
      const layoutH = window.innerHeight || document.documentElement.clientHeight || 0;
      const rawOffset = Math.max(0, Math.round(layoutH - (vv.height + vv.offsetTop)));
      const kbOpen = layoutH - vv.height > 80;
      document.documentElement.style.setProperty('--ua-kb-offset', `${kbOpen ? rawOffset : 0}px`);
      document.documentElement.style.setProperty('--ua-vv-height', `${Math.round(vv.height)}px`);
      document.documentElement.classList.toggle('ua-kb-open', kbOpen && !backdrop.hidden);
    }

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', syncUaViewport);
      window.visualViewport.addEventListener('scroll', syncUaViewport);
    }

    backdrop.addEventListener('focusin', (e) => {
      const t = e.target;
      if (!t || !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (['file', 'checkbox', 'radio'].includes(String(t.type || '').toLowerCase())) return;
      syncUaViewport();
      setTimeout(() => {
        syncUaViewport();
        if (window.innerWidth < 768 && document.activeElement === t) {
          try { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (_) {}
        }
      }, 150);
      setTimeout(() => {
        syncUaViewport();
        if (window.innerWidth < 768 && document.activeElement === t) {
          try { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (_) {}
        }
      }, 360);
    });

    backdrop.addEventListener('focusout', () => {
      setTimeout(syncUaViewport, 140);
      setTimeout(syncUaViewport, 320);
    });

    function open(user, initialTab = 'profile') {
      currentUser = user || { username: 'cangyue', displayName: '香布布', avatar: '', bio: '' };
      draftAvatar = currentUser.avatar || '';
      q('#uaDisplayName').value = currentUser.displayName || '';
      q('#uaBio').value = currentUser.bio || '';
      q('#uaCurPwd').value = '';
      q('#uaNewPwd').value = '';
      q('#uaConfirmPwd').value = '';
      switchPanel(initialTab);
      syncPreview();
      backdrop.hidden = false;
      syncUaViewport();
    }

    function close() {
      backdrop.hidden = true;
      document.documentElement.classList.remove('ua-kb-open');
      document.documentElement.style.setProperty('--ua-kb-offset', '0px');
    }

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop || e.target.closest('[data-ua-close]')) close();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !backdrop.hidden) close();
    });

    backdrop.querySelectorAll('[data-ua-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchPanel(btn.dataset.uaTab));
    });

    q('#uaPresets').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-preset]');
      if (!btn) return;
      draftAvatar = btn.dataset.preset;
      syncPreview();
    });

    q('#uaDisplayName').addEventListener('input', syncPreview);
    q('#uaBio').addEventListener('input', syncPreview);

    q('#uaAvatarFile').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      const hint = q('#uaUploadHint');
      const msg = q('#uaProfileMsg');
      msg.textContent = '';
      hint.textContent = '正在裁剪并上传头像…';
      try {
        const dataUrl = await compressAvatarFile(file);
        const res = await accountFetch('/api/account/avatar', {
          method: 'POST',
          body: { dataUrl },
        });
        draftAvatar = res.avatar || draftAvatar;
        if (res.user) {
          currentUser = res.user;
          onUserUpdated(res.user);
        }
        syncPreview();
        hint.textContent = '✅ 新头像已上传并同步四端';
        onToast('头像已更新并同步至四应用');
      } catch (err) {
        hint.textContent = '上传失败，请换一张图片重试';
        msg.className = 'ua-msg err';
        msg.textContent = err.message || '头像上传失败';
      }
    });

    q('#uaProfileForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = q('#uaProfileSaveBtn');
      const msg = q('#uaProfileMsg');
      btn.disabled = true;
      msg.textContent = '';
      try {
        const res = await accountFetch('/api/account/profile', {
          method: 'PUT',
          body: {
            displayName: q('#uaDisplayName').value.trim(),
            avatar: draftAvatar,
            bio: q('#uaBio').value.trim(),
          },
        });
        currentUser = res.user;
        onUserUpdated(res.user);
        msg.className = 'ua-msg ok';
        msg.textContent = '✅ 资料已保存并同步至全部应用';
        onToast('个人资料已保存并同步');
        setTimeout(() => close(), 650);
      } catch (err) {
        msg.className = 'ua-msg err';
        msg.textContent = err.message || '保存失败';
      } finally {
        btn.disabled = false;
      }
    });

    q('#uaPwdForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const cur = q('#uaCurPwd').value;
      const next = q('#uaNewPwd').value;
      const confirm = q('#uaConfirmPwd').value;
      const msg = q('#uaPwdMsg');
      if (next !== confirm) {
        msg.className = 'ua-msg err';
        msg.textContent = '两次输入的新密码不一致';
        return;
      }
      const btn = q('#uaPwdSaveBtn');
      btn.disabled = true;
      msg.textContent = '';
      try {
        const res = await accountFetch('/api/account/password', {
          method: 'POST',
          body: { currentPassword: cur, newPassword: next },
        });
        if (res.token) setToken(res.token);
        if (res.user) {
          currentUser = res.user;
          onUserUpdated(res.user);
        }
        q('#uaCurPwd').value = '';
        q('#uaNewPwd').value = '';
        q('#uaConfirmPwd').value = '';
        msg.className = 'ua-msg ok';
        msg.textContent = '✅ 密码已更新，四个应用已同步生效';
        onToast('统一密码已更新');
        setTimeout(() => close(), 900);
      } catch (err) {
        msg.className = 'ua-msg err';
        msg.textContent = err.message || '修改密码失败';
      } finally {
        btn.disabled = false;
      }
    });

    q('#uaLogoutBtn').addEventListener('click', async () => {
      try {
        await accountFetch('/api/account/logout', { method: 'POST' });
      } catch (_) {
        // ignore
      }
      setToken('');
      close();
      onLogout();
    });

    return {
      open,
      close,
      setUser(u) {
        currentUser = u;
      },
    };
  }

  global.UnifiedAccountUI = {
    APPS,
    AVATAR_PRESETS,
    resolveAvatarUrl,
    isImageAvatar,
    renderAvatarHtml,
    createAccountModal,
  };
})(window);
