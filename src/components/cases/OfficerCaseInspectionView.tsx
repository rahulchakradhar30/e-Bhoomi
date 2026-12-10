'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { WorkspacePanel } from '@/components/workspace/WorkspacePanel';
import { EmptyState } from '@/components/workspace/EmptyState';
import { ReadOnlyBanner } from '@/components/workspace/ReadOnlyBanner';
import { getDigitizationCase } from '@/lib/services/digitizationService';
import { useCurrentUser } from '@/context/AuthContext';
import { auth } from '@/lib/firebase/auth';
import { DigitizationCaseDocument } from '@/types/digitizationCase';
import {
  Loader2,
  FileText,
  Camera,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Lock,
  Edit3,
  Save,
  ExternalLink,
} from 'lucide-react';

export const OfficerCaseInspectionView: React.FC<{ viewerTitle: string }> = ({ viewerTitle }) => {
  const params = useParams();
  const caseId = params?.id as string;
  const { role } = useCurrentUser();

  const [caseDoc, setCaseDoc] = useState<DigitizationCaseDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // MRO Edit Request State
  const [editReason, setEditReason] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // MRO Authorized Edit Form State
  const [ownerName, setOwnerName] = useState('');
  const [surveyNumber, setSurveyNumber] = useState('');
  const [khataNumber, setKhataNumber] = useState('');
  const [extentAcres, setExtentAcres] = useState('');
  const [landClassification, setLandClassification] = useState('');

  const isMro = ['MRO', 'TAHSILDAR_MRO', 'TAHSILDAR'].includes(role);
  const isApprover = [
    'RDO',
    'RDO_OFFICER',
    'AC_OFFICER',
    'DISTRICT_COLLECTOR',
    'DISTRICT_ADMIN',
    'DISTRICT_DEPUTY_COMMISSIONER',
    'SYSTEM_ADMIN',
  ].includes(role);

  const loadCase = async () => {
    if (!caseId) return;
    setLoading(true);
    try {
      const data = await getDigitizationCase(caseId);
      setCaseDoc(data);
      if (data?.extractedData) {
        setOwnerName(data.extractedData.ownerName?.value || '');
        setSurveyNumber(data.extractedData.surveyNumber?.value || '');
        setKhataNumber(data.extractedData.khataNumber?.value || '');
        setExtentAcres(String(data.extractedData.extentAcres?.value || ''));
        setLandClassification(data.extractedData.landClassification?.value || '');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load case.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCase();
  }, [caseId]);

  const handleRequestEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setStatusMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken(true);
      if (!token) throw new Error('Authentication session expired. Please sign in again.');
      const res = await fetch('/api/cases/edit-permission', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ caseId, reason: editReason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Request failed');
      setStatusMsg(data.message);
      setEditReason('');
      await loadCase();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReviewRequest = async (action: 'APPROVE' | 'REJECT') => {
    setSubmitting(true);
    setError(null);
    setStatusMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken(true);
      if (!token) throw new Error('Authentication session expired. Please sign in again.');
      const res = await fetch('/api/cases/edit-permission', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ caseId, action, reviewNote }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Action failed');
      setStatusMsg(data.message);
      await loadCase();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveAuthorizedEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setStatusMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken(true);
      if (!token) throw new Error('Authentication session expired. Please sign in again.');
      const res = await fetch('/api/cases/edit-permission', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          caseId,
          action: 'SAVE_EDIT',
          updatedFields: { ownerName, surveyNumber, khataNumber, extentAcres, landClassification },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Save failed');
      setStatusMsg(data.message);
      await loadCase();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}>
        <Loader2 className="w-8 h-8 animate-spin text-navy" />
      </div>
    );
  }

  if (!caseDoc) {
    return (
      <WorkspacePanel>
        <EmptyState title="Record Not Found" description={error || 'The requested digitized case could not be located.'} />
      </WorkspacePanel>
    );
  }

  const ext = caseDoc.extractedData;
  const photos = caseDoc.fieldVerification?.photos || [];
  const docUrl = caseDoc.documentUpload?.storageReference;
  const editReq = (caseDoc as any).editPermissionRequest;
  const canMroEditNow = isMro && editReq?.status === 'APPROVED';

  return (
    <div className="space-y-5">
      <ReadOnlyBanner
        subordinateTitle={`Digitized Record ${caseDoc.caseId}`}
        subordinateJurisdiction={ext?.villageName?.value || caseDoc.sachivalayamCode || 'Assigned Jurisdiction'}
        viewerRole={viewerTitle}
      />

      {error && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, color: '#991b1b', fontSize: 13.5 }}>
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {statusMsg && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, color: '#166534', fontSize: 13.5, fontWeight: 600 }}>
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Digitized Fields */}
      <WorkspacePanel
        title="DIGITIZED LAND RECORD DETAILS (VRO SUBMISSION)"
        guidance={
          canMroEditNow
            ? 'Authorized Edit Window Active — Approved by RDO / District Collector.'
            : 'Read-only inspection view of VRO digitized data. Direct editing is locked.'
        }
      >
        {canMroEditNow ? (
          <form onSubmit={handleSaveAuthorizedEdit} className="space-y-4">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
              <div className="form-field-group">
                <label className="form-label font-bold">Pattadar / Owner Name</label>
                <input className="form-input" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} required />
              </div>
              <div className="form-field-group">
                <label className="form-label font-bold">Survey Number</label>
                <input className="form-input" value={surveyNumber} onChange={(e) => setSurveyNumber(e.target.value)} required />
              </div>
              <div className="form-field-group">
                <label className="form-label font-bold">Khata Number</label>
                <input className="form-input" value={khataNumber} onChange={(e) => setKhataNumber(e.target.value)} />
              </div>
              <div className="form-field-group">
                <label className="form-label font-bold">Extent (Acres)</label>
                <input className="form-input" value={extentAcres} onChange={(e) => setExtentAcres(e.target.value)} />
              </div>
              <div className="form-field-group">
                <label className="form-label font-bold">Land Classification</label>
                <input className="form-input" value={landClassification} onChange={(e) => setLandClassification(e.target.value)} />
              </div>
            </div>
            <button type="submit" className="new-digitization-btn" disabled={submitting}>
              <Save className="w-4 h-4" />
              <span>{submitting ? 'Saving...' : 'Save Authorized Changes'}</span>
            </button>
          </form>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
            <div className="dashboard-queue-card">
              <div className="text-xs font-bold text-slate-500 uppercase">Pattadar / Owner</div>
              <div className="text-sm font-bold text-slate-900 mt-1">{ext?.ownerName?.value || 'N/A'}</div>
            </div>
            <div className="dashboard-queue-card">
              <div className="text-xs font-bold text-slate-500 uppercase">Survey / Khata</div>
              <div className="text-sm font-bold text-slate-900 mt-1">
                Sy: {ext?.surveyNumber?.value || 'N/A'} • Khata: {ext?.khataNumber?.value || 'N/A'}
              </div>
            </div>
            <div className="dashboard-queue-card">
              <div className="text-xs font-bold text-slate-500 uppercase">Extent & Classification</div>
              <div className="text-sm font-bold text-slate-900 mt-1">
                {ext?.extentAcres?.value || 'N/A'} Acres • {ext?.landClassification?.value || 'N/A'}
              </div>
            </div>
            <div className="dashboard-queue-card">
              <div className="text-xs font-bold text-slate-500 uppercase">Jurisdiction</div>
              <div className="text-sm font-bold text-slate-900 mt-1">
                {ext?.villageName?.value || caseDoc.sachivalayamCode || 'N/A'}, {ext?.mandalName?.value || 'Mandal'}
              </div>
            </div>
            <div className="dashboard-queue-card">
              <div className="text-xs font-bold text-slate-500 uppercase">Workflow Status</div>
              <div className="text-sm font-bold text-green-700 mt-1">{caseDoc.workflowStatus}</div>
            </div>
            <div className="dashboard-queue-card">
              <div className="text-xs font-bold text-slate-500 uppercase">Assigned VRO</div>
              <div className="text-sm font-bold text-slate-900 mt-1">{caseDoc.assignedOfficer || caseDoc.createdBy}</div>
            </div>
          </div>
        )}
      </WorkspacePanel>

      {/* Uploaded Document & VRO Field Inspection Photos */}
      <div className="operational-split-grid">
        <WorkspacePanel title="UPLOADED SOURCE DOCUMENT" guidance="Original document uploaded by the Field Officer.">
          {docUrl ? (
            <div className="space-y-3">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <FileText className="w-4 h-4 text-navy" />
                  <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>
                    {caseDoc.documentUpload?.originalFileName || 'Digitized_Deed_Document'}
                  </span>
                </div>
                <a
                  href={docUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dashboard-action-link"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open File</span>
                </a>
              </div>
              {caseDoc.documentUpload?.fileType?.startsWith('image/') && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={docUrl}
                  alt="Uploaded land document"
                  style={{ width: '100%', maxHeight: 360, objectFit: 'contain', borderRadius: 8, border: '1px solid #e2e8f0' }}
                />
              )}
            </div>
          ) : (
            <EmptyState title="No Document Preview" description="No source document reference attached." icon={FileText} />
          )}
        </WorkspacePanel>

        <WorkspacePanel title={`VRO FIELD INSPECTION PHOTOS (${photos.length})`} guidance="Geo-tagged land photographs captured during VRO field verification.">
          {photos.length === 0 ? (
            <EmptyState title="No Field Photos" description="No field inspection photos were attached to this case." icon={Camera} />
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
              {photos.map((p, idx) => (
                <div key={p.photoId || idx} style={{ border: '1px solid #e2e8f0', borderRadius: 10, overflow: 'hidden', background: '#f8fafc' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.imageUrl || p.storageReference}
                    alt={`Field photo ${idx + 1}`}
                    style={{ width: '100%', height: 140, objectFit: 'cover' }}
                  />
                  <div style={{ padding: '8px 10px', fontSize: '0.74rem', color: '#475569' }}>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>{p.caption || p.fileName || 'Field Photo'}</div>
                    <div>Captured: {new Date(p.uploadedAt).toLocaleDateString()}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </WorkspacePanel>
      </div>

      {/* Edit Permission Governance */}
      <WorkspacePanel
        title="RECORD EDIT PERMISSION GOVERNANCE"
        guidance="VROs cannot edit digitized records. MROs must obtain prior approval from RDO or District Collector with a written explanation."
      >
        {isApprover && editReq?.status === 'PENDING' ? (
          <div className="space-y-3" style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: 14 }}>
            <div style={{ fontWeight: 700, color: '#92400e', fontSize: '0.9rem' }}>
              Pending Edit Request from {editReq.requestedByName} ({editReq.requestedByRole})
            </div>
            <div style={{ fontSize: '0.86rem', color: '#334155' }}>
              <strong>MRO Explanation:</strong> {editReq.reason}
            </div>
            <input
              type="text"
              className="form-input"
              placeholder="Optional approval / rejection note..."
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleReviewRequest('APPROVE')}
                className="gov-nav-btn"
                style={{ backgroundColor: '#16a34a', color: '#ffffff', padding: '6px 14px', fontSize: '0.82rem' }}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Approve MRO Edit Access</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleReviewRequest('REJECT')}
                className="gov-nav-btn"
                style={{ backgroundColor: '#dc2626', color: '#ffffff', padding: '6px 14px', fontSize: '0.82rem' }}
              >
                <XCircle className="w-4 h-4" />
                <span>Reject</span>
              </button>
            </div>
          </div>
        ) : isMro ? (
          editReq?.status === 'PENDING' ? (
            <div style={{ padding: 12, background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, color: '#92400e', fontSize: '0.86rem' }}>
              <strong>Edit Permission Pending:</strong> Waiting for RDO or District Collector approval. Your explanation: &ldquo;{editReq.reason}&rdquo;
            </div>
          ) : !canMroEditNow ? (
            <form onSubmit={handleRequestEdit} className="space-y-3">
              <label className="form-label font-bold">
                Request Edit Permission from RDO or District Collector (Explanation Required)
              </label>
              <textarea
                className="form-input"
                rows={2}
                placeholder="Explain why this digitized record requires correction/editing..."
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                required
              />
              <button type="submit" className="new-digitization-btn" disabled={submitting}>
                <Edit3 className="w-4 h-4" />
                <span>{submitting ? 'Submitting...' : 'Request Edit Permission'}</span>
              </button>
            </form>
          ) : null
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#475569', fontSize: '0.86rem' }}>
            <Lock className="w-4 h-4 text-navy" />
            <span>
              Record is locked in read-only inspection mode. {editReq?.status ? `Latest Edit Request Status: ${editReq.status}.` : ''}
            </span>
          </div>
        )}
      </WorkspacePanel>
    </div>
  );
};
