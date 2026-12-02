const mongoose = require('mongoose');

const officialFilingSchema = new mongoose.Schema(
  {
    channel: {
      type: String,
      required: true,
      enum: ['1930', 'cybercrime.gov.in'],
    },
    acknowledgementNumber: {
      type: String,
      required: true,
      trim: true,
    },
    filingDate: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: ['filed', 'package-exported', 'package-attached'],
      default: 'filed',
    },
  },
  { _id: false }
);

const officialFilingPermissionSchema = new mongoose.Schema(
  {
    grantedAt: {
      type: Date,
      required: true,
    },
    grantedBy: {
      type: String,
      required: true,
    },
  },
  { _id: false }
);

const complaintSchema = new mongoose.Schema(
  {
    clientId: {
      type: String,
      index: true,
      required: true,
    },
    victimName: {
      type: String,
      required: true,
      trim: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    city: {
      type: String,
      required: true,
      trim: true,
    },
    state: {
      type: String,
      required: true,
      trim: true,
    },
    fraudType: {
      type: String,
      required: true,
      enum: ['UPI Fraud', 'Phishing', 'Social Media Harassment', 'Loan App Fraud', 'Other'],
    },
    incidentDate: {
      type: String,
      required: true,
    },
    formData: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    status: {
      type: String,
      enum: ['draft', 'submitted', 'under-review', 'forwarded', 'accepted', 'rejected', 'pending-clarification', 'package-ready'],
      default: 'submitted',
    },
    officialFiling: {
      type: officialFilingSchema,
      default: undefined,
    },
    officialFilingPermission: {
      type: officialFilingPermissionSchema,
      default: undefined,
    },
    handoff: {
      forwardedAt: {
        type: Date,
        default: null,
      },
      forwardedByRole: {
        type: String,
        default: '',
      },
      recipientUnit: {
        type: String,
        default: '',
      },
      officerName: {
        type: String,
        default: '',
      },
      remarks: {
        type: String,
        default: '',
      },
    },
    closure: {
      closedAt: {
        type: Date,
        default: null,
      },
      retentionDeleteAfter: {
        type: Date,
        default: null,
      },
    },
  },
  {
    timestamps: true,
  }
);

complaintSchema.index(
  { 'officialFiling.acknowledgementNumber': 1 },
  { unique: true, sparse: true }
);

module.exports = mongoose.model('Complaint', complaintSchema);
