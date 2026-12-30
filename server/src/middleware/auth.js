import jwt from 'jsonwebtoken';
import Admin from '../models/Admin.js';

export async function requireAdmin(req, res, next) {
  try {
    const token = req.cookies.nextbd_admin;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    const payload = jwt.verify(
      token,
      process.env.JWT_SECRET,
      {
        algorithms: ['HS256'],
        issuer: 'next-bd',
        audience: 'next-bd-admin'
      }
    );

    const admin = await Admin.findById(payload.sub);

    if (!admin || !admin.active) {
      return res.status(401).json({
        success: false,
        message: 'Invalid session'
      });
    }

    req.admin = admin;
    next();

  } catch {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired session'
    });
  }
}
