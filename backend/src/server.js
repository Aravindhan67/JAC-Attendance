const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const dotenv = require('dotenv');
const connectDB = require('./config/db');
const User = require('./models/User');
const { sampleEmployees } = require('./seeds/seedData');

// Load environment variables
dotenv.config();

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 5000;

// Security headers (allow cross-origin images/uploads)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// Connect to Database
connectDB().then(async (isConnected) => {
  if (isConnected) {
    try {
      const userCount = await User.countDocuments();
      if (userCount === 0) {
        console.log('[Init] No users found. Auto-seeding default Admin & Employees...');
        for (const emp of sampleEmployees) {
          const user = new User(emp);
          await user.save();
        }
        console.log('[Init] Default seed completed: Admin (admin@jacmedia.com / admin123)');
      }
    } catch (err) {
      console.warn('[Init] Auto-seed check error:', err.message);
    }
  }
});

// Allowed frontend origins for CORS
const allowedOrigins = [
  'https://emp.jacmedialand.com',
  'http://emp.jacmedialand.com',
  'https://jacmedialand.com',
  'http://jacmedialand.com',
  'https://jacattendance-delta.vercel.app',
  'http://localhost:3000',
  'http://localhost:5173',
  'http://localhost:5000',
];

// Dynamically include CLIENT_URL or FRONTEND_URL from environment variables if defined
[process.env.CLIENT_URL, process.env.FRONTEND_URL].forEach((envVal) => {
  if (envVal) {
    envVal.split(',').forEach((url) => {
      const cleanUrl = url.trim().replace(/\/$/, '');
      if (cleanUrl && !allowedOrigins.includes(cleanUrl)) {
        allowedOrigins.push(cleanUrl);
      }
    });
  }
});

// Comprehensive CORS Middleware with explicit header reflection & preflight handling
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    if (
      allowedOrigins.includes(origin) ||
      origin.endsWith('.vercel.app') ||
      origin.endsWith('jacmedialand.com') ||
      /^https?:\/\/([a-zA-Z0-9-]+\.)*jacmedialand\.com(:\d+)?$/.test(origin) ||
      /^https?:\/\/localhost(:\d+)?$/.test(origin)
    ) {
      res.setHeader('Access-Control-Allow-Origin', origin);
    } else {
      res.setHeader('Access-Control-Allow-Origin', origin);
    }
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-Requested-With, Accept, Origin'
  );
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Max-Age', '86400');

  // Respond immediately to browser preflight OPTIONS requests
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// Also mount standard cors middleware with credentials
app.use(
  cors({
    origin: (origin, callback) => callback(null, true),
    credentials: true,
  })
);

// 20mb limit to handle camera snapshot uploads smoothly
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));

// Static route to serve uploaded verification photos with CORS headers
app.use(
  '/uploads',
  express.static(path.join(__dirname, '../uploads'), {
    setHeaders: (res) => {
      res.set('Access-Control-Allow-Origin', '*');
    },
  })
);

// API Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/attendance', require('./routes/attendanceRoutes'));
app.use('/api/leaves', require('./routes/leaveRoutes'));
app.use('/api/tasks', require('./routes/taskRoutes'));
app.use('/api/employees', require('./routes/employeeRoutes'));
app.use('/api/dashboard', require('./routes/dashboardRoutes'));
app.use('/api/holidays', require('./routes/holidayRoutes'));
app.use('/api/announcements', require('./routes/announcementRoutes'));

// Health check endpoint
app.get('/api/health', (req, res) => {
  const { isCloudinaryConfigured } = require('./utils/photoStorage');
  const { isResendConfigured, getFromAddress } = require('./utils/emailService');
  res.json({
    status: 'ok',
    service: 'JAC Media Attendance API',
    uptimeSeconds: Math.round(process.uptime()),
    imageStorage: isCloudinaryConfigured() ? 'cloudinary' : 'local',
    emailService: isResendConfigured() ? 'resend' : 'disabled',
    emailFrom: getFromAddress(),
    time: new Date().toISOString(),
  });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('[Error]', err.stack);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error',
  });
});

if (process.env.NODE_ENV !== 'production' || !process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`🚀 JAC Media Attendance Server running on http://localhost:${PORT}`);
    const { startScheduler } = require('./utils/scheduler');
    startScheduler();
  });
}

module.exports = app;
