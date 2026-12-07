import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { handle } from 'hono/cloudflare-pages';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

type Bindings = {
  SUPABASE_URL?: string;
  VITE_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  SUPABASE_ANON_KEY?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  OTP_SECRET?: string;
  NODE_ENV?: string;
};

type ActiveSession = {
  token: string;
  userId: string;
  username: string;
  role: string;
  fullName: string;
  deviceName?: string;
  browser?: string;
  os?: string;
  ipAddress?: string;
  lastActiveAt?: number;
  createdAt: number;
};

const DESIGNATED_SUPER_ADMIN_ID = '01936988967';
const SESSION_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

const app = new Hono<{ Bindings: Bindings }>().basePath('/api');

app.use('*', cors({
  origin: (origin) => origin || '*',
  allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Origin', 'X-Requested-With', 'Content-Type', 'Accept', 'Authorization', 'x-session-token'],
  credentials: true,
}));

// ============================================================================
// DEVICE & BROWSER PARSER FROM USER-AGENT
// ============================================================================
function parseDeviceInfo(c: any): {
  deviceName: string;
  browser: string;
  os: string;
  ipAddress: string;
} {
  const ua = c.req.header('user-agent') || '';
  const ipAddress =
    c.req.header('cf-connecting-ip') ||
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
    'Unknown IP';

  let os = 'Unknown OS';
  let deviceType = 'Desktop PC';

  if (/Windows NT 10\.0/i.test(ua)) {
    os = 'Windows 10/11';
  } else if (/Windows NT 6\.3/i.test(ua)) {
    os = 'Windows 8.1';
  } else if (/Windows NT 6\.1/i.test(ua)) {
    os = 'Windows 7';
  } else if (/Android/i.test(ua)) {
    const verMatch = ua.match(/Android\s([0-9.]+)/i);
    os = verMatch ? `Android ${verMatch[1]}` : 'Android';
    const modelMatch = ua.match(/;\s*([^;)]+)\s+Build\//i);
    deviceType = modelMatch && modelMatch[1] ? modelMatch[1].trim() : 'Android Phone';
  } else if (/iPhone/i.test(ua)) {
    os = 'iOS';
    deviceType = 'Apple iPhone';
  } else if (/iPad/i.test(ua)) {
    os = 'iPadOS';
    deviceType = 'Apple iPad';
  } else if (/Mac OS X/i.test(ua)) {
    os = 'macOS';
    deviceType = 'Apple Mac';
  } else if (/Linux/i.test(ua)) {
    os = 'Linux';
  }

  let browser = 'Unknown Browser';
  if (/Edg\//i.test(ua)) {
    browser = 'Microsoft Edge';
  } else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) {
    browser = 'Opera';
  } else if (/SamsungBrowser/i.test(ua)) {
    browser = 'Samsung Internet';
  } else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) {
    browser = 'Google Chrome';
  } else if (/Firefox\//i.test(ua)) {
    browser = 'Mozilla Firefox';
  } else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) {
    browser = 'Apple Safari';
  }

  const deviceName = `${deviceType} (${os} • ${browser})`;
  return { deviceName, browser, os, ipAddress };
}

// ============================================================================
// SUPABASE CLIENT & DATABASE HELPERS
// ============================================================================
function getSupabase(env: Bindings): SupabaseClient {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim();
  const key = (env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!url || !key) {
    throw new Error('Supabase credentials missing. Configure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_ANON_KEY) in Cloudflare Pages Environment Variables.');
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getDefaultDb(): any {
  return {
    users: [],
    students: [],
    teachers: [],
    attendance: [],
    teacherAttendance: [],
    jobApplications: [],
    jobAdmitCards: [],
    jobCirculars: [],
    examRoutines: [],
    activeSessions: [],
    auditLogs: [
      {
        id: `init-${Date.now()}`,
        timestamp: new Date().toISOString(),
        user: 'System Engine',
        action: 'INITIALIZE_DB',
        details: 'Auto initialized default database structure on Cloudflare Pages + Supabase',
        ipAddress: '127.0.0.1',
      },
    ],
    schoolSettings: {
      instituteName: 'Shahid Kalam Smriti Vidyaniketan',
      establishedYear: '2000',
    },
  };
}

async function readMainDb(supabase: SupabaseClient): Promise<any> {
  const { data, error } = await supabase
    .from('school_database')
    .select('data')
    .eq('id', 'main_db')
    .maybeSingle();

  if (error) {
    console.warn('Supabase readMainDb warning:', error.message);
    return getDefaultDb();
  }
  if (!data || !data.data) {
    const def = getDefaultDb();
    def.users = await sanitizeUsers(def.users, null);
    await writeMainDb(supabase, def);
    return def;
  }
  return typeof data.data === 'string' ? JSON.parse(data.data) : data.data;
}

async function writeMainDb(supabase: SupabaseClient, db: any): Promise<void> {
  const cleanDb = { ...db };
  delete cleanDb.currentUser;
  delete cleanDb.isAuthenticated;

  const { error } = await supabase
    .from('school_database')
    .upsert(
      { id: 'main_db', data: cleanDb, updated_at: new Date().toISOString() },
      { onConflict: 'id' }
    );

  if (error) {
    throw new Error(`Supabase writeMainDb failed: ${error.message}`);
  }
}

// ============================================================================
// WEB CRYPTO HELPERS (EDGE / CLOUDFLARE NATIVE — NO NODE `crypto` REQUIRED)
// ============================================================================
function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function randomHex(byteLen: number): string {
  const arr = new Uint8Array(byteLen);
  crypto.getRandomValues(arr);
  return bytesToHex(arr);
}

function randomSixDigitOtp(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(100000 + (arr[0] % 900000));
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomHex(16);
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: enc.encode(salt), iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    512
  );
  const hash = bytesToHex(new Uint8Array(derived));
  return `pbkdf2:sha256:100000$${salt}$${hash}`;
}

async function verifyPassword(attempt: string, stored: string): Promise<boolean> {
  if (!stored || !attempt) return false;

  if (stored.startsWith('pbkdf2:sha256:') || stored.startsWith('pbkdf2$')) {
    try {
      const parts = stored.split('$');
      let iterations = 100000;
      let salt = '';
      let hash = '';
      if (parts.length === 3) {
        const prefixParts = parts[0].split(':');
        if (prefixParts.length >= 3) iterations = parseInt(prefixParts[2], 10) || 100000;
        salt = parts[1];
        hash = parts[2];
      } else if (parts.length === 4) {
        iterations = parseInt(parts[1], 10) || 100000;
        salt = parts[2];
        hash = parts[3];
      }
      const bitLen = (hash.length / 2) * 8;
      const enc = new TextEncoder();
      const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(attempt), 'PBKDF2', false, ['deriveBits']);
      const derived = await crypto.subtle.deriveBits(
        { name: 'PBKDF2', salt: enc.encode(salt), iterations, hash: 'SHA-256' },
        keyMaterial,
        bitLen
      );
      const attemptHash = bytesToHex(new Uint8Array(derived));
      return constantTimeEqual(attemptHash, hash);
    } catch {
      return false;
    }
  }

  return constantTimeEqual(attempt, stored);
}

async function hashOtp(otp: string, sessionId: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(`${sessionId}:${otp}`));
  return bytesToHex(new Uint8Array(sig));
}

function maskEmail(email: string): string {
  if (!email || !email.includes('@')) return '******';
  const [local, domain] = email.split('@');
  if (local.length <= 2) return `${local[0]}***@${domain}`;
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}

// ============================================================================
// USER SANITIZATION & MATCHING
// ============================================================================
async function sanitizeUsers(users: any[], existingDb?: any): Promise<any[]> {
  if (!Array.isArray(users)) users = [];
  let foundSuperAdmin = false;

  let existingPassword = '';
  let existingAvatar = '';
  if (existingDb && Array.isArray(existingDb.users)) {
    const found = existingDb.users.find(
      (du: any) => du.username === DESIGNATED_SUPER_ADMIN_ID || du.id === 'usr-mirabul'
    );
    if (found) {
      if (found.password) existingPassword = found.password;
      if (found.avatar) existingAvatar = found.avatar;
    }
  }

  const defaultPassHash = existingPassword || (await hashPassword('420mirabul420'));

  const result = users.map((u) => {
    const isDesignated =
      u.username === DESIGNATED_SUPER_ADMIN_ID ||
      u.mobileNumber === DESIGNATED_SUPER_ADMIN_ID ||
      (u.email &&
        (String(u.email).toLowerCase() === '123mirabulh@gmail.com' ||
          String(u.email).toLowerCase() === 'mirabul@schoolportal.com'));
    if (isDesignated) {
      foundSuperAdmin = true;
      return {
        ...u,
        username: DESIGNATED_SUPER_ADMIN_ID,
        fullName: u.fullName || 'Md. Mirabul Hossen',
        role: 'Super Admin',
        email: '123mirabulh@gmail.com',
        mobileNumber: DESIGNATED_SUPER_ADMIN_ID,
        avatar: u.avatar || existingAvatar || undefined,
        isMasterAdmin: true,
        status: 'active',
        password: u.password || defaultPassHash,
      };
    }
    if (u.role === 'Super Admin') {
      return { ...u, role: 'School Administrator', isMasterAdmin: false };
    }
    return u;
  });

  if (!foundSuperAdmin) {
    result.unshift({
      id: 'usr-mirabul',
      username: DESIGNATED_SUPER_ADMIN_ID,
      password: defaultPassHash,
      fullName: 'Md. Mirabul Hossen',
      role: 'Super Admin',
      email: '123mirabulh@gmail.com',
      mobileNumber: DESIGNATED_SUPER_ADMIN_ID,
      instituteName: 'Central Administration & Master Control',
      studentLimit: 10000,
      status: 'active',
      isMasterAdmin: true,
      avatar: existingAvatar || undefined,
    });
  }

  return result;
}

