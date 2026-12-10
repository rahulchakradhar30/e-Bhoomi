'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { WorkspacePanel } from '@/components/workspace/WorkspacePanel';
import { EmptyState } from '@/components/workspace/EmptyState';
import { getOfficerProfile } from '@/lib/services/officerService';
import { getAuditLogsForActor } from '@/lib/services/auditService';
import { getAssignedCasesForOfficer } from '@/lib/services/digitizationService';
import { resolvePostingLabels } from '@/lib/utils/hierarchyHelpers';
import { OfficerProfile } from '@/types/officer';
import { AuditLogDocument } from '@/types/audit';
import { DigitizationCaseDocument } from '@/types/digitizationCase';
import { auth } from '@/lib/firebase/auth';
import { sendPasswordResetEmail } from 'firebase/auth';
import {
  Loader2,
  Mail,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  MapPin,
  Activity,
  History,
  FileText,
  KeyRound,
  Eye,
} from 'lucide-react';

interface OfficerHierarchyDetailViewProps {
  portalPrefix: '/admin' | '/state' | '/district' | '/rdo' | '/mro';
  allowPasswordReset?: boolean;
  adminActions?: (officer: OfficerProfile) => React.ReactNode;
}

export const OfficerHierarchyDetailView: React.FC<OfficerHierarchyDetailViewProps> = ({
  portalPrefix,
  allowPasswordReset = false,
  adminActions,
}) => {
  const params = useParams();
  const officerId = params?.id as string;

  const [officer, setOfficer] = useState<OfficerProfile | null>(null);
  const [logs, setLogs] = useState<AuditLogDocument[]>([]);
  const [cases, setCases] = useState<DigitizationCaseDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [resetStatus, setResetStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [resetError, setResetError] = useState<string | null>(null);

  useEffect(() => {
    if (!officerId) return;
    setLoading(true);
    Promise.all([
      getOfficerProfile(officerId),
      getAuditLogsForActor(officerId).catch(() => []),
      getAssignedCasesForOfficer(officerId).catch(() => []),
    ])
      .then(([profileData, logsData, casesData]) => {
        setOfficer(profileData);
        setLogs(logsData);
        setCases(casesData);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [officerId]);

  const handleResetPassword = async () => {
    if (!officer?.officialEmail) return;
    setResetStatus('loading');
    setResetError(null);
    try {
      await sendPasswordResetEmail(auth, officer.officialEmail);
      setResetStatus('success');
      setTimeout(() => setResetStatus('idle'), 8000);
    } catch (err: any) {
      setResetStatus('error');
      setResetError(err.message || 'Failed to send password reset link.');
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '60px' }}>
        <Loader2 className="w-8 h-8 animate-spin text-navy" />
      </div>
    );
  }

  if (error || !officer) {
    return (
      <WorkspacePanel>
        <EmptyState
          title="Officer Not Found"
          description={error || 'The requested officer profile could not be located.'}
        />
      </WorkspacePanel>
    );
  }

  const presentPosting = resolvePostingLabels(officer);
  const postingHistory = Array.isArray(officer.postingHistory) ? officer.postingHistory : [];
  const digitizedCount = cases.filter((c) =>
    ['DIGITIZED', 'FINAL_SUBMITTED', 'APPROVED'].includes(c.workflowStatus)
  ).length;

  return (
    <div className="space-y-5">
      {resetStatus === 'success' && (
        <div style={{ backgroundColor: '#F0FDF4', border: '1px solid #BBF7D0', padding: '14px 16px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '12px', color: '#15803D' }}>
          <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          <span>Password reset link dispatched to <strong>{officer.officialEmail}</strong>.</span>
        </div>
      )}
      {resetStatus === 'error' && (
        <div style={{ backgroundColor: '#FEF2F2', border: '1px solid #FCA5A5', padding: '14px 16px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '12px', color: '#991B1B' }}>
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <span>{resetError}</span>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px', alignItems: 'start' }}>
        {/* Left: Profile, Present Posting & Credentials */}
        <WorkspacePanel title="OFFICER PROFILE & PRESENT POSTING" guidance="Registered details, posting status, and credential controls.">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>Full Name & Login ID</div>
              <div style={{ fontSize: '1.08rem', color: '#0f172a', fontWeight: 700 }}>{officer.name}</div>
              <div style={{ fontSize: '0.82rem', color: '#475569', fontFamily: 'monospace' }}>{officer.loginId || officer.officerId}</div>
            </div>

            <div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>Designation & Role</div>
              <div style={{ fontSize: '0.95rem', color: '#1e293b', fontWeight: 600 }}>{officer.designation}</div>
              <span className="case-badge" style={{ backgroundColor: '#e2e8f0', color: '#334155', marginTop: 4 }}>
                {officer.roleId.replace(/_/g, ' ')}
              </span>
            </div>

            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '12px' }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase', marginBottom: 6 }}>
                Present Posting Place
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, color: '#0f172a', fontSize: '0.88rem' }}>
                <MapPin className="w-4 h-4 text-navy flex-shrink-0" style={{ marginTop: 2 }} />
                <div>
                  <div style={{ fontWeight: 600 }}>{presentPosting.districtName}</div>
                  {presentPosting.mandalName && <div>Mandal: {presentPosting.mandalName}</div>}
                  {presentPosting.villageName && <div>Village: {presentPosting.villageName}</div>}
                  <span
                    className="case-badge"
                    style={{
                      marginTop: 6,
                      backgroundColor: officer.isDeputation ? '#fef3c7' : officer.postingStatus === 'TRANSFERRED' ? '#e0f2fe' : '#dcfce7',
                      color: officer.isDeputation ? '#92400e' : officer.postingStatus === 'TRANSFERRED' ? '#075985' : '#166534',
                    }}
                  >
                    {officer.isDeputation ? 'ON DEPUTATION' : officer.postingStatus || 'REGULAR POSTING'}
                  </span>
                </div>
              </div>
            </div>

            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '12px' }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase', marginBottom: 6 }}>
                Contact & Credential Status
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.86rem', marginBottom: 4 }}>
                <Mail className="w-4 h-4 text-slate-500" /> {officer.officialEmail}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.86rem', marginBottom: 6 }}>
                <ShieldCheck className="w-4 h-4 text-slate-500" /> {officer.officialMobile}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', color: '#475569' }}>
                <KeyRound className="w-4 h-4 text-slate-500" />
                <span>
                  Password Policy: {officer.mustChangePassword ? 'Temporary Password (Change Required)' : 'Officer Password Active'}
                </span>
              </div>
            </div>

            {(allowPasswordReset || adminActions) && (
              <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                {allowPasswordReset && (
                  <button
                    type="button"
                    onClick={handleResetPassword}
                    disabled={resetStatus === 'loading'}
                    className="gov-nav-btn"
                    style={{ width: '100%', justifyContent: 'center', backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', color: '#0f172a' }}
                  >
                    {resetStatus === 'loading' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                    <span>Send Password Reset Link</span>
                  </button>
                )}
                {adminActions && adminActions(officer)}
              </div>
            )}
          </div>
        </WorkspacePanel>

        {/* Right: Posting History & Work Done */}
        <div className="space-y-5">
          <WorkspacePanel
            title="PREVIOUS POSTINGS & VILLAGE WORK HISTORY"
            guidance="Non-colliding history of past postings and digitization work completed in each jurisdiction."
          >
            {postingHistory.length === 0 ? (
              <EmptyState
                title="No Previous Transfers Recorded"
                description="This officer is currently serving in their initial posting."
                icon={History}
              />
            ) : (
              <div className="dashboard-queue-list">
                {postingHistory.slice().reverse().map((entry) => {
                  const labels = resolvePostingLabels(entry);
                  return (
                    <div key={entry.postingId} className="dashboard-queue-card">
                      <div className="dashboard-queue-info">
                        <div className="dashboard-queue-title">
                          <span>
                            {labels.villageName || labels.mandalName || labels.districtName}
                          </span>
                          <span className="dashboard-queue-meta-pill">{entry.postingType}</span>
                        </div>
                        <div className="dashboard-queue-meta">
                          <span>{labels.districtName}{labels.mandalName ? ` • ${labels.mandalName}` : ''}</span>
                          <span>•</span>
                          <span>
                            {new Date(entry.fromDate).toLocaleDateString()} → {new Date(entry.toDate).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', fontSize: '0.8rem' }}>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>{entry.casesCompletedCount} Tasks</div>
                        <div style={{ fontWeight: 600, color: '#15803d' }}>{entry.casesDigitizedCount} Digitized</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </WorkspacePanel>

          <WorkspacePanel
            title={`WORK DONE & DIGITIZED CASES (${cases.length} TOTAL • ${digitizedCount} DIGITIZED)`}
            guidance="Click Inspect Record to view the exact digitized document & field photos in read-only mode."
          >
            {cases.length === 0 ? (
              <EmptyState title="No Cases Recorded" description="No digitization tasks recorded for this officer yet." icon={FileText} />
            ) : (
              <div className="dashboard-queue-list">
                {cases.slice(0, 8).map((c) => (
                  <div key={c.caseId} className="dashboard-queue-card">
                    <div className="dashboard-queue-info">
                      <div className="dashboard-queue-title">
                        <span>{c.extractedData?.ownerName?.value || c.caseId}</span>
                        <span className="dashboard-queue-meta-pill">{c.workflowStatus}</span>
                      </div>
                      <div className="dashboard-queue-meta">
                        <span>Survey: {c.extractedData?.surveyNumber?.value || 'N/A'}</span>
                        <span>•</span>
                        <span>Village: {c.extractedData?.villageName?.value || c.sachivalayamCode || 'Assigned'}</span>
                      </div>
                    </div>
                    <Link
                      href={`${portalPrefix}/cases/${c.caseId}`}
                      className="dashboard-action-link"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Inspect Record</span>
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </WorkspacePanel>

          <WorkspacePanel title="RECENT AUDIT ACTIVITY" guidance="Authenticated actions logged for this officer.">
            {logs.length === 0 ? (
              <EmptyState title="No Activity Logs" description="No audit actions recorded yet." icon={Activity} />
            ) : (
              <table className="gov-data-table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Action</th>
                    <th>Actor Role</th>
                    <th>Resource</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.slice(0, 6).map((log, idx) => (
                    <tr key={log.id || idx}>
                      <td style={{ fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                        {new Date(log.timestamp).toLocaleString()}
                      </td>
                      <td>
                        <span className="case-badge" style={{ backgroundColor: '#f1f5f9', color: '#0f172a' }}>
                          {log.action}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.84rem' }}>{log.actorRole}</td>
                      <td style={{ fontSize: '0.82rem', color: '#475569' }}>
                        {log.resourceId || log.resourceCollection || 'System'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </WorkspacePanel>
        </div>
      </div>
    </div>
  );
};
