const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    employeeId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    personalEmail: {
      type: String,
      default: '',
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
      minlength: 6,
    },
    role: {
      type: String,
      enum: ['employee', 'admin', 'manager'],
      default: 'employee',
    },
    department: {
      type: String,
      default: 'General',
      trim: true,
    },
    designation: {
      type: String,
      default: 'Team Member',
      trim: true,
    },
    phone: {
      type: String,
      default: '',
    },
    shiftStartTime: {
      type: String,
      default: '09:30', // HH:MM in 24hr format
    },
    shiftEndTime: {
      type: String,
      default: '18:30', // HH:MM in 24hr format
    },
    monthlySalary: {
      type: Number,
      default: 0,
    },
    monthlyExceptionLimit: {
      type: Number,
      default: 3,
      min: 0,
    },
    casualLeaveLimit: {
      type: Number,
      default: 1,
      min: 0,
    },
    sickLeaveLimit: {
      type: Number,
      default: 2,
      min: 0,
    },
    emergencyLeaveLimit: {
      type: Number,
      default: 1,
      min: 0,
    },
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
    },
    profileImage: {
      type: String,
      default: '',
    },
    dob: {
      type: String,
      default: '',
    },
    gender: {
      type: String,
      enum: ['Male', 'Female', 'Other', ''],
      default: '',
    },
    bloodGroup: {
      type: String,
      default: '',
      trim: true,
    },
    address: {
      type: String,
      default: '',
      trim: true,
    },
    emergencyContact: {
      name: { type: String, default: '', trim: true },
      relationship: { type: String, default: '', trim: true },
      phone: { type: String, default: '', trim: true },
    },
    joiningDate: {
      type: Date,
      default: Date.now,
    },
    resetOtp: {
      type: String,
      default: '',
    },
    resetOtpExpires: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

// Hash password before saving
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// Compare password helper
userSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('User', userSchema);

