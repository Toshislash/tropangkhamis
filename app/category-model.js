const mongoose = require('mongoose');

const ItemSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    price: { type: String, required: true, trim: true },
    desc: { type: String, default: '', trim: true },
    order: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
  },
  { _id: true }
);

const CategorySchema = new mongoose.Schema(
  {
    // Short slug used by the kiosk UI, e.g. "beef", "chicken"
    id: { type: String, required: true, unique: true, trim: true, lowercase: true },
    title: { type: String, required: true, trim: true },
    hasFreeRice: { type: Boolean, default: false },
    order: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
    items: [ItemSchema],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Category', CategorySchema);
