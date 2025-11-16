// server/routes/registration.js
const express = require('express');
const router = express.Router();
const Registration = require('../models/Registration');
const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

let supabaseAdmin = null;
if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
  supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
} else {
  console.warn('Supabase admin client not configured (SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing).');
}

// Logging middleware
router.use((req, res, next) => {
  console.log(`[registration] ${req.method} ${req.originalUrl} body:`, req.body || {});
  next();
});

// verifySupabase middleware ensures a valid Supabase access token and attaches req.supabaseUser
async function verifySupabase(req, res, next) {
  try {
    if (!supabaseAdmin) {
      console.error('SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY not configured on the server.');
      return res.status(500).json({ error: 'Server not configured for Supabase token verification.' });
    }

    const auth = req.headers.authorization || '';
    const parts = auth.split(' ');
    const token = parts.length === 2 && parts[0] === 'Bearer' ? parts[1] : null;
    if (!token) return res.status(401).json({ error: 'Authorization token required' });

    let result;
    try {
      result = await supabaseAdmin.auth.getUser(token);
    } catch (fetchErr) {
      console.error('Supabase network error while verifying token:', fetchErr && fetchErr.stack ? fetchErr.stack : fetchErr);
      return res.status(502).json({ error: 'Network error verifying token with Supabase.' });
    }

    const { data, error } = result || {};
    if (error || !data || !data.user) {
      console.warn('Supabase token verification failed:', error);
      return res.status(401).json({ error: 'Invalid or expired token' });
    }

    req.supabaseUser = data.user;
    next();
  } catch (err) {
    console.error('Unexpected verifySupabase error:', err && err.stack ? err.stack : err);
    return res.status(500).json({ error: 'Server error during token verification' });
  }
}

// POST /api/registration (protected)
router.post('/', verifySupabase, async (req, res) => {
  try {
    const {
      name, code, class: classNum, section, campus,
      version, department, building, contactNumber, force
    } = req.body || {};

    if (!name || !code || !classNum || !section || !campus || !version || !department || !building || !contactNumber) {
      return res.status(400).json({ error: 'All fields are required.' });
    }

    const classNumber = Number(classNum);
    if (![9, 10, 11, 12].includes(classNumber)) {
      return res.status(400).json({ error: 'Class must be one of 9, 10, 11, 12.' });
    }

    const campusLower = campus.toString().toLowerCase();
    if (!['main campus', 'permanent campus'].includes(campusLower)) {
      return res.status(400).json({ error: "Campus must be 'main campus' or 'permanent campus'." });
    }

    const versionLower = version.toString().toLowerCase();
    if (!['english', 'bangla'].includes(versionLower)) {
      return res.status(400).json({ error: "Version must be 'english' or 'bangla'." });
    }

    const deptLower = department.toString().toLowerCase();
    if (!['science', 'bst', 'arts'].includes(deptLower)) {
      return res.status(400).json({ error: "Department must be 'science', 'bst', or 'arts'." });
    }

    const buildingLower = building.toString().toLowerCase();

    const normalized = {
      supabaseId: req.supabaseUser.id,
      name: name.toString().trim(),
      code: code.toString().trim(),
      class: classNumber,
      section: section.toString().trim(),
      campus: campusLower,
      version: versionLower,
      department: deptLower,
      building: buildingLower,
      contactNumber: contactNumber.toString().trim()
    };

    // Duplicate detection by code
    const existing = await Registration.findOne({ code: normalized.code }).lean();
    if (existing && !force) {
      return res.status(409).json({ error: 'A registration with this code already exists.', existing });
    }

    const reg = new Registration({ ...normalized });
    const saved = await reg.save();
    return res.status(201).json({ message: 'Registration submitted', registration: saved });
  } catch (err) {
    console.error('Error creating registration:', err && err.stack ? err.stack : err);
    return res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/registration (list all)
router.get('/', async (req, res) => {
  try {
    const regs = await Registration.find().sort({ createdAt: -1 }).lean();
    res.json({ registrations: regs });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/registration/my
router.get('/my', verifySupabase, async (req, res) => {
  try {
    const regs = await Registration.find({ supabaseId: req.supabaseUser.id }).sort({ createdAt: -1 }).lean();
    res.json({ registrations: regs });
  } catch (err) {
    console.error('Error fetching user registrations', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;