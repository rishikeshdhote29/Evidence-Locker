import { useEffect, useMemo, useState } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { api, downloadBlob } from './lib/api';
import { COMMON_FIELDS, FRAUD_FIELDS, FRAUD_TYPES } from './data/fraudForms';
import { calculateSha256, extractClientMetadata, mergeMetadata } from './lib/extractMetadata';
import AppHeader from './components/AppHeader';
import AuthPanel from './components/AuthPanel';
import DashboardPage from './pages/DashboardPage';
import Chatbot from './components/Chatbot';

const METADATA_LABELS = {
  fileName: 'File name',
  fileSize: 'File size (bytes)',
  mimeType: 'MIME type',
  captureTimestamp: 'Capture timestamp',
  timezone: 'Time zone',
  sha256Hash: 'SHA-256 hash',
  deviceModel: 'Device model',
  androidVersion: 'Android version',
  screenResolution: 'Screen resolution',
  applicationInfo: 'Application/package information',
  incidentId: 'Incident ID',
  uploadStatus: 'Upload status',
  fileType: 'File type',
  source: 'File source',
  sourceDevice: 'Device information',
  collectedAt: 'Date & time collected',
  platformName: 'Fraud platform',
  captureMethod: 'Capture method',
  captureLimitations: 'Evidence limitations',
};

const STATUS_OPTIONS = ['submitted', 'under-review', 'forwarded', 'accepted', 'rejected', 'pending-clarification', 'package-ready'];

const LANG = {
  en: {
    title: 'Evidence Locker',
    subtitle: 'Cyber complaint support workspace — improves complaint quality and evidence readiness for victim, NGO/support, police, and admin workflows.',
    login: 'Secure login with OTP',
    register: 'Create an account',
    loginTab: 'Login',
    registerTab: 'Register',
    registerHint: 'New here? Create an account with your email or phone.',
    loginHint: 'Already have an account? Enter your identifier to continue.',
    role: 'Role',
    id: 'Identifier (email)',
    name: 'Display name',
    sendOtp: 'Send OTP',
    verifyOtp: 'Verify OTP',
    otpCode: 'OTP code',
    language: 'Language',
    createCase: 'Create / update complaint',
    evidenceMeta: 'Evidence metadata',
    help: 'Help and next steps',
    noGuarantee: 'This tool supports documentation; it does not guarantee FIR registration or conviction.',
  },
  hi: {
    title: 'Evidence Locker',
    subtitle: 'साइबर शिकायत सहायता वर्कस्पेस — यह सिस्टम शिकायत और साक्ष्य को बेहतर बनाता है: पीड़ित, NGO/सपोर्ट, पुलिस और एडमिन के लिए।',
    login: 'OTP के साथ सुरक्षित लॉगिन',
    register: 'खाता बनाएं',
    loginTab: 'लॉगिन',
    registerTab: 'रजिस्टर',
    registerHint: 'नए उपयोगकर्ता हैं? ईमेल या फोन से खाता बनाएं।',
    loginHint: 'पहले से खाता है? जारी रखने के लिए पहचान दर्ज करें।',
    role: 'भूमिका',
    id: 'पहचान (फोन/ईमेल)',
    name: 'नाम',
    sendOtp: 'OTP भेजें',
    verifyOtp: 'OTP सत्यापित करें',
    otpCode: 'OTP कोड',
    language: 'भाषा',
    createCase: 'शिकायत बनाएं / अपडेट करें',
    evidenceMeta: 'साक्ष्य मेटाडेटा',
    help: 'सहायता और अगले कदम',
    noGuarantee: 'यह टूल FIR या सज़ा की गारंटी नहीं देता; यह समीक्षा के लिए बेहतर दस्तावेज़ तैयार करता है।',
  },
};

function emptyForm() {
  return {
    fileName: '',
    fileSize: 0,
    mimeType: '',
    captureTimestamp: '',
    timezone: '',
    sha256Hash: '',
    deviceModel: '',
    androidVersion: '',
    screenResolution: '',
    applicationInfo: '',
    incidentId: '',
    uploadStatus: '',
    victimName: '',
    phone: '',
    email: '',
    city: '',
    state: '',
    incidentDate: '',
    formData: {},
    victimClientId: '',
  };
}

function emptyMetadata() {
  return {
    fileType: '',
    source: '',
    sourceDevice: '',
    collectedAt: '',
    platformName: '',
    captureMethod: '',
    captureLimitations: '',
  };
}

function readSession() {
  try {
    return JSON.parse(localStorage.getItem('suraksha-session') || 'null');
  } catch {
    return null;
  }
}

