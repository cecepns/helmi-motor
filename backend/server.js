require('dotenv').config();
const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'helmi-motor-secret-key';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1d';
const UPLOAD_DIR = path.join(__dirname, process.env.UPLOAD_DIR || 'uploads-helmi-motor');

// Ensure upload directory exists
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// ============================================================================
// MIDDLEWARE SETUP
// ============================================================================
app.use(
  cors({
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : '*',
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(UPLOAD_DIR));

// Multer configuration for proof uploads
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['.jpg', '.jpeg', '.png', '.webp', '.pdf'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Format file harus JPG, PNG, WEBP, atau PDF (maks 5MB)'));
    }
  },
});

// ============================================================================
// DATABASE POOL
// ============================================================================
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'helmi_motor_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  decimalNumbers: true,
  dateStrings: true,
});

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================
function parsePagination(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const rawLimit = parseInt(query.limit, 10) || 10;
  const allowedLimits = [10, 25, 50, 100];
  const limit = allowedLimits.includes(rawLimit) ? rawLimit : 10;
  const offset = (page - 1) * limit;
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  return { page, limit, offset, search };
}

function buildPagination(page, limit, total) {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

function resolveBranchId(user, requestedBranchId) {
  if (user.role === 'owner' || user.role === 'kantor_pusat') {
    if (requestedBranchId && requestedBranchId !== 'all' && requestedBranchId !== '') {
      const parsed = parseInt(requestedBranchId, 10);
      return Number.isNaN(parsed) ? null : parsed;
    }
    return null;
  }
  return user.branch_id;
}

function generateDocNo(prefix, branchCode = 'PUSAT') {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${branchCode}-${y}${m}${d}-${rand}`;
}

async function recalculateAccountBalance(conn, accountId) {
  const [[acc]] = await conn.query('SELECT id, initial_balance FROM accounts WHERE id = ?', [accountId]);
  if (!acc) return 0;

  const [[trxAgg]] = await conn.query(
    `SELECT
       COALESCE(SUM(CASE WHEN type = 'in' AND status IN ('active', 'void_requested') THEN amount ELSE 0 END), 0) AS total_in,
       COALESCE(SUM(CASE WHEN type = 'out' AND status IN ('active', 'void_requested') THEN amount ELSE 0 END), 0) AS total_out
     FROM transactions
     WHERE account_id = ?`,
    [accountId]
  );

  const [[trfIn]] = await conn.query(
    `SELECT COALESCE(SUM(amount), 0) AS total_in
     FROM transfers
     WHERE to_account_id = ? AND status = 'active'`,
    [accountId]
  );

  const [[trfOut]] = await conn.query(
    `SELECT COALESCE(SUM(amount), 0) AS total_out
     FROM transfers
     WHERE from_account_id = ? AND status = 'active'`,
    [accountId]
  );

  const [[hoIn]] = await conn.query(
    `SELECT COALESCE(SUM(amount), 0) AS total_in
     FROM head_office_transfers
     WHERE to_account_id = ? AND status = 'active'`,
    [accountId]
  );

  const [[hoOut]] = await conn.query(
    `SELECT COALESCE(SUM(amount), 0) AS total_out
     FROM head_office_transfers
     WHERE from_account_id = ? AND status = 'active'`,
    [accountId]
  );

  const balance =
    Number(acc.initial_balance) +
    Number(trxAgg.total_in) -
    Number(trxAgg.total_out) +
    Number(trfIn.total_in) -
    Number(trfOut.total_out) +
    Number(hoIn.total_in) -
    Number(hoOut.total_out);

  await conn.query('UPDATE accounts SET current_balance = ? WHERE id = ?', [balance, accountId]);
  return balance;
}

async function logAudit(conn, { userId, branchId, action, entityType, entityId, description, oldValues, newValues, ip }) {
  try {
    await conn.query(
      `INSERT INTO audit_logs (user_id, branch_id, action, entity_type, entity_id, description, old_values, new_values, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId || null,
        branchId || null,
        action,
        entityType,
        entityId || null,
        description || null,
        oldValues ? JSON.stringify(oldValues) : null,
        newValues ? JSON.stringify(newValues) : null,
        ip || null,
      ]
    );
  } catch (err) {
    console.error('Audit log error:', err.message);
  }
}

// ============================================================================
// AUTHENTICATION & AUTHORIZATION MIDDLEWARE
// ============================================================================
async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Token autentikasi tidak ditemukan' });
    }
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    const [[user]] = await pool.query(
      `SELECT u.id, u.name, u.username, u.email, u.role, u.branch_id, u.is_active,
              b.code AS branch_code, b.name AS branch_name
       FROM users u
       LEFT JOIN branches b ON b.id = u.branch_id
       WHERE u.id = ?`,
      [decoded.id]
    );

    if (!user || !user.is_active) {
      return res.status(401).json({ success: false, message: 'Akun tidak aktif atau tidak ditemukan' });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Sesi berakhir atau token tidak valid' });
  }
}

function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Anda tidak memiliki hak akses untuk aksi ini' });
    }
    next();
  };
}

// ============================================================================
// HEALTH CHECK
// ============================================================================
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ success: true, message: 'HMFS API berjalan normal', database: 'connected' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Database tidak terhubung', error: err.message });
  }
});

// ============================================================================
// AUTH ROUTES
// ============================================================================
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ success: false, message: 'Username dan password wajib diisi' });
    }

    const [[user]] = await pool.query(
      `SELECT u.*, b.code AS branch_code, b.name AS branch_name
       FROM users u
       LEFT JOIN branches b ON b.id = u.branch_id
       WHERE u.username = ? LIMIT 1`,
      [username.trim()]
    );

    if (!user) {
      return res.status(401).json({ success: false, message: 'Username atau password salah' });
    }

    if (!user.is_active) {
      return res.status(403).json({ success: false, message: 'Akun dinonaktifkan. Hubungi Owner.' });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Username atau password salah' });
    }

    const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

    await logAudit(pool, {
      userId: user.id,
      branchId: user.branch_id,
      action: 'LOGIN',
      entityType: 'users',
      entityId: user.id,
      description: `User ${user.username} (${user.role}) berhasil login`,
      ip: req.ip,
    });

    res.json({
      success: true,
      message: 'Login berhasil',
      data: {
        token,
        user: {
          id: user.id,
          name: user.name,
          username: user.username,
          email: user.email,
          role: user.role,
          branch_id: user.branch_id,
          branch_code: user.branch_code,
          branch_name: user.branch_name,
        },
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memproses login', error: err.message });
  }
});

app.get('/api/auth/profile', authenticate, async (req, res) => {
  res.json({ success: true, data: req.user });
});

app.put('/api/auth/profile', authenticate, async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Nama lengkap wajib diisi' });
    }

    if (password && password.trim() !== '') {
      if (password.trim().length < 6) {
        return res.status(400).json({ success: false, message: 'Password baru minimal 6 karakter' });
      }
      const passwordHash = await bcrypt.hash(password.trim(), 10);
      await pool.query('UPDATE users SET name = ?, email = ?, password_hash = ? WHERE id = ?', [
        name.trim(),
        email ? email.trim() : null,
        passwordHash,
        req.user.id,
      ]);
    } else {
      await pool.query('UPDATE users SET name = ?, email = ? WHERE id = ?', [
        name.trim(),
        email ? email.trim() : null,
        req.user.id,
      ]);
    }

    await logAudit(pool, {
      userId: req.user.id,
      branchId: req.user.branch_id,
      action: 'UPDATE_PROFILE',
      entityType: 'users',
      entityId: req.user.id,
      description: `Pengguna ${req.user.username} memperbarui profil`,
      ip: req.ip,
    });

    res.json({ success: true, message: 'Profil berhasil diperbarui' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memperbarui profil', error: err.message });
  }
});

// ============================================================================
// BRANCHES ROUTES
// ============================================================================
app.get('/api/branches', authenticate, async (req, res) => {
  try {
    const { page, limit, offset, search } = parsePagination(req.query);
    const conditions = [];
    const params = [];

    if (req.user.role !== 'owner' && req.user.role !== 'kantor_pusat') {
      conditions.push('b.id = ?');
      params.push(req.user.branch_id);
    }

    if (search) {
      conditions.push('(b.name LIKE ? OR b.code LIKE ? OR b.address LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    if (req.query.is_active !== undefined && req.query.is_active !== '') {
      conditions.push('b.is_active = ?');
      params.push(Number(req.query.is_active));
    }

    if (req.query.exclude_head_office === '1') {
      conditions.push('b.is_head_office = 0');
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM branches b ${whereClause}`, params);

    const [rows] = await pool.query(
      `SELECT b.*,
              MAX(CASE WHEN a.account_type = 'sparepart' THEN a.current_balance ELSE 0 END) AS sparepart_balance,
              MAX(CASE WHEN a.account_type = 'laba' THEN a.current_balance ELSE 0 END) AS laba_balance,
              MAX(CASE WHEN a.account_type = 'jasa' THEN a.current_balance ELSE 0 END) AS jasa_balance
       FROM branches b
       LEFT JOIN accounts a ON a.branch_id = b.id
       ${whereClause}
       GROUP BY b.id
       ORDER BY b.is_head_office ASC, b.id ASC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({ success: true, data: rows, pagination: buildPagination(page, limit, total) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat data cabang', error: err.message });
  }
});

app.post('/api/branches', authenticate, authorize('owner'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { code, name, address, phone } = req.body;
    if (!code || !name) {
      return res.status(400).json({ success: false, message: 'Kode dan nama cabang wajib diisi' });
    }

    await conn.beginTransaction();
    const [result] = await conn.query(
      'INSERT INTO branches (code, name, address, phone, is_active) VALUES (?, ?, ?, ?, 1)',
      [code.trim().toUpperCase(), name.trim(), address || null, phone || null]
    );
    const branchId = result.insertId;

    await conn.query(
      `INSERT INTO accounts (branch_id, account_type, name, initial_balance, current_balance) VALUES
       (?, 'sparepart', ?, 0, 0),
       (?, 'laba', ?, 0, 0),
       (?, 'jasa', ?, 0, 0)`,
      [branchId, `Kas Sparepart - ${name.trim()}`, branchId, `Kas Laba - ${name.trim()}`, branchId, `Kas Jasa - ${name.trim()}`]
    );

    await logAudit(conn, {
      userId: req.user.id,
      branchId,
      action: 'CREATE_BRANCH',
      entityType: 'branches',
      entityId: branchId,
      description: `Menambahkan cabang baru: ${name.trim()} (${code.trim().toUpperCase()})`,
      ip: req.ip,
    });

    await conn.commit();
    res.status(201).json({ success: true, message: 'Cabang berhasil ditambahkan', data: { id: branchId } });
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ success: false, message: 'Kode cabang sudah digunakan' });
    }
    res.status(500).json({ success: false, message: 'Gagal menambahkan cabang', error: err.message });
  } finally {
    conn.release();
  }
});