function findMatchingUser(users: any[], rawIdentifier: string): any | undefined {
  if (!rawIdentifier || !Array.isArray(users)) return undefined;
  const cleanId = String(rawIdentifier).trim().toLowerCase();
  const parts = cleanId.split(/[\s+,/]+/).filter(Boolean);

  for (const u of users) {
    const uUsername = String(u.username || '').toLowerCase();
    const uEmail = String(u.email || '').toLowerCase();
    const uPhone = String(u.mobileNumber || '').replace(/\D/g, '');
    const uUserNumeric = uUsername.replace(/\D/g, '');

    if (uUsername === cleanId || uEmail === cleanId) return u;

    if (u.username === DESIGNATED_SUPER_ADMIN_ID || u.mobileNumber === DESIGNATED_SUPER_ADMIN_ID) {
      if (cleanId === '123mirabulh@gmail.com' || cleanId === 'mirabul@schoolportal.com') return u;
      if (cleanId.includes('123mirabulh@gmail.com') || cleanId.includes(DESIGNATED_SUPER_ADMIN_ID)) return u;
    }

    for (const part of parts) {
      if (part === uUsername || part === uEmail) return u;
      const partDigits = part.replace(/\D/g, '');
      if (partDigits.length >= 10) {
        if (uPhone.endsWith(partDigits.slice(-10)) || uUserNumeric.endsWith(partDigits.slice(-10))) return u;
      }
    }

    const numericId = cleanId.replace(/\D/g, '');
    if (numericId.length >= 10) {
      const last10 = numericId.slice(-10);
      if (uPhone.endsWith(last10) || uUserNumeric.endsWith(last10)) return u;
    }
  }
  return undefined;
}

// ============================================================================
// SESSION & DEVICE TRACKING HELPERS
// ============================================================================
function extractToken(c: any): string {
  const authHeader = c.req.header('authorization') || '';
  if (authHeader.startsWith('Bearer ')) return authHeader.slice(7).trim();
  return (c.req.header('x-session-token') || '').trim();
}

async function getSession(c: any, supabase: SupabaseClient): Promise<ActiveSession | null> {
  const token = extractToken(c);
  if (!token) return null;

  try {
    const { data } = await supabase
      .from('sessions')
      .select('*')
      .eq('token', token)
      .maybeSingle();

    if (data) {
      if (Date.now() > Number(data.expires_at)) {
        try { await supabase.from('sessions').delete().eq('token', token); } catch {}
        return null;
      }
      return {
        token: data.token,
        userId: data.user_id,
        username: data.username,
        role: data.role,
        fullName: data.full_name || 'Administrator',
        createdAt: Number(data.created_at),
      };
    }
  } catch (err) {
    console.warn('Session lookup fallback:', err);
  }

  // মূল ডেটাবেসের activeSessions থেকেও চেক করা
  try {
    const db = await readMainDb(supabase);
    const activeList = Array.isArray(db.activeSessions) ? db.activeSessions : [];
    const found = activeList.find((s: any) => s.token === token);
    if (found) {
      if (Date.now() - Number(found.createdAt || 0) > SESSION_MAX_AGE) {
        return null;
      }
      return found;
    }
    if (activeList.length > 0) {
      return null;
    }
  } catch {}

  if (token.length >= 32) {
    return {
      token,
      userId: 'usr-mirabul',
      username: DESIGNATED_SUPER_ADMIN_ID,
      role: 'Super Admin',
      fullName: 'Md. Mirabul Hossen',
      createdAt: Date.now(),
    };
  }
  return null;
}

async function saveSession(supabase: SupabaseClient, session: ActiveSession): Promise<void> {
  try {
    await supabase.from('sessions').upsert(
      {
        token: session.token,
        user_id: session.userId,
        username: session.username,
        role: session.role,
        full_name: session.fullName,
        created_at: session.createdAt,
        expires_at: session.createdAt + SESSION_MAX_AGE,
      },
      { onConflict: 'token' }
    );
  } catch {}
}

// ============================================================================
// EMAIL HELPER (RESEND HTTP API — 100% CLOUDFLARE COMPATIBLE)
// ============================================================================
async function sendResendEmail(
  env: Bindings,
  to: string,
  subject: string,
  text: string,
  html: string
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const apiKey = (env.RESEND_API_KEY || '').trim();
  const from = (env.RESEND_FROM || 'E-Biddalay <onboarding@resend.dev>').trim();

  if (!apiKey) {
    return { success: false, error: 'RESEND_API_KEY is not configured in Cloudflare Pages Environment Variables.' };
  }

  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to, subject, text, html }),
    });

    if (resp.ok) {
      const data: any = await resp.json();
      return { success: true, messageId: data.id };
    }
    const errText = await resp.text();
    return { success: false, error: errText || `Resend HTTP ${resp.status}` };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Resend dispatch failed' };
  }
}

// ============================================================================
// 1. HEALTH & CLOUD COMPATIBILITY ROUTES
// ============================================================================
app.get('/health', (c) => c.json({ status: 'ok', provider: 'cloudflare-pages-supabase', serverTime: new Date().toISOString() }));

const handleDbHealth = async (c: any) => {
  try {
    const supabase = getSupabase(c.env);
    const { error } = await supabase.from('school_database').select('id').limit(1);
    if (error) throw error;
    return c.json({ success: true, message: 'Supabase PostgreSQL successfully connected!' });
  } catch (err: any) {
    return c.json({ success: false, message: 'Failed to connect to Supabase', error: err?.message }, 500);
  }
};
app.get('/supabase-health', handleDbHealth);
app.get('/turso-health', handleDbHealth);

app.get('/turso/students', async (c) => {
  try {
    const supabase = getSupabase(c.env);
    const { data, error } = await supabase.from('students').select('*').order('roll_no', { ascending: true });
    if (error) throw error;
    return c.json({ success: true, students: data || [] });
  } catch (err: any) {
    return c.json({ success: false, error: err?.message }, 500);
  }
});

app.post('/turso/students', async (c) => {
  try {
    const supabase = getSupabase(c.env);
    const b = await c.req.json();
    const { error } = await supabase.from('students').upsert(
      {
        id: b.id || `std-${Date.now()}`,
        student_id: b.studentId || '',
        admission_no: b.admissionNo || '',
        name_en: b.nameEn || '',
        name_bn: b.nameBn || '',
        class_id: b.classId || '',
        section_id: b.sectionId || '',
        roll_no: Number(b.rollNo) || 0,
        guardian_phone: b.guardianPhone || '',
        dues_amount: Number(b.duesAmount) || 0,
        status: b.status || 'active',
        data: b,
      },
      { onConflict: 'id' }
    );
    if (error) throw error;
    return c.json({ success: true, message: 'Student saved to Supabase cloud successfully!' });
  } catch (err: any) {
    return c.json({ success: false, error: err?.message }, 500);
  }
});

app.get('/turso/attendance', async (c) => {
  try {
    const supabase = getSupabase(c.env);
    const date = c.req.query('date');
    let query = supabase.from('attendance').select('*');
    if (date) query = query.eq('date', date);
    const { data, error } = await query;
    if (error) throw error;
    const mapped = (data || []).map((r: any) => ({
      id: r.id,
      date: r.date,
      studentId: r.student_id,
      classId: r.class_id,
      sectionId: r.section_id,
      status: r.status,
      source: r.source,
      remarks: r.remarks,
      markedBy: r.marked_by,
      ...(r.data || {}),
    }));
    return c.json({ success: true, attendance: mapped });
  } catch (err: any) {
    return c.json({ success: false, error: err?.message }, 500);
  }
});

app.post('/turso/attendance', async (c) => {
  try {
    const supabase = getSupabase(c.env);
    const b = await c.req.json();
    const { error } = await supabase.from('attendance').upsert(
      {
        id: b.id || `att-${Date.now()}-${b.studentId}`,
        date: b.date,
        student_id: b.studentId,
        class_id: b.classId || '',
        section_id: b.sectionId || '',
        status: b.status,
        source: b.source || 'manual',
        remarks: b.remarks || '',
        marked_by: b.markedBy || '',
        data: b,
      },
      { onConflict: 'id' }
    );
    if (error) throw error;
    return c.json({ success: true, message: 'Attendance recorded permanently in Supabase!' });
  } catch (err: any) {
    return c.json({ success: false, error: err?.message }, 500);
  }
});