function saveSession(value) {
  localStorage.setItem('suraksha-session', JSON.stringify(value));
}

function clearSession() {
  localStorage.removeItem('suraksha-session');
}

function roleCanEditComplaint(role) {
  return ['victim', 'support', 'admin'].includes(role);
}

function roleCanUpload(role) {
  return ['victim', 'support', 'admin'].includes(role);
}

function roleCanUpdateStatus(role) {
  return ['police', 'admin'].includes(role);
}

function roleCanEditEvidenceMetadata(role) {
  return ['support', 'admin'].includes(role);
}

function formatDate(value) {
  if (!value) return '-';
  return new Date(value).toLocaleString();
}

function badgeForStatus(status) {
  const map = {
    submitted: 'border-sky-400/30 bg-sky-500/10 text-sky-200',
    'under-review': 'border-amber-400/30 bg-amber-500/10 text-amber-200',
    forwarded: 'border-indigo-400/30 bg-indigo-500/10 text-indigo-200',
    accepted: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200',
    rejected: 'border-rose-400/30 bg-rose-500/10 text-rose-200',
    'pending-clarification': 'border-orange-400/30 bg-orange-500/10 text-orange-200',
    'package-ready': 'border-cyan-400/30 bg-cyan-500/10 text-cyan-200',
  };
  return map[status] || 'border-white/20 bg-white/5 text-slate-200';
}