app.put('/api/branches/:id', authenticate, authorize('owner'), async (req, res) => {
  try {
    const { id } = req.params;
    const { code, name, address, phone, is_active } = req.body;
    if (!code || !name) {
      return res.status(400).json({ success: false, message: 'Kode dan nama cabang wajib diisi' });
    }

    await pool.query(
      'UPDATE branches SET code = ?, name = ?, address = ?, phone = ?, is_active = ? WHERE id = ?',
      [code.trim().toUpperCase(), name.trim(), address || null, phone || null, is_active ? 1 : 0, id]
    );

    res.json({ success: true, message: 'Data cabang berhasil diperbarui' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memperbarui cabang', error: err.message });
  }
});

app.delete('/api/branches/:id', authenticate, authorize('owner'), async (req, res) => {
  try {
    const { id } = req.params;
    const [[branch]] = await pool.query('SELECT * FROM branches WHERE id = ?', [id]);
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Cabang tidak ditemukan' });
    }

    await pool.query('DELETE FROM branches WHERE id = ?', [id]);

    await logAudit(pool, {
      userId: req.user.id,
      branchId: null,
      action: 'DELETE_BRANCH',
      entityType: 'branches',
      entityId: id,
      description: `Menghapus cabang ${branch.code} - ${branch.name}`,
      oldValues: branch,
      ip: req.ip,
    });

    res.json({ success: true, message: 'Cabang berhasil dihapus' });
  } catch (err) {
    if (err.code === 'ER_ROW_IS_REFERENCED_2' || err.errno === 1451) {
      return res.status(400).json({
        success: false,
        message: 'Cabang tidak dapat dihapus karena sudah memiliki riwayat transaksi/closing. Nonaktifkan melalui menu Edit.',
      });
    }
    res.status(500).json({ success: false, message: 'Gagal menghapus cabang', error: err.message });
  }
});

// ============================================================================
// USERS ROUTES
// ============================================================================
app.get('/api/users', authenticate, authorize('owner', 'kantor_pusat'), async (req, res) => {
  try {
    const { page, limit, offset, search } = parsePagination(req.query);
    const conditions = [];
    const params = [];

    if (search) {
      conditions.push('(u.name LIKE ? OR u.username LIKE ? OR u.email LIKE ? OR b.name LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (req.query.role) {
      conditions.push('u.role = ?');
      params.push(req.query.role);
    }
    if (req.query.branch_id) {
      conditions.push('u.branch_id = ?');
      params.push(Number(req.query.branch_id));
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM users u LEFT JOIN branches b ON b.id = u.branch_id ${whereClause}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT u.id, u.name, u.username, u.email, u.role, u.branch_id, u.is_active, u.created_at,
              b.name AS branch_name, b.code AS branch_code
       FROM users u
       LEFT JOIN branches b ON b.id = u.branch_id
       ${whereClause}
       ORDER BY u.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({ success: true, data: rows, pagination: buildPagination(page, limit, total) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat data pengguna', error: err.message });
  }
});

app.post('/api/users', authenticate, authorize('owner'), async (req, res) => {
  try {
    const { name, username, email, password, role, branch_id, is_active } = req.body;
    if (!name || !username || !password || !role) {
      return res.status(400).json({ success: false, message: 'Nama, username, password, dan peran wajib diisi' });
    }
    if (['kepala_bengkel', 'admin_kasir'].includes(role) && !branch_id) {
      return res.status(400).json({ success: false, message: 'Cabang wajib dipilih untuk Kepala Bengkel / Admin Kasir' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const resolvedBranch = ['owner', 'kantor_pusat'].includes(role) ? null : Number(branch_id);

    const [result] = await pool.query(
      `INSERT INTO users (name, username, email, password_hash, role, branch_id, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [name.trim(), username.trim(), email || null, passwordHash, role, resolvedBranch, is_active !== false ? 1 : 0]
    );

    await logAudit(pool, {
      userId: req.user.id,
      branchId: resolvedBranch,
      action: 'CREATE_USER',
      entityType: 'users',
      entityId: result.insertId,
      description: `Menambahkan pengguna ${username.trim()} (${role})`,
      ip: req.ip,
    });

    res.status(201).json({ success: true, message: 'Pengguna berhasil ditambahkan', data: { id: result.insertId } });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ success: false, message: 'Username sudah digunakan' });
    }
    res.status(500).json({ success: false, message: 'Gagal menambahkan pengguna', error: err.message });
  }
});

app.put('/api/users/:id', authenticate, authorize('owner'), async (req, res) => {
  try {
    const { id } = req.params;
    const { name, username, email, password, role, branch_id, is_active } = req.body;
    if (!name || !username || !role) {
      return res.status(400).json({ success: false, message: 'Nama, username, dan peran wajib diisi' });
    }
    if (['kepala_bengkel', 'admin_kasir'].includes(role) && !branch_id) {
      return res.status(400).json({ success: false, message: 'Cabang wajib dipilih untuk Kepala Bengkel / Admin Kasir' });
    }

    const resolvedBranch = ['owner', 'kantor_pusat'].includes(role) ? null : Number(branch_id);

    if (password && password.trim() !== '') {
      const passwordHash = await bcrypt.hash(password, 10);
      await pool.query(
        `UPDATE users SET name = ?, username = ?, email = ?, password_hash = ?, role = ?, branch_id = ?, is_active = ? WHERE id = ?`,
        [name.trim(), username.trim(), email || null, passwordHash, role, resolvedBranch, is_active ? 1 : 0, id]
      );
    } else {
      await pool.query(
        `UPDATE users SET name = ?, username = ?, email = ?, role = ?, branch_id = ?, is_active = ? WHERE id = ?`,
        [name.trim(), username.trim(), email || null, role, resolvedBranch, is_active ? 1 : 0, id]
      );
    }

    res.json({ success: true, message: 'Data pengguna berhasil diperbarui' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ success: false, message: 'Username sudah digunakan' });
    }
    res.status(500).json({ success: false, message: 'Gagal memperbarui pengguna', error: err.message });
  }
});

app.delete('/api/users/:id', authenticate, authorize('owner'), async (req, res) => {
  try {
    const { id } = req.params;
    if (Number(id) === req.user.id) {
      return res.status(400).json({ success: false, message: 'Tidak dapat menonaktifkan akun sendiri' });
    }
    await pool.query('UPDATE users SET is_active = 0 WHERE id = ?', [id]);
    res.json({ success: true, message: 'Pengguna berhasil dinonaktifkan' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal menonaktifkan pengguna', error: err.message });
  }
});

// ============================================================================
// SUPPLIERS ROUTES
// ============================================================================
app.get('/api/suppliers', authenticate, async (req, res) => {
  try {
    const { page, limit, offset, search } = parsePagination(req.query);
    const conditions = [];
    const params = [];

    if (search) {
      conditions.push('(name LIKE ? OR code LIKE ? OR phone LIKE ? OR bank_name LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (req.query.is_active !== undefined && req.query.is_active !== '') {
      conditions.push('is_active = ?');
      params.push(Number(req.query.is_active));
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM suppliers ${whereClause}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM suppliers ${whereClause} ORDER BY name ASC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({ success: true, data: rows, pagination: buildPagination(page, limit, total) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat data supplier', error: err.message });
  }
});

app.post('/api/suppliers', authenticate, authorize('owner', 'kantor_pusat'), async (req, res) => {
  try {
    const { code, name, phone, address, bank_name, bank_account } = req.body;
    if (!code || !name) {
      return res.status(400).json({ success: false, message: 'Kode dan nama supplier wajib diisi' });
    }
    const [result] = await pool.query(
      `INSERT INTO suppliers (code, name, phone, address, bank_name, bank_account, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 1)`,
      [code.trim().toUpperCase(), name.trim(), phone || null, address || null, bank_name || null, bank_account || null]
    );
    res.status(201).json({ success: true, message: 'Supplier berhasil ditambahkan', data: { id: result.insertId } });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ success: false, message: 'Kode supplier sudah terdaftar' });
    }
    res.status(500).json({ success: false, message: 'Gagal menambahkan supplier', error: err.message });
  }
});

app.put('/api/suppliers/:id', authenticate, authorize('owner', 'kantor_pusat'), async (req, res) => {
  try {
    const { id } = req.params;
    const { code, name, phone, address, bank_name, bank_account, is_active } = req.body;
    if (!code || !name) {
      return res.status(400).json({ success: false, message: 'Kode dan nama supplier wajib diisi' });
    }
    await pool.query(
      `UPDATE suppliers SET code = ?, name = ?, phone = ?, address = ?, bank_name = ?, bank_account = ?, is_active = ? WHERE id = ?`,
      [code.trim().toUpperCase(), name.trim(), phone || null, address || null, bank_name || null, bank_account || null, is_active ? 1 : 0, id]
    );
    res.json({ success: true, message: 'Data supplier berhasil diperbarui' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memperbarui supplier', error: err.message });
  }
});

app.delete('/api/suppliers/:id', authenticate, authorize('owner'), async (req, res) => {
  try {
    await pool.query('UPDATE suppliers SET is_active = 0 WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Supplier berhasil dinonaktifkan' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal menonaktifkan supplier', error: err.message });
  }
});

// ============================================================================
// CATEGORIES ROUTES
// ============================================================================
app.get('/api/categories', authenticate, async (req, res) => {
  try {
    const { page, limit, offset, search } = parsePagination(req.query);
    const conditions = ['is_active = 1'];
    const params = [];

    if (search) {
      conditions.push('(code LIKE ? OR name LIKE ? OR description LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (req.query.type) {
      conditions.push('type = ?');
      params.push(req.query.type);
    }
    if (req.query.account_type) {
      conditions.push('account_type = ?');
      params.push(req.query.account_type);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM categories ${whereClause}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM categories ${whereClause} ORDER BY code ASC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({ success: true, data: rows, pagination: buildPagination(page, limit, total) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat kategori', error: err.message });
  }
});

// ============================================================================
// ACCOUNTS ROUTES (Kas Sparepart & Kas Laba & Jasa)
// ============================================================================
app.get('/api/accounts', authenticate, async (req, res) => {
  try {
    const { page, limit, offset, search } = parsePagination(req.query);
    const branchId = resolveBranchId(req.user, req.query.branch_id);
    const conditions = [];
    const params = [];

    if (branchId) {
      conditions.push('a.branch_id = ?');
      params.push(branchId);
    }
    if (req.query.account_type) {
      conditions.push('a.account_type = ?');
      params.push(req.query.account_type);
    }
    if (search) {
      conditions.push('(a.name LIKE ? OR b.name LIKE ? OR b.code LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM accounts a JOIN branches b ON b.id = a.branch_id ${whereClause}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT a.*, b.code AS branch_code, b.name AS branch_name
       FROM accounts a
       JOIN branches b ON b.id = a.branch_id
       ${whereClause}
       ORDER BY b.id ASC, a.account_type ASC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({ success: true, data: rows, pagination: buildPagination(page, limit, total) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat data rekening', error: err.message });
  }
});

app.put('/api/accounts/:id/initial-balance', authenticate, authorize('owner'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    const initialBalance = Number(req.body.initial_balance);
    if (Number.isNaN(initialBalance) || initialBalance < 0) {
      return res.status(400).json({ success: false, message: 'Saldo awal harus berupa angka >= 0' });
    }

    await conn.beginTransaction();
    const [[acc]] = await conn.query('SELECT * FROM accounts WHERE id = ?', [id]);
    if (!acc) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Rekening tidak ditemukan' });
    }

    await conn.query('UPDATE accounts SET initial_balance = ? WHERE id = ?', [initialBalance, id]);
    const newBalance = await recalculateAccountBalance(conn, id);

    await logAudit(conn, {
      userId: req.user.id,
      branchId: acc.branch_id,
      action: 'UPDATE_INITIAL_BALANCE',
      entityType: 'accounts',
      entityId: id,
      description: `Mengubah saldo awal ${acc.name} dari ${acc.initial_balance} menjadi ${initialBalance}`,
      oldValues: { initial_balance: acc.initial_balance, current_balance: acc.current_balance },
      newValues: { initial_balance: initialBalance, current_balance: newBalance },
      ip: req.ip,
    });

    await conn.commit();
    res.json({ success: true, message: 'Saldo awal berhasil diperbarui', data: { current_balance: newBalance } });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: 'Gagal memperbarui saldo awal', error: err.message });
  } finally {
    conn.release();
  }
});

// ============================================================================
// DASHBOARD SUMMARY ROUTE
// ============================================================================
app.get('/api/dashboard/summary', authenticate, async (req, res) => {
  try {
    const branchId = resolveBranchId(req.user, req.query.branch_id);
    const startDate = req.query.start_date || new Date().toISOString().slice(0, 10);
    const endDate = req.query.end_date || new Date().toISOString().slice(0, 10);

    const branchFilter = branchId ? 'WHERE b.id = ?' : 'WHERE b.is_active = 1 AND b.is_head_office = 0';
    const branchParams = branchId ? [branchId] : [];

    const [branches] = await pool.query(
      `SELECT b.id, b.code, b.name, b.is_head_office,
              COALESCE(MAX(CASE WHEN a.account_type = 'sparepart' THEN a.current_balance END), 0) AS sparepart_balance,
              COALESCE(MAX(CASE WHEN a.account_type = 'laba' THEN a.current_balance END), 0) AS laba_balance,
              COALESCE(MAX(CASE WHEN a.account_type = 'jasa' THEN a.current_balance END), 0) AS jasa_balance
       FROM branches b
       LEFT JOIN accounts a ON a.branch_id = b.id
       ${branchFilter}
       GROUP BY b.id
       ORDER BY b.id ASC`,
      branchParams
    );

    const [[headOfficeRow]] = await pool.query(
      `SELECT b.id, b.code, b.name,
              COALESCE(MAX(CASE WHEN a.account_type = 'sparepart' THEN a.current_balance END), 0) AS sparepart_balance,
              COALESCE(MAX(CASE WHEN a.account_type = 'laba' THEN a.current_balance END), 0) AS laba_balance,
              COALESCE(MAX(CASE WHEN a.account_type = 'jasa' THEN a.current_balance END), 0) AS jasa_balance
       FROM branches b
       LEFT JOIN accounts a ON a.branch_id = b.id
       WHERE b.is_head_office = 1
       GROUP BY b.id
       LIMIT 1`
    );

    const trxBranchCond = branchId ? 'AND t.branch_id = ?' : '';
    const trxParams = branchId ? [startDate, endDate, branchId] : [startDate, endDate];

    const [trxPerBranch] = await pool.query(
      `SELECT t.branch_id,
              COALESCE(SUM(CASE WHEN t.type = 'in' THEN t.amount ELSE 0 END), 0) AS total_in,
              COALESCE(SUM(CASE WHEN t.type = 'out' THEN t.amount ELSE 0 END), 0) AS total_out,
              COALESCE(SUM(CASE WHEN c.code = 'M01' THEN t.amount ELSE 0 END), 0) AS m01,
              COALESCE(SUM(CASE WHEN c.code = 'M02' THEN t.amount ELSE 0 END), 0) AS m02,
              COALESCE(SUM(CASE WHEN c.code = 'M03' THEN t.amount ELSE 0 END), 0) AS m03,
              COALESCE(SUM(CASE WHEN c.code = 'M04' THEN t.amount ELSE 0 END), 0) AS m04,
              COALESCE(SUM(CASE WHEN c.code = 'M05' THEN t.amount ELSE 0 END), 0) AS m05,
              COALESCE(SUM(CASE WHEN c.code = 'K01' THEN t.amount ELSE 0 END), 0) AS k01,
              COALESCE(SUM(CASE WHEN c.code = 'K02' THEN t.amount ELSE 0 END), 0) AS k02
       FROM transactions t
       JOIN categories c ON c.id = t.category_id
       WHERE t.status IN ('active', 'void_requested')
         AND t.trx_date BETWEEN ? AND ?
         ${trxBranchCond}
       GROUP BY t.branch_id`,
      trxParams
    );

    const [categoryBreakdown] = await pool.query(
      `SELECT c.id, c.code, c.name, c.type, c.account_type,
              COALESCE(SUM(t.amount), 0) AS total_amount,
              COUNT(t.id) AS trx_count
       FROM categories c
       LEFT JOIN transactions t ON t.category_id = c.id
         AND t.status IN ('active', 'void_requested')
         AND t.trx_date BETWEEN ? AND ?
         ${trxBranchCond}
       WHERE c.is_active = 1
       GROUP BY c.id, c.code, c.name, c.type, c.account_type
       ORDER BY c.code ASC`,
      trxParams
    );

    const trxMap = new Map(trxPerBranch.map((r) => [r.branch_id, r]));

    const branchSummaries = branches.map((b) => {
      const agg = trxMap.get(b.id) || {};
      return {
        ...b,
        total_balance: Number(b.sparepart_balance) + Number(b.laba_balance) + Number(b.jasa_balance),
        period_in: Number(agg.total_in || 0),
        period_out: Number(agg.total_out || 0),
        m01: Number(agg.m01 || 0),
        m02: Number(agg.m02 || 0),
        m03: Number(agg.m03 || 0),
        m04: Number(agg.m04 || 0),
        m05: Number(agg.m05 || 0),
        k01: Number(agg.k01 || 0),
        k02: Number(agg.k02 || 0),
      };
    });

    const totals = branchSummaries.reduce(
      (acc, item) => ({
        sparepart_balance: acc.sparepart_balance + Number(item.sparepart_balance),
        laba_balance: acc.laba_balance + Number(item.laba_balance),
        jasa_balance: acc.jasa_balance + Number(item.jasa_balance),
        total_balance: acc.total_balance + Number(item.total_balance),
        period_in: acc.period_in + Number(item.period_in),
        period_out: acc.period_out + Number(item.period_out),
      }),
      { sparepart_balance: 0, laba_balance: 0, jasa_balance: 0, total_balance: 0, period_in: 0, period_out: 0 }
    );

    const headOffice = headOfficeRow
      ? {
          ...headOfficeRow,
          total_balance:
            Number(headOfficeRow.sparepart_balance) +
            Number(headOfficeRow.laba_balance) +
            Number(headOfficeRow.jasa_balance),
        }
      : { sparepart_balance: 0, laba_balance: 0, jasa_balance: 0, total_balance: 0 };

    const spiCond = branchId ? 'AND branch_id = ?' : '';
    const spiParams = branchId ? [branchId] : [];
    const [[{ pending_instructions }]] = await pool.query(
      `SELECT COUNT(*) AS pending_instructions FROM supplier_payment_instructions WHERE status = 'instructed' ${spiCond}`,
      spiParams
    );

    const [[{ pending_closings }]] = await pool.query(
      `SELECT COUNT(*) AS pending_closings FROM daily_closings WHERE status = 'pending' ${spiCond}`,
      spiParams
    );

    const [[{ pending_voids }]] = await pool.query(
      `SELECT COUNT(*) AS pending_voids FROM transactions WHERE status = 'void_requested' ${spiCond}`,
      spiParams
    );

    res.json({
      success: true,
      data: {
        totals,
        headOffice,
        branches: branchSummaries,
        categories: categoryBreakdown,
        alerts: {
          pending_instructions,
          pending_closings,
          pending_voids,
        },
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat ringkasan dashboard', error: err.message });
  }
});

// ============================================================================
// TRANSACTIONS ROUTES
// ============================================================================
app.get('/api/transactions', authenticate, async (req, res) => {
  try {
    const { page, limit, offset, search } = parsePagination(req.query);
    const branchId = resolveBranchId(req.user, req.query.branch_id);
    const conditions = [];
    const params = [];

    if (branchId) {
      conditions.push('t.branch_id = ?');
      params.push(branchId);
    }
    if (req.query.type) {
      conditions.push('t.type = ?');
      params.push(req.query.type);
    }
    if (req.query.category_id) {
      conditions.push('t.category_id = ?');
      params.push(Number(req.query.category_id));
    }
    if (req.query.account_type) {
      conditions.push('a.account_type = ?');
      params.push(req.query.account_type);
    }
    if (req.query.status) {
      conditions.push('t.status = ?');
      params.push(req.query.status);
    }
    if (req.query.start_date) {
      conditions.push('t.trx_date >= ?');
      params.push(req.query.start_date);
    }
    if (req.query.end_date) {
      conditions.push('t.trx_date <= ?');
      params.push(req.query.end_date);
    }
    if (search) {
      conditions.push(
        '(t.trx_no LIKE ? OR t.description LIKE ? OR t.reference_no LIKE ? OR c.code LIKE ? OR c.name LIKE ? OR b.name LIKE ? OR u.name LIKE ?)'
      );
      const q = `%${search}%`;
      params.push(q, q, q, q, q, q, q);
    }

    const sortMap = {
      trx_date: 't.trx_date',
      amount: 't.amount',
      created_at: 't.created_at',
      trx_no: 't.trx_no',
    };
    const sortBy = sortMap[req.query.sortBy] || 't.trx_date';
    const sortOrder = req.query.sortOrder === 'asc' ? 'ASC' : 'DESC';

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM transactions t
       JOIN branches b ON b.id = t.branch_id
       JOIN accounts a ON a.id = t.account_id
       JOIN categories c ON c.id = t.category_id
       JOIN users u ON u.id = t.user_id
       ${whereClause}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT t.*,
              b.code AS branch_code, b.name AS branch_name,
              a.account_type, a.name AS account_name,
              c.code AS category_code, c.name AS category_name,
              u.name AS user_name
       FROM transactions t
       JOIN branches b ON b.id = t.branch_id
       JOIN accounts a ON a.id = t.account_id
       JOIN categories c ON c.id = t.category_id
       JOIN users u ON u.id = t.user_id
       ${whereClause}
       ORDER BY ${sortBy} ${sortOrder}, t.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({ success: true, data: rows, pagination: buildPagination(page, limit, total) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat transaksi', error: err.message });
  }
});

app.post('/api/transactions', authenticate, upload.single('proof_file'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const branchId = resolveBranchId(req.user, req.body.branch_id);
    const categoryId = Number(req.body.category_id);
    const amount = Number(req.body.amount);
    const trxDate = req.body.trx_date;
    const description = req.body.description ? req.body.description.trim() : '';
    const referenceNo = req.body.reference_no ? req.body.reference_no.trim() : null;

    if (!branchId) {
      return res.status(400).json({ success: false, message: 'Cabang wajib dipilih' });
    }
    if (!categoryId || Number.isNaN(amount) || amount <= 0 || !trxDate) {
      return res.status(400).json({ success: false, message: 'Kategori, tanggal, dan nominal (> 0) wajib diisi' });
    }

    await conn.beginTransaction();

    const [[category]] = await conn.query('SELECT * FROM categories WHERE id = ? AND is_active = 1', [categoryId]);
    if (!category) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan' });
    }

    // K01 (Pembayaran pembelian sparepart) dilakukan atas instruksi Owner & oleh Kantor Pusat
    if (category.code === 'K01' && !['owner', 'kantor_pusat'].includes(req.user.role)) {
      await conn.rollback();
      return res.status(403).json({
        success: false,
        message: 'Pembayaran sparepart ke supplier (K01) hanya dilakukan oleh Kantor Pusat atas instruksi Owner',
      });
    }

    const [[branch]] = await conn.query('SELECT id, code, name FROM branches WHERE id = ?', [branchId]);
    const [[account]] = await conn.query(
      'SELECT * FROM accounts WHERE branch_id = ? AND account_type = ?',
      [branchId, category.account_type]
    );

    if (!branch || !account) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Rekening cabang tidak ditemukan' });
    }

    const trxNo = generateDocNo('TRX', branch.code);
    const proofFile = req.file ? req.file.filename : null;

    const [result] = await conn.query(
      `INSERT INTO transactions
       (trx_no, branch_id, account_id, category_id, user_id, type, amount, trx_date, description, reference_no, proof_file, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
      [trxNo, branchId, account.id, categoryId, req.user.id, category.type, amount, trxDate, description, referenceNo, proofFile]
    );

    await recalculateAccountBalance(conn, account.id);

    await logAudit(conn, {
      userId: req.user.id,
      branchId,
      action: 'CREATE_TRANSACTION',
      entityType: 'transactions',
      entityId: result.insertId,
      description: `${category.code} (${category.name}) sebesar ${amount} pada ${branch.name}`,
      newValues: { trx_no: trxNo, amount, category: category.code, trx_date: trxDate },
      ip: req.ip,
    });

    await conn.commit();
    res.status(201).json({
      success: true,
      message: 'Transaksi berhasil dicatat',
      data: { id: result.insertId, trx_no: trxNo },
    });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: 'Gagal mencatat transaksi', error: err.message });
  } finally {
    conn.release();
  }
});

app.put('/api/transactions/:id', authenticate, upload.single('proof_file'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    const amount = Number(req.body.amount);
    const trxDate = req.body.trx_date;
    const description = req.body.description ? req.body.description.trim() : '';
    const referenceNo = req.body.reference_no ? req.body.reference_no.trim() : null;

    if (Number.isNaN(amount) || amount <= 0 || !trxDate) {
      return res.status(400).json({ success: false, message: 'Tanggal dan nominal (> 0) wajib diisi' });
    }

    await conn.beginTransaction();
    const [[trx]] = await conn.query('SELECT * FROM transactions WHERE id = ?', [id]);
    if (!trx) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Transaksi tidak ditemukan' });
    }
    if (req.user.branch_id && trx.branch_id !== req.user.branch_id) {
      await conn.rollback();
      return res.status(403).json({ success: false, message: 'Tidak memiliki akses ke transaksi cabang lain' });
    }
    if (trx.status === 'voided') {
      await conn.rollback();
      return res.status(400).json({ success: false, message: 'Transaksi yang sudah void tidak dapat diubah' });
    }

    const proofFile = req.file ? req.file.filename : trx.proof_file;
    await conn.query(
      `UPDATE transactions SET amount = ?, trx_date = ?, description = ?, reference_no = ?, proof_file = ? WHERE id = ?`,
      [amount, trxDate, description, referenceNo, proofFile, id]
    );

    await recalculateAccountBalance(conn, trx.account_id);

    await logAudit(conn, {
      userId: req.user.id,
      branchId: trx.branch_id,
      action: 'UPDATE_TRANSACTION',
      entityType: 'transactions',
      entityId: id,
      description: `Mengubah transaksi ${trx.trx_no}`,
      oldValues: { amount: trx.amount, trx_date: trx.trx_date, description: trx.description },
      newValues: { amount, trx_date: trxDate, description },
      ip: req.ip,
    });

    await conn.commit();
    res.json({ success: true, message: 'Transaksi berhasil diperbarui' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: 'Gagal memperbarui transaksi', error: err.message });
  } finally {
    conn.release();
  }
});

app.post('/api/transactions/:id/request-void', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { void_reason } = req.body;
    if (!void_reason || !void_reason.trim()) {
      return res.status(400).json({ success: false, message: 'Alasan koreksi/void wajib diisi' });
    }

    const [[trx]] = await pool.query('SELECT * FROM transactions WHERE id = ?', [id]);
    if (!trx) return res.status(404).json({ success: false, message: 'Transaksi tidak ditemukan' });
    if (req.user.branch_id && trx.branch_id !== req.user.branch_id) {
      return res.status(403).json({ success: false, message: 'Akses ditolak' });
    }
    if (trx.status !== 'active') {
      return res.status(400).json({ success: false, message: 'Hanya transaksi aktif yang dapat diajukan void' });
    }

    await pool.query(
      `UPDATE transactions SET status = 'void_requested', void_reason = ?, void_requested_by = ? WHERE id = ?`,
      [void_reason.trim(), req.user.id, id]
    );

    res.json({ success: true, message: 'Pengajuan void transaksi berhasil dikirim untuk persetujuan' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal mengajukan void', error: err.message });
  }
});

app.post('/api/transactions/:id/approve-void', authenticate, authorize('owner', 'kepala_bengkel'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    await conn.beginTransaction();

    const [[trx]] = await conn.query('SELECT * FROM transactions WHERE id = ?', [id]);
    if (!trx) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Transaksi tidak ditemukan' });
    }
    if (req.user.branch_id && trx.branch_id !== req.user.branch_id) {
      await conn.rollback();
      return res.status(403).json({ success: false, message: 'Akses ditolak' });
    }

    await conn.query(
      `UPDATE transactions SET status = 'voided', void_approved_by = ?, void_approved_at = NOW() WHERE id = ?`,
      [req.user.id, id]
    );

    await recalculateAccountBalance(conn, trx.account_id);

    await logAudit(conn, {
      userId: req.user.id,
      branchId: trx.branch_id,
      action: 'APPROVE_VOID_TRANSACTION',
      entityType: 'transactions',
      entityId: id,
      description: `Menyetujui void transaksi ${trx.trx_no} sebesar ${trx.amount}`,
      ip: req.ip,
    });

    await conn.commit();
    res.json({ success: true, message: 'Transaksi berhasil di-void dan saldo rekening diperbarui' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: 'Gagal menyetujui void', error: err.message });
  } finally {
    conn.release();
  }
});

app.post('/api/transactions/:id/reject-void', authenticate, authorize('owner', 'kepala_bengkel'), async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query(
      `UPDATE transactions SET status = 'active', void_reason = NULL, void_requested_by = NULL WHERE id = ? AND status = 'void_requested'`,
      [id]
    );
    res.json({ success: true, message: 'Pengajuan void ditolak, transaksi kembali aktif' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal menolak pengajuan void', error: err.message });
  }
});

app.delete('/api/transactions/:id', authenticate, authorize('owner', 'kepala_bengkel', 'admin_kasir'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    await conn.beginTransaction();

    const [[trx]] = await conn.query('SELECT * FROM transactions WHERE id = ?', [id]);
    if (!trx) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Transaksi tidak ditemukan' });
    }
    if (req.user.branch_id && trx.branch_id !== req.user.branch_id) {
      await conn.rollback();
      return res.status(403).json({ success: false, message: 'Tidak memiliki akses ke transaksi cabang lain' });
    }

    await conn.query('UPDATE supplier_payment_instructions SET transaction_id = NULL WHERE transaction_id = ?', [id]);
    await conn.query('DELETE FROM transactions WHERE id = ?', [id]);
    await recalculateAccountBalance(conn, trx.account_id);

    await logAudit(conn, {
      userId: req.user.id,
      branchId: trx.branch_id,
      action: 'DELETE_TRANSACTION',
      entityType: 'transactions',
      entityId: id,
      description: `Menghapus transaksi ${trx.trx_no} sebesar ${trx.amount}`,
      oldValues: trx,
      ip: req.ip,
    });

    await conn.commit();
    res.json({ success: true, message: 'Transaksi berhasil dihapus dan saldo rekening diperbarui' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: 'Gagal menghapus transaksi', error: err.message });
  } finally {
    conn.release();
  }
});

// ============================================================================
// SUPPLIER PAYMENT INSTRUCTIONS (K01: Instruksi Owner, Dibayar Kantor Pusat)
// ============================================================================
app.get('/api/supplier-payments', authenticate, async (req, res) => {
  try {
    const { page, limit, offset, search } = parsePagination(req.query);
    const branchId = resolveBranchId(req.user, req.query.branch_id);
    const conditions = [];
    const params = [];

    if (branchId) {
      conditions.push('spi.branch_id = ?');
      params.push(branchId);
    }
    if (req.query.supplier_id) {
      conditions.push('spi.supplier_id = ?');
      params.push(Number(req.query.supplier_id));
    }
    if (req.query.status) {
      conditions.push('spi.status = ?');
      params.push(req.query.status);
    }
    if (req.query.start_date) {
      conditions.push('spi.instruction_date >= ?');
      params.push(req.query.start_date);
    }
    if (req.query.end_date) {
      conditions.push('spi.instruction_date <= ?');
      params.push(req.query.end_date);
    }
    if (search) {
      conditions.push('(spi.instruction_no LIKE ? OR spi.invoice_no LIKE ? OR spi.notes LIKE ? OR s.name LIKE ? OR b.name LIKE ?)');
      const q = `%${search}%`;
      params.push(q, q, q, q, q);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM supplier_payment_instructions spi
       JOIN branches b ON b.id = spi.branch_id
       JOIN suppliers s ON s.id = spi.supplier_id
       ${whereClause}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT spi.*,
              b.code AS branch_code, b.name AS branch_name,
              s.code AS supplier_code, s.name AS supplier_name, s.bank_name, s.bank_account,
              ui.name AS instructed_by_name,
              up.name AS paid_by_name
       FROM supplier_payment_instructions spi
       JOIN branches b ON b.id = spi.branch_id
       JOIN suppliers s ON s.id = spi.supplier_id
       JOIN users ui ON ui.id = spi.instructed_by
       LEFT JOIN users up ON up.id = spi.paid_by
       ${whereClause}
       ORDER BY spi.instruction_date DESC, spi.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({ success: true, data: rows, pagination: buildPagination(page, limit, total) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat instruksi pembayaran supplier', error: err.message });
  }
});

app.post('/api/supplier-payments', authenticate, authorize('owner', 'kantor_pusat'), async (req, res) => {
  try {
    const { branch_id, supplier_id, amount, invoice_no, instruction_date, due_date, notes } = req.body;
    const numAmount = Number(amount);

    if (!branch_id || !supplier_id || Number.isNaN(numAmount) || numAmount <= 0 || !instruction_date) {
      return res.status(400).json({
        success: false,
        message: 'Cabang, supplier, tanggal instruksi, dan nominal (> 0) wajib diisi',
      });
    }

    const [[branch]] = await pool.query('SELECT id, code, name FROM branches WHERE id = ?', [branch_id]);
    const [[supplier]] = await pool.query('SELECT id, name FROM suppliers WHERE id = ?', [supplier_id]);
    if (!branch || !supplier) {
      return res.status(404).json({ success: false, message: 'Cabang atau supplier tidak ditemukan' });
    }

    const instructionNo = generateDocNo('SPI', branch.code);
    const [result] = await pool.query(
      `INSERT INTO supplier_payment_instructions
       (instruction_no, branch_id, supplier_id, amount, invoice_no, instruction_date, due_date, notes, status, instructed_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'instructed', ?)`,
      [instructionNo, branch_id, supplier_id, numAmount, invoice_no || null, instruction_date, due_date || null, notes || null, req.user.id]
    );

    await logAudit(pool, {
      userId: req.user.id,
      branchId: branch_id,
      action: 'INSTRUCT_SUPPLIER_PAYMENT',
      entityType: 'supplier_payment_instructions',
      entityId: result.insertId,
      description: `Owner menginstruksikan pembayaran ke ${supplier.name} sebesar ${numAmount} untuk cabang ${branch.name}`,
      ip: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'Instruksi pembayaran supplier berhasil dibuat untuk Kantor Pusat',
      data: { id: result.insertId, instruction_no: instructionNo },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal membuat instruksi pembayaran', error: err.message });
  }
});

app.post('/api/supplier-payments/:id/pay', authenticate, authorize('kantor_pusat', 'owner'), upload.single('payment_proof'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    const { payment_notes, payment_date } = req.body;

    await conn.beginTransaction();

    const [[spi]] = await conn.query(
      `SELECT spi.*, b.code AS branch_code, b.name AS branch_name, s.name AS supplier_name
       FROM supplier_payment_instructions spi
       JOIN branches b ON b.id = spi.branch_id
       JOIN suppliers s ON s.id = spi.supplier_id
       WHERE spi.id = ? FOR UPDATE`,
      [id]
    );

    if (!spi) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Instruksi pembayaran tidak ditemukan' });
    }
    if (spi.status !== 'instructed') {
      await conn.rollback();
      return res.status(400).json({ success: false, message: 'Instruksi ini sudah dibayar atau dibatalkan' });
    }

    const [[k01Cat]] = await conn.query("SELECT * FROM categories WHERE code = 'K01' LIMIT 1");
    const [[sparepartAccount]] = await conn.query(
      "SELECT * FROM accounts WHERE branch_id = ? AND account_type = 'sparepart' LIMIT 1",
      [spi.branch_id]
    );

    if (!k01Cat || !sparepartAccount) {
      await conn.rollback();
      return res.status(500).json({ success: false, message: 'Konfigurasi kategori K01 atau rekening Kas Sparepart tidak ditemukan' });
    }

    const trxNo = generateDocNo('TRX', spi.branch_code);
    const trxDate = payment_date || new Date().toISOString().slice(0, 10);
    const proofFile = req.file ? req.file.filename : null;
    const desc = `Pembayaran supplier ${spi.supplier_name}${spi.invoice_no ? ` (Faktur: ${spi.invoice_no})` : ''} - Instruksi ${spi.instruction_no}`;

    const [trxResult] = await conn.query(
      `INSERT INTO transactions
       (trx_no, branch_id, account_id, category_id, user_id, type, amount, trx_date, description, reference_no, proof_file, status)
       VALUES (?, ?, ?, ?, ?, 'out', ?, ?, ?, ?, ?, 'active')`,
      [trxNo, spi.branch_id, sparepartAccount.id, k01Cat.id, req.user.id, spi.amount, trxDate, desc, spi.instruction_no, proofFile]
    );

    await conn.query(
      `UPDATE supplier_payment_instructions
       SET status = 'paid', paid_by = ?, paid_at = NOW(), payment_proof = ?, payment_notes = ?, transaction_id = ?
       WHERE id = ?`,
      [req.user.id, proofFile, payment_notes || null, trxResult.insertId, id]
    );

    await recalculateAccountBalance(conn, sparepartAccount.id);

    await logAudit(conn, {
      userId: req.user.id,
      branchId: spi.branch_id,
      action: 'PAY_SUPPLIER_INSTRUCTION',
      entityType: 'supplier_payment_instructions',
      entityId: id,
      description: `Kantor Pusat membayar instruksi ${spi.instruction_no} (${spi.supplier_name}) sebesar ${spi.amount}`,
      ip: req.ip,
    });

    await conn.commit();
    res.json({ success: true, message: 'Pembayaran supplier berhasil dieksekusi & saldo Kas Sparepart diperbarui' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: 'Gagal memproses pembayaran supplier', error: err.message });
  } finally {
    conn.release();
  }
});

app.post('/api/supplier-payments/:id/cancel', authenticate, authorize('owner'), async (req, res) => {
  try {
    const { id } = req.params;
    const [[spi]] = await pool.query('SELECT * FROM supplier_payment_instructions WHERE id = ?', [id]);
    if (!spi) return res.status(404).json({ success: false, message: 'Instruksi tidak ditemukan' });
    if (spi.status !== 'instructed') {
      return res.status(400).json({ success: false, message: 'Hanya instruksi yang belum dibayar yang dapat dibatalkan' });
    }
    await pool.query("UPDATE supplier_payment_instructions SET status = 'cancelled' WHERE id = ?", [id]);
    res.json({ success: true, message: 'Instruksi pembayaran dibatalkan' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal membatalkan instruksi', error: err.message });
  }
});

app.delete('/api/supplier-payments/:id', authenticate, authorize('owner'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    await conn.beginTransaction();

    const [[spi]] = await conn.query('SELECT * FROM supplier_payment_instructions WHERE id = ?', [id]);
    if (!spi) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Instruksi pembayaran tidak ditemukan' });
    }

    let affectedAccountId = null;
    if (spi.transaction_id) {
      const [[linkedTrx]] = await conn.query('SELECT id, account_id FROM transactions WHERE id = ?', [spi.transaction_id]);
      if (linkedTrx) affectedAccountId = linkedTrx.account_id;
    }

    await conn.query('DELETE FROM supplier_payment_instructions WHERE id = ?', [id]);
    if (spi.transaction_id) {
      await conn.query('DELETE FROM transactions WHERE id = ?', [spi.transaction_id]);
      if (affectedAccountId) {
        await recalculateAccountBalance(conn, affectedAccountId);
      }
    }

    await logAudit(conn, {
      userId: req.user.id,
      branchId: spi.branch_id,
      action: 'DELETE_SUPPLIER_PAYMENT',
      entityType: 'supplier_payment_instructions',
      entityId: id,
      description: `Menghapus instruksi pembayaran supplier ${spi.instruction_no} sebesar ${spi.amount}`,
      oldValues: spi,
      ip: req.ip,
    });

    await conn.commit();
    res.json({ success: true, message: 'Instruksi pembayaran supplier berhasil dihapus' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: 'Gagal menghapus instruksi pembayaran', error: err.message });
  } finally {
    conn.release();
  }
});

// ============================================================================
// INTERNAL TRANSFERS ROUTES
// ============================================================================
app.get('/api/transfers', authenticate, async (req, res) => {
  try {
    const { page, limit, offset, search } = parsePagination(req.query);
    const branchId = resolveBranchId(req.user, req.query.branch_id);
    const conditions = [];
    const params = [];

    if (branchId) {
      conditions.push('tr.branch_id = ?');
      params.push(branchId);
    }
    if (req.query.start_date) {
      conditions.push('tr.transfer_date >= ?');
      params.push(req.query.start_date);
    }
    if (req.query.end_date) {
      conditions.push('tr.transfer_date <= ?');
      params.push(req.query.end_date);
    }
    if (search) {
      conditions.push('(tr.transfer_no LIKE ? OR tr.notes LIKE ? OR b.name LIKE ?)');
      const q = `%${search}%`;
      params.push(q, q, q);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM transfers tr JOIN branches b ON b.id = tr.branch_id ${whereClause}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT tr.*,
              b.code AS branch_code, b.name AS branch_name,
              af.name AS from_account_name, af.account_type AS from_account_type,
              at.name AS to_account_name, at.account_type AS to_account_type,
              u.name AS user_name
       FROM transfers tr
       JOIN branches b ON b.id = tr.branch_id
       JOIN accounts af ON af.id = tr.from_account_id
       JOIN accounts at ON at.id = tr.to_account_id
       JOIN users u ON u.id = tr.user_id
       ${whereClause}
       ORDER BY tr.transfer_date DESC, tr.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({ success: true, data: rows, pagination: buildPagination(page, limit, total) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat transfer internal', error: err.message });
  }
});

app.post('/api/transfers', authenticate, upload.single('proof_file'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const branchId = resolveBranchId(req.user, req.body.branch_id);
    const fromAccountType = req.body.from_account_type;
    const toAccountType = req.body.to_account_type;
    const amount = Number(req.body.amount);
    const transferDate = req.body.transfer_date;
    const notes = req.body.notes ? req.body.notes.trim() : null;

    if (!branchId || !fromAccountType || !toAccountType || fromAccountType === toAccountType || Number.isNaN(amount) || amount <= 0 || !transferDate) {
      return res.status(400).json({
        success: false,
        message: 'Cabang, rekening asal & tujuan berbeda, tanggal, dan nominal (> 0) wajib diisi',
      });
    }

    await conn.beginTransaction();
    const [[branch]] = await conn.query('SELECT id, code, name FROM branches WHERE id = ?', [branchId]);
    const [[fromAcc]] = await conn.query('SELECT * FROM accounts WHERE branch_id = ? AND account_type = ?', [branchId, fromAccountType]);
    const [[toAcc]] = await conn.query('SELECT * FROM accounts WHERE branch_id = ? AND account_type = ?', [branchId, toAccountType]);

    if (!branch || !fromAcc || !toAcc) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Rekening cabang tidak ditemukan' });
    }

    const transferNo = generateDocNo('TRF', branch.code);
    const proofFile = req.file ? req.file.filename : null;

    const [result] = await conn.query(
      `INSERT INTO transfers (transfer_no, branch_id, from_account_id, to_account_id, amount, transfer_date, notes, user_id, proof_file, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
      [transferNo, branchId, fromAcc.id, toAcc.id, amount, transferDate, notes, req.user.id, proofFile]
    );

    await recalculateAccountBalance(conn, fromAcc.id);
    await recalculateAccountBalance(conn, toAcc.id);

    await logAudit(conn, {
      userId: req.user.id,
      branchId,
      action: 'CREATE_TRANSFER',
      entityType: 'transfers',
      entityId: result.insertId,
      description: `Transfer internal ${transferNo} dari ${fromAcc.name} ke ${toAcc.name} sebesar ${amount}`,
      ip: req.ip,
    });

    await conn.commit();
    res.status(201).json({ success: true, message: 'Transfer internal berhasil dicatat', data: { id: result.insertId, transfer_no: transferNo } });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: 'Gagal mencatat transfer internal', error: err.message });
  } finally {
    conn.release();
  }
});

app.post('/api/transfers/:id/void', authenticate, authorize('owner', 'kepala_bengkel'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    await conn.beginTransaction();
    const [[trf]] = await conn.query('SELECT * FROM transfers WHERE id = ?', [id]);
    if (!trf) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Data transfer tidak ditemukan' });
    }
    if (req.user.branch_id && trf.branch_id !== req.user.branch_id) {
      await conn.rollback();
      return res.status(403).json({ success: false, message: 'Akses ditolak' });
    }

    await conn.query("UPDATE transfers SET status = 'voided' WHERE id = ?", [id]);
    await recalculateAccountBalance(conn, trf.from_account_id);
    await recalculateAccountBalance(conn, trf.to_account_id);

    await conn.commit();
    res.json({ success: true, message: 'Transfer internal berhasil di-void' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: 'Gagal membatalkan transfer', error: err.message });
  } finally {
    conn.release();
  }
});

app.delete('/api/transfers/:id', authenticate, authorize('owner', 'kepala_bengkel', 'admin_kasir'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    await conn.beginTransaction();

    const [[trf]] = await conn.query('SELECT * FROM transfers WHERE id = ?', [id]);
    if (!trf) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Data transfer tidak ditemukan' });
    }
    if (req.user.branch_id && trf.branch_id !== req.user.branch_id) {
      await conn.rollback();
      return res.status(403).json({ success: false, message: 'Akses ditolak' });
    }

    await conn.query('DELETE FROM transfers WHERE id = ?', [id]);
    await recalculateAccountBalance(conn, trf.from_account_id);
    await recalculateAccountBalance(conn, trf.to_account_id);

    await logAudit(conn, {
      userId: req.user.id,
      branchId: trf.branch_id,
      action: 'DELETE_TRANSFER',
      entityType: 'transfers',
      entityId: id,
      description: `Menghapus transfer internal ${trf.transfer_no} sebesar ${trf.amount}`,
      oldValues: trf,
      ip: req.ip,
    });

    await conn.commit();
    res.json({ success: true, message: 'Transfer internal berhasil dihapus dan saldo rekening diperbarui' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: 'Gagal menghapus transfer', error: err.message });
  } finally {
    conn.release();
  }
});

// ============================================================================
// HEAD OFFICE TRANSFERS ROUTES (Setoran / Pemindahan Kas Cabang ke Kantor Pusat)
// ============================================================================
app.get('/api/head-office-transfers', authenticate, async (req, res) => {
  try {
    const { page, limit, offset, search } = parsePagination(req.query);
    const branchId = resolveBranchId(req.user, req.query.branch_id);
    const conditions = [];
    const params = [];

    if (branchId) {
      conditions.push('hot.branch_id = ?');
      params.push(branchId);
    }
    if (req.query.account_type) {
      conditions.push('hot.account_type = ?');
      params.push(req.query.account_type);
    }
    if (req.query.start_date) {
      conditions.push('hot.transfer_date >= ?');
      params.push(req.query.start_date);
    }
    if (req.query.end_date) {
      conditions.push('hot.transfer_date <= ?');
      params.push(req.query.end_date);
    }
    if (search) {
      conditions.push('(hot.transfer_no LIKE ? OR hot.notes LIKE ? OR b.name LIKE ? OR u.name LIKE ?)');
      const q = `%${search}%`;
      params.push(q, q, q, q);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM head_office_transfers hot JOIN branches b ON b.id = hot.branch_id JOIN users u ON u.id = hot.user_id ${whereClause}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT hot.*,
              b.code AS branch_code, b.name AS branch_name,
              af.name AS from_account_name,
              at.name AS to_account_name,
              u.name AS user_name
       FROM head_office_transfers hot
       JOIN branches b ON b.id = hot.branch_id
       JOIN accounts af ON af.id = hot.from_account_id
       JOIN accounts at ON at.id = hot.to_account_id
       JOIN users u ON u.id = hot.user_id
       ${whereClause}
       ORDER BY hot.transfer_date DESC, hot.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({ success: true, data: rows, pagination: buildPagination(page, limit, total) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat setoran ke Kantor Pusat', error: err.message });
  }
});

app.post('/api/head-office-transfers', authenticate, upload.single('proof_file'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const branchId = resolveBranchId(req.user, req.body.branch_id);
    const accountType = req.body.account_type;
    const amount = Number(req.body.amount);
    const transferDate = req.body.transfer_date;
    const notes = req.body.notes ? req.body.notes.trim() : null;

    if (!branchId || !['sparepart', 'laba', 'jasa'].includes(accountType) || Number.isNaN(amount) || amount <= 0 || !transferDate) {
      return res.status(400).json({
        success: false,
        message: 'Cabang, kategori kas (Sparepart/Laba/Jasa), tanggal, dan nominal (> 0) wajib diisi',
      });
    }

    await conn.beginTransaction();
    const [[branch]] = await conn.query('SELECT id, code, name, is_head_office FROM branches WHERE id = ?', [branchId]);
    if (!branch || branch.is_head_office) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: 'Pilih cabang pengirim yang valid (bukan Kantor Pusat)' });
    }

    const [[hoBranch]] = await conn.query('SELECT id, code, name FROM branches WHERE is_head_office = 1 LIMIT 1');
    if (!hoBranch) {
      await conn.rollback();
      return res.status(500).json({ success: false, message: 'Wadah Kantor Pusat belum dikonfigurasi di database' });
    }

    const [[fromAcc]] = await conn.query('SELECT * FROM accounts WHERE branch_id = ? AND account_type = ?', [branchId, accountType]);
    const [[toAcc]] = await conn.query('SELECT * FROM accounts WHERE branch_id = ? AND account_type = ?', [hoBranch.id, accountType]);

    if (!fromAcc || !toAcc) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Rekening asal cabang atau tujuan Kantor Pusat tidak ditemukan' });
    }

    const transferNo = generateDocNo('SETOR', branch.code);
    const proofFile = req.file ? req.file.filename : null;

    const [result] = await conn.query(
      `INSERT INTO head_office_transfers
       (transfer_no, branch_id, account_type, from_account_id, to_account_id, amount, transfer_date, notes, user_id, proof_file, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
      [transferNo, branchId, accountType, fromAcc.id, toAcc.id, amount, transferDate, notes, req.user.id, proofFile]
    );

    await recalculateAccountBalance(conn, fromAcc.id);
    await recalculateAccountBalance(conn, toAcc.id);

    await logAudit(conn, {
      userId: req.user.id,
      branchId,
      action: 'CREATE_HO_TRANSFER',
      entityType: 'head_office_transfers',
      entityId: result.insertId,
      description: `Setoran ${transferNo} dari ${fromAcc.name} ke ${toAcc.name} sebesar ${amount}`,
      ip: req.ip,
    });

    await conn.commit();
    res.status(201).json({ success: true, message: 'Pemindahan kas ke Kantor Pusat berhasil dicatat', data: { id: result.insertId, transfer_no: transferNo } });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: 'Gagal mencatat pemindahan ke Kantor Pusat', error: err.message });
  } finally {
    conn.release();
  }
});

app.post('/api/head-office-transfers/:id/void', authenticate, authorize('owner', 'kepala_bengkel', 'kantor_pusat'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    await conn.beginTransaction();
    const [[trf]] = await conn.query('SELECT * FROM head_office_transfers WHERE id = ?', [id]);
    if (!trf) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Data setoran tidak ditemukan' });
    }
    if (req.user.branch_id && trf.branch_id !== req.user.branch_id) {
      await conn.rollback();
      return res.status(403).json({ success: false, message: 'Akses ditolak' });
    }

    await conn.query("UPDATE head_office_transfers SET status = 'voided' WHERE id = ?", [id]);
    await recalculateAccountBalance(conn, trf.from_account_id);
    await recalculateAccountBalance(conn, trf.to_account_id);

    await conn.commit();
    res.json({ success: true, message: 'Setoran ke Kantor Pusat berhasil di-void' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: 'Gagal membatalkan setoran', error: err.message });
  } finally {
    conn.release();
  }
});

app.delete('/api/head-office-transfers/:id', authenticate, authorize('owner', 'kepala_bengkel', 'kantor_pusat', 'admin_kasir'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    await conn.beginTransaction();
    const [[trf]] = await conn.query('SELECT * FROM head_office_transfers WHERE id = ?', [id]);
    if (!trf) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Data setoran tidak ditemukan' });
    }
    if (req.user.branch_id && trf.branch_id !== req.user.branch_id) {
      await conn.rollback();
      return res.status(403).json({ success: false, message: 'Akses ditolak' });
    }

    await conn.query('DELETE FROM head_office_transfers WHERE id = ?', [id]);
    await recalculateAccountBalance(conn, trf.from_account_id);
    await recalculateAccountBalance(conn, trf.to_account_id);

    await logAudit(conn, {
      userId: req.user.id,
      branchId: trf.branch_id,
      action: 'DELETE_HO_TRANSFER',
      entityType: 'head_office_transfers',
      entityId: id,
      description: `Menghapus setoran ${trf.transfer_no} sebesar ${trf.amount}`,
      oldValues: trf,
      ip: req.ip,
    });

    await conn.commit();
    res.json({ success: true, message: 'Data setoran ke Kantor Pusat berhasil dihapus' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: 'Gagal menghapus setoran', error: err.message });
  } finally {
    conn.release();
  }
});

