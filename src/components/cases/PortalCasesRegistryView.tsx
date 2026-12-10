'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { WorkspacePanel } from '@/components/workspace/WorkspacePanel';
import { EmptyState } from '@/components/workspace/EmptyState';
import { getCasesForJurisdiction } from '@/lib/services/digitizationService';
import { DigitizationCaseDocument } from '@/types/digitizationCase';
import { Eye, FileText, Loader2, Edit3, Search } from 'lucide-react';

interface PortalCasesRegistryViewProps {
  portalPrefix: '/mro' | '/rdo' | '/district';
  panelTitle: string;
  panelGuidance: string;
  actionLabel?: string;
}

export const PortalCasesRegistryView: React.FC<PortalCasesRegistryViewProps> = ({
  portalPrefix,
  panelTitle,
  panelGuidance,
  actionLabel = 'Inspect / Manage',
}) => {
  const [cases, setCases] = useState<DigitizationCaseDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    getCasesForJurisdiction()
      .then((list) => {
        const sorted = list
          .filter((c) => c.workflowStatus !== 'DRAFT')
          .sort((a, b) =>
            String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''))
          );
        setCases(sorted);
      })
      .catch(() => setCases([]))
      .finally(() => setLoading(false));
  }, []);

  const pendingEditRequests = cases.filter(
    (c) => (c as any).editPermissionRequest?.status === 'PENDING'
  );

  const filtered = cases.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.caseId.toLowerCase().includes(q) ||
      (c.extractedData?.ownerName?.value || '').toLowerCase().includes(q) ||
      (c.extractedData?.surveyNumber?.value || '').toLowerCase().includes(q) ||
      (c.extractedData?.villageName?.value || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      {pendingEditRequests.length > 0 && (
        <WorkspacePanel
          title={`PENDING MRO EDIT PERMISSION REQUESTS (${pendingEditRequests.length})`}
          guidance="MRO requests to edit digitized records requiring RDO or District Collector approval."
        >
          <div className="dashboard-queue-list">
            {pendingEditRequests.map((c) => {
              const req = (c as any).editPermissionRequest;
              return (
                <div key={c.caseId} className="dashboard-queue-card">
                  <div className="dashboard-queue-info">
                    <div className="dashboard-queue-title">
                      <span>{c.extractedData?.ownerName?.value || c.caseId}</span>
                      <span className="dashboard-queue-meta-pill" style={{ backgroundColor: '#fef3c7', color: '#92400e' }}>
                        EDIT REQUEST PENDING
                      </span>
                    </div>
                    <div className="dashboard-queue-meta">
                      <span>Requested by: {req?.requestedByName || 'MRO'}</span>
                      <span>•</span>
                      <span>Reason: {req?.reason}</span>
                    </div>
                  </div>
                  <Link href={`${portalPrefix}/cases/${c.caseId}`} className="dashboard-action-link">
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Review Request</span>
                  </Link>
                </div>
              );
            })}
          </div>
        </WorkspacePanel>
      )}

      <WorkspacePanel title={panelTitle} guidance={panelGuidance}>
        <div style={{ marginBottom: 16, position: 'relative', maxWidth: 380 }}>
          <Search className="w-4 h-4 text-slate-400" style={{ position: 'absolute', left: 12, top: 11 }} />
          <input
            type="text"
            className="form-input"
            style={{ paddingLeft: 36 }}
            placeholder="Search by Case ID, Pattadar, Survey, or Village..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}>
            <Loader2 className="w-6 h-6 animate-spin text-navy" />
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No Digitized Records Found"
            description="Submitted and digitized land records in this jurisdiction will appear here."
            icon={FileText}
          />
        ) : (
          <table className="gov-data-table">
            <thead>
              <tr>
                <th>Case ID & Type</th>
                <th>Pattadar & Survey</th>
                <th>Village / Mandal</th>
                <th>Status</th>
                <th>Edit Governance</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => {
                const editStatus = (c as any).editPermissionRequest?.status;
                return (
                  <tr key={c.caseId}>
                    <td>
                      <div style={{ fontWeight: 700, color: '#0f172a', fontFamily: 'monospace' }}>{c.caseId}</div>
                      <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{c.documentType}</div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, color: '#0f172a' }}>
                        {c.extractedData?.ownerName?.value || 'Pattadar Record'}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#475569' }}>
                        Survey: {c.extractedData?.surveyNumber?.value || 'N/A'} • Khata: {c.extractedData?.khataNumber?.value || 'N/A'}
                      </div>
                    </td>
                    <td style={{ fontSize: '0.84rem' }}>
                      <div>{c.extractedData?.villageName?.value || c.sachivalayamName || 'Assigned Village'}</div>
                      <div style={{ fontSize: '0.76rem', color: '#64748b' }}>{c.extractedData?.mandalName?.value || ''}</div>
                    </td>
                    <td>
                      <span
                        className={`table-status-pill ${
                          ['DIGITIZED', 'FINAL_SUBMITTED'].includes(c.workflowStatus) ? 'locked' : 'review'
                        }`}
                      >
                        {c.workflowStatus}
                      </span>
                    </td>
                    <td>
                      {editStatus ? (
                        <span
                          className="case-badge"
                          style={{
                            backgroundColor:
                              editStatus === 'APPROVED'
                                ? '#dcfce7'
                                : editStatus === 'PENDING'
                                ? '#fef3c7'
                                : '#f1f5f9',
                            color:
                              editStatus === 'APPROVED'
                                ? '#166534'
                                : editStatus === 'PENDING'
                                ? '#92400e'
                                : '#475569',
                          }}
                        >
                          {editStatus}
                        </span>
                      ) : (
                        <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>Locked</span>
                      )}
                    </td>
                    <td>
                      <Link href={`${portalPrefix}/cases/${c.caseId}`} className="dashboard-action-link">
                        <Eye className="w-3.5 h-3.5" />
                        <span>{actionLabel}</span>
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </WorkspacePanel>
    </div>
  );
};
