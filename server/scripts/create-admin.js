import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

import { connectDB } from '../src/config/database.js';
import Admin from '../src/models/Admin.js';

async function createAdmin() {
  try {
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD;

    if (
      !email ||
      !email.includes('@') ||
      !password ||
      password.length < 12 ||
      Buffer.byteLength(password) > 72
    ) {
      throw new Error('Invalid email or password length');
    }

    await connectDB();

    if (await Admin.exists({ email })) {
      throw new Error('Admin already exists');
    }

    await Admin.create({
      name: 'Next BD Administrator',
      email,
      passwordHash: await bcrypt.hash(password, 12),
      role: 'superadmin'
    });

    console.log('Super Admin created successfully');

  } catch {
    console.error('Admin creation failed. Check credentials or existing account.');
    process.exitCode = 1;

  } finally {
    await mongoose.disconnect();
  }
}

createAdmin();