// ============================================================================
// DAILY CLOSINGS ROUTES
// ============================================================================
app.get('/api/closings', authenticate, async (req, res) => {
  try {
    const { page, limit, offset, search } = parsePagination(req.query);
    const branchId = resolveBranchId(req.user, req.query.branch_id);
    const conditions = [];
    const params = [];

    if (branchId) {
      conditions.push('dc.branch_id = ?');
      params.push(branchId);
    }
    if (req.query.status) {
      conditions.push('dc.status = ?');
      params.push(req.query.status);
    }
    if (req.query.start_date) {
      conditions.push('dc.closing_date >= ?');
      params.push(req.query.start_date);
    }
    if (req.query.end_date) {
      conditions.push('dc.closing_date <= ?');
      params.push(req.query.end_date);
    }
    if (search) {
      conditions.push('(b.name LIKE ? OR dc.notes LIKE ? OR us.name LIKE ? OR ur.name LIKE ?)');
      const q = `%${search}%`;
      params.push(q, q, q, q);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM daily_closings dc
       JOIN branches b ON b.id = dc.branch_id
       JOIN users us ON us.id = dc.submitted_by
       LEFT JOIN users ur ON ur.id = dc.reviewed_by
       ${whereClause}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT dc.*, b.code AS branch_code, b.name AS branch_name,
              us.name AS submitted_by_name, ur.name AS reviewed_by_name
       FROM daily_closings dc
       JOIN branches b ON b.id = dc.branch_id
       JOIN users us ON us.id = dc.submitted_by
       LEFT JOIN users ur ON ur.id = dc.reviewed_by
       ${whereClause}
       ORDER BY dc.closing_date DESC, dc.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({ success: true, data: rows, pagination: buildPagination(page, limit, total) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat data closing harian', error: err.message });
  }
});

app.get('/api/closings/preview', authenticate, async (req, res) => {
  try {
    const branchId = resolveBranchId(req.user, req.query.branch_id);
    const closingDate = req.query.closing_date || new Date().toISOString().slice(0, 10);

    if (!branchId) {
      return res.status(400).json({ success: false, message: 'Cabang wajib dipilih' });
    }

    const [[trxAgg]] = await pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN type = 'in' THEN amount ELSE 0 END), 0) AS total_in,
         COALESCE(SUM(CASE WHEN type = 'out' THEN amount ELSE 0 END), 0) AS total_out,
         COUNT(*) AS trx_count
       FROM transactions
       WHERE branch_id = ? AND trx_date = ? AND status IN ('active', 'void_requested')`,
      [branchId, closingDate]
    );

    const [accounts] = await pool.query('SELECT account_type, current_balance FROM accounts WHERE branch_id = ?', [branchId]);
    const sparepartBalance = accounts.find((a) => a.account_type === 'sparepart')?.current_balance || 0;
    const labaBalance = accounts.find((a) => a.account_type === 'laba')?.current_balance || 0;
    const jasaBalance = accounts.find((a) => a.account_type === 'jasa')?.current_balance || 0;

    res.json({
      success: true,
      data: {
        branch_id: branchId,
        closing_date: closingDate,
        total_in: Number(trxAgg.total_in),
        total_out: Number(trxAgg.total_out),
        trx_count: Number(trxAgg.trx_count),
        sparepart_balance: Number(sparepartBalance),
        laba_balance: Number(labaBalance),
        jasa_balance: Number(jasaBalance),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal menghitung preview closing', error: err.message });
  }
});

app.post('/api/closings', authenticate, async (req, res) => {
  try {
    const branchId = resolveBranchId(req.user, req.body.branch_id);
    const closingDate = req.body.closing_date;
    const notes = req.body.notes ? req.body.notes.trim() : null;

    if (!branchId || !closingDate) {
      return res.status(400).json({ success: false, message: 'Cabang dan tanggal closing wajib diisi' });
    }

    const [[trxAgg]] = await pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN type = 'in' THEN amount ELSE 0 END), 0) AS total_in,
         COALESCE(SUM(CASE WHEN type = 'out' THEN amount ELSE 0 END), 0) AS total_out,
         COUNT(*) AS trx_count
       FROM transactions
       WHERE branch_id = ? AND trx_date = ? AND status IN ('active', 'void_requested')`,
      [branchId, closingDate]
    );

    const [accounts] = await pool.query('SELECT account_type, current_balance FROM accounts WHERE branch_id = ?', [branchId]);
    const sparepartBalance = accounts.find((a) => a.account_type === 'sparepart')?.current_balance || 0;
    const labaBalance = accounts.find((a) => a.account_type === 'laba')?.current_balance || 0;
    const jasaBalance = accounts.find((a) => a.account_type === 'jasa')?.current_balance || 0;

    const [[existing]] = await pool.query(
      'SELECT * FROM daily_closings WHERE branch_id = ? AND closing_date = ?',
      [branchId, closingDate]
    );

    if (existing && existing.status === 'approved') {
      return res.status(400).json({ success: false, message: 'Closing untuk tanggal ini sudah disetujui' });
    }

    if (existing) {
      await pool.query(
        `UPDATE daily_closings
         SET total_in = ?, total_out = ?, sparepart_balance = ?, laba_balance = ?, jasa_balance = ?, trx_count = ?,
             notes = ?, status = 'pending', submitted_by = ?, submitted_at = NOW(), reviewed_by = NULL, reviewed_at = NULL, review_notes = NULL
         WHERE id = ?`,
        [trxAgg.total_in, trxAgg.total_out, sparepartBalance, labaBalance, jasaBalance, trxAgg.trx_count, notes, req.user.id, existing.id]
      );
      return res.json({ success: true, message: 'Pengajuan closing harian diperbarui' });
    }

    const [result] = await pool.query(
      `INSERT INTO daily_closings
       (branch_id, closing_date, total_in, total_out, sparepart_balance, laba_balance, jasa_balance, trx_count, notes, status, submitted_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
      [branchId, closingDate, trxAgg.total_in, trxAgg.total_out, sparepartBalance, labaBalance, jasaBalance, trxAgg.trx_count, notes, req.user.id]
    );

    await logAudit(pool, {
      userId: req.user.id,
      branchId,
      action: 'SUBMIT_CLOSING',
      entityType: 'daily_closings',
      entityId: result.insertId,
      description: `Mengajukan closing harian tanggal ${closingDate}`,
      ip: req.ip,
    });

    res.status(201).json({ success: true, message: 'Closing harian berhasil diajukan', data: { id: result.insertId } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal mengajukan closing harian', error: err.message });
  }
});

app.post('/api/closings/:id/approve', authenticate, authorize('kepala_bengkel', 'owner'), async (req, res) => {
  try {
    const { id } = req.params;
    const { review_notes } = req.body;
    const [[closing]] = await pool.query('SELECT * FROM daily_closings WHERE id = ?', [id]);
    if (!closing) return res.status(404).json({ success: false, message: 'Data closing tidak ditemukan' });
    if (req.user.branch_id && closing.branch_id !== req.user.branch_id) {
      return res.status(403).json({ success: false, message: 'Akses ditolak' });
    }

    await pool.query(
      `UPDATE daily_closings SET status = 'approved', reviewed_by = ?, reviewed_at = NOW(), review_notes = ? WHERE id = ?`,
      [req.user.id, review_notes || null, id]
    );

    await logAudit(pool, {
      userId: req.user.id,
      branchId: closing.branch_id,
      action: 'APPROVE_CLOSING',
      entityType: 'daily_closings',
      entityId: id,
      description: `Menyetujui closing harian tanggal ${closing.closing_date}`,
      ip: req.ip,
    });

    res.json({ success: true, message: 'Closing harian disetujui' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal menyetujui closing', error: err.message });
  }
});

app.post('/api/closings/:id/reject', authenticate, authorize('kepala_bengkel', 'owner'), async (req, res) => {
  try {
    const { id } = req.params;
    const { review_notes } = req.body;
    if (!review_notes || !review_notes.trim()) {
      return res.status(400).json({ success: false, message: 'Catatan penolakan wajib diisi' });
    }

    const [[closing]] = await pool.query('SELECT * FROM daily_closings WHERE id = ?', [id]);
    if (!closing) return res.status(404).json({ success: false, message: 'Data closing tidak ditemukan' });
    if (req.user.branch_id && closing.branch_id !== req.user.branch_id) {
      return res.status(403).json({ success: false, message: 'Akses ditolak' });
    }

    await pool.query(
      `UPDATE daily_closings SET status = 'rejected', reviewed_by = ?, reviewed_at = NOW(), review_notes = ? WHERE id = ?`,
      [req.user.id, review_notes.trim(), id]
    );

    res.json({ success: true, message: 'Closing harian ditolak' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal menolak closing', error: err.message });
  }
});

app.delete('/api/closings/:id', authenticate, authorize('owner', 'kepala_bengkel', 'admin_kasir'), async (req, res) => {
  try {
    const { id } = req.params;
    const [[closing]] = await pool.query('SELECT * FROM daily_closings WHERE id = ?', [id]);
    if (!closing) {
      return res.status(404).json({ success: false, message: 'Data closing tidak ditemukan' });
    }
    if (req.user.branch_id && closing.branch_id !== req.user.branch_id) {
      return res.status(403).json({ success: false, message: 'Akses ditolak' });
    }
    if (closing.status === 'approved' && req.user.role !== 'owner') {
      return res.status(403).json({
        success: false,
        message: 'Closing yang sudah disetujui hanya dapat dihapus oleh Owner',
      });
    }

    await pool.query('DELETE FROM daily_closings WHERE id = ?', [id]);

    await logAudit(pool, {
      userId: req.user.id,
      branchId: closing.branch_id,
      action: 'DELETE_CLOSING',
      entityType: 'daily_closings',
      entityId: id,
      description: `Menghapus data closing harian tanggal ${closing.closing_date} (status: ${closing.status})`,
      oldValues: closing,
      ip: req.ip,
    });

    res.json({ success: true, message: 'Data closing harian berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal menghapus closing harian', error: err.message });
  }
});

// ============================================================================
// REPORTS ROUTES (Filter Rentang Tanggal, Cabang, & Search)
// ============================================================================
app.get('/api/reports/daily-in', authenticate, async (req, res) => {
  try {
    const { page, limit, offset, search } = parsePagination(req.query);
    const branchId = resolveBranchId(req.user, req.query.branch_id);
    const conditions = ["t.type = 'in'", "t.status IN ('active', 'void_requested')"];
    const params = [];

    if (branchId) {
      conditions.push('t.branch_id = ?');
      params.push(branchId);
    }
    if (req.query.start_date) {
      conditions.push('t.trx_date >= ?');
      params.push(req.query.start_date);
    }
    if (req.query.end_date) {
      conditions.push('t.trx_date <= ?');
      params.push(req.query.end_date);
    }
    if (search) {
      conditions.push('(b.name LIKE ? OR b.code LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM (
         SELECT t.trx_date, t.branch_id
         FROM transactions t
         JOIN branches b ON b.id = t.branch_id
         ${whereClause}
         GROUP BY t.trx_date, t.branch_id
       ) sub`,
      params
    );

    const [rows] = await pool.query(
      `SELECT t.trx_date, t.branch_id, b.code AS branch_code, b.name AS branch_name,
              COALESCE(SUM(CASE WHEN c.code = 'M01' THEN t.amount ELSE 0 END), 0) AS m01,
              COALESCE(SUM(CASE WHEN c.code = 'M02' THEN t.amount ELSE 0 END), 0) AS m02,
              COALESCE(SUM(CASE WHEN c.code = 'M03' THEN t.amount ELSE 0 END), 0) AS m03,
              COALESCE(SUM(CASE WHEN c.code = 'M04' THEN t.amount ELSE 0 END), 0) AS m04,
              COALESCE(SUM(CASE WHEN c.code = 'M05' THEN t.amount ELSE 0 END), 0) AS m05,
              COALESCE(SUM(t.amount), 0) AS total_in
       FROM transactions t
       JOIN branches b ON b.id = t.branch_id
       JOIN categories c ON c.id = t.category_id
       ${whereClause}
       GROUP BY t.trx_date, t.branch_id, b.code, b.name
       ORDER BY t.trx_date DESC, b.id ASC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({ success: true, data: rows, pagination: buildPagination(page, limit, total) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat laporan uang masuk', error: err.message });
  }
});

app.get('/api/reports/daily-out', authenticate, async (req, res) => {
  try {
    const { page, limit, offset, search } = parsePagination(req.query);
    const branchId = resolveBranchId(req.user, req.query.branch_id);
    const conditions = ["t.type = 'out'", "t.status IN ('active', 'void_requested')"];
    const params = [];

    if (branchId) {
      conditions.push('t.branch_id = ?');
      params.push(branchId);
    }
    if (req.query.start_date) {
      conditions.push('t.trx_date >= ?');
      params.push(req.query.start_date);
    }
    if (req.query.end_date) {
      conditions.push('t.trx_date <= ?');
      params.push(req.query.end_date);
    }
    if (search) {
      conditions.push('(b.name LIKE ? OR b.code LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM (
         SELECT t.trx_date, t.branch_id
         FROM transactions t
         JOIN branches b ON b.id = t.branch_id
         ${whereClause}
         GROUP BY t.trx_date, t.branch_id
       ) sub`,
      params
    );

    const [rows] = await pool.query(
      `SELECT t.trx_date, t.branch_id, b.code AS branch_code, b.name AS branch_name,
              COALESCE(SUM(CASE WHEN c.code = 'K01' THEN t.amount ELSE 0 END), 0) AS k01,
              COALESCE(SUM(CASE WHEN c.code = 'K02' THEN t.amount ELSE 0 END), 0) AS k02,
              COALESCE(SUM(t.amount), 0) AS total_out
       FROM transactions t
       JOIN branches b ON b.id = t.branch_id
       JOIN categories c ON c.id = t.category_id
       ${whereClause}
       GROUP BY t.trx_date, t.branch_id, b.code, b.name
       ORDER BY t.trx_date DESC, b.id ASC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({ success: true, data: rows, pagination: buildPagination(page, limit, total) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat laporan uang keluar', error: err.message });
  }
});

app.get('/api/reports/branch-recap', authenticate, async (req, res) => {
  try {
    const { page, limit, offset, search } = parsePagination(req.query);
    const branchId = resolveBranchId(req.user, req.query.branch_id);
    const startDate = req.query.start_date || '2000-01-01';
    const endDate = req.query.end_date || '2099-12-31';

    const conditions = ['b.is_active = 1'];
    const params = [startDate, endDate];

    if (branchId) {
      conditions.push('b.id = ?');
      params.push(branchId);
    }
    if (search) {
      conditions.push('(b.name LIKE ? OR b.code LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    const countParams = conditions.slice(1).length ? params.slice(2) : [];
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM branches b ${whereClause}`, countParams);

    const [rows] = await pool.query(
      `SELECT b.id AS branch_id, b.code AS branch_code, b.name AS branch_name, b.is_head_office,
              COALESCE(MAX(CASE WHEN a.account_type = 'sparepart' THEN a.current_balance END), 0) AS sparepart_balance,
              COALESCE(MAX(CASE WHEN a.account_type = 'laba' THEN a.current_balance END), 0) AS laba_balance,
              COALESCE(MAX(CASE WHEN a.account_type = 'jasa' THEN a.current_balance END), 0) AS jasa_balance,
              COALESCE(trx.total_in, 0) AS total_in,
              COALESCE(trx.total_out, 0) AS total_out,
              COALESCE(trx.net_cashflow, 0) AS net_cashflow,
              COALESCE(trx.trx_count, 0) AS trx_count
       FROM branches b
       LEFT JOIN accounts a ON a.branch_id = b.id
       LEFT JOIN (
         SELECT branch_id,
                SUM(CASE WHEN type = 'in' THEN amount ELSE 0 END) AS total_in,
                SUM(CASE WHEN type = 'out' THEN amount ELSE 0 END) AS total_out,
                SUM(CASE WHEN type = 'in' THEN amount ELSE -amount END) AS net_cashflow,
                COUNT(*) AS trx_count
         FROM transactions
         WHERE status IN ('active', 'void_requested')
           AND trx_date BETWEEN ? AND ?
         GROUP BY branch_id
       ) trx ON trx.branch_id = b.id
       ${whereClause}
       GROUP BY b.id, b.code, b.name, trx.total_in, trx.total_out, trx.net_cashflow, trx.trx_count
       ORDER BY b.id ASC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({ success: true, data: rows, pagination: buildPagination(page, limit, total) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat rekap cabang', error: err.message });
  }
});

app.get('/api/reports/period-recap', authenticate, async (req, res) => {
  try {
    const { page, limit, offset, search } = parsePagination(req.query);
    const branchId = resolveBranchId(req.user, req.query.branch_id);
    const period = ['daily', 'weekly', 'monthly', 'yearly'].includes(req.query.period) ? req.query.period : 'daily';

    const periodExprMap = {
      daily: "DATE_FORMAT(t.trx_date, '%Y-%m-%d')",
      weekly: "DATE_FORMAT(t.trx_date, '%x-W%v')",
      monthly: "DATE_FORMAT(t.trx_date, '%Y-%m')",
      yearly: "DATE_FORMAT(t.trx_date, '%Y')",
    };
    const periodExpr = periodExprMap[period];

    const conditions = ["t.status IN ('active', 'void_requested')"];
    const params = [];

    if (branchId) {
      conditions.push('t.branch_id = ?');
      params.push(branchId);
    }
    if (req.query.start_date) {
      conditions.push('t.trx_date >= ?');
      params.push(req.query.start_date);
    }
    if (req.query.end_date) {
      conditions.push('t.trx_date <= ?');
      params.push(req.query.end_date);
    }
    if (search) {
      conditions.push(`(${periodExpr} LIKE ?)`);
      params.push(`%${search}%`);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM (
         SELECT ${periodExpr} AS period_label FROM transactions t ${whereClause} GROUP BY period_label
       ) sub`,
      params
    );

    const [rows] = await pool.query(
      `SELECT ${periodExpr} AS period_label,
              COALESCE(SUM(CASE WHEN t.type = 'in' THEN t.amount ELSE 0 END), 0) AS total_in,
              COALESCE(SUM(CASE WHEN t.type = 'out' THEN t.amount ELSE 0 END), 0) AS total_out,
              COALESCE(SUM(CASE WHEN t.type = 'in' THEN t.amount ELSE -t.amount END), 0) AS net_cashflow,
              COUNT(*) AS trx_count
       FROM transactions t
       ${whereClause}
       GROUP BY period_label
       ORDER BY period_label DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({ success: true, data: rows, pagination: buildPagination(page, limit, total) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat rekap periode', error: err.message });
  }
});

// ============================================================================
// AUDIT LOGS ROUTE
// ============================================================================
app.get('/api/audit-logs', authenticate, authorize('owner', 'kantor_pusat'), async (req, res) => {
  try {
    const { page, limit, offset, search } = parsePagination(req.query);
    const branchId = resolveBranchId(req.user, req.query.branch_id);
    const conditions = [];
    const params = [];

    if (branchId) {
      conditions.push('al.branch_id = ?');
      params.push(branchId);
    }
    if (req.query.start_date) {
      conditions.push('DATE(al.created_at) >= ?');
      params.push(req.query.start_date);
    }
    if (req.query.end_date) {
      conditions.push('DATE(al.created_at) <= ?');
      params.push(req.query.end_date);
    }
    if (search) {
      conditions.push('(al.action LIKE ? OR al.description LIKE ? OR u.name LIKE ? OR b.name LIKE ?)');
      const q = `%${search}%`;
      params.push(q, q, q, q);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.user_id
       LEFT JOIN branches b ON b.id = al.branch_id
       ${whereClause}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT al.*, u.name AS user_name, u.role AS user_role, b.name AS branch_name
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.user_id
       LEFT JOIN branches b ON b.id = al.branch_id
       ${whereClause}
       ORDER BY al.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({ success: true, data: rows, pagination: buildPagination(page, limit, total) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat audit log', error: err.message });
  }
});

// ============================================================================
// GLOBAL ERROR HANDLER
// ============================================================================
app.use((err, _req, res, _next) => {
  console.error('Unhandled Error:', err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Terjadi kesalahan pada server',
  });
});

app.listen(PORT, () => {
  console.log(`HMFS Backend server running on port ${PORT}`);
});
