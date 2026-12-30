import mongoose from 'mongoose';

const productSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200
  },
  slug: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/
  },
  description: {
    type: String,
    default: '',
    maxlength: 5000
  },
  regularPrice: {
    type: Number,
    required: true,
    min: 1,
    validate: Number.isInteger
  },
  salePrice: {
    type: Number,
    required: true,
    min: 1,
    validate: Number.isInteger
  },
  stock: {
    type: Number,
    default: 0,
    min: 0,
    validate: Number.isInteger
  },
  images: {
    type: [{
      type: String,
      match: /^https:\/\//i
    }],
    default: [],
    validate: value => value.length <= 12
  },
  highlights: [{
    type: String,
    maxlength: 200
  }],
  active: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true,
  strict: 'throw',
  optimisticConcurrency: true
});

productSchema.pre('validate', function () {
  if (this.salePrice > this.regularPrice) {
    this.invalidate(
      'salePrice',
      'Sale price cannot exceed regular price'
    );
  }
});

export default mongoose.model('Product', productSchema);
