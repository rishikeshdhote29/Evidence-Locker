const assert = require('node:assert/strict');
const test = require('node:test');

process.env.SECURITY_SECRET = 'handover-integrity-test-secret';

const Complaint = require('../src/models/Complaint');
const { signValue } = require('../src/utils/security');
const {
  validateOfficialFiling,
  canRecordOfficialFiling,
} = require('../src/utils/officialFiling');
const { verifyHandoverPackageIntegrity } = require('../src/services/handoverService');

test('rejects a blank official acknowledgement number', () => {
  const result = validateOfficialFiling({
    channel: '1930',
    acknowledgementNumber: '   ',
    filingDate: '2026-12-01',
  });

  assert.match(result.error, /acknowledgement number/i);
});

test('enforces a unique sparse acknowledgement number index', () => {
  const acknowledgementIndex = Complaint.schema.indexes().find(
    ([fields]) => fields['officialFiling.acknowledgementNumber'] === 1
  );

  assert.ok(acknowledgementIndex);
  assert.equal(acknowledgementIndex[1].unique, true);
  assert.equal(acknowledgementIndex[1].sparse, true);
});

test('detects a manifest modified after export', () => {
  const manifest = { complaintId: 'case-1', evidence: [{ sha256: 'abc' }] };
  const manifestHash = require('node:crypto')
    .createHash('sha256')
    .update(JSON.stringify(manifest))
    .digest('hex');
  const packageRecord = {
    manifest,
    manifestHash,
    signature: signValue(manifestHash),
  };

  assert.equal(verifyHandoverPackageIntegrity(packageRecord).valid, true);
  packageRecord.manifest.evidence[0].sha256 = 'tampered';
  const verification = verifyHandoverPackageIntegrity(packageRecord);
  assert.equal(verification.valid, false);
  assert.equal(verification.manifestHashMatches, false);
});

test('requires victim-granted permission before a helper records filing', () => {
  const complaint = { clientId: 'user-victim-1' };
  assert.equal(canRecordOfficialFiling('support', complaint), false);
  complaint.officialFilingPermission = {
    grantedAt: new Date(),
    grantedBy: 'user-victim-1',
  };
  assert.equal(canRecordOfficialFiling('support', complaint), true);
  assert.equal(canRecordOfficialFiling('victim', { clientId: 'user-victim-2' }), true);
});