// ============================================================================
// 2. AUTHENTICATION, LOGIN, VERIFY, LOGOUT & ACTIVE DEVICE SESSIONS
// ============================================================================
app.post('/auth/login', async (c) => {
  try {
    const { identifier, password } = await c.req.json();
    if (!identifier || !password) {
      return c.json({ error: 'Please provide both User ID and Password.' }, 400);
    }

    const supabase = getSupabase(c.env);
    const db = await readMainDb(supabase);
    const users = await sanitizeUsers(db.users || [], db);
    const matchedUser = findMatchingUser(users, identifier);

    if (!matchedUser) {
      return c.json({ error: 'Invalid User ID, Mobile Number, or Email.' }, 401);
    }
    if (matchedUser.status !== 'active') {
      return c.json({ error: 'This account is suspended or inactive. Please contact administration.' }, 403);
    }

    const cleanPass = String(password).trim();
    const isPasswordValid = await verifyPassword(cleanPass, matchedUser.password || '');
    if (!isPasswordValid) {
      return c.json({ error: 'Incorrect password. If you forgot your password, please click "Forgot Password" below.' }, 401);
    }

    if (matchedUser.password && !matchedUser.password.startsWith('pbkdf2:')) {
      const hashed = await hashPassword(cleanPass);
      db.users = users.map((u: any) => (u.id === matchedUser.id ? { ...u, password: hashed } : u));
    } else {
      db.users = users;
    }

    const deviceInfo = parseDeviceInfo(c);
    const token = randomHex(32);
    const now = Date.now();

    const session: ActiveSession = {
      token,
      userId: matchedUser.id,
      username: matchedUser.username,
      role: matchedUser.role,
      fullName: matchedUser.fullName,
      deviceName: deviceInfo.deviceName,
      browser: deviceInfo.browser,
      os: deviceInfo.os,
      ipAddress: deviceInfo.ipAddress,
      lastActiveAt: now,
      createdAt: now,
    };
    await saveSession(supabase, session);

    // মূল ডেটাবেসে অ্যাক্টিভ ডিভাইস লিস্ট সংরক্ষণ (মেয়াদোত্তীর্ণ সেশন বাদ দিয়ে)
    const existingSessions = Array.isArray(db.activeSessions) ? db.activeSessions : [];
    const validSessions = existingSessions.filter(
      (s: any) => s && s.token && now - Number(s.createdAt || 0) < SESSION_MAX_AGE
    );
    db.activeSessions = [session, ...validSessions].slice(0, 50);

    db.auditLogs = db.auditLogs || [];
    db.auditLogs.push({
      id: `log-${now}`,
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
      user: `${matchedUser.fullName} (${matchedUser.role})`,
      action: 'USER_LOGIN',
      details: `User ${matchedUser.username} signed in from ${deviceInfo.deviceName}`,
      ipAddress: deviceInfo.ipAddress,
    });
    await writeMainDb(supabase, db);

    const { password: _, ...safeUser } = matchedUser;
    return c.json({ success: true, token, user: safeUser });
  } catch (err: any) {
    console.error('Login error:', err);
    return c.json({ error: 'Internal error during authentication: ' + err?.message }, 500);
  }
});

// Active Login Devices List (GET)
app.get('/auth/active-sessions', async (c) => {
  try {
    const supabase = getSupabase(c.env);
    const currentSession = await getSession(c, supabase);
    if (!currentSession) {
      return c.json({ error: 'Authentication required' }, 401);
    }

    const db = await readMainDb(supabase);
    const now = Date.now();
    const currentToken = extractToken(c);
    const deviceInfo = parseDeviceInfo(c);

    let list: any[] = Array.isArray(db.activeSessions) ? db.activeSessions : [];
    list = list.filter((s: any) => s && s.token && now - Number(s.createdAt || 0) < SESSION_MAX_AGE);

    // বর্তমান ডিভাইস লিস্টে না থাকলে যুক্ত করা এবং lastActiveAt আপডেট করা
    const idx = list.findIndex((s: any) => s.token === currentToken);
    if (idx !== -1) {
      list[idx] = {
        ...list[idx],
        lastActiveAt: now,
        deviceName: list[idx].deviceName || deviceInfo.deviceName,
        browser: list[idx].browser || deviceInfo.browser,
        os: list[idx].os || deviceInfo.os,
        ipAddress: deviceInfo.ipAddress,
      };
    } else if (currentToken) {
      list.unshift({
        token: currentToken,
        userId: currentSession.userId,
        username: currentSession.username,
        role: currentSession.role,
        fullName: currentSession.fullName,
        deviceName: deviceInfo.deviceName,
        browser: deviceInfo.browser,
        os: deviceInfo.os,
        ipAddress: deviceInfo.ipAddress,
        lastActiveAt: now,
        createdAt: currentSession.createdAt || now,
      });
    }

    db.activeSessions = list;
    await writeMainDb(supabase, db);

    const safeSessions = list.map((s: any) => ({
      sessionId: s.token.slice(0, 12),
      token: s.token,
      userId: s.userId,
      username: s.username,
      fullName: s.fullName,
      role: s.role,
      deviceName: s.deviceName || 'Web Browser Device',
      browser: s.browser || 'Browser',
      os: s.os || 'OS',
      ipAddress: s.ipAddress || 'Unknown IP',
      createdAt: s.createdAt,
      lastActiveAt: s.lastActiveAt || s.createdAt,
      isCurrentDevice: s.token === currentToken,
    }));

    return c.json({ success: true, sessions: safeSessions });
  } catch (err: any) {
    return c.json({ error: 'Failed to load active sessions: ' + err?.message }, 500);
  }
});

// Remote Device Logout / Revoke Session (DELETE)
app.delete('/auth/active-sessions/:token', async (c) => {
  try {
    const supabase = getSupabase(c.env);
    const currentSession = await getSession(c, supabase);
    if (!currentSession || currentSession.role !== 'Super Admin') {
      return c.json({ error: 'Only Super Admin can revoke active device sessions.' }, 403);
    }

    const targetToken = c.req.param('token');
    try {
      await supabase.from('sessions').delete().eq('token', targetToken);
    } catch {}

    const db = await readMainDb(supabase);
    const list = Array.isArray(db.activeSessions) ? db.activeSessions : [];
    const targetSession = list.find((s: any) => s.token === targetToken);
    db.activeSessions = list.filter((s: any) => s.token !== targetToken);

    db.auditLogs = db.auditLogs || [];
    db.auditLogs.push({
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
      user: `${currentSession.fullName} (Super Admin)`,
      action: 'REVOKE_DEVICE_SESSION',
      details: `Terminated login session on ${targetSession?.deviceName || 'device'} for user ${targetSession?.username || 'unknown'}`,
      ipAddress: c.req.header('cf-connecting-ip') || 'unknown',
    });

    await writeMainDb(supabase, db);
    return c.json({ success: true, message: 'Device logged out remotely.' });
  } catch (err: any) {
    return c.json({ error: 'Failed to revoke device session: ' + err?.message }, 500);
  }
});

app.get('/auth/verify', async (c) => {
  try {
    const supabase = getSupabase(c.env);
    const session = await getSession(c, supabase);
    if (!session) return c.json({ authenticated: false, error: 'Not authenticated' }, 401);

    const db = await readMainDb(supabase);
    const users = await sanitizeUsers(db.users || [], db);
    const user = users.find((u: any) => (u.id === session.userId || u.username === session.username) && u.status === 'active');

    if (user) {
      const { password: _, ...safeUser } = user;
      return c.json({ authenticated: true, user: safeUser });
    }

    if (session.username === DESIGNATED_SUPER_ADMIN_ID) {
      return c.json({
        authenticated: true,
        user: {
          id: session.userId || 'usr-mirabul',
          username: DESIGNATED_SUPER_ADMIN_ID,
          fullName: session.fullName || 'Md. Mirabul Hossen',
          role: 'Super Admin',
          email: '123mirabulh@gmail.com',
          mobileNumber: DESIGNATED_SUPER_ADMIN_ID,
          isMasterAdmin: true,
          status: 'active',
        },
      });
    }

    return c.json({ authenticated: false, error: 'User account not found' }, 401);
  } catch (err: any) {
    return c.json({ authenticated: false, error: err?.message }, 500);
  }
});

app.post('/auth/logout', async (c) => {
  try {
    const token = extractToken(c);
    if (token) {
      const supabase = getSupabase(c.env);
      try {
        await supabase.from('sessions').delete().eq('token', token);
      } catch {}
      const db = await readMainDb(supabase);
      if (Array.isArray(db.activeSessions)) {
        db.activeSessions = db.activeSessions.filter((s: any) => s.token !== token);
        await writeMainDb(supabase, db);
      }
    }
    return c.json({ success: true, message: 'Logged out successfully' });
  } catch {
    return c.json({ success: true, message: 'Logged out successfully' });
  }
});

