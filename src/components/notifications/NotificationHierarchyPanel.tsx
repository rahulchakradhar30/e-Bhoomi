'use client';

import React, { useEffect, useState } from 'react';
import { WorkspacePanel } from '@/components/workspace/WorkspacePanel';
import { EmptyState } from '@/components/workspace/EmptyState';
import { useCurrentUser } from '@/context/AuthContext';
import { auth } from '@/lib/firebase/auth';
import { NotificationDocument, NotificationScope } from '@/types/notification';
import {
  Bell,
  Send,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  Loader2,
  ShieldAlert,
  Trash2,
} from 'lucide-react';

export const NotificationHierarchyPanel: React.FC = () => {
  const { role } = useCurrentUser();
  const [notifications, setNotifications] = useState<NotificationDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // New Notification Form
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [scope, setScope] = useState<NotificationScope>('DISTRICT');
  const [targetJurisdiction, setTargetJurisdiction] = useState('Kurnool District');
  const [submitting, setSubmitting] = useState(false);

  // Approval Reasoning Map (per notificationId)
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [processingId, setProcessingId] = useState<string | null>(null);

  const isAdmin = role === 'SYSTEM_ADMIN' || role === 'STATE_ADMIN';
  const isCollector = ['DISTRICT_COLLECTOR', 'DISTRICT_ADMIN', 'DISTRICT_DEPUTY_COMMISSIONER'].includes(role);

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/notifications', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: 'no-store',
      });
      const data = await res.json();
      if (data.success) {
        setNotifications(data.notifications || []);
      }
    } catch {
      setError('Failed to load notifications.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const handleSubmitNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const token = await auth.currentUser?.getIdToken(true);
      if (!token) throw new Error('Authentication expired.');

      const res = await fetch('/api/notifications', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ title, content, scope, targetJurisdiction }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Submission failed.');

      setSuccessMsg(data.message);
      setTitle('');
      setContent('');
      await loadNotifications();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (notificationId: string, action: 'APPROVE' | 'REJECT') => {
    const reasonText = (reasons[notificationId] || '').trim();
    if (action === 'APPROVE' && reasonText.length < 5) {
      setError('Please enter a brief explanation reason confirming why this notification is true and relevant.');
      return;
    }

    setProcessingId(notificationId);
    setError(null);
    setSuccessMsg(null);

    try {
      const token = await auth.currentUser?.getIdToken(true);
      if (!token) throw new Error('Authentication expired.');

      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ notificationId, action, reason: reasonText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Action failed.');

      setSuccessMsg(data.message);
      await loadNotifications();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setProcessingId(null);
    }
  };

  const handleDeleteNotification = async (notificationId: string) => {
    setProcessingId(notificationId);
    setError(null);
    setSuccessMsg(null);

    try {
      const token = await auth.currentUser?.getIdToken(true);
      if (!token) throw new Error('Authentication expired.');

      const res = await fetch(`/api/notifications?id=${encodeURIComponent(notificationId)}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Delete failed.');

      setSuccessMsg(data.message);
      await loadNotifications();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setProcessingId(null);
    }
  };

  const pendingApprovals = notifications.filter((n) => {
    if (n.status !== 'PENDING_APPROVAL') return false;
    if (isAdmin) return true;
    if (isCollector && n.requiredApproverRole === 'DISTRICT_COLLECTOR') return true;
    return false;
  });

  return (
    <div className="space-y-5">
      {error && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, color: '#991b1b', fontSize: 13.5 }}>
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, color: '#166534', fontSize: 13.5, fontWeight: 600 }}>
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Create / Propose Notification */}
      <WorkspacePanel
        title={isAdmin ? 'PUBLISH OFFICIAL NOTIFICATION' : 'SUBMIT NOTIFICATION FOR SUPERIOR APPROVAL'}
        guidance={
          isAdmin
            ? 'System Admin notifications publish immediately to the public portal.'
            : isCollector
            ? 'Collector notifications require System Admin approval before appearing publicly.'
            : 'RDO notifications require District Collector (or System Admin) approval before appearing publicly.'
        }
      >
        <form onSubmit={handleSubmitNotification} className="space-y-4">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
            <div className="form-field-group">
              <label className="form-label font-bold">Notification Title</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g., Khata Verification Camp Schedule"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>
            <div className="form-field-group">
              <label className="form-label font-bold">Scope</label>
              <select
                className="form-select"
                value={scope}
                onChange={(e) => setScope(e.target.value as NotificationScope)}
              >
                <option value="DISTRICT">District Level</option>
                <option value="DIVISION">Revenue Division</option>
                <option value="MANDAL">Mandal Level</option>
                <option value="STATE">State Wide</option>
                <option value="GLOBAL">Global</option>
              </select>
            </div>
            <div className="form-field-group">
              <label className="form-label font-bold">Target Jurisdiction</label>
              <input
                type="text"
                className="form-input"
                value={targetJurisdiction}
                onChange={(e) => setTargetJurisdiction(e.target.value)}
              />
            </div>
          </div>

          <div className="form-field-group">
            <label className="form-label font-bold">Notification Details</label>
            <textarea
              className="form-input"
              rows={3}
              placeholder="Enter official announcement details for citizens..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
              required
            />
          </div>

          <button type="submit" className="new-digitization-btn" disabled={submitting}>
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{isAdmin ? 'Publish Notification' : 'Submit for Approval'}</span>
          </button>
        </form>
      </WorkspacePanel>

      {/* Pending Approvals Queue (for Collector & Admin) */}
      {(isAdmin || isCollector) && (
        <WorkspacePanel
          title={`PENDING NOTIFICATION APPROVALS (${pendingApprovals.length})`}
          guidance="Mandatory Reasoning Box: You must state why this notification is true and relevant. This explanation is hidden from the public and visible to System Admin."
        >
          {pendingApprovals.length === 0 ? (
            <EmptyState
              title="No Pending Notifications"
              description="Submitted notifications awaiting your approval will appear here."
              icon={Clock}
            />
          ) : (
            <div className="space-y-4">
              {pendingApprovals.map((n) => (
                <div key={n.notificationId} className="dashboard-queue-card" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.96rem', color: '#0f172a' }}>{n.title}</div>
                      <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 2 }}>
                        Submitted by: <strong>{n.createdByName}</strong> ({n.createdByRole}) • {n.targetJurisdiction}
                      </div>
                      <p style={{ fontSize: '0.86rem', color: '#334155', marginTop: 8 }}>{n.body || n.description}</p>
                    </div>
                    <span className="table-status-pill review">PENDING APPROVAL</span>
                  </div>

                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: 12 }}>
                    <label className="form-label font-bold" style={{ fontSize: '0.76rem', color: '#0b2d52' }}>
                      Approval Reasoning (Private to Admin Audit — Not Visible to Public) *
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Explain why this notification is verified, true, and relevant..."
                      value={reasons[n.notificationId] || ''}
                      onChange={(e) => setReasons((prev) => ({ ...prev, [n.notificationId]: e.target.value }))}
                    />
                    <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
                      <button
                        type="button"
                        disabled={processingId === n.notificationId}
                        onClick={() => handleReview(n.notificationId, 'APPROVE')}
                        className="gov-nav-btn"
                        style={{ backgroundColor: '#16a34a', color: '#ffffff', padding: '6px 14px', fontSize: '0.82rem' }}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Approve & Publish</span>
                      </button>
                      <button
                        type="button"
                        disabled={processingId === n.notificationId}
                        onClick={() => handleReview(n.notificationId, 'REJECT')}
                        className="gov-nav-btn"
                        style={{ backgroundColor: '#dc2626', color: '#ffffff', padding: '6px 14px', fontSize: '0.82rem' }}
                      >
                        <XCircle className="w-4 h-4" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </WorkspacePanel>
      )}

      {/* Notifications Log */}
      <WorkspacePanel
        title="NOTIFICATIONS REGISTRY"
        guidance={
          isAdmin
            ? 'Includes Collector/Approver verification reasoning (visible exclusively to Admin).'
            : 'Published and submitted notifications in your workflow.'
        }
      >
        {loading ? (
          <div className="p-4 text-center text-xs text-slate-500 font-mono">Loading notifications...</div>
        ) : notifications.length === 0 ? (
          <EmptyState title="No Notifications Found" description="Notifications will appear here once submitted." icon={Bell} />
        ) : (
          <table className="gov-data-table">
            <thead>
              <tr>
                <th>Title & Scope</th>
                <th>Submitted By</th>
                <th>Status</th>
                {isAdmin && <th>Approver Reasoning (Admin Only)</th>}
                <th>Date</th>
                {isAdmin && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {notifications.map((n) => (
                <tr key={n.notificationId}>
                  <td>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>{n.title}</div>
                    <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                      {n.scope} • {n.targetJurisdiction}
                    </div>
                  </td>
                  <td style={{ fontSize: '0.82rem' }}>
                    <div>{n.createdByName || 'Officer'}</div>
                    <div style={{ color: '#64748b', fontSize: '0.74rem' }}>{n.createdByRole || 'ADMIN'}</div>
                  </td>
                  <td>
                    <span
                      className="case-badge"
                      style={{
                        backgroundColor:
                          n.status === 'PUBLISHED' ? '#dcfce7' : n.status === 'REJECTED' ? '#fee2e2' : '#fef3c7',
                        color:
                          n.status === 'PUBLISHED' ? '#166534' : n.status === 'REJECTED' ? '#991b1b' : '#92400e',
                      }}
                    >
                      {n.status.replace('_', ' ')}
                    </span>
                  </td>
                  {isAdmin && (
                    <td style={{ fontSize: '0.8rem', color: '#334155', maxWidth: 260 }}>
                      {n.approvalReason ? (
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
                          <ShieldAlert className="w-3.5 h-3.5 text-navy flex-shrink-0" style={{ marginTop: 2 }} />
                          <span>{n.approvalReason}</span>
                        </div>
                      ) : (
                        <span style={{ color: '#94a3b8' }}>—</span>
                      )}
                    </td>
                  )}
                  <td style={{ fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                    {new Date(n.publishedAt || n.createdAt).toLocaleDateString()}
                  </td>
                  {isAdmin && (
                    <td>
                      <button
                        type="button"
                        disabled={processingId === n.notificationId}
                        onClick={() => handleDeleteNotification(n.notificationId)}
                        className="gov-nav-btn"
                        style={{
                          backgroundColor: '#fef2f2',
                          border: '1px solid #fecaca',
                          color: '#dc2626',
                          padding: '4px 10px',
                          fontSize: '0.78rem',
                          minHeight: 'auto',
                        }}
                        title="Delete Notification"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </WorkspacePanel>
    </div>
  );
};
