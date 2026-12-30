import mongoose from 'mongoose';

const orderSchema = new mongoose.Schema({
  orderNumber: {
    type: String,
    required: true,
    unique: true
  },

  requestId: {
    type: String,
    required: true,
    unique: true,
    select: false
  },

  requestHash: {
    type: String,
    required: true,
    select: false
  },

  customer: {
    name: { type: String, required: true },
    phone: { type: String, required: true },
    email: { type: String, default: '' },
    district: { type: String, required: true },
    postCode: { type: String, default: '' },
    address: { type: String, required: true }
  },

  product: {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true
    },
    title: { type: String, required: true },
    image: { type: String, default: '' },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 1 }
  },

  subtotal: { type: Number, required: true },
  deliveryCharge: { type: Number, required: true, min: 0 },
  total: { type: Number, required: true },

  paymentMethod: {
    type: String,
    enum: ['cod', 'bkash', 'nagad'],
    required: true
  },

  transactionId: {
    type: String,
    default: ''
  },

  paymentStatus: {
    type: String,
    enum: ['unpaid', 'awaiting_verification', 'verified', 'refunded'],
    default: 'unpaid'
  },

  status: {
    type: String,
    enum: [
      'pending',
      'confirmed',
      'processing',
      'shipped',
      'delivered',
      'cancelled'
    ],
    default: 'pending'
  }

}, {
  timestamps: true
});

orderSchema.index({ createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });

export default mongoose.model('Order', orderSchema);