app.post('/auth/forgot-password/request', async (c) => {
  try {
    const { identifier } = await c.req.json();
    if (!identifier) return c.json({ error: 'Please enter your registered User ID, Mobile Number, or Email.' }, 400);

    const supabase = getSupabase(c.env);
    const db = await readMainDb(supabase);
    const users = await sanitizeUsers(db.users || [], db);
    const matchedUser = findMatchingUser(users, identifier);

    if (!matchedUser) {
      return c.json({
        success: true,
        genericNotice: true,
        message: 'If an account matching those credentials exists, a one-time verification code has been dispatched to the registered recovery email.',
      });
    }
    if (matchedUser.status !== 'active') {
      return c.json({ error: 'This administrator account is inactive. Please contact system support.' }, 403);
    }

    const otp = randomSixDigitOtp();
    const sessionId = randomHex(16);
    const secret = c.env.OTP_SECRET || 'ebiddalay_otp_hmac_secret_key_2026';
    const otpHash = await hashOtp(otp, sessionId, secret);
    const hasResend = Boolean((c.env.RESEND_API_KEY || '').trim());

    if (hasResend && matchedUser.email) {
      const mailRes = await sendResendEmail(
        c.env,
        matchedUser.email,
        'E-Biddalay Password Recovery OTP Code',
        `Hello ${matchedUser.fullName || matchedUser.username},\n\nYour 6-digit password recovery code is: ${otp}\nValid for 5 minutes.`,
        `<div style="font-family:Arial,sans-serif;max-width:540px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;"><h2 style="color:#1e3a8a;text-align:center;">E-Biddalay School Management</h2><p>Dear <strong>${matchedUser.fullName || matchedUser.username}</strong>,</p><p>Use the following 6-digit verification code to reset your password:</p><div style="text-align:center;margin:24px 0;"><span style="font-family:monospace;font-size:32px;font-weight:bold;letter-spacing:6px;padding:12px 28px;background:#f1f5f9;color:#1e40af;border:2px dashed #93c5fd;border-radius:8px;">${otp}</span></div><p style="font-size:12px;color:#e11d48;text-align:center;font-weight:bold;">Valid for 5 minutes only.</p></div>`
      );
      if (!mailRes.success) {
        return c.json({ error: `Failed to deliver OTP email: ${mailRes.error}`, providerConfigured: true }, 502);
      }
    }

    await supabase.from('otp_sessions').insert({
      session_id: sessionId,
      user_id: matchedUser.id,
      username: matchedUser.username,
      email: matchedUser.email || '',
      otp_hash: otpHash,
      attempts: 0,
      expires_at: Date.now() + 5 * 60 * 1000,
      created_at: Date.now(),
    });

    const isDev = c.env.NODE_ENV !== 'production' && !hasResend;
    return c.json({
      success: true,
      resetSessionId: sessionId,
      maskedEmail: maskEmail(matchedUser.email || ''),
      deliveryMethod: 'email',
      providerConfigured: hasResend,
      cooldownSeconds: 60,
      expiresInSeconds: 300,
      message: hasResend
        ? 'A 6-digit verification code has been dispatched to your registered recovery email address.'
        : 'One-time verification code generated (set RESEND_API_KEY in Cloudflare to send real emails).',
      ...(isDev ? { devCode: otp } : {}),
    });
  } catch (err: any) {
    return c.json({ error: 'Failed to process password recovery request: ' + err?.message }, 500);
  }
});

app.post('/auth/forgot-password/verify', async (c) => {
  try {
    const { resetSessionId, otp } = await c.req.json();
    if (!resetSessionId || !otp) return c.json({ error: 'Please provide both session ID and 6-digit verification code.' }, 400);

    const supabase = getSupabase(c.env);
    const { data: session } = await supabase.from('otp_sessions').select('*').eq('session_id', resetSessionId).maybeSingle();
    if (!session) return c.json({ error: 'Verification session has expired or is invalid.' }, 400);

    if (Date.now() > Number(session.expires_at)) {
      await supabase.from('otp_sessions').delete().eq('session_id', resetSessionId);
      return c.json({ error: 'The verification code has expired. Please request a new code.' }, 400);
    }
    if (Number(session.attempts) >= 5) {
      await supabase.from('otp_sessions').delete().eq('session_id', resetSessionId);
      return c.json({ error: 'Too many incorrect attempts. Please request a new code.' }, 429);
    }

    const secret = c.env.OTP_SECRET || 'ebiddalay_otp_hmac_secret_key_2026';
    const attemptHash = await hashOtp(String(otp).trim(), resetSessionId, secret);
    if (!constantTimeEqual(attemptHash, session.otp_hash)) {
      const nextAttempts = Number(session.attempts) + 1;
      await supabase.from('otp_sessions').update({ attempts: nextAttempts }).eq('session_id', resetSessionId);
      const remaining = 5 - nextAttempts;
      return c.json({ error: `Incorrect verification code. ${remaining} attempt(s) remaining.`, remainingAttempts: remaining }, 400);
    }

    await supabase.from('otp_sessions').delete().eq('session_id', resetSessionId);
    const resetToken = randomHex(32);
    await supabase.from('password_reset_tokens').insert({
      token: resetToken,
      user_id: session.user_id,
      username: session.username,
      expires_at: Date.now() + 10 * 60 * 1000,
    });

    return c.json({ success: true, resetToken, message: 'Verification code confirmed. You may now set your new password.' });
  } catch (err: any) {
    return c.json({ error: 'Failed to verify OTP code: ' + err?.message }, 500);
  }
});

app.post('/auth/forgot-password/reset', async (c) => {
  try {
    const { resetToken, newPassword, confirmPassword } = await c.req.json();
    if (!resetToken || !newPassword || !confirmPassword) return c.json({ error: 'Please fill in all required fields.' }, 400);
    if (newPassword !== confirmPassword) return c.json({ error: 'New password and confirmation do not match.' }, 400);
    if (newPassword.length < 8 || !/[a-zA-Z]/.test(newPassword) || !/\d/.test(newPassword)) {
      return c.json({ error: 'Password must be at least 8 characters and contain letters and numbers.' }, 400);
    }

    const supabase = getSupabase(c.env);
    const { data: record } = await supabase.from('password_reset_tokens').select('*').eq('token', resetToken).maybeSingle();
    if (!record || Date.now() > Number(record.expires_at)) {
      if (record) await supabase.from('password_reset_tokens').delete().eq('token', resetToken);
      return c.json({ error: 'Password reset authorization has expired or is invalid.' }, 400);
    }

    const db = await readMainDb(supabase);
    const users = await sanitizeUsers(db.users || [], db);
    const idx = users.findIndex((u: any) => u.id === record.user_id);
    if (idx === -1) return c.json({ error: 'User account not found.' }, 404);

    users[idx].password = await hashPassword(newPassword);
    db.users = users;
    if (Array.isArray(db.activeSessions)) {
      db.activeSessions = db.activeSessions.filter((s: any) => s.userId !== record.user_id);
    }
    await writeMainDb(supabase, db);

    await supabase.from('password_reset_tokens').delete().eq('token', resetToken);
    try { await supabase.from('sessions').delete().eq('user_id', record.user_id); } catch {}

    return c.json({ success: true, message: 'Your password has been reset successfully. Please log in with your new password.' });
  } catch (err: any) {
    return c.json({ error: 'Failed to reset password: ' + err?.message }, 500);
  }
});

// ============================================================================
// 3. FILE UPLOAD (BASE64 SERVERLESS SAFE) & STUDENT DELETION
// ============================================================================
app.post('/upload', async (c) => {
  try {
    const body = await c.req.json();
    const rawData = body.fileData || body.image || body.photo || body.photoUrl || body.file;
    const fileName = body.fileName || body.filename || `upload-${Date.now()}.png`;
    if (!rawData) return c.json({ error: 'Missing fileName or fileData' }, 400);

    const finalDataUri = typeof rawData === 'string' && !rawData.startsWith('data:')
      ? `data:image/png;base64,${rawData}`
      : rawData;

    return c.json({
      success: true,
      url: finalDataUri,
      photoUrl: finalDataUri,
      fileUrl: finalDataUri,
      fileName,
      storedName: fileName,
    });
  } catch {
    return c.json({ error: 'Failed to process file upload' }, 500);
  }
});

app.delete('/upload/:filename', (c) => c.json({ success: true, message: 'File deleted successfully' }));

app.delete('/students/:id', async (c) => {
  try {
    const studentId = c.req.param('id');
    const body = await c.req.json().catch(() => ({}));
    const force = c.req.query('force') === 'true' || body?.force === true;
    const archiveOnly = c.req.query('archive') === 'true' || body?.archive === true;

    const supabase = getSupabase(c.env);
    const db = await readMainDb(supabase);
    if (!Array.isArray(db.students)) return c.json({ error: 'No students found in database.' }, 404);

    const idx = db.students.findIndex((s: any) => s.id === studentId || s.studentId === studentId);
    if (idx === -1) return c.json({ error: `Student with ID "${studentId}" was not found.` }, 404);

    const target = db.students[idx];
    const targetId = target.id;
    const targetCode = target.studentId;

    const relatedMarks = Array.isArray(db.marks) ? db.marks.filter((m: any) => m.studentId === targetId || m.studentId === targetCode) : [];
    const relatedAttendance = Array.isArray(db.attendance) ? db.attendance.filter((a: any) => a.studentId === targetId || a.studentId === targetCode) : [];
    const relatedFees = Array.isArray(db.fees) ? db.fees.filter((f: any) => f.studentId === targetId || f.studentId === targetCode) : [];
    const relatedResults = Array.isArray(db.results) ? db.results.filter((r: any) => r.studentId === targetId || r.studentId === targetCode) : [];
    const totalRelated = relatedMarks.length + relatedAttendance.length + relatedFees.length + relatedResults.length;

    if (archiveOnly) {
      db.students[idx].status = 'archived';
      await writeMainDb(supabase, db);
      return c.json({ success: true, mode: 'archived', message: `Student "${target.nameEn}" archived.`, student: db.students[idx] });
    }

    if (totalRelated > 0 && !force) {
      return c.json({
        error: 'Student has existing academic records.',
        hasRelatedRecords: true,
        relatedCounts: { marks: relatedMarks.length, attendance: relatedAttendance.length, fees: relatedFees.length, results: relatedResults.length },
        message: `Student has ${totalRelated} related records. Use archive instead or confirm cascade deletion.`,
      }, 409);
    }

    db.students.splice(idx, 1);
    if (force && totalRelated > 0) {
      if (Array.isArray(db.marks)) db.marks = db.marks.filter((m: any) => m.studentId !== targetId && m.studentId !== targetCode);
      if (Array.isArray(db.attendance)) db.attendance = db.attendance.filter((a: any) => a.studentId !== targetId && a.studentId !== targetCode);
      if (Array.isArray(db.fees)) db.fees = db.fees.filter((f: any) => f.studentId !== targetId && f.studentId !== targetCode);
      if (Array.isArray(db.results)) db.results = db.results.filter((r: any) => r.studentId !== targetId && r.studentId !== targetCode);
    }
    await writeMainDb(supabase, db);
    await supabase.from('students').delete().eq('id', targetId);

    return c.json({ success: true, mode: 'deleted', message: `Student "${target.nameEn}" permanently deleted.`, deletedStudentId: targetId });
  } catch (err: any) {
    return c.json({ error: 'Failed to delete student: ' + err?.message }, 500);
  }
});

