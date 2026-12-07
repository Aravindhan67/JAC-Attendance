const mongoose = require('mongoose');

const studioSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'default',
      unique: true,
    },
    officeName: {
      type: String,
      default: 'JAC MediaLand Hub',
    },
    officeAddress: {
      type: String,
      default: '',
    },
    officeLat: {
      type: Number,
      default: null,
    },
    officeLng: {
      type: Number,
      default: null,
    },
    officeRadiusMeters: {
      type: Number,
      default: 200,
    },
    geofenceEnabled: {
      type: Boolean,
      default: false,
    },
    remindersEnabled: {
      type: Boolean,
      default: true,
    },
    dailyDigestEnabled: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('StudioSettings', studioSettingsSchema);
