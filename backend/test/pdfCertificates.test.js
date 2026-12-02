const assert = require('node:assert/strict');
const test = require('node:test');
const { PDFDocument } = require('pdf-lib');

const generateComplaintPackagePdf = require('../src/utils/pdf');

test('generates separate producer and examiner certificate pages', async () => {
  const pdfBuffer = await generateComplaintPackagePdf({
    complaint: {
      _id: 'complaint-test',
      victimName: 'Test Victim',
      phone: '0000000000',
      email: 'test@example.com',
      city: 'Test City',
      state: 'Test State',
      fraudType: 'Other',
      incidentDate: '2026-12-01',
      status: 'submitted',
      formData: {},
    },
    evidences: [
      {
        _id: 'evidence-test',
        originalFilename: 'evidence.txt',
        sha256Hash: 'a'.repeat(64),
        uploadedAt: new Date('2026-12-01T00:00:00Z'),
        fileSize: 1,
        mimeType: 'text/plain',
        custodyLog: [],
        metadata: {},
      },
    ],
  });
  const pdf = await PDFDocument.load(pdfBuffer);

  assert.equal(pdf.getPageCount(), 4);
});
