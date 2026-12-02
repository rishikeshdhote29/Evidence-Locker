const mongoose = require('mongoose');

const linkedCertificateSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: true,
    },
    title: {
      type: String,
      required: true,
    },
    attestationStatus: {
      type: String,
      required: true,
      enum: ['draft-requires-completion-and-signature'],
    },
  },
  { _id: false }
);

const complaintPackageSchema = new mongoose.Schema(
  {
    complaintId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Complaint',
      required: true,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    manifest: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    manifestHash: {
      type: String,
      required: true,
      index: true,
    },
    pdfSha256: {
      type: String,
      required: true,
    },
    signature: {
      type: String,
      required: true,
    },
    signatureAlgorithm: {
      type: String,
      required: true,
      enum: ['HMAC-SHA-256'],
    },
    linkedCertificates: {
      type: [linkedCertificateSchema],
      required: true,
    },
  },
  { timestamps: true, collection: 'packages' }
);

module.exports = mongoose.model('ComplaintPackage', complaintPackageSchema);