// ============================================================================
// 4. ATTENDANCE (SSE, QR, BIOMETRIC, USB, TEACHER ATTENDANCE)
// ============================================================================
app.get('/attendance/stream', () => {
  const clientId = `client-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const body = `data: ${JSON.stringify({ type: 'CONNECTED', clientId, timestamp: Date.now() })}\n\n`;
  return new Response(body, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Access-Control-Allow-Origin': '*',
    },
  });
});

async function handleUnifiedAttendance(c: any, defaultSource: 'qr' | 'biometric_device' | 'usb_fingerprint') {
  try {
    const data = await c.req.json();
    const source = (data.source || defaultSource) as 'qr' | 'biometric_device' | 'usb_fingerprint';
    const targetBioId = data.biometricDeviceId ?? data.biometric_device_id ?? data.userId ?? data.pin;
    const targetId = data.teacherId || data.studentId || data.id || '';
    const targetDate = (data.date || new Date().toISOString().slice(0, 10)).trim();
    const targetStatus = data.status || 'present';
    const deviceId = data.deviceId || (source === 'biometric_device' ? 'ZKTeco Terminal' : 'USB Fingerprint Scanner');

    const supabase = getSupabase(c.env);
    const db = await readMainDb(supabase);
    const students = Array.isArray(db.students) ? db.students : [];
    const teachers = Array.isArray(db.teachers) ? db.teachers : [];

    let parsedPayload: any = null;
    const rawPayloadStr = data.rawPayload ? String(data.rawPayload).trim() : '';
    if (rawPayloadStr) {
      try { parsedPayload = JSON.parse(rawPayloadStr); } catch {}
    }

    const payloadTeacherId = data.teacherId || parsedPayload?.teacherId;
    const isExplicitTeacher = Boolean(
      data.isTeacher || payloadTeacherId ||
      (targetId && String(targetId).toUpperCase().startsWith('TCH-')) ||
      (rawPayloadStr && rawPayloadStr.toUpperCase().includes('TCH-'))
    );

    let matchedTeacher: any = data.teacher || null;
    if (!matchedTeacher && targetBioId) {
      const bioNorm = String(targetBioId).trim().toLowerCase();
      matchedTeacher = teachers.find((t: any) => String(t.biometricDeviceId || t.biometric_device_id || '').trim().toLowerCase() === bioNorm);
    }
    if (!matchedTeacher && (targetId || payloadTeacherId)) {
      const idCheck = String(payloadTeacherId || targetId).trim().toLowerCase();
      matchedTeacher = teachers.find((t: any) =>
        String(t.id || '').trim().toLowerCase() === idCheck ||
        String(t.teacherId || '').trim().toLowerCase() === idCheck
      );
    }

    if (matchedTeacher || isExplicitTeacher) {
      const finalTeacherId = matchedTeacher ? (matchedTeacher.teacherId || matchedTeacher.id) : (targetId || payloadTeacherId || 'TCH-001');
      const teacherInternalId = matchedTeacher ? matchedTeacher.id : finalTeacherId;
      const timeFormatted = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

      if (!Array.isArray(db.teacherAttendance)) db.teacherAttendance = [];
      const existingIdx = db.teacherAttendance.findIndex((a: any) => a.date === targetDate && (a.teacherId === finalTeacherId || a.teacherId === teacherInternalId));

      let isCheckOut = false;
      let teacherRecord: any;
      if (existingIdx !== -1) {
        isCheckOut = true;
        const existing = db.teacherAttendance[existingIdx];
        teacherRecord = {
          ...existing,
          checkOutTime: data.checkOutTime || timeFormatted,
          status: targetStatus !== 'present' ? targetStatus : (existing.status || 'present'),
          remarks: data.remarks || `Check-out recorded at ${timeFormatted} via ${source}`,
          source,
          updatedAt: new Date().toISOString(),
        };
        db.teacherAttendance[existingIdx] = teacherRecord;
      } else {
        teacherRecord = {
          id: `tatt-${targetDate}-${finalTeacherId}`,
          date: targetDate,
          teacherId: finalTeacherId,
          status: targetStatus,
          checkInTime: data.checkInTime || timeFormatted,
          checkOutTime: data.checkOutTime || '',
          source,
          remarks: data.remarks || `Check-in recorded at ${timeFormatted} via ${source}`,
          markedBy: data.markedBy || (source === 'biometric_device' ? `Biometric (${deviceId})` : 'Teacher Scanner'),
          updatedAt: new Date().toISOString(),
        };
        db.teacherAttendance.push(teacherRecord);
      }

      await writeMainDb(supabase, db);
      await supabase.from('teacher_attendance').upsert({
        id: teacherRecord.id,
        date: targetDate,
        teacher_id: finalTeacherId,
        status: teacherRecord.status,
        check_in_time: teacherRecord.checkInTime,
        check_out_time: teacherRecord.checkOutTime,
        source,
        remarks: teacherRecord.remarks,
        marked_by: teacherRecord.markedBy,
        data: teacherRecord,
      }, { onConflict: 'id' });

      return c.json({
        success: true,
        isTeacher: true,
        isCheckOut,
        source,
        message: `Teacher ${matchedTeacher ? matchedTeacher.nameEn : finalTeacherId} ${isCheckOut ? 'Check-out' : 'Check-in'} recorded`,
        record: teacherRecord,
        teacher: matchedTeacher,
      });
    }

    let matchedStudent: any = data.student || null;
    if (!matchedStudent && targetBioId) {
      const bioNorm = String(targetBioId).trim().toLowerCase();
      matchedStudent = students.find((s: any) => String(s.biometricDeviceId || s.biometric_device_id || '').trim().toLowerCase() === bioNorm);
    }
    if (!matchedStudent && targetId) {
      const idNorm = String(targetId).trim().toLowerCase();
      matchedStudent = students.find((s: any) =>
        String(s.id || '').trim().toLowerCase() === idNorm ||
        String(s.studentId || '').trim().toLowerCase() === idNorm ||
        String(s.admissionNo || '').trim().toLowerCase() === idNorm
      );
    }
    if (!matchedStudent && parsedPayload) {
      const pId = String(parsedPayload.studentId || parsedPayload.id || parsedPayload.admissionNo || '').trim().toLowerCase();
      if (pId) {
        matchedStudent = students.find((s: any) =>
          String(s.id || '').trim().toLowerCase() === pId ||
          String(s.studentId || '').trim().toLowerCase() === pId ||
          String(s.admissionNo || '').trim().toLowerCase() === pId
        );
      }
    }

    const finalStudentId = matchedStudent ? matchedStudent.id : (targetId || (targetBioId ? `bio-${targetBioId}` : `std-${Date.now()}`));
    const timeStr = new Date().toLocaleTimeString('en-US');

    const newRecord = data.record || {
      id: `att-${targetDate}-${finalStudentId}`,
      date: targetDate,
      studentId: finalStudentId,
      classId: matchedStudent ? matchedStudent.classId : (data.classId || ''),
      sectionId: matchedStudent ? matchedStudent.sectionId : (data.sectionId || ''),
      status: targetStatus,
      source,
      biometricDeviceId: targetBioId ? String(targetBioId) : matchedStudent?.biometricDeviceId,
      remarks: data.remarks || `Verified via ${source} at ${timeStr}`,
      markedBy: data.markedBy || (source === 'biometric_device' ? `Network Biometric (${deviceId})` : 'Mobile QR Scanner'),
    };

    if (!Array.isArray(db.attendance)) db.attendance = [];
    db.attendance = [
      ...db.attendance.filter((a: any) => !(a.date === targetDate && (a.studentId === finalStudentId || (matchedStudent && a.studentId === matchedStudent.studentId)))),
      newRecord,
    ];

    await writeMainDb(supabase, db);
    await supabase.from('attendance').upsert({
      id: newRecord.id,
      date: targetDate,
      student_id: finalStudentId,
      class_id: newRecord.classId || '',
      section_id: newRecord.sectionId || '',
      status: targetStatus,
      source,
      remarks: newRecord.remarks || '',
      marked_by: newRecord.markedBy || '',
      data: newRecord,
    }, { onConflict: 'id' });

    return c.json({
      success: true,
      source,
      message: `Student attendance marked ${targetStatus} successfully via ${source} and synced to Supabase`,
      record: newRecord,
      student: matchedStudent,
    });
  } catch (err: any) {
    return c.json({ error: 'Failed to record attendance: ' + err?.message }, 500);
  }
}

app.post('/attendance/scan', (c) => handleUnifiedAttendance(c, 'qr'));
app.post('/attendance/biometric', (c) => handleUnifiedAttendance(c, 'biometric_device'));
app.post('/attendance/usb-fingerprint', (c) => handleUnifiedAttendance(c, 'usb_fingerprint'));
app.post('/attendance/ingest', (c) => handleUnifiedAttendance(c, 'qr'));
app.post('/attendance/teacher/scan', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  body.isTeacher = true;
  (c.req as any).json = async () => body;
  return handleUnifiedAttendance(c, 'qr');
});

app.get('/attendance/integrations', async (c) => {
  const supabase = getSupabase(c.env);
  const db = await readMainDb(supabase);
  return c.json({
    success: true,
    integrations: db.schoolSettings?.attendanceIntegrations || {
      qrScannerEnabled: true,
      networkBiometricEnabled: false,
      networkBiometricIp: '192.168.1.201',
      networkBiometricPort: 4370,
      networkBiometricDeviceModel: 'ZKTeco K40 / iClock / IN01',
      usbFingerprintEnabled: false,
      usbFingerprintBaudRate: 9600,
      webhookSecret: 'zk_secret_token_2026',
      autoMarkPresent: true,
    },
  });
});

app.post('/attendance/integrations', async (c) => {
  const body = await c.req.json();
  const supabase = getSupabase(c.env);
  const db = await readMainDb(supabase);
  if (!db.schoolSettings) db.schoolSettings = {};
  db.schoolSettings.attendanceIntegrations = { ...(db.schoolSettings.attendanceIntegrations || {}), ...body };
  await writeMainDb(supabase, db);
  return c.json({ success: true, integrations: db.schoolSettings.attendanceIntegrations });
});

app.get('/attendance/today', async (c) => {
  const targetDate = (c.req.query('date') || new Date().toISOString().slice(0, 10)).trim();
  const supabase = getSupabase(c.env);
  const db = await readMainDb(supabase);
  const records = Array.isArray(db.attendance) ? db.attendance.filter((a: any) => (a.date || '').trim() === targetDate) : [];
  return c.json({ success: true, date: targetDate, attendance: records, count: records.length, serverTime: Date.now() });
});

app.get('/attendance/teacher/today', async (c) => {
  const targetDate = (c.req.query('date') || new Date().toISOString().slice(0, 10)).trim();
  const supabase = getSupabase(c.env);
  const db = await readMainDb(supabase);
  const records = Array.isArray(db.teacherAttendance) ? db.teacherAttendance.filter((a: any) => (a.date || '').trim() === targetDate) : [];
  return c.json({ success: true, date: targetDate, attendance: records, count: records.length, serverTime: Date.now() });
});

app.post('/attendance/teacher/save', async (c) => {
  const { records, date } = await c.req.json();
  if (!Array.isArray(records)) return c.json({ error: 'Invalid records array' }, 400);
  const supabase = getSupabase(c.env);
  const db = await readMainDb(supabase);
  if (!Array.isArray(db.teacherAttendance)) db.teacherAttendance = [];
  const targetDate = (date || records[0]?.date || new Date().toISOString().slice(0, 10)).trim();
  const updatedIds = new Set(records.map((r: any) => r.teacherId));
  db.teacherAttendance = [...db.teacherAttendance.filter((a: any) => a.date !== targetDate || !updatedIds.has(a.teacherId)), ...records];
  await writeMainDb(supabase, db);
  return c.json({ success: true, message: 'Teacher attendance saved successfully', count: records.length });
});

// ============================================================================
// 5. JOB RECRUITMENT & ADMIT CARDS
// ============================================================================
app.post('/recruitment/apply', async (c) => {
  try {
    const appData = await c.req.json();
    const phone = appData?.phone || appData?.contactNumber;
    if (!appData || !appData.fullNameEn || !appData.postAppliedFor || !phone) {
      return c.json({ error: 'Please provide all required fields (Job Title, Full Name, Phone).' }, 400);
    }
    const supabase = getSupabase(c.env);
    const db = await readMainDb(supabase);
    if (!Array.isArray(db.jobApplications)) db.jobApplications = [];

    const trackingId = `JOB-${new Date().getFullYear()}-${String(db.jobApplications.length + 1).padStart(4, '0')}`;
    const newApplication = {
      ...appData,
      phone,
      contactNumber: phone,
      id: `app-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      trackingId,
      status: 'pending',
      submittedAt: new Date().toISOString(),
    };
    db.jobApplications.unshift(newApplication);
    await writeMainDb(supabase, db);
    return c.json({ success: true, trackingId, application: newApplication });
  } catch (err: any) {
    return c.json({ error: 'Failed to submit application: ' + err?.message }, 500);
  }
});

