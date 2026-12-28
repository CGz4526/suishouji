/**
 * 统一账号与个性化资料模块（四应用共享：gtworkout / home / money / todo）
 *
 * 特性：
 *  1. 零 npm 依赖，使用 Node 内置 crypto.scryptSync + HMAC-SHA256
 *  2. 生产环境共用 /var/www/shared-account/（account.json + secret.key + avatars/）
 *     本地开发无 /var/www 时自动回退到 <appRoot>/data/shared-account/
 *  3. 在 *.gtworkout.top 下签发 Domain=.gtworkout.top 的 HttpOnly SSO Cookie (gtw_sso)，
 *     登录一次即可无缝通行 home / money / todo 三端，并与 gtworkout.top 保持同步
 *  4. 资料（昵称、头像、签名）与密码修改自动同步至 GTworkout PostgreSQL (app_user)
 *  5. 密码绝不以明文存储、不入 Git、不输出日志
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');

const SSO_COOKIE_NAME = 'gtw_sso';
const TOKEN_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 days
const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB

const ALLOWED_ORIGINS = new Set([
  'https://gtworkout.top',
  'https://www.gtworkout.top',
  'https://home.gtworkout.top',
  'https://money.gtworkout.top',
  'https://todo.gtworkout.top',
  'http://127.0.0.1:5173',
  'http://localhost:5173',
  'http://127.0.0.1:3001',
  'http://localhost:3001',
  'http://127.0.0.1:3002',
  'http://localhost:3002',
  'http://127.0.0.1:3003',
  'http://localhost:3003',
]);

const AVATAR_MIMES = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const EXT_TO_MIME = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hex] = parts;
  try {
    const derived = crypto.scryptSync(String(password || ''), salt, 64).toString('hex');
    return safeEqual(derived, hex);
  } catch (_) {
    return false;
  }
}

function normalizeUsername(input) {
  return String(input || '').trim().toLowerCase();
}

function parseCookies(req) {
  const raw = String((req && req.headers && req.headers.cookie) || '');
  const out = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      try {
        out[k] = decodeURIComponent(v);
      } catch (_) {
        out[k] = v;
      }
    }
  }
  return out;
}

function getClientIp(req) {
  const xff = String((req.headers && req.headers['x-forwarded-for']) || '').split(',')[0].trim();
  return xff || (req.socket && req.socket.remoteAddress) || 'unknown';
}

function resolveAccountDir(appRoot) {
  const explicit = String(process.env.SHARED_ACCOUNT_DIR || '').trim();
  if (explicit) return explicit;
  if (process.platform !== 'win32' && fs.existsSync('/var/www')) {
    return '/var/www/shared-account';
  }
  return path.join(appRoot, 'data', 'shared-account');
}

function createUnifiedAuth(options = {}) {
  const appRoot = options.appRoot || __dirname;
  const fallbackPassword = String(options.fallbackPassword || '').trim();
  const fallbackUsername = normalizeUsername(options.fallbackUsername || process.env.APP_USERNAME || 'cangyue') || 'cangyue';
  const workoutDbContainer = String(options.workoutDbContainer || process.env.WORKOUT_DB_CONTAINER || 'workout-prod-db-1').trim();
  const workoutDbUser = String(options.workoutDbUser || process.env.WORKOUT_DB_USER || 'workout').trim();
  const workoutDbName = String(options.workoutDbName || process.env.WORKOUT_DB_NAME || 'workout').trim();

  const accountDir = resolveAccountDir(appRoot);
  const avatarsDir = path.join(accountDir, 'avatars');
  const accountFile = path.join(accountDir, 'account.json');
  const secretFile = path.join(accountDir, 'secret.key');

  fs.mkdirSync(avatarsDir, { recursive: true });

  const loginAttempts = new Map(); // ip -> { count, lockedUntil }

  function writeAtomic(filePath, text, mode) {
    const tmp = `${filePath}.tmp.${process.pid}.${Date.now()}`;
    fs.writeFileSync(tmp, text, { encoding: 'utf8', mode });
    fs.renameSync(tmp, filePath);
  }

  function getSecret() {
    const envSecret = String(process.env.SHARED_TOKEN_SECRET || '').trim();
    if (envSecret) return envSecret;
    try {
      if (fs.existsSync(secretFile)) {
        const s = fs.readFileSync(secretFile, 'utf8').trim();
        if (s.length >= 32) return s;
      }
    } catch (_) {
      // ignore
    }
    const generated = crypto.randomBytes(48).toString('hex');
    try {
      writeAtomic(secretFile, generated + '\n', 0o600);
    } catch (_) {
      // ignore if read-only
    }
    return generated;
  }

  function defaultAccount() {
    return {
      version: 1,
      username: fallbackUsername,
      passwordHash: fallbackPassword ? hashPassword(fallbackPassword) : '',
      displayName: '香布布',
      avatar: 'https://gtworkout.top/assets/avatar-bubu.jpg',
      bio: '保持节奏，认真生活',
      tokenVersion: 1,
      updatedAt: Date.now(),
    };
  }

  function loadAccount() {
    try {
      if (fs.existsSync(accountFile)) {
        const parsed = JSON.parse(fs.readFileSync(accountFile, 'utf8'));
        if (parsed && typeof parsed === 'object' && parsed.username) {
          return {
            version: 1,
            username: normalizeUsername(parsed.username) || fallbackUsername,
            passwordHash: String(parsed.passwordHash || ''),
            displayName: String(parsed.displayName || '').trim() || '香布布',
            avatar: String(parsed.avatar || '').trim(),
            bio: String(parsed.bio || '').trim(),
            tokenVersion: Number(parsed.tokenVersion || 1),
            updatedAt: Number(parsed.updatedAt || Date.now()),
          };
        }
      }
    } catch (_) {
      // ignore
    }
    const acc = defaultAccount();
    try {
      writeAtomic(accountFile, JSON.stringify(acc, null, 2), 0o600);
    } catch (_) {
      // ignore
    }
    return acc;
  }

  function saveAccount(acc) {
    const next = {
      version: 1,
      username: normalizeUsername(acc.username) || fallbackUsername,
      passwordHash: String(acc.passwordHash || ''),
      displayName: String(acc.displayName || '').trim().slice(0, 32) || acc.username,
      avatar: String(acc.avatar || '').trim().slice(0, 64),
      bio: String(acc.bio || '').trim().slice(0, 80),
      tokenVersion: Number(acc.tokenVersion || 1),
      updatedAt: Date.now(),
    };
    writeAtomic(accountFile, JSON.stringify(next, null, 2), 0o600);
    return next;
  }

  function publicUser(acc) {
    return {
      username: acc.username,
      displayName: acc.displayName || acc.username,
      avatar: acc.avatar || '',
      bio: acc.bio || '',
      updatedAt: acc.updatedAt || 0,
    };
  }

  function isPasswordRequired(acc) {
    const a = acc || loadAccount();
    return Boolean(a.passwordHash || fallbackPassword);
  }

  function createToken(acc) {
    const a = acc || loadAccount();
    const secret = getSecret();
    const payload = Buffer.from(
      JSON.stringify({
        u: a.username,
        tv: a.tokenVersion || 1,
        iat: Date.now(),
        exp: Date.now() + TOKEN_TTL_MS,
      })
    ).toString('base64url');
    const sig = crypto.createHmac('sha256', secret).update(`u1.${payload}`).digest('base64url');
    return `u1.${payload}.${sig}`;
  }

  function verifyToken(token, acc) {
    const a = acc || loadAccount();
    if (!isPasswordRequired(a)) return true;
    if (!token || typeof token !== 'string') return false;
    const parts = token.split('.');
    if (parts.length !== 3 || parts[0] !== 'u1') return false;
    const [, payload, sig] = parts;
    const secret = getSecret();
    const expected = crypto.createHmac('sha256', secret).update(`u1.${payload}`).digest('base64url');
    if (!safeEqual(sig, expected)) return false;
    try {
      const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      if (Number(data.exp) <= Date.now()) return false;
      if (normalizeUsername(data.u) !== a.username) return false;
      if (Number(data.tv || 1) !== Number(a.tokenVersion || 1)) return false;
      return true;
    } catch (_) {
      return false;
    }
  }

  function isRequestAuthed(req) {
    const acc = loadAccount();
    if (!isPasswordRequired(acc)) return true;
    const authHeader = String((req.headers && req.headers.authorization) || '');
    if (authHeader.toLowerCase().startsWith('bearer ')) {
      if (verifyToken(authHeader.slice(7).trim(), acc)) return true;
    }
    const cookies = parseCookies(req);
    if (cookies[SSO_COOKIE_NAME] && verifyToken(cookies[SSO_COOKIE_NAME], acc)) {
      return true;
    }
    return false;
  }

  function isGtworkoutDomain(req) {
    const host = String((req.headers && req.headers.host) || '').toLowerCase().split(':')[0];
    return host === 'gtworkout.top' || host.endsWith('.gtworkout.top');
  }

  function buildSsoCookie(req, token, maxAgeSeconds) {
    const domainHost = isGtworkoutDomain(req);
    const isSecure =
      domainHost || String((req.headers && req.headers['x-forwarded-proto']) || '').toLowerCase() === 'https';
    const domainPart = domainHost ? '; Domain=.gtworkout.top' : '';
    const securePart = isSecure ? '; Secure' : '';
    return `${SSO_COOKIE_NAME}=${encodeURIComponent(token || '')}${domainPart}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; SameSite=Lax${securePart}`;
  }

  function getCorsHeaders(req) {
    const origin = String((req.headers && req.headers.origin) || '').trim();
    if (!origin || !ALLOWED_ORIGINS.has(origin)) return {};
    return {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      Vary: 'Origin',
    };
  }

  function sendJson(res, status, data, req, extraHeaders = {}) {
    const body = JSON.stringify(data);
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...getCorsHeaders(req),
      ...extraHeaders,
      'Content-Length': Buffer.byteLength(body),
    });
    res.end(body);
  }

  function readJsonBody(req, maxBytes = 4 * 1024 * 1024) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      let total = 0;
      req.on('data', (chunk) => {
        total += chunk.length;
        if (total > maxBytes) {
          reject(Object.assign(new Error('请求体过大'), { status: 413 }));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        try {
          const text = Buffer.concat(chunks).toString('utf8');
          resolve(text ? JSON.parse(text) : {});
        } catch (_) {
          reject(Object.assign(new Error('JSON 格式错误'), { status: 400 }));
        }
      });
      req.on('error', reject);
    });
  }

  // ---------- 同步至 GTworkout PostgreSQL (app_user) ----------
  function execPsql(sql, vars = {}) {
    return new Promise((resolve) => {
      if (process.platform === 'win32') {
        resolve(false);
        return;
      }
      const args = [
        'exec',
        '-i',
        workoutDbContainer,
        'psql',
        '-U',
        workoutDbUser,
        '-d',
        workoutDbName,
        '-v',
        'ON_ERROR_STOP=1',
      ];
      for (const [k, v] of Object.entries(vars)) {
        args.push('-v', `${k}=${v}`);
      }
      const child = execFile('docker', args, { timeout: 6000 }, (err) => {
        resolve(!err);
      });
      child.stdin.write(sql);
      child.stdin.end();
    });
  }

  function hashBcryptViaPython(password) {
    return new Promise((resolve) => {
      if (process.platform === 'win32') {
        resolve(null);
        return;
      }
      const pyCode =
        'import sys, bcrypt; pw=sys.stdin.buffer.read(); print(bcrypt.hashpw(pw, bcrypt.gensalt(rounds=10, prefix=b"2a")).decode("ascii"))';
      const child = execFile('python3', ['-c', pyCode], { timeout: 6000 }, (err, stdout) => {
        if (err) {
          resolve(null);
          return;
        }
        const h = String(stdout || '').trim();
        resolve(h.startsWith('$2a$') || h.startsWith('$2b$') ? h : null);
      });
      child.stdin.write(Buffer.from(String(password), 'utf8'));
      child.stdin.end();
    });
  }

  async function syncProfileToWorkoutPg(acc) {
    const avForPg = String(acc.avatar || '').trim().slice(0, 64);
    const dnForPg = String(acc.displayName || '').trim().slice(0, 32);
    await execPsql(
      "UPDATE public.app_user SET display_name = NULLIF(:'dn', ''), avatar = NULLIF(:'av', '') WHERE normalized_username = :'u';\n",
      { u: acc.username, dn: dnForPg, av: avForPg }
    );
  }

  async function syncPasswordToWorkoutPg(username, newPassword) {
    const bcryptHash = await hashBcryptViaPython(newPassword);
    if (!bcryptHash) return false;
    return execPsql(
      "UPDATE public.app_user SET password_hash = :'ph' WHERE normalized_username = :'u';\n",
      { u: username, ph: bcryptHash }
    );
  }

  function checkRateLimit(ip) {
    const rec = loginAttempts.get(ip);
    if (!rec) return 0;
    if (rec.lockedUntil > Date.now()) {
      return Math.ceil((rec.lockedUntil - Date.now()) / 1000);
    }
    return 0;
  }

  function recordFailure(ip) {
    const rec = loginAttempts.get(ip) || { count: 0, lockedUntil: 0 };
    rec.count += 1;
    if (rec.count >= 8) {
      rec.lockedUntil = Date.now() + 60 * 1000;
      rec.count = 0;
    }
    loginAttempts.set(ip, rec);
  }

  function clearFailure(ip) {
    loginAttempts.delete(ip);
  }

  function verifyCredentials(usernameInput, passwordInput, acc) {
    const a = acc || loadAccount();
    if (!isPasswordRequired(a)) return true;
    const u = normalizeUsername(usernameInput);
    // 兼容仅传密码的旧客户端，但若提供了用户名则必须匹配统一账号
    if (u && u !== a.username) return false;
    if (a.passwordHash) {
      return verifyPassword(passwordInput, a.passwordHash);
    }
    return fallbackPassword ? safeEqual(passwordInput, fallbackPassword) : true;
  }

  function serveAvatar(req, res, pathname) {
    const m = pathname.match(/^\/u\/([a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp))$/);
    if (!m) return false;
    const filePath = path.join(avatarsDir, m[1]);
    if (!filePath.startsWith(avatarsDir) || !fs.existsSync(filePath)) {
      res.writeHead(404);
      res.end('Not Found');
      return true;
    }
    const ext = path.extname(filePath).toLowerCase();
    const buf = fs.readFileSync(filePath);
    res.writeHead(200, {
      'Content-Type': EXT_TO_MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Access-Control-Allow-Origin': '*',
      'X-Content-Type-Options': 'nosniff',
      'Content-Length': buf.length,
    });
    res.end(buf);
    return true;
  }

  async function handleAccountRoutes(req, res, pathname, method) {
    // 静态头像文件 /u/<filename>
    if (pathname.startsWith('/u/') && (method === 'GET' || method === 'HEAD')) {
      return serveAvatar(req, res, pathname);
    }

    const isAccountPath =
      pathname.startsWith('/api/account/') ||
      pathname === '/api/auth/login' ||
      pathname === '/api/auth/logout' ||
      pathname === '/api/auth/status' ||
      pathname === '/api/login' ||
      pathname === '/api/logout';

    if (!isAccountPath) return false;

    // CORS Preflight
    if (method === 'OPTIONS') {
      res.writeHead(204, {
        ...getCorsHeaders(req),
        'Access-Control-Max-Age': '86400',
      });
      res.end();
      return true;
    }

    // 1. 当前账号与鉴权状态
    if ((pathname === '/api/account/me' || pathname === '/api/auth/status') && method === 'GET') {
      const acc = loadAccount();
      const authed = isRequestAuthed(req);
      sendJson(
        res,
        200,
        {
          ok: true,
          passwordRequired: isPasswordRequired(acc),
          authRequired: isPasswordRequired(acc),
          authenticated: authed,
          user: authed ? publicUser(acc) : null,
        },
        req
      );
      return true;
    }

    // 2. 统一登录（支持 /api/account/login, /api/auth/login, /api/login）
    if (
      (pathname === '/api/account/login' || pathname === '/api/auth/login' || pathname === '/api/login') &&
      method === 'POST'
    ) {
      const ip = getClientIp(req);
      const waitSec = checkRateLimit(ip);
      if (waitSec > 0) {
        sendJson(res, 429, { ok: false, error: `尝试过多，请 ${waitSec} 秒后再试` }, req);
        return true;
      }

      const body = await readJsonBody(req, 32 * 1024);
      const acc = loadAccount();
      const inputUser = body.username !== undefined ? String(body.username) : '';
      const inputPw = String(body.password || '');

      if (isPasswordRequired(acc)) {
        if (inputUser && normalizeUsername(inputUser) !== acc.username) {
          recordFailure(ip);
          sendJson(res, 401, { ok: false, error: '用户名或密码不正确' }, req);
          return true;
        }
        if (!verifyCredentials(inputUser || acc.username, inputPw, acc)) {
          recordFailure(ip);
          sendJson(res, 401, { ok: false, error: '用户名或密码不正确' }, req);
          return true;
        }
      }

      clearFailure(ip);
      const token = createToken(acc);
      const cookie = buildSsoCookie(req, token, Math.floor(TOKEN_TTL_MS / 1000));
      sendJson(
        res,
        200,
        {
          ok: true,
          authRequired: isPasswordRequired(acc),
          token,
          user: publicUser(acc),
        },
        req,
        { 'Set-Cookie': cookie }
      );
      return true;
    }

    // 3. 统一退出登录（清除 .gtworkout.top 跨站 SSO Cookie）
    if (
      (pathname === '/api/account/logout' || pathname === '/api/auth/logout' || pathname === '/api/logout') &&
      method === 'POST'
    ) {
      const clearCookie = buildSsoCookie(req, '', 0);
      sendJson(res, 200, { ok: true }, req, { 'Set-Cookie': clearCookie });
      return true;
    }

    // 以下接口需要已登录
    if (!isRequestAuthed(req)) {
      sendJson(res, 401, { ok: false, error: '请先登录统一账号' }, req);
      return true;
    }

    // 4. 修改个人资料（昵称、头像、个性签名）
    if (pathname === '/api/account/profile' && (method === 'PUT' || method === 'POST')) {
      const body = await readJsonBody(req, 64 * 1024);
      const acc = loadAccount();

      if (body.displayName !== undefined) {
        const dn = String(body.displayName || '').trim();
        if (dn.length > 32) {
          sendJson(res, 422, { ok: false, error: '昵称最多 32 个字符' }, req);
          return true;
        }
        acc.displayName = dn || acc.username;
      }
      if (body.avatar !== undefined) {
        const av = String(body.avatar || '').trim();
        if (av.length > 64) {
          sendJson(res, 422, { ok: false, error: '头像地址过长' }, req);
          return true;
        }
        acc.avatar = av;
      }
      if (body.bio !== undefined) {
        const bio = String(body.bio || '').trim();
        if (bio.length > 80) {
          sendJson(res, 422, { ok: false, error: '个性签名最多 80 个字符' }, req);
          return true;
        }
        acc.bio = bio;
      }

      const saved = saveAccount(acc);
      if (body.skipWorkoutSync !== true) {
        await syncProfileToWorkoutPg(saved);
      }
      sendJson(res, 200, { ok: true, user: publicUser(saved) }, req);
      return true;
    }

    // 5. 上传自定义头像图片（自动裁剪为短链接，兼容四应用）
    if (pathname === '/api/account/avatar' && method === 'POST') {
      const body = await readJsonBody(req, 4 * 1024 * 1024);
      const dataUrl = String(body.dataUrl || '').trim();
      const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\r\n]+)$/);
      if (!match) {
        sendJson(res, 400, { ok: false, error: '仅支持 JPG / PNG / WebP 图片格式' }, req);
        return true;
      }
      const ext = AVATAR_MIMES[match[1].toLowerCase()];
      const buf = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
      if (!buf.length || buf.length > MAX_AVATAR_BYTES) {
        sendJson(res, 413, { ok: false, error: '头像图片不能超过 2 MB' }, req);
        return true;
      }

      const acc = loadAccount();
      const fileId = `a_${crypto.randomBytes(4).toString('hex')}.${ext}`;
      const absPath = path.join(avatarsDir, fileId);
      fs.writeFileSync(absPath, buf);

      // 清理该用户旧头像文件，只保留最近 3 张
      try {
        const files = fs
          .readdirSync(avatarsDir)
          .filter((f) => f.startsWith('a_'))
          .map((f) => ({ name: f, mtime: fs.statSync(path.join(avatarsDir, f)).mtimeMs }))
          .sort((a, b) => b.mtime - a.mtime);
        for (const old of files.slice(3)) {
          fs.unlinkSync(path.join(avatarsDir, old.name));
        }
      } catch (_) {
        // ignore cleanup
      }

      const avatarUrl = isGtworkoutDomain(req)
        ? `https://home.gtworkout.top/u/${fileId}`
        : `/u/${fileId}`;

      acc.avatar = avatarUrl;
      const saved = saveAccount(acc);
      if (body.skipWorkoutSync !== true) {
        await syncProfileToWorkoutPg(saved);
      }
      sendJson(res, 200, { ok: true, avatar: avatarUrl, user: publicUser(saved) }, req);
      return true;
    }

    // 6. 统一修改密码（同步更新共享存储 + GTworkout PostgreSQL）
    if (pathname === '/api/account/password' && method === 'POST') {
      const body = await readJsonBody(req, 32 * 1024);
      const currentPassword = String(body.currentPassword || '');
      const newPassword = String(body.newPassword || '');
      if (newPassword.length < 6 || Buffer.byteLength(newPassword, 'utf8') > 72) {
        sendJson(res, 422, { ok: false, error: '新密码长度需在 6～72 个字符之间' }, req);
        return true;
      }

      const acc = loadAccount();
      if (isPasswordRequired(acc) && !verifyCredentials(acc.username, currentPassword, acc)) {
        sendJson(res, 400, { ok: false, error: '当前密码不正确' }, req);
        return true;
      }

      acc.passwordHash = hashPassword(newPassword);
      acc.tokenVersion = Number(acc.tokenVersion || 1) + 1;
      const saved = saveAccount(acc);
      if (body.skipWorkoutSync !== true) {
        await syncPasswordToWorkoutPg(saved.username, newPassword);
      }

      // 为当前设备续签新 Token，避免改密后立刻把自己踢掉
      const freshToken = createToken(saved);
      const cookie = buildSsoCookie(req, freshToken, Math.floor(TOKEN_TTL_MS / 1000));
      sendJson(
        res,
        200,
        { ok: true, token: freshToken, user: publicUser(saved) },
        req,
        { 'Set-Cookie': cookie }
      );
      return true;
    }

    return false;
  }

  return {
    SSO_COOKIE_NAME,
    accountDir,
    loadAccount,
    saveAccount,
    publicUser,
    isPasswordRequired,
    isRequestAuthed,
    createToken,
    verifyToken,
    verifyCredentials,
    hashPassword,
    verifyPassword,
    buildSsoCookie,
    getCorsHeaders,
    handleAccountRoutes,
    syncProfileToWorkoutPg,
    syncPasswordToWorkoutPg,
  };
}

module.exports = {
  createUnifiedAuth,
  hashPassword,
  verifyPassword,
};
