function validateOfficialFiling({ channel, acknowledgementNumber, filingDate } = {}) {
  const normalizedChannel = String(channel || '').trim();
  if (!['1930', 'cybercrime.gov.in'].includes(normalizedChannel)) {
    return { error: 'Channel must be 1930 or cybercrime.gov.in' };
  }

  const normalizedAcknowledgement = String(acknowledgementNumber || '').trim();
  if (!normalizedAcknowledgement || normalizedAcknowledgement.length > 128) {
    return { error: 'A valid acknowledgement number (up to 128 characters) is required.' };
  }

  const parsedFilingDate = new Date(filingDate);
  if (!filingDate || Number.isNaN(parsedFilingDate.getTime()) || parsedFilingDate > new Date()) {
    return { error: 'Filing date must be a valid date that is not in the future.' };
  }

  return {
    filing: {
      channel: normalizedChannel,
      acknowledgementNumber: normalizedAcknowledgement,
      filingDate: parsedFilingDate,
    },
  };
}

function hasVictimGrantedFilingPermission(complaint) {
  if (!complaint.officialFilingPermission?.grantedAt || !complaint.officialFilingPermission?.grantedBy) {
    return false;
  }
  return complaint.officialFilingPermission.grantedBy === complaint.clientId;
}

function canRecordOfficialFiling(role, complaint) {
  if (role === 'victim') {
    return true;
  }
  return ['support', 'admin'].includes(role) && hasVictimGrantedFilingPermission(complaint);
}

module.exports = {
  validateOfficialFiling,
  hasVictimGrantedFilingPermission,
  canRecordOfficialFiling,
};
