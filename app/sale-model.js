const mongoose = require('mongoose');

const SaleSchema = new mongoose.Schema({
  items: [{
    name: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 }
  }],
  total: { type: Number, required: true, min: 0 },
  recordedBy: { type: String, default: '' },
  soldAt: { type: Date, default: Date.now, index: true }
}, { timestamps: true });

module.exports = mongoose.model('Sale', SaleSchema);
