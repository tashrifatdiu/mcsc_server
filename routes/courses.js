const express = require('express');
const router = express.Router();
const Course = require('../models/Course');
const jwt = require('jsonwebtoken');

const ADMIN_JWT_SECRET = process.env.ADMIN_JWT_SECRET || 'please_set_ADMIN_JWT_SECRET';

function verifyAdminToken(req, res, next) {
  try {
    const auth = req.headers.authorization || '';
    const parts = auth.split(' ');
    const token = parts.length === 2 && parts[0] === 'Bearer' ? parts[1] : null;
    if (!token) return res.status(401).json({ error: 'Admin authorization token required' });
    const decoded = jwt.verify(token, ADMIN_JWT_SECRET);
    req.admin = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired admin token' });
  }
}

// Public: list courses
router.get('/', async (req, res) => {
  try {
    const courses = await Course.find().sort({ createdAt: -1 }).lean();
    return res.json({ courses });
  } catch (err) {
    console.error('Error listing courses', err && err.stack ? err.stack : err);
    return res.status(500).json({ error: 'Server error' });
  }
});

// Public: get course
router.get('/:id', async (req, res) => {
  try {
    const id = req.params.id;
    const course = await Course.findById(id).lean();
    if (!course) return res.status(404).json({ error: 'Course not found' });
    return res.json({ course });
  } catch (err) {
    console.error('Error fetching course', err && err.stack ? err.stack : err);
    return res.status(500).json({ error: 'Server error' });
  }
});

// Admin: create course
router.post('/', verifyAdminToken, async (req, res) => {
  try {
    const { title, description, modules } = req.body || {};
    if (!title) return res.status(400).json({ error: 'Title required' });
    const course = new Course({ title: String(title).trim(), description: description || '', modules: Array.isArray(modules) ? modules : [] });
    const saved = await course.save();
    return res.status(201).json({ course: saved });
  } catch (err) {
    console.error('Error creating course', err && err.stack ? err.stack : err);
    return res.status(500).json({ error: 'Server error' });
  }
});

// Admin: update course
router.patch('/:id', verifyAdminToken, async (req, res) => {
  try {
    const id = req.params.id;
    const payload = req.body || {};
    const course = await Course.findById(id);
    if (!course) return res.status(404).json({ error: 'Course not found' });
    ['title', 'description', 'modules'].forEach(k => {
      if (Object.prototype.hasOwnProperty.call(payload, k)) course[k] = payload[k];
    });
    const saved = await course.save();
    return res.json({ course: saved });
  } catch (err) {
    console.error('Error updating course', err && err.stack ? err.stack : err);
    return res.status(500).json({ error: 'Server error' });
  }
});

// Admin: delete course
router.delete('/:id', verifyAdminToken, async (req, res) => {
  try {
    const id = req.params.id;
    const course = await Course.findById(id);
    if (!course) return res.status(404).json({ error: 'Course not found' });
    await course.deleteOne();
    return res.json({ message: 'Course deleted' });
  } catch (err) {
    console.error('Error deleting course', err && err.stack ? err.stack : err);
    return res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
