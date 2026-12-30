import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';

import Admin from '../models/Admin.js';
import { requireAdmin } from '../middleware/auth.js';

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false
});

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/api/admin'
};

function publicAdmin(admin) {
  return {
    id: admin.id,
    name: admin.name,
    email: admin.email,
    role: admin.role
  };
}

router.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = req.body || {};

  if (
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    email.length > 254 ||
    Buffer.byteLength(password) > 72
  ) {
    return res.status(400).json({
      success: false,
      message: 'Invalid login information'
    });
  }

  const admin = await Admin.findOne({
    email: email.trim().toLowerCase(),
    active: true
  }).select('+passwordHash');

  if (!admin || !(await bcrypt.compare(password, admin.passwordHash))) {
    return res.status(401).json({
      success: false,
      message: 'Invalid email or password'
    });
  }

  const token = jwt.sign(
    { sub: admin.id },
    process.env.JWT_SECRET,
    {
      algorithm: 'HS256',
      issuer: 'next-bd',
      audience: 'next-bd-admin',
      expiresIn: '1d'
    }
  );

  res.cookie('nextbd_admin', token, {
    ...cookieOptions,
    maxAge: 24 * 60 * 60 * 1000
  });

  res.json({
    success: true,
    admin: publicAdmin(admin)
  });
});

router.get('/me', requireAdmin, (req, res) => {
  res.json({
    success: true,
    admin: publicAdmin(req.admin)
  });
});

router.post('/logout', (req, res) => {
  res.clearCookie('nextbd_admin', cookieOptions);

  res.json({
    success: true,
    message: 'Successfully logged out'
  });
});

export default router;