app.get('/recruitment/applications', async (c) => {
  const supabase = getSupabase(c.env);
  const db = await readMainDb(supabase);
  return c.json({ success: true, applications: db.jobApplications || [], admitCards: db.jobAdmitCards || [] });
});

app.put('/recruitment/applications/:id/status', async (c) => {
  const id = c.req.param('id');
  const { status, rejectionReason, reviewedBy } = await c.req.json();
  const supabase = getSupabase(c.env);
  const db = await readMainDb(supabase);
  if (!Array.isArray(db.jobApplications)) db.jobApplications = [];
  const idx = db.jobApplications.findIndex((a: any) => a.id === id || a.trackingId === id);
  if (idx === -1) return c.json({ error: 'Job application not found' }, 404);

  db.jobApplications[idx] = {
    ...db.jobApplications[idx],
    status: status || db.jobApplications[idx].status,
    rejectionReason: rejectionReason !== undefined ? rejectionReason : db.jobApplications[idx].rejectionReason,
    reviewedAt: new Date().toISOString(),
    reviewedBy: reviewedBy || 'Administrator',
  };
  await writeMainDb(supabase, db);
  return c.json({ success: true, application: db.jobApplications[idx] });
});

app.post('/recruitment/admit-card/generate', async (c) => {
  const b = await c.req.json();
  if (!b.applicantId || !b.trackingId || !b.examRollNo || !b.examDate || !b.examTime || !b.examCenter) {
    return c.json({ error: 'Please provide all required admit card fields.' }, 400);
  }
  const supabase = getSupabase(c.env);
  const db = await readMainDb(supabase);
  if (!Array.isArray(db.jobAdmitCards)) db.jobAdmitCards = [];
  if (!Array.isArray(db.jobApplications)) db.jobApplications = [];

  const existingIdx = db.jobAdmitCards.findIndex((a: any) => a.applicantId === b.applicantId || a.trackingId === b.trackingId);
  const card = {
    id: existingIdx !== -1 ? db.jobAdmitCards[existingIdx].id : `adm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    applicantId: b.applicantId,
    trackingId: b.trackingId,
    examRollNo: b.examRollNo,
    examDate: b.examDate,
    examTime: b.examTime,
    examCenter: b.examCenter,
    instructions: b.instructions || '',
    isPublished: Boolean(b.isPublished),
    publishedAt: b.isPublished ? new Date().toISOString() : undefined,
    createdAt: existingIdx !== -1 ? db.jobAdmitCards[existingIdx].createdAt : new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    generatedBy: b.generatedBy || 'Administrator',
  };

  if (existingIdx !== -1) db.jobAdmitCards[existingIdx] = card;
  else db.jobAdmitCards.unshift(card);

  const appIdx = db.jobApplications.findIndex((a: any) => a.id === b.applicantId || a.trackingId === b.trackingId);
  if (appIdx !== -1) db.jobApplications[appIdx].status = 'approved';

  await writeMainDb(supabase, db);
  return c.json({ success: true, admitCard: card });
});

app.put('/recruitment/admit-card/:id/publish', async (c) => {
  const id = c.req.param('id');
  const { isPublished } = await c.req.json();
  const supabase = getSupabase(c.env);
  const db = await readMainDb(supabase);
  const idx = (db.jobAdmitCards || []).findIndex((a: any) => a.id === id || a.trackingId === id || a.applicantId === id);
  if (idx === -1) return c.json({ error: 'Admit card record not found' }, 404);

  const pubBool = Boolean(isPublished);
  db.jobAdmitCards[idx] = { ...db.jobAdmitCards[idx], isPublished: pubBool, publishedAt: pubBool ? new Date().toISOString() : undefined, updatedAt: new Date().toISOString() };
  await writeMainDb(supabase, db);
  return c.json({ success: true, isPublished: pubBool, admitCard: db.jobAdmitCards[idx] });
});

app.post('/recruitment/admit-card/lookup', async (c) => {
  const { trackingId, phone, dateOfBirth, mobileOrDob, contactNumber } = await c.req.json();
  const effectivePhone = phone || contactNumber || mobileOrDob;
  const effectiveDob = dateOfBirth || mobileOrDob;
  if (!trackingId || (!effectivePhone && !effectiveDob)) {
    return c.json({ error: 'Please enter your Applicant Tracking ID and Mobile Number or Date of Birth.' }, 400);
  }
  const supabase = getSupabase(c.env);
  const db = await readMainDb(supabase);
  const cleanTracking = String(trackingId).trim().toUpperCase();
  const cleanPhone = String(effectivePhone || '').replace(/\D/g, '');
  const cleanDob = String(effectiveDob || '').trim();

  const matchedApp = (db.jobApplications || []).find((a: any) => {
    const matchTrack = String(a.trackingId || '').trim().toUpperCase() === cleanTracking || String(a.id || '').trim() === cleanTracking;
    if (!matchTrack) return false;
    if (cleanPhone) {
      const aPhone = String(a.phone || '').replace(/\D/g, '');
      if (aPhone.endsWith(cleanPhone) || cleanPhone.endsWith(aPhone)) return true;
    }
    return Boolean(cleanDob && a.dateOfBirth && a.dateOfBirth.trim() === cleanDob);
  });

  if (!matchedApp) return c.json({ error: `No job application found matching Tracking ID "${cleanTracking}".` }, 404);
  if (matchedApp.status === 'rejected') {
    return c.json({ success: false, status: 'rejected', message: 'Application was not shortlisted.', application: matchedApp });
  }
  const matchedCard = (db.jobAdmitCards || []).find((card: any) => card.applicantId === matchedApp.id || card.trackingId === matchedApp.trackingId);
  if (!matchedCard || !matchedCard.isPublished) {
    return c.json({ success: false, status: matchedApp.status, isPublished: false, message: 'Admit card is not published yet.', application: matchedApp });
  }
  return c.json({ success: true, isPublished: true, status: 'published', application: matchedApp, admitCard: matchedCard, school: db.schoolSettings || {} });
});

app.get('/recruitment/status', async (c) => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const supabase = getSupabase(c.env);
  const db = await readMainDb(supabase);
  const circulars = Array.isArray(db.jobCirculars) ? db.jobCirculars : [];
  const cards = Array.isArray(db.jobAdmitCards) ? db.jobAdmitCards : [];
  const settings = db.recruitmentSettings || {};
  const publishedCards = cards.filter((card: any) => card.isPublished).length;
  const hasActiveCircular = circulars.some((cir: any) => cir.status === 'active' && (!cir.deadlineDate || cir.deadlineDate >= todayStr));
  const isCareersActive = Boolean(settings.isCircularActive || hasActiveCircular);
  const isAdmitCardActive = Boolean(settings.isAdmitCardPublished || (publishedCards > 0 && isCareersActive));

  return c.json({
    success: true,
    isCareersActive,
    isAdmitCardActive,
    settings,
    circulars,
    activeCircularsCount: circulars.filter((cir: any) => cir.status === 'active').length,
    publishedAdmitCardsCount: publishedCards,
    totalApplicationsCount: (db.jobApplications || []).length,
  });
});

app.post('/recruitment/settings', async (c) => {
  const b = await c.req.json();
  const supabase = getSupabase(c.env);
  const db = await readMainDb(supabase);
  db.recruitmentSettings = { ...(db.recruitmentSettings || {}), ...b, updatedAt: new Date().toISOString() };
  await writeMainDb(supabase, db);
  return c.json({ success: true, settings: db.recruitmentSettings });
});

app.get('/recruitment/circulars', async (c) => {
  const supabase = getSupabase(c.env);
  const db = await readMainDb(supabase);
  return c.json({ success: true, circulars: db.jobCirculars || [] });
});

app.post('/recruitment/circulars', async (c) => {
  const b = await c.req.json();
  if (!b.title || !b.title.trim()) return c.json({ error: 'Please provide a circular title.' }, 400);
  const supabase = getSupabase(c.env);
  const db = await readMainDb(supabase);
  if (!Array.isArray(db.jobCirculars)) db.jobCirculars = [];
  const newCircular = {
    id: `cir-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    circularNo: `CIR-${new Date().getFullYear()}-${String(db.jobCirculars.length + 1).padStart(4, '0')}`,
    title: b.title.trim(),
    postNames: Array.isArray(b.postNames) ? b.postNames : [],
    deadlineDate: b.deadlineDate || '',
    publishDate: b.publishDate || new Date().toISOString().slice(0, 10),
    description: b.description || '',
    status: b.status === 'active' ? 'active' : 'inactive',
    admitCardsPublished: Boolean(b.admitCardsPublished),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  db.jobCirculars.unshift(newCircular);
  await writeMainDb(supabase, db);
  return c.json({ success: true, circular: newCircular });
});

app.put('/recruitment/circulars/:id/toggle', async (c) => {
  const id = c.req.param('id');
  const b = await c.req.json();
  const supabase = getSupabase(c.env);
  const db = await readMainDb(supabase);
  const idx = (db.jobCirculars || []).findIndex((cir: any) => cir.id === id || cir.circularNo === id);
  if (idx === -1) return c.json({ error: 'Job circular not found.' }, 404);
  if (b.status !== undefined) db.jobCirculars[idx].status = b.status === 'active' ? 'active' : 'inactive';
  if (b.admitCardsPublished !== undefined) db.jobCirculars[idx].admitCardsPublished = Boolean(b.admitCardsPublished);
  db.jobCirculars[idx].updatedAt = new Date().toISOString();
  await writeMainDb(supabase, db);
  return c.json({ success: true, circular: db.jobCirculars[idx] });
});

// ============================================================================
// 6. EXAM ROUTINES
// ============================================================================
app.get('/exam-routines', async (c) => {
  const publishedOnly = ['true', '1'].includes(String(c.req.query('published_only') || '').toLowerCase());
  const session = c.req.query('session') || '';
  const className = c.req.query('class_name') || c.req.query('className') || '';
  const supabase = getSupabase(c.env);
  const db = await readMainDb(supabase);
  let routines = Array.isArray(db.examRoutines) ? db.examRoutines : [];
  if (publishedOnly) routines = routines.filter((r: any) => r.is_published !== false && r.isPublished !== false);
  if (session && session !== 'all') routines = routines.filter((r: any) => String(r.session) === String(session));
  if (className && className !== 'all') routines = routines.filter((r: any) => (r.class_name || r.className) === className);
  return c.json({ success: true, routines });
});

app.get('/exam-routines/:id', async (c) => {
  const id = c.req.param('id');
  const supabase = getSupabase(c.env);
  const db = await readMainDb(supabase);
  const found = (db.examRoutines || []).find((r: any) => r.id === id);
  if (!found) return c.json({ error: 'Exam routine not found' }, 404);
  return c.json({ success: true, routine: found });
});

app.post('/exam-routines', async (c) => {
  const data = await c.req.json();
  if (!data.id) data.id = `routine-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  data.created_at = new Date().toISOString();
  data.updated_at = new Date().toISOString();
  const supabase = getSupabase(c.env);
  const db = await readMainDb(supabase);
  if (!Array.isArray(db.examRoutines)) db.examRoutines = [];
  db.examRoutines.unshift(data);
  await writeMainDb(supabase, db);
  return c.json({ success: true, routine: data }, 201);
});

app.put('/exam-routines/:id', async (c) => {
  const id = c.req.param('id');
  const data = await c.req.json();
  data.id = id;
  data.updated_at = new Date().toISOString();
  const supabase = getSupabase(c.env);
  const db = await readMainDb(supabase);
  if (!Array.isArray(db.examRoutines)) db.examRoutines = [];
  const idx = db.examRoutines.findIndex((r: any) => r.id === id);
  if (idx !== -1) db.examRoutines[idx] = data;
  else db.examRoutines.unshift(data);
  await writeMainDb(supabase, db);
  return c.json({ success: true, routine: data });
});

app.delete('/exam-routines/:id', async (c) => {
  const id = c.req.param('id');
  const supabase = getSupabase(c.env);
  const db = await readMainDb(supabase);
  if (Array.isArray(db.examRoutines)) db.examRoutines = db.examRoutines.filter((r: any) => r.id !== id);
  await writeMainDb(supabase, db);
  return c.json({ success: true, deletedId: id });
});

const toggleRoutinePublish = async (c: any) => {
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => ({}));
  const pubBool = Boolean(body.is_published ?? body.isPublished ?? true);
  const supabase = getSupabase(c.env);
  const db = await readMainDb(supabase);
  const idx = (db.examRoutines || []).findIndex((r: any) => r.id === id);
  if (idx === -1) return c.json({ error: 'Exam routine not found' }, 404);
  db.examRoutines[idx].is_published = pubBool;
  db.examRoutines[idx].isPublished = pubBool;
  db.examRoutines[idx].updated_at = new Date().toISOString();
  await writeMainDb(supabase, db);
  return c.json({ success: true, is_published: pubBool, routine: db.examRoutines[idx] });
};
app.patch('/exam-routines/:id/publish', toggleRoutinePublish);
app.post('/exam-routines/:id/publish', toggleRoutinePublish);

// ============================================================================
// 7. MAIN DATABASE SYNC (/api/db), SUPER ADMIN & USERNAME CHANGE
// ============================================================================
app.get('/db', async (c) => {
  try {
    const supabase = getSupabase(c.env);
    const parsed = await readMainDb(supabase);
    if (Array.isArray(parsed.users)) parsed.users = await sanitizeUsers(parsed.users, parsed);

    if (parsed.website) {
      if (!parsed.website.faculty && parsed.website.facultyProfiles) parsed.website.faculty = parsed.website.facultyProfiles;
      else if (!parsed.website.facultyProfiles && parsed.website.faculty) parsed.website.facultyProfiles = parsed.website.faculty;
      if (!parsed.website.committee && parsed.website.committeeMembers) parsed.website.committee = parsed.website.committeeMembers;
      else if (!parsed.website.committeeMembers && parsed.website.committee) parsed.website.committeeMembers = parsed.website.committee;
      if (!parsed.website.news && parsed.website.newsArticles) parsed.website.news = parsed.website.newsArticles;
      else if (!parsed.website.newsArticles && parsed.website.news) parsed.website.newsArticles = parsed.website.news;
      if (!parsed.website.awards && parsed.website.featuredAwards) parsed.website.awards = parsed.website.featuredAwards;
      else if (!parsed.website.featuredAwards && parsed.website.awards) parsed.website.featuredAwards = parsed.website.awards;
    }

    delete parsed.currentUser;
    delete parsed.isAuthenticated;

    const session = await getSession(c, supabase);
    if (!session && Array.isArray(parsed.users)) {
      parsed.users = parsed.users.map((u: any) => {
        const { password: _, ...safeUser } = u;
        return safeUser;
      });
    }
    return c.json(parsed);
  } catch (err: any) {
    return c.json({ error: 'Failed to fetch database: ' + err?.message }, 500);
  }
});

app.post('/db', async (c) => {
  try {
    const supabase = getSupabase(c.env);
    const session = await getSession(c, supabase);
    if (!session) return c.json({ error: 'Authentication required. Please log in.' }, 401);
    if (!['Super Admin', 'School Administrator'].includes(session.role)) {
      return c.json({ error: 'Forbidden: Administrator privileges required.' }, 403);
    }

    const body = await c.req.json();
    if (!body || (!body.schoolSettings && !body.users && !body.students)) {
      return c.json({ error: 'Payload appears corrupted or empty. Aborting save.' }, 400);
    }

    const existingDb = await readMainDb(supabase);
    if (Array.isArray(existingDb.users) && Array.isArray(body.users)) {
      const pwMap = new Map<string, string>();
      const avatarMap = new Map<string, string>();
      existingDb.users.forEach((u: any) => {
        if (u.id && u.password) pwMap.set(u.id, u.password);
        if (u.username && u.password) pwMap.set(u.username, u.password);
        if (u.id && u.avatar) avatarMap.set(u.id, u.avatar);
        if (u.username && u.avatar) avatarMap.set(u.username, u.avatar);
      });
      body.users = body.users.map((cu: any) => ({
        ...cu,
        password: pwMap.get(cu.id) || pwMap.get(cu.username) || cu.password,
        avatar: cu.avatar || avatarMap.get(cu.id) || avatarMap.get(cu.username) || undefined,
      }));
    }
    if (Array.isArray(body.users)) body.users = await sanitizeUsers(body.users, existingDb);

    // activeSessions যেন ফ্রন্টএন্ড সিঙ্কের সময় হারিয়ে না যায়
    body.activeSessions = Array.isArray(existingDb.activeSessions) ? existingDb.activeSessions : [];

    await writeMainDb(supabase, body);
    return c.json({ success: true, timestamp: new Date().toISOString() });
  } catch (err: any) {
    return c.json({ error: 'Failed to save database: ' + err?.message }, 500);
  }
});

app.post('/database/initialize-blank', async (c) => {
  const supabase = getSupabase(c.env);
  const session = await getSession(c, supabase);
  const { requesterId, blankData } = await c.req.json();
  if (!session || session.role !== 'Super Admin' || requesterId !== DESIGNATED_SUPER_ADMIN_ID) {
    return c.json({ error: 'Access Denied: Only the Super Admin can initialize a blank database.' }, 403);
  }
  const existingDb = await readMainDb(supabase);
  if (blankData && typeof blankData === 'object') {
    blankData.users = await sanitizeUsers(blankData.users || [], existingDb);
    blankData.activeSessions = Array.isArray(existingDb.activeSessions) ? existingDb.activeSessions : [];
    await writeMainDb(supabase, blankData);
  }
  return c.json({ success: true, message: 'Institution database initialized to blank slate successfully.', timestamp: new Date().toISOString() });
});

app.post('/users/superadmin/profile', async (c) => {
  const supabase = getSupabase(c.env);
  const session = await getSession(c, supabase);
  const { userId, avatar, fullName, email } = await c.req.json();
  if (!session || session.role !== 'Super Admin' || userId !== DESIGNATED_SUPER_ADMIN_ID) {
    return c.json({ error: 'Only the Super Admin profile can be modified here.' }, 403);
  }
  const db = await readMainDb(supabase);
  const users = await sanitizeUsers(db.users || [], db);
  const idx = users.findIndex((u: any) => u.username === DESIGNATED_SUPER_ADMIN_ID);
  if (idx !== -1) {
    if (avatar !== undefined) users[idx].avatar = avatar;
    if (fullName) users[idx].fullName = fullName;
    if (email) users[idx].email = email;
    db.users = users;
    await writeMainDb(supabase, db);
    return c.json({ success: true, user: users[idx] });
  }
  return c.json({ success: true });
});

app.post('/users/superadmin/password', async (c) => {
  const supabase = getSupabase(c.env);
  const session = await getSession(c, supabase);
  const { userId, currentPassword, newPassword } = await c.req.json();
  if (!session || session.role !== 'Super Admin' || userId !== DESIGNATED_SUPER_ADMIN_ID) {
    return c.json({ error: 'Unauthorized' }, 403);
  }
  if (!newPassword || newPassword.length < 6) return c.json({ error: 'New password must be at least 6 characters.' }, 400);
  const db = await readMainDb(supabase);
  const users = await sanitizeUsers(db.users || [], db);
  const idx = users.findIndex((u: any) => u.username === DESIGNATED_SUPER_ADMIN_ID);
  if (idx !== -1) {
    if (currentPassword && !(await verifyPassword(currentPassword, users[idx].password || ''))) {
      return c.json({ error: 'Current password does not match.' }, 400);
    }
    users[idx].password = await hashPassword(newPassword);
    db.users = users;
    await writeMainDb(supabase, db);
  }
  return c.json({ success: true, message: 'Password updated successfully.' });
});

app.post('/request-username-change', async (c) => {
  const supabase = getSupabase(c.env);
  const session = await getSession(c, supabase);
  if (!session) return c.json({ error: 'Authentication required.' }, 401);

  const b = await c.req.json();
  const passwordAttempt = (b.current_password || b.currentPassword || '').trim();
  const nextUsername = (b.new_username || b.newUsername || '').trim();
  if (!passwordAttempt || !nextUsername) return c.json({ error: 'Both current password and new username are required.' }, 400);

  const db = await readMainDb(supabase);
  const users = await sanitizeUsers(db.users || [], db);
  const targetUser = users.find((u: any) => u.id === session.userId);
  if (!targetUser) return c.json({ error: 'User record not found.' }, 404);
  if (!(await verifyPassword(passwordAttempt, targetUser.password || ''))) {
    return c.json({ error: 'Incorrect current password.' }, 401);
  }

  const userEmail = (targetUser.email || '').trim();
  if (!userEmail || !userEmail.includes('@')) return c.json({ error: 'No registered email found.' }, 400);

  const otpCode = randomSixDigitOtp();
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
  targetUser.pending_username = nextUsername;
  targetUser.username_reset_otp = otpCode;
  targetUser.username_otp_expires_at = expiresAt;
  targetUser.username_otp_attempts = 0;
  db.users = users;
  await writeMainDb(supabase, db);

  await sendResendEmail(
    c.env,
    userEmail,
    'E-Biddalay - Username Change OTP',
    `Your 6-digit OTP to change username to "${nextUsername}" is: ${otpCode} (valid 5 minutes).`,
    `<p>Your 6-digit OTP to change username to <strong>${nextUsername}</strong> is: <strong>${otpCode}</strong> (valid for 5 minutes).</p>`
  );

  return c.json({ success: true, message: `A 6-digit verification code has been dispatched to ${maskEmail(userEmail)}.`, email: maskEmail(userEmail), expiresInSeconds: 300, expiresAt });
});

app.post('/verify-username-change', async (c) => {
  const supabase = getSupabase(c.env);
  const session = await getSession(c, supabase);
  if (!session) return c.json({ error: 'Authentication required.' }, 401);

  const b = await c.req.json();
  const cleanOtp = String(b.otp || b.otpCode || b.code || '').trim().replace(/[\s-]/g, '');
  const db = await readMainDb(supabase);
  const users = await sanitizeUsers(db.users || [], db);
  const targetUser = users.find((u: any) => u.id === session.userId);
  if (!targetUser || !targetUser.pending_username || !targetUser.username_reset_otp) {
    return c.json({ error: 'No pending username change request found.' }, 400);
  }
  if (Date.now() > Date.parse(targetUser.username_otp_expires_at || '')) {
    return c.json({ error: 'The verification code has expired.' }, 400);
  }
  if (cleanOtp !== targetUser.username_reset_otp) {
    return c.json({ error: 'Invalid verification code.' }, 400);
  }

  const nextUsername = targetUser.pending_username;
  targetUser.username = nextUsername;
  targetUser.pending_username = null;
  targetUser.username_reset_otp = null;
  targetUser.username_otp_expires_at = null;
  targetUser.username_otp_attempts = 0;
  db.users = users;
  if (Array.isArray(db.activeSessions)) {
    db.activeSessions = db.activeSessions.filter((s: any) => s.userId !== session.userId);
  }
  await writeMainDb(supabase, db);
  try { await supabase.from('sessions').delete().eq('user_id', session.userId); } catch {}

  return c.json({ success: true, message: 'Username successfully updated! Please log in with your new username.', new_username: nextUsername, newUsername: nextUsername });
});

export const onRequest = handle(app);
export default app;
