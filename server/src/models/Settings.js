import mongoose from 'mongoose';

const optionalUrl = {
  type: String,
  default: '',
  match: /^(https:\/\/.*)?$/i
};

const cardSchema = new mongoose.Schema({
  icon: {
    type: String,
    default: 'check'
  },
  title: {
    type: String,
    required: true,
    maxlength: 150
  },
  description: {
    type: String,
    default: '',
    maxlength: 500
  }
}, { _id: false });

const settingsSchema = new mongoose.Schema({

  key: {
    type: String,
    unique: true,
    default: 'main'
  },

  branding: {
    name: { type: String, default: 'Next BD' },
    logoUrl: optionalUrl,
    faviconUrl: optionalUrl,
    primaryColor: {
      type: String,
      default: '#123e33',
      match: /^#[0-9a-fA-F]{6}$/
    },
    backgroundColor: {
      type: String,
      default: '#f8f8f5',
      match: /^#[0-9a-fA-F]{6}$/
    }
  },

  featuredProductId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    default: null
  },

  hero: {
    eyebrow: { type: String, default: '' },
    headline: { type: String, default: '' },
    subheading: { type: String, default: '' },
    orderButtonText: {
      type: String,
      default: 'এখনই অর্ডার করুন'
    },
    cartButtonText: {
      type: String,
      default: 'Add to Cart'
    }
  },

  gallery: {
    enabled: { type: Boolean, default: true },
    heading: {
      type: String,
      default: 'প্রোডাক্টটি কাছ থেকে দেখুন'
    },
    description: {
      type: String,
      default: ''
    }
  },

  features: {
    enabled: { type: Boolean, default: true },
    heading: {
      type: String,
      default: 'প্রোডাক্টের বৈশিষ্ট্য'
    },
    description: {
      type: String,
      default: ''
    },
    items: [cardSchema]
  },

  trust: {
    enabled: { type: Boolean, default: true },
    items: [cardSchema]
  },

  delivery: {
    insideDhaka: {
      type: Number,
      default: 80,
      min: 0,
      validate: Number.isInteger
    },
    outsideDhaka: {
      type: Number,
      default: 130,
      min: 0,
      validate: Number.isInteger
    }
  },

  payment: {
    codEnabled: { type: Boolean, default: true },
    bkashEnabled: { type: Boolean, default: false },
    nagadEnabled: { type: Boolean, default: false },
    bkashNumber: { type: String, default: '' },
    nagadNumber: { type: String, default: '' }
  },

  checkout: {
    heading: {
      type: String,
      default: 'আপনার অর্ডার কনফার্ম করুন'
    },
    showEmail: { type: Boolean, default: true },
    showPostCode: { type: Boolean, default: true },
    buttonText: {
      type: String,
      default: 'অর্ডার কনফার্ম করুন'
    }
  },

  footer: {
    description: { type: String, default: '' },
    phone: { type: String, default: '' },
    whatsapp: { type: String, default: '' },
    email: { type: String, default: '' },
    facebookUrl: optionalUrl
  },

  seo: {
    title: { type: String, default: 'Next BD' },
    description: { type: String, default: '' },
    ogImage: optionalUrl
  },

  tracking: {
    consentMode: {
      type: String,
      enum: ['consent', 'direct'],
      default: 'consent'
    },
    metaPixelId: {
      type: String,
      default: '',
      match: /^(\d{5,25})?$/
    },
    googleAnalyticsId: {
      type: String,
      default: '',
      match: /^(G-[A-Z0-9]+)?$/
    }
  }

}, {
  timestamps: true,
  strict: 'throw'
});

export default mongoose.model('Settings', settingsSchema);