function AppContent() {
  const navigate = useNavigate();
  const [language, setLanguage] = useState('en');
  const [authMode, setAuthMode] = useState('login');
  const [loginRole, setLoginRole] = useState('victim');
  const [identifier, setIdentifier] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [otp, setOtp] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [token, setToken] = useState('');
  const [user, setUser] = useState(null);

  const [fraudType, setFraudType] = useState('UPI Fraud');
  const [form, setForm] = useState(emptyForm());
  const [evidenceMeta, setEvidenceMeta] = useState(emptyMetadata());
  const [complaints, setComplaints] = useState([]);
  const [activeComplaintId, setActiveComplaintId] = useState('');
  const [activeComplaint, setActiveComplaint] = useState(null);
  const [evidences, setEvidences] = useState([]);
  const [statusUpdate, setStatusUpdate] = useState('under-review');
  const [statusRemarks, setStatusRemarks] = useState('');
  const [statusOfficerName, setStatusOfficerName] = useState('');
  const [statusRecipientUnit, setStatusRecipientUnit] = useState('');
  const [filingChannel, setFilingChannel] = useState('1930');
  const [filingAcknowledgement, setFilingAcknowledgement] = useState('');
  const [filingDate, setFilingDate] = useState(new Date().toISOString().slice(0, 10));
  const [officialFilingConfirmed, setOfficialFilingConfirmed] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [autoExtractedFields, setAutoExtractedFields] = useState([]);
  const [metadataExtracting, setMetadataExtracting] = useState(false);
  const [editingEvidenceId, setEditingEvidenceId] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const t = LANG[language];
  const fields = useMemo(() => FRAUD_FIELDS[fraudType] || FRAUD_FIELDS.Other, [fraudType]);

  const role = user?.role || '';
  const canEditComplaint = roleCanEditComplaint(role);
  const canUpload = roleCanUpload(role);
  const canUpdateStatus = roleCanUpdateStatus(role);
  const canEditEvidenceMetadata = roleCanEditEvidenceMetadata(role);
  const hasFilingPermission = Boolean(activeComplaint?.officialFilingPermission?.grantedAt);
  const canRecordOfficialFiling =
    role === 'victim' || (['support', 'admin'].includes(role) && hasFilingPermission);

  async function extractMetadataForFiles(files) {
    if (!files.length) {
      setAutoExtractedFields([]);
      return;
    }

    const firstFile = files[0];
    const clientMeta = extractClientMetadata(firstFile, activeComplaint);
    const merged = mergeMetadata(clientMeta, {
      ...evidenceMeta,
      complaintCategory: activeComplaint?.fraudType || fraudType || clientMeta.complaintCategory,
    });
    setEvidenceMeta(merged);
    setAutoExtractedFields(Object.keys(clientMeta).filter((key) => clientMeta[key]));

    if (!activeComplaintId || !token) {
      return;
    }

    setMetadataExtracting(true);
    try {
      const formData = new FormData();
      formData.append('file', firstFile);
      formData.append('lastModified', String(firstFile.lastModified || ''));
      formData.append('metadataJson', JSON.stringify(merged));
      const result = await api.extractEvidenceMetadata(activeComplaintId, formData, token);
      setEvidenceMeta(result.metadata);
      setAutoExtractedFields(result.autoExtracted || []);
      setMessage('Metadata auto-extracted from file. Review and upload when ready.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setMetadataExtracting(false);
    }
  }

  async function handleFilesSelected(event) {
    const files = Array.from(event.target.files || []);
    setSelectedFiles(files);
    if (!files[0]) return;

    const file = files[0];
    const clientHash = await calculateSha256(file);
    await extractMetadataForFiles(files);
    setEvidenceMeta((current) => ({
      ...current,
      fileType: file.type || current.fileType || 'Unknown file type',
      sourceDevice: current.sourceDevice || `${navigator.platform || 'Unknown platform'} - ${navigator.userAgent}`,
      collectedAt: current.collectedAt || new Date(file.lastModified || Date.now()).toISOString(),
      captureLimitations:
        current.captureLimitations ||
        'Metadata was captured from the selected file and browser context. The platform cannot verify events before upload.',
      sha256Hash: clientHash || current.sha256Hash,
    }));
    setAutoExtractedFields([
      'fileName',
      'fileSize',
      'mimeType',
      'captureTimestamp',
      'timezone',
      'deviceModel',
      'androidVersion',
      'screenResolution',
      'applicationInfo',
      'uploadStatus',
      'fileType',
      'source',
      'sourceDevice',
      'collectedAt',
      'platformName',
      'captureMethod',
      'captureLimitations',
    ]);
  }

  function loadEvidenceMetadata(item) {
    setEvidenceMeta({
      ...emptyMetadata(),
      ...(item.metadata || {}),
    });
    setAutoExtractedFields([]);
  }

  async function loadComplaints() {
    if (!token) return;
    const data = await api.listComplaints(token);
    setComplaints(data);
  }

  async function openComplaint(complaintId) {
    const detail = await api.getComplaint(complaintId, token);
    setActiveComplaintId(complaintId);
    setActiveComplaint(detail.complaint);
    setEvidences(detail.evidences || []);
    setFraudType(detail.complaint.fraudType || 'Other');
    setForm({
      ...emptyForm(),
      ...detail.complaint,
      formData: detail.complaint.formData || {},
    });
  }

  useEffect(() => {
    navigate(token ? '/dashboard' : '/auth', { replace: true });
  }, [token, navigate]);

  useEffect(() => {
    const session = readSession();
    if (session?.token) {
      setToken(session.token);
      api
        .getMe(session.token)
        .then((result) => setUser(result.user))
        .catch(() => {
          clearSession();
          setToken('');
          setUser(null);
        });
    }
  }, []);

  useEffect(() => {
    if (token) {
      loadComplaints().catch((error) => setMessage(error.message));
    }
  }, [token]);

  useEffect(() => {
    if (activeComplaint?.fraudType) {
      setEvidenceMeta((current) => ({
        ...current,
        complaintCategory: current.complaintCategory || activeComplaint.fraudType,
      }));
    }
  }, [activeComplaint?.fraudType]);

  const requestOtp = async () => {
    setMessage('');
    try {
      const result = await api.requestOtp({
        mode: authMode,
        role: loginRole,
        identifier,
        ...(authMode === 'register' ? { displayName } : {}),
      });
      setChallengeId(result.challengeId);
      setDevOtp(result.devOtp || '');
      setMessage(
        result.deliveryMethod === 'email'
          ? result.message
          : `OTP generated. ${result.devOtp ? `Dev OTP: ${result.devOtp}` : ''}`
      );
    } catch (error) {
      setMessage(error.message);
    }
  };

  const verifyOtp = async () => {
    setMessage('');
    try {
      const result = await api.verifyOtp({ challengeId, otp });
      setToken(result.token);
      setUser(result.user);
      saveSession({ token: result.token });
      setMessage('Login successful.');
      await loadComplaints();
    } catch (error) {
      setMessage(error.message);
    }
  };

  const logout = async () => {
    try {
      if (token) {
        await api.logout(token);
      }
    } catch (_) {
    } finally {
      clearSession();
      setToken('');
      setUser(null);
      setComplaints([]);
      setActiveComplaint(null);
      setActiveComplaintId('');
      setEvidences([]);
      setMessage('Logged out.');
    }
  };

  const submitComplaint = async (event) => {
    event.preventDefault();
    if (!canEditComplaint) {
      setMessage('This role can review/export only.');
      return;
    }

    setLoading(true);
    setMessage('');
    try {
      const payload = {
        victimName: form.victimName,
        phone: form.phone,
        email: form.email,
        city: form.city,
        state: form.state,
        fraudType,
        incidentDate: form.incidentDate,
        formData: form.formData,
        victimClientId: form.victimClientId,
      };
      const result = activeComplaintId
        ? await api.updateComplaint(activeComplaintId, payload, token)
        : await api.createComplaint(payload, token);
      setMessage(activeComplaintId ? 'Complaint updated.' : 'Complaint created.');
      await loadComplaints();
      await openComplaint(result.complaint._id);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  const uploadEvidence = async () => {
    if (!activeComplaintId) {
      setMessage('Select a complaint first.');
      return;
    }
    if (!canUpload) {
      setMessage('This role cannot upload evidence.');
      return;
    }
    if (!selectedFiles.length) {
      setMessage('Select at least one file.');
      return;
    }
    const formData = new FormData();
    selectedFiles.forEach((file) => formData.append('files', file));
    const clientHashes = {};
    await Promise.all(
      selectedFiles.map(async (file, index) => {
        const hash = await calculateSha256(file);
        if (hash) {
          clientHashes[file.name] = hash;
          clientHashes[String(index)] = hash;
        }
      })
    );
    if (Object.keys(clientHashes).length) {
      formData.append('clientHashes', JSON.stringify(clientHashes));
    }
    formData.append('metadataJson', JSON.stringify({
      ...evidenceMeta,
      complaintCategory: activeComplaint?.fraudType || fraudType,
    }));
    setLoading(true);
    setMessage('');
    try {
      const result = await api.uploadEvidence(activeComplaintId, formData, token);
      setMessage(result.provenanceNotice || result.message);
      await openComplaint(activeComplaintId);
      await loadComplaints();
      setSelectedFiles([]);
      setAutoExtractedFields([]);
      setEvidenceMeta(emptyMetadata());
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  const deleteEvidence = async (item) => {
    if (!canUpload) {
      setMessage('This role cannot delete evidence.');
      return;
    }
    try {
      await api.deleteEvidence(item._id, token);
      setMessage(`${item.originalFilename} deleted.`);
      await openComplaint(activeComplaintId);
    } catch (error) {
      setMessage(error.message);
    }
  };

  const updateEvidenceMetadata = async (evidenceId) => {
    if (!canEditEvidenceMetadata) {
      setMessage('This role cannot edit evidence metadata.');
      return;
    }
    try {
      await api.updateEvidenceMetadata(evidenceId, { metadata: evidenceMeta }, token);
      setMessage('Evidence metadata updated.');
      await openComplaint(activeComplaintId);
    } catch (error) {
      setMessage(error.message);
    }
  };

  const updateStatus = async () => {
    if (!canUpdateStatus || !activeComplaintId) {
      return;
    }
    try {
      await api.updateComplaintStatus(
        activeComplaintId,
        {
          status: statusUpdate,
          remarks: statusRemarks,
          officerName: statusOfficerName,
          recipientUnit: statusRecipientUnit,
        },
        token
      );
      setMessage('Status updated.');
      await openComplaint(activeComplaintId);
      await loadComplaints();
    } catch (error) {
      setMessage(error.message);
    }
  };

  const downloadPackage = async () => {
    if (!activeComplaintId) return;
    const blob = await api.downloadPackage(activeComplaintId, token);
    downloadBlob(blob, `complaint-${activeComplaintId.slice(-6)}.pdf`);
    setMessage('Police-ready packet downloaded.');
    await openComplaint(activeComplaintId);
  };

  const recordOfficialFiling = async (event) => {
    event.preventDefault();
    if (!activeComplaintId || !officialFilingConfirmed) {
      setMessage('Confirm that you have filed through an official channel first.');
      return;
    }
    setLoading(true);
    setMessage('');
    try {
      await api.recordOfficialFiling(
        activeComplaintId,
        {
          channel: filingChannel,
          acknowledgementNumber: filingAcknowledgement,
          filingDate,
          confirmOfficialFiling: officialFilingConfirmed,
        },
        token
      );
      setFilingAcknowledgement('');
      setOfficialFilingConfirmed(false);
      setMessage('Official filing acknowledgement recorded.');
      await openComplaint(activeComplaintId);
      await loadComplaints();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  const setOfficialFilingPermission = async (granted) => {
    if (!activeComplaintId || role !== 'victim') return;
    setLoading(true);
    setMessage('');
    try {
      await api.setFilingPermission(activeComplaintId, granted, token);
      setMessage(granted ? 'Helper permission granted.' : 'Helper permission revoked.');
      await openComplaint(activeComplaintId);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  const downloadSignedPackage = async () => {
    if (!activeComplaintId) return;
    setLoading(true);
    setMessage('');
    try {
      const blob = await api.downloadSignedPackage(activeComplaintId, token);
      downloadBlob(blob, `complaint-${activeComplaintId.slice(-6)}-signed-package.json`);
      setMessage('Signed handover package downloaded. Attach it through the official complaint channel.');
      await openComplaint(activeComplaintId);
      await loadComplaints();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  const verifyLatestSignedPackage = async () => {
    if (!activeComplaintId) return;
    setLoading(true);
    setMessage('');
    try {
      const result = await api.verifyLatestSignedPackage(activeComplaintId, token);
      setMessage(
        result.valid
          ? `Package integrity verified. Manifest SHA-256: ${result.calculatedManifestHash}`
          : `Package integrity check failed: manifest hash ${result.manifestHashMatches ? 'matches' : 'does not match'}; signature ${result.signatureValid ? 'valid' : 'invalid'}.`
      );
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

   const downloadEvidence = async (item) => {
     try {
       const blob = await api.downloadEvidence(item._id, token);
       downloadBlob(blob, item.originalFilename);
       setMessage(`Downloaded ${item.originalFilename}.`);
       await openComplaint(activeComplaintId);
     } catch (error) {
       setMessage(`Download failed: ${error.message}`);
     }
   };

   const createNewComplaint = () => {
     setActiveComplaintId('');
     setActiveComplaint(null);
     setForm(emptyForm());
     setFraudType('UPI Fraud');
     setEvidences([]);
     setSelectedFiles([]);
     setEvidenceMeta(emptyMetadata());
     setAutoExtractedFields([]);
     setStatusUpdate('under-review');
     setStatusRemarks('');
     setStatusOfficerName('');
     setStatusRecipientUnit('');
     setEditingEvidenceId('');
     setMessage('Ready to create a new complaint.');
   };

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.15),_transparent_35%),linear-gradient(180deg,#020617_0%,#0f172a_100%)]">
      <div className="mx-auto max-w-7xl px-4 py-6 md:px-8 lg:py-10">
        <AppHeader language={language} onLanguageChange={setLanguage} t={t} />

        {!token ? (
          <div className="mx-auto max-w-3xl">
            <AuthPanel
            authMode={authMode}
            setAuthMode={(mode) => {
              setAuthMode(mode);
              setChallengeId('');
              setMessage('');
            }}
            loginRole={loginRole}
            setLoginRole={setLoginRole}
            identifier={identifier}
            setIdentifier={setIdentifier}
            displayName={displayName}
            setDisplayName={setDisplayName}
            challengeId={challengeId}
            otp={otp}
            setOtp={setOtp}
            devOtp={devOtp}
            requestOtp={requestOtp}
            verifyOtp={verifyOtp}
            t={t}
            />
          </div>
        ) : null}

        {token ? (
          <DashboardPage>
            <div className="space-y-6">
               <div className="glass-card p-6">
                 <div className="flex flex-wrap items-center justify-between gap-3">
                   <h2 className="text-xl font-semibold text-white">{t.createCase}</h2>
                   <div className="flex items-center gap-2">
                     <button
                       type="button"
                       className="primary-button px-3 py-2 text-sm"
                       onClick={createNewComplaint}
                     >
                       New Complaint
                     </button>
                     <span className="rounded-full border border-white/20 bg-white/5 px-3 py-1 text-xs uppercase tracking-[0.2em] text-slate-200">
                       {user?.role}
                     </span>
                     <button type="button" className="secondary-button px-3 py-2 text-sm" onClick={logout}>
                       Logout
                     </button>
                   </div>
                 </div>

                <form className="mt-4 space-y-4" onSubmit={submitComplaint}>
                  <div className="grid gap-4 md:grid-cols-2">
                    {COMMON_FIELDS.map((field) => (
                      <label key={field.name}>
                        <span className="label-text">{field.label}</span>
                        <input
                          type={field.type || 'text'}
                          className="input-field"
                          value={form[field.name] || ''}
                          onChange={(event) => setForm((current) => ({ ...current, [field.name]: event.target.value }))}
                          disabled={!canEditComplaint}
                        />
                      </label>
                    ))}
                  </div>
                  {['support', 'admin'].includes(role) ? (
                    <label>
                      <span className="label-text">Victim client ID (required for support/admin create)</span>
                      <input
                        className="input-field"
                        value={form.victimClientId || ''}
                        onChange={(event) => setForm((current) => ({ ...current, victimClientId: event.target.value }))}
                        disabled={!canEditComplaint}
                      />
                    </label>
                  ) : null}
                  <label>
                    <span className="label-text">Complaint category</span>
                    <select className="input-field" value={fraudType} onChange={(e) => setFraudType(e.target.value)} disabled={!canEditComplaint}>
                      {FRAUD_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="grid gap-4">
                    {fields.map((field) => (
                      <label key={field.name}>
                        <span className="label-text">{field.label}</span>
                        {field.type === 'textarea' ? (
                          <textarea
                            className="input-field"
                            rows={3}
                            value={form.formData?.[field.name] || ''}
                            onChange={(event) =>
                              setForm((current) => ({
                                ...current,
                                formData: {
                                  ...(current.formData || {}),
                                  [field.name]: event.target.value,
                                },
                              }))
                            }
                            disabled={!canEditComplaint}
                          />
                        ) : (
                          <input
                            className="input-field"
                            value={form.formData?.[field.name] || ''}
                            onChange={(event) =>
                              setForm((current) => ({
                                ...current,
                                formData: {
                                  ...(current.formData || {}),
                                  [field.name]: event.target.value,
                                },
                              }))
                            }
                            disabled={!canEditComplaint}
                          />
                        )}
                      </label>
                    ))}
                  </div>
                  <button className="primary-button" type="submit" disabled={loading || !canEditComplaint}>
                    {activeComplaintId ? 'Update complaint' : 'Create complaint'}
                  </button>
                </form>
              </div>

              <div className="glass-card p-6">
                <h3 className="text-lg font-semibold text-white">{t.evidenceMeta}</h3>
                <p className="mt-2 text-xs text-slate-400">
                  Core file details are captured automatically. Optional technical fields may be left empty.
                </p>
                {metadataExtracting ? <p className="mt-2 text-xs text-sky-300">Extracting metadata...</p> : null}
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  {[
                    'fileName',
                    'fileSize',
                    'mimeType',
                    'fileType',
                    'source',
                    'sourceDevice',
                    'captureTimestamp',
                    'collectedAt',
                    'timezone',
                    'platformName',
                    'deviceModel',
                    'androidVersion',
                    'screenResolution',
                    'captureMethod',
                    'applicationInfo',
                    'incidentId',
                    'uploadStatus',
                    'captureLimitations',
                    'sha256Hash',
                  ].map((key) => (
                    <label key={key}>
                      <span className="label-text flex items-center gap-2">
                        {METADATA_LABELS[key] || key}
                        {autoExtractedFields.includes(key) ? (
                          <span className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] uppercase tracking-wide text-emerald-200">
                            Auto
                          </span>
                        ) : null}
                      </span>
                      <input
                        className="input-field"
                        value={evidenceMeta[key] || ''}
                        readOnly={[
                          'fileName',
                          'fileSize',
                          'mimeType',
                          'fileType',
                          'sourceDevice',
                          'captureTimestamp',
                          'collectedAt',
                          'timezone',
                          'deviceModel',
                          'androidVersion',
                          'screenResolution',
                          'applicationInfo',
                          'uploadStatus',
                          'sha256Hash',
                        ].includes(key)}
                        onChange={(e) => {
                          setEvidenceMeta((current) => ({ ...current, [key]: e.target.value }));
                          setAutoExtractedFields((current) => current.filter((field) => field !== key));
                        }}
                      />
                    </label>
                  ))}
                </div>
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    className="secondary-button"
                    disabled={!activeComplaintId || !canUpload || metadataExtracting}
                    onClick={() => document.getElementById('evidence-file-input')?.click()}
                  >
                    Choose file
                  </button>
                  <input
                    id="evidence-file-input"
                    type="file"
                    multiple
                    className="block w-full text-sm text-slate-300 file:mr-4 file:rounded-xl file:border-0 file:bg-sky-500 file:px-4 file:py-2 file:text-white"
                    onChange={handleFilesSelected}
                    disabled={!activeComplaintId || !canUpload || metadataExtracting}
                  />
                  <button type="button" className="primary-button" disabled={!activeComplaintId || !canUpload || loading || metadataExtracting} onClick={uploadEvidence}>
                    Upload + hash + timestamp
                  </button>
                  {canEditEvidenceMetadata && editingEvidenceId ? (
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => updateEvidenceMetadata(editingEvidenceId)}
                    >
                      Save metadata to selected evidence
                    </button>
                  ) : null}
                  <button type="button" className="secondary-button" onClick={downloadPackage} disabled={!activeComplaintId}>
                    Download police packet (PDF)
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div className="glass-card p-6">
                <h3 className="text-lg font-semibold text-white">Complaints</h3>
                <div className="mt-4 space-y-3">
                  {complaints.map((item) => (
                    <button
                      key={item._id}
                      type="button"
                      onClick={() => openComplaint(item._id)}
                      className={`w-full rounded-2xl border p-4 text-left ${activeComplaintId === item._id ? 'border-sky-400 bg-sky-500/10' : 'border-white/10 bg-slate-900/60'
                        }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <strong className="text-white">{item.fraudType}</strong>
                        <span className={`rounded-full border px-2 py-1 text-xs ${badgeForStatus(item.status)}`}>{item.status}</span>
                      </div>
                      <p className="mt-2 text-xs text-slate-300">{item.victimName}</p>
                      <p className="text-xs text-slate-400">Updated: {formatDate(item.updatedAt)}</p>
                    </button>
                  ))}
                </div>
              </div>

              {activeComplaint ? (
                <div className="glass-card p-6">
                  <h3 className="text-lg font-semibold text-white">Step 8: Official filing and handover</h3>
                  <p className="mt-2 text-sm text-slate-300">
                    First file your complaint through the official channel and keep its acknowledgement number. Evidence Locker does not file or attach anything to the government portal on your behalf.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-3 text-sm">
                    <a className="text-sky-300 underline" href="tel:1930">Call 1930</a>
                    <a className="text-sky-300 underline" href="https://cybercrime.gov.in" target="_blank" rel="noreferrer">Open cybercrime.gov.in</a>
                  </div>
                  {activeComplaint.officialFiling ? (
                    <div className="mt-4 rounded-2xl border border-emerald-400/20 bg-emerald-500/10 p-4 text-sm text-emerald-100">
                      <p>Recorded channel: {activeComplaint.officialFiling.channel}</p>
                      <p>Acknowledgement number: {activeComplaint.officialFiling.acknowledgementNumber}</p>
                      <p>Filing date: {formatDate(activeComplaint.officialFiling.filingDate)}</p>
                      <p>Status: {activeComplaint.officialFiling.status} (the official portal is not updated by Evidence Locker)</p>
                    </div>
                  ) : null}
                  {role === 'victim' ? (
                    <div className="mt-4">
                      <p className="text-sm text-slate-300">
                        {hasFilingPermission
                          ? 'A helper is authorized to record the official acknowledgement for this complaint.'
                          : 'Helpers cannot record the official acknowledgement unless you explicitly authorize them.'}
                      </p>
                      <button
                        type="button"
                        className="secondary-button mt-3"
                        disabled={loading}
                        onClick={() => setOfficialFilingPermission(!hasFilingPermission)}
                      >
                        {hasFilingPermission ? 'Revoke helper permission' : 'Authorize a helper'}
                      </button>
                    </div>
                  ) : null}
                  {['support', 'admin'].includes(role) && !hasFilingPermission ? (
                    <p className="mt-4 text-sm text-amber-200">
                      The victim must authorize a helper before you can record this filing.
                    </p>
                  ) : null}
                  {canRecordOfficialFiling ? (
                    <form className="mt-4 space-y-3" onSubmit={recordOfficialFiling}>
                      <label>
                        <span className="label-text">Official filing channel</span>
                        <select className="input-field" value={filingChannel} onChange={(event) => setFilingChannel(event.target.value)}>
                          <option value="1930">1930 helpline</option>
                          <option value="cybercrime.gov.in">cybercrime.gov.in</option>
                        </select>
                      </label>
                      <label>
                        <span className="label-text">Acknowledgement number</span>
                        <input
                          className="input-field"
                          value={filingAcknowledgement}
                          onChange={(event) => setFilingAcknowledgement(event.target.value)}
                          maxLength={128}
                          required
                        />
                      </label>
                      <label>
                        <span className="label-text">Official filing date</span>
                        <input
                          type="date"
                          className="input-field"
                          value={filingDate}
                          max={new Date().toISOString().slice(0, 10)}
                          onChange={(event) => setFilingDate(event.target.value)}
                          required
                        />
                      </label>
                      <label className="flex items-start gap-3 text-sm text-slate-300">
                        <input
                          type="checkbox"
                          className="mt-1 min-h-0"
                          checked={officialFilingConfirmed}
                          onChange={(event) => setOfficialFilingConfirmed(event.target.checked)}
                        />
                        <span>I have already filed this complaint through the selected official channel and received this acknowledgement number.</span>
                      </label>
                      <button className="primary-button" type="submit" disabled={loading || !officialFilingConfirmed}>
                        Record official acknowledgement
                      </button>
                    </form>
                  ) : null}
                  <div className="mt-4 border-t border-white/10 pt-4">
                    <p className="text-sm text-slate-300">
                      After recording the acknowledgement, export the signed package and attach it yourself to the official complaint as supporting material.
                    </p>
                    <button
                      type="button"
                      className="secondary-button mt-3"
                      onClick={downloadSignedPackage}
                      disabled={loading || !activeComplaint.officialFiling}
                    >
                      Download signed handover package
                    </button>
                    <button
                      type="button"
                      className="secondary-button mt-3 ml-2"
                      onClick={verifyLatestSignedPackage}
                      disabled={loading || !activeComplaint.officialFiling}
                    >
                      Verify latest package integrity
                    </button>
                  </div>
                </div>
              ) : null}

              {activeComplaint ? (
                <div className="glass-card p-6">
                  <h3 className="text-lg font-semibold text-white">Status and police handoff</h3>
                  {canUpdateStatus ? (
                    <div className="mt-4 space-y-3">
                      <select className="input-field" value={statusUpdate} onChange={(e) => setStatusUpdate(e.target.value)}>
                        {STATUS_OPTIONS.map((status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>
                      <input className="input-field" placeholder="Recipient unit" value={statusRecipientUnit} onChange={(e) => setStatusRecipientUnit(e.target.value)} />
                      <input className="input-field" placeholder="Officer name" value={statusOfficerName} onChange={(e) => setStatusOfficerName(e.target.value)} />
                      <textarea className="input-field" rows={2} placeholder="Remarks" value={statusRemarks} onChange={(e) => setStatusRemarks(e.target.value)} />
                      <button type="button" className="primary-button" onClick={updateStatus}>
                        Update status
                      </button>
                    </div>
                  ) : (
                    <p className="mt-3 text-sm text-slate-400">Current status: {activeComplaint.status}</p>
                  )}
                </div>
              ) : null}

              {activeComplaint ? (
                <div className="glass-card p-6">
                  <h3 className="text-lg font-semibold text-white">Evidence and custody log</h3>
                  <div className="mt-4 space-y-4">
                    {evidences.map((item) => (
                      <div key={item._id} className="rounded-2xl border border-white/10 bg-slate-900/60 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="font-semibold text-white">{item.originalFilename}</p>
                            <p className="text-xs text-slate-400">SHA-256: {item.sha256Hash}</p>
                            <p className="text-xs text-slate-400">
                              {item.captureMethod || 'MANUAL_UPLOAD'} · {item.mimeType} · {formatDate(item.capturedAt || item.uploadedAt)}
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <button className="secondary-button px-3 py-2 text-sm" type="button" onClick={() => downloadEvidence(item)}>
                              Download
                            </button>
                            {canUpload ? (
                              <button className="secondary-button px-3 py-2 text-sm" type="button" onClick={() => deleteEvidence(item)}>
                                Delete
                              </button>
                            ) : null}
                            {canEditEvidenceMetadata ? (
                              <button
                                className="secondary-button px-3 py-2 text-sm"
                                type="button"
                                onClick={() => {
                                  loadEvidenceMetadata(item);
                                  setEditingEvidenceId(item._id);
                                  setMessage(`Loaded metadata from ${item.originalFilename} for editing.`);
                                }}
                              >
                                Load for edit
                              </button>
                            ) : null}
                          </div>
                        </div>
                        <div className="mt-3 text-xs text-slate-300">
                          {(item.custodyLog || []).slice(-5).map((entry, idx) => (
                            <p key={`${item._id}-log-${idx}`}>
                              {formatDate(entry.timestamp)} - {entry.action} by {entry.actorRole} ({entry.actor})
                            </p>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="glass-card p-6">
                <h3 className="text-lg font-semibold text-white">{t.help}</h3>
                <ul className="mt-3 space-y-2 text-sm text-slate-300">
                  <li>Helpline: Dial 1930 immediately for cyber fraud reporting.</li>
                  <li>FAQ: If upload fails, retry with stable internet and complete required metadata fields.</li>
                  <li>If complaint is pending clarification, update missing fields and re-submit evidence notes.</li>
                  <li>This is a support layer aligned to cyber-cell intake, not a replacement for official portals.</li>
                </ul>
              </div>
            </div>
          </DashboardPage>
        ) : null}

        {token ? <Chatbot token={token} incidentId={activeComplaintId} /> : null}

        {message ? (
          <p role="status" className="mt-6 rounded-2xl border border-sky-400/20 bg-sky-500/10 px-4 py-3 text-sm text-sky-100">
            {message}
          </p>
        ) : null}
      </div>
    </main>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/auth" element={<AppContent />} />
      <Route path="/dashboard" element={<AppContent />} />
      <Route path="*" element={<Navigate to="/auth" replace />} />
    </Routes>
  );
}
