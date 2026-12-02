const crypto = require('crypto');

const ComplaintPackage = require('../models/ComplaintPackage');
const Evidence = require('../models/Evidence');
const generateComplaintPackagePdf = require('../utils/pdf');
const { signValue, verifyValue, decryptText } = require('../utils/security');

const CERTIFICATES = [
  {
    type: 'electronic-record-producer',
    title: 'Electronic record producer certificate template',
    attestationStatus: 'draft-requires-completion-and-signature',
  },
  {
    type: 'electronic-record-examiner',
    title: 'Electronic record examiner certificate template',
    attestationStatus: 'draft-requires-completion-and-signature',
  },
];

function canonicalize(value) {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalize).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalize(value[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

function createManifest({ complaint, evidences, pdfSha256, generatedAt }) {
  return {
    format: 'evidence-locker-handover-v1',
    complaintId: String(complaint._id),
    generatedAt: generatedAt.toISOString(),
    officialFiling: {
      channel: complaint.officialFiling.channel,
      acknowledgementNumber: complaint.officialFiling.acknowledgementNumber,
      filingDate: new Date(complaint.officialFiling.filingDate).toISOString(),
    },
    evidence: evidences.map((evidence) => ({
      id: String(evidence._id),
      filename: evidence.originalFilename,
      sha256: evidence.sha256Hash,
      fileSize: evidence.fileSize,
      mimeType: evidence.mimeType,
      uploadedAt: new Date(evidence.uploadedAt).toISOString(),
    })),
    certificates: CERTIFICATES,
    packagePdfSha256: pdfSha256,
  };
}

async function createSignedHandoverPackage({ complaint, createdBy }) {
  if (!complaint.officialFiling) {
    const error = new Error('Record the official filing acknowledgement before exporting a handover package.');
    error.statusCode = 409;
    throw error;
  }

  const evidences = await Evidence.find({ complaintId: complaint._id }).sort({ uploadedAt: 1 }).lean();
  if (!evidences.length) {
    const error = new Error('Upload at least one evidence file before exporting a handover package.');
    error.statusCode = 409;
    throw error;
  }
  if (evidences.some((evidence) => !/^[a-f0-9]{64}$/i.test(evidence.sha256Hash || ''))) {
    const error = new Error('Every evidence file must have a valid SHA-256 hash before export.');
    error.statusCode = 409;
    throw error;
  }

  const complaintForPdf = {
    ...(complaint.toObject ? complaint.toObject() : complaint),
    phone: decryptText(complaint.phone),
    email: decryptText(complaint.email),
  };
  const pdfBuffer = await generateComplaintPackagePdf({ complaint: complaintForPdf, evidences });
  const pdfSha256 = crypto.createHash('sha256').update(pdfBuffer).digest('hex');
  const generatedAt = new Date();
  const manifest = createManifest({ complaint, evidences, pdfSha256, generatedAt });
  const manifestJson = canonicalize(manifest);
  const manifestHash = crypto.createHash('sha256').update(manifestJson).digest('hex');
  const signature = signValue(manifestHash);
  const packageRecord = await ComplaintPackage.create({
    complaintId: complaint._id,
    createdBy,
    manifest,
    manifestHash,
    pdfSha256,
    signature,
    signatureAlgorithm: 'HMAC-SHA-256',
    linkedCertificates: CERTIFICATES,
  });

  complaint.officialFiling.status = 'package-exported';
  await complaint.save();

  return {
    packageRecord,
    pdfBuffer,
    envelope: {
      packageId: String(packageRecord._id),
      format: manifest.format,
      manifest,
      manifestHash,
      signature: {
        algorithm: 'HMAC-SHA-256',
        value: signature,
        keyDescription: 'Evidence Locker server integrity signature; not a legal attestation',
      },
      package: {
        filename: `Evidence-Locker-Complaint-${String(complaint._id).slice(-6)}.pdf`,
        contentType: 'application/pdf',
        sha256: pdfSha256,
        contentBase64: pdfBuffer.toString('base64'),
      },
    },
  };
}

function verifyHandoverPackageIntegrity(packageRecord) {
  const calculatedHash = crypto.createHash('sha256').update(canonicalize(packageRecord.manifest)).digest('hex');
  const manifestHashMatches = calculatedHash === packageRecord.manifestHash;
  const signatureValid = verifyValue(calculatedHash, packageRecord.signature);

  return {
    valid: manifestHashMatches && signatureValid,
    manifestHashMatches,
    signatureValid,
    calculatedManifestHash: calculatedHash,
    storedManifestHash: packageRecord.manifestHash,
  };
}

module.exports = { createSignedHandoverPackage, verifyHandoverPackageIntegrity };
