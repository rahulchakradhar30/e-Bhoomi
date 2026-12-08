'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { WorkspacePanel } from '@/components/workspace/WorkspacePanel';
import {
  DEFAULT_DEMO_FEATURES,
  DEMO_FEATURE_LABELS,
  DemoAccountRecord,
  DemoAccountStatus,
  DemoAuditLogRecord,
  DemoFeaturePermissions,
  DemoSessionRecord,
} from '@/types/demo';
import {
  UserPlus,
  Users,
  Activity,
  FileSearch,
  Power,
  Trash2,
  Edit3,
  Shield,
  MapPin,
  LogOut,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
} from 'lucide-react';

type ActiveTab = 'ACCOUNTS' | 'SESSIONS' | 'AUDIT';

export const DemoAccessManager: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<ActiveTab>('ACCOUNTS');

  const [accounts, setAccounts] = useState<DemoAccountRecord[]>([]);
  const [sessions, setSessions] = useState<DemoSessionRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<DemoAuditLogRecord[]>([]);
  const [retentionDays, setRetentionDays] = useState<number>(90);

  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Create Demo User modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [newStatus, setNewStatus] = useState<DemoAccountStatus>('ACTIVE');
  const [newFeatures, setNewFeatures] = useState<DemoFeaturePermissions>({ ...DEFAULT_DEMO_FEATURES });
  const [submitting, setSubmitting] = useState(false);

  // Edit Demo User modal state
  const [editingAccount, setEditingAccount] = useState<DemoAccountRecord | null>(null);
  const [editUsername, setEditUsername] = useState('');
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editStatus, setEditStatus] = useState<DemoAccountStatus>('ACTIVE');
  const [editFeatures, setEditFeatures] = useState<DemoFeaturePermissions>({ ...DEFAULT_DEMO_FEATURES });

  // Audit filters
  const [auditCategory, setAuditCategory] = useState('ALL');
  const [auditResult, setAuditResult] = useState('ALL');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditStartDate, setAuditStartDate] = useState('');
  const [auditEndDate, setAuditEndDate] = useState('');

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const token = user ? await user.getIdToken() : '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }, [user]);

  const loadAccounts = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/demo-accounts', { headers, cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.success) {
        setAccounts(data.accounts || []);
      } else {
        setFeedback({ type: 'error', message: data.error || 'Failed to load demo accounts.' });
      }
    } catch {
      setFeedback({ type: 'error', message: 'Network error loading demo accounts.' });
    } finally {
      setLoading(false);
    }
  }, [user, getAuthHeaders]);

  const loadSessions = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/demo-sessions', { headers, cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.success) {
        setSessions(data.sessions || []);
      } else {
        setFeedback({ type: 'error', message: data.error || 'Failed to load demo sessions.' });
      }
    } catch {
      setFeedback({ type: 'error', message: 'Network error loading demo sessions.' });
    } finally {
      setLoading(false);
    }
  }, [user, getAuthHeaders]);

  const loadAuditLogs = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const headers = await getAuthHeaders();
      const params = new URLSearchParams();
      if (auditCategory !== 'ALL') params.set('category', auditCategory);
      if (auditResult !== 'ALL') params.set('result', auditResult);
      if (auditSearch.trim()) params.set('search', auditSearch.trim());
      if (auditStartDate) params.set('startDate', auditStartDate);
      if (auditEndDate) params.set('endDate', auditEndDate);

      const res = await fetch(`/api/admin/demo-audit?${params.toString()}`, { headers, cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.success) {
        setAuditLogs(data.logs || []);
        if (typeof data.retentionDays === 'number') {
          setRetentionDays(data.retentionDays);
        }
      } else {
        setFeedback({ type: 'error', message: data.error || 'Failed to load demo audit logs.' });
      }
    } catch {
      setFeedback({ type: 'error', message: 'Network error loading audit logs.' });
    } finally {
      setLoading(false);
    }
  }, [user, getAuthHeaders, auditCategory, auditResult, auditSearch, auditStartDate, auditEndDate]);

  useEffect(() => {
    if (!user) return;
    if (activeTab === 'ACCOUNTS') loadAccounts();
    else if (activeTab === 'SESSIONS') loadSessions();
    else if (activeTab === 'AUDIT') loadAuditLogs();
  }, [user, activeTab, loadAccounts, loadSessions, loadAuditLogs]);

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/demo-accounts', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          username: newUsername.trim(),
          displayName: newDisplayName.trim() || newUsername.trim(),
          password: newPassword,
          status: newStatus,
          allowedFeatures: newFeatures,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', message: data.error || 'Failed to create demo account.' });
      } else {
        setFeedback({ type: 'success', message: `Demo account "${data.account.username}" created.` });
        setShowCreateModal(false);
        setNewUsername('');
        setNewDisplayName('');
        setNewPassword('');
        setNewStatus('ACTIVE');
        setNewFeatures({ ...DEFAULT_DEMO_FEATURES });
        loadAccounts();
      }
    } catch {
      setFeedback({ type: 'error', message: 'Failed to create demo account.' });
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (acc: DemoAccountRecord) => {
    setEditingAccount(acc);
    setEditUsername(acc.username);
    setEditDisplayName(acc.displayName || acc.username);
    setEditPassword('');
    setEditStatus(acc.status);
    setEditFeatures({ ...DEFAULT_DEMO_FEATURES, ...(acc.allowedFeatures || {}) });
  };

  const handleUpdateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAccount) return;
    setSubmitting(true);
    setFeedback(null);

    try {
      const headers = await getAuthHeaders();
      const payload: Record<string, any> = {
        username: editUsername.trim(),
        displayName: editDisplayName.trim(),
        status: editStatus,
        allowedFeatures: editFeatures,
      };
      if (editPassword.length > 0) {
        payload.password = editPassword;
      }

      const res = await fetch(`/api/admin/demo-accounts/${editingAccount.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', message: data.error || 'Failed to update demo account.' });
      } else {
        setFeedback({
          type: 'success',
          message: `Demo account "${data.account.username}" updated.${data.revokedSessions > 0 ? ` Revoked ${data.revokedSessions} active session(s).` : ''}`,
        });
        setEditingAccount(null);
        loadAccounts();
      }
    } catch {
      setFeedback({ type: 'error', message: 'Failed to update demo account.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (acc: DemoAccountRecord) => {
    const nextStatus: DemoAccountStatus = acc.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setFeedback(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/admin/demo-accounts/${acc.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFeedback({
          type: 'success',
          message: `Account "${acc.username}" is now ${nextStatus}.${data.revokedSessions > 0 ? ` Terminated ${data.revokedSessions} active session(s).` : ''}`,
        });
        loadAccounts();
      } else {
        setFeedback({ type: 'error', message: data.error || 'Status update failed.' });
      }
    } catch {
      setFeedback({ type: 'error', message: 'Network error updating status.' });
    }
  };

  const handleDeleteAccount = async (acc: DemoAccountRecord) => {
    if (!window.confirm(`Delete demo account "${acc.username}"? Active sessions and temporary files will be immediately terminated.`)) {
      return;
    }
    setFeedback(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/admin/demo-accounts/${acc.id}`, {
        method: 'DELETE',
        headers,
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFeedback({ type: 'success', message: `Deleted demo account "${acc.username}".` });
        loadAccounts();
      } else {
        setFeedback({ type: 'error', message: data.error || 'Delete failed.' });
      }
    } catch {
      setFeedback({ type: 'error', message: 'Network error deleting account.' });
    }
  };

  const handleTerminateSession = async (sessionId: string, username: string) => {
    if (!window.confirm(`Force logout demo user "${username}" and purge temporary session files?`)) {
      return;
    }
    setFeedback(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/admin/demo-sessions?sessionId=${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
        headers,
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFeedback({
          type: 'success',
          message: `Session ${sessionId.slice(0, 14)}... terminated (${data.removedFiles} temp file(s) deleted).`,
        });
        loadSessions();
      } else {
        setFeedback({ type: 'error', message: data.error || 'Failed to terminate session.' });
      }
    } catch {
      setFeedback({ type: 'error', message: 'Network error terminating session.' });
    }
  };

  const handleSaveRetention = async (purgeExpired = false) => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/demo-audit', {
        method: 'POST',
        headers,
        body: JSON.stringify({ retentionDays, purgeExpired }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFeedback({
          type: 'success',
          message: `Audit retention updated to ${data.retentionDays} days.${purgeExpired ? ` Purged ${data.purgedCount} expired log(s).` : ''}`,
        });
        if (purgeExpired) loadAuditLogs();
      }
    } catch {
      setFeedback({ type: 'error', message: 'Failed to update retention settings.' });
    }
  };

  const activeSessionsCount = sessions.filter((s) => s.status === 'ACTIVE').length;

  return (
    <div className="space-y-4">
      {/* Top Action & Tab Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg p-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('ACCOUNTS')}
            className={`px-4 py-2 rounded-md text-xs font-bold flex items-center gap-2 cursor-pointer border ${
              activeTab === 'ACCOUNTS'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Demo Accounts ({accounts.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('SESSIONS')}
            className={`px-4 py-2 rounded-md text-xs font-bold flex items-center gap-2 cursor-pointer border ${
              activeTab === 'SESSIONS'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Activity className="w-4 h-4" />
            <span>Active Sessions & Location ({activeSessionsCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('AUDIT')}
            className={`px-4 py-2 rounded-md text-xs font-bold flex items-center gap-2 cursor-pointer border ${
              activeTab === 'AUDIT'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <FileSearch className="w-4 h-4" />
            <span>Demo Audit Logs</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (activeTab === 'ACCOUNTS') loadAccounts();
              else if (activeTab === 'SESSIONS') loadSessions();
              else loadAuditLogs();
            }}
            className="px-3 py-2 rounded-md text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="new-digitization-btn"
          >
            <UserPlus className="w-4 h-4" />
            <span>Create Demo User</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 p-3 rounded-md border text-xs font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* TAB 1: DEMO ACCOUNTS */}
      {activeTab === 'ACCOUNTS' && (
        <WorkspacePanel
          title="ADMIN-CONTROLLED DEMO ACCOUNTS"
          guidance="Manually provisioned demo credentials with isolated VRO-only access and granular feature controls. Passwords are scrypt-hashed and never stored in plaintext."
        >
          {accounts.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {loading ? 'Loading demo accounts...' : 'No demo accounts created yet. Click "Create Demo User" to add one.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase">
                    <th className="py-2.5 px-3">Demo User ID</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Active Sessions</th>
                    <th className="py-2.5 px-3">Permitted VRO Features</th>
                    <th className="py-2.5 px-3">Last Login</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((acc) => {
                    const enabledCount = Object.values({
                      ...DEFAULT_DEMO_FEATURES,
                      ...(acc.allowedFeatures || {}),
                    }).filter(Boolean).length;
                    const totalCount = Object.keys(DEFAULT_DEMO_FEATURES).length;

                    return (
                      <tr key={acc.id} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-900">{acc.username}</div>
                          {acc.displayName && acc.displayName !== acc.username && (
                            <div className="text-[11px] text-slate-500">{acc.displayName}</div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-[11px] ${
                              acc.status === 'ACTIVE'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {acc.status === 'ACTIVE' ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : (
                              <XCircle className="w-3 h-3" />
                            )}
                            {acc.status}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono font-semibold text-slate-700">
                          {acc.activeSessionCount || 0}
                        </td>
                        <td className="py-3 px-3">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 text-blue-800 font-semibold">
                            <Shield className="w-3 h-3" />
                            {enabledCount} / {totalCount} features
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-600">
                          {acc.lastLoginAt ? new Date(acc.lastLoginAt).toLocaleString() : 'Never'}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(acc)}
                              className="px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 font-semibold inline-flex items-center gap-1 cursor-pointer"
                              title="Edit account, reset password & feature restrictions"
                            >
                              <Edit3 className="w-3 h-3" />
                              Edit / Features
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(acc)}
                              className={`px-2.5 py-1 rounded border font-semibold inline-flex items-center gap-1 cursor-pointer ${
                                acc.status === 'ACTIVE'
                                  ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                  : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              }`}
                            >
                              <Power className="w-3 h-3" />
                              {acc.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAccount(acc)}
                              className="px-2.5 py-1 rounded border border-red-300 bg-red-50 text-red-700 hover:bg-red-100 font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </WorkspacePanel>
      )}

      {/* TAB 2: ACTIVE SESSIONS & LOCATION MONITORING */}
      {activeTab === 'SESSIONS' && (
        <WorkspacePanel
          title="DEMO SESSION MONITORING & REMOTE LOGOUT"
          guidance="Monitor active demo sessions, approximate IP-based login locations, device details, and remotely terminate any active session."
        >
          <div className="mb-3 p-2.5 rounded bg-blue-50 border border-blue-200 text-[11px] text-blue-900 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-blue-700 flex-shrink-0" />
            <span>
              <strong>Privacy & Location Notice:</strong> Locations shown below are approximate city/region estimates derived solely from IP-based geolocation at login. Browser GPS or precise location is never requested.
            </span>
          </div>

          {sessions.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {loading ? 'Loading sessions...' : 'No demo sessions recorded yet.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase">
                    <th className="py-2.5 px-3">Demo User</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Login Time</th>
                    <th className="py-2.5 px-3">Device & IP</th>
                    <th className="py-2.5 px-3">Approx. Location (IP)</th>
                    <th className="py-2.5 px-3 text-right">Session Control</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((s) => (
                    <tr key={s.sessionId} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-900">{s.username}</div>
                        <div className="text-[10px] font-mono text-slate-500">{s.sessionId.slice(0, 18)}...</div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full font-bold text-[11px] ${
                            s.status === 'ACTIVE'
                              ? 'bg-emerald-100 text-emerald-800'
                              : s.status === 'REVOKED'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-600">
                        <div>{new Date(s.createdAt).toLocaleString()}</div>
                        <div className="text-[10px] text-slate-400">
                          Exp: {new Date(s.expiresAt).toLocaleTimeString()}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-700">
                        <div>{s.deviceInfo || 'Unknown'}</div>
                        <div className="text-[11px] font-mono text-slate-500">{s.ipAddress}</div>
                      </td>
                      <td className="py-3 px-3 text-slate-700">
                        <div className="font-medium">
                          {s.location?.city}, {s.location?.region}, {s.location?.country}
                        </div>
                        <div className="text-[10px] text-slate-400">Approximate IP-based</div>
                      </td>
                      <td className="py-3 px-3 text-right">
                        {s.status === 'ACTIVE' ? (
                          <button
                            type="button"
                            onClick={() => handleTerminateSession(s.sessionId, s.username)}
                            className="px-2.5 py-1 rounded border border-red-300 bg-red-50 text-red-700 hover:bg-red-100 font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <LogOut className="w-3 h-3" />
                            Force Logout
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {s.revokeReason || s.status}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </WorkspacePanel>
      )}

      {/* TAB 3: TAMPER-RESISTANT DEMO AUDIT LOGS */}
      {activeTab === 'AUDIT' && (
        <WorkspacePanel
          title="DEMO ACCESS & WORKFLOW AUDIT LOGS"
          guidance="Immutable server-side audit trail of admin actions, demo logins, file uploads, access denials, and session terminations."
        >
          {/* Filter & Retention Controls */}
          <div className="flex flex-wrap items-end gap-3 mb-4 p-3 bg-slate-50 border border-slate-200 rounded-md text-xs">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Search</label>
              <input
                type="text"
                className="form-input py-1.5 px-2.5 text-xs"
                placeholder="Username, action, IP..."
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Category</label>
              <select
                className="form-input py-1.5 px-2.5 text-xs"
                value={auditCategory}
                onChange={(e) => setAuditCategory(e.target.value)}
              >
                <option value="ALL">All Categories</option>
                <option value="ACCOUNT_MANAGEMENT">Account Management</option>
                <option value="AUTH_SESSION">Authentication & Sessions</option>
                <option value="DEMO_WORKFLOW">Demo Workflow</option>
                <option value="ADMIN_ACTIVITY">Admin Activity</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Result</label>
              <select
                className="form-input py-1.5 px-2.5 text-xs"
                value={auditResult}
                onChange={(e) => setAuditResult(e.target.value)}
              >
                <option value="ALL">All</option>
                <option value="SUCCESS">Success</option>
                <option value="FAILURE">Failure</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">From Date</label>
              <input
                type="date"
                className="form-input py-1.5 px-2.5 text-xs"
                value={auditStartDate}
                onChange={(e) => setAuditStartDate(e.target.value)}
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">To Date</label>
              <input
                type="date"
                className="form-input py-1.5 px-2.5 text-xs"
                value={auditEndDate}
                onChange={(e) => setAuditEndDate(e.target.value)}
              />
            </div>
            <button
              type="button"
              onClick={loadAuditLogs}
              className="px-3 py-1.5 rounded bg-slate-900 text-white font-semibold cursor-pointer"
            >
              Apply Filters
            </button>

            <div className="ml-auto flex items-center gap-2 border-l border-slate-300 pl-3">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Retention (Days)</label>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  className="form-input py-1.5 px-2 w-20 text-xs"
                  value={retentionDays}
                  onChange={(e) => setRetentionDays(parseInt(e.target.value || '90', 10))}
                />
              </div>
              <button
                type="button"
                onClick={() => handleSaveRetention(false)}
                className="px-2.5 py-1.5 rounded border border-slate-300 bg-white font-semibold cursor-pointer mt-4"
              >
                Save Policy
              </button>
              <button
                type="button"
                onClick={() => handleSaveRetention(true)}
                className="px-2.5 py-1.5 rounded border border-amber-300 bg-amber-50 text-amber-900 font-semibold cursor-pointer mt-4"
              >
                Purge Expired
              </button>
            </div>
          </div>

          <div className="mb-2 flex items-center gap-1.5 text-[11px] text-slate-500">
            <Lock className="w-3.5 h-3.5" />
            <span>Audit records are append-only and cannot be edited or deleted through standard operations.</span>
          </div>

          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {loading ? 'Loading audit records...' : 'No audit records match the selected filters.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase">
                    <th className="py-2 px-2.5">Timestamp</th>
                    <th className="py-2 px-2.5">Category</th>
                    <th className="py-2 px-2.5">Action</th>
                    <th className="py-2 px-2.5">Description</th>
                    <th className="py-2 px-2.5">Actor</th>
                    <th className="py-2 px-2.5">Target Demo</th>
                    <th className="py-2 px-2.5">IP / Session</th>
                    <th className="py-2 px-2.5">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="py-2.5 px-2.5 whitespace-nowrap text-slate-600">
                        {new Date(log.timestamp).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-2.5 font-mono text-[10px] text-slate-700">
                        {log.category}
                      </td>
                      <td className="py-2.5 px-2.5 font-bold text-slate-900">{log.action}</td>
                      <td className="py-2.5 px-2.5 text-slate-700 max-w-xs">{log.description}</td>
                      <td className="py-2.5 px-2.5 text-slate-700">{log.actorName}</td>
                      <td className="py-2.5 px-2.5 font-semibold text-slate-800">
                        {log.targetUsername || '—'}
                      </td>
                      <td className="py-2.5 px-2.5 font-mono text-[10px] text-slate-500">
                        <div>{log.ipAddress || '—'}</div>
                        {log.sessionId && <div>{log.sessionId.slice(0, 12)}...</div>}
                      </td>
                      <td className="py-2.5 px-2.5">
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                            log.result === 'SUCCESS'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {log.result}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </WorkspacePanel>
      )}

      {/* CREATE DEMO USER MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-5">
            <h3 className="text-base font-bold text-slate-900 mb-1">Create Demo User Account</h3>
            <p className="text-xs text-slate-500 mb-4">
              Manually configure Demo User ID and password. No email address is required.
            </p>
            <form onSubmit={handleCreateAccount} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Demo User ID / Username *</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={48}
                    className="form-input w-full"
                    placeholder="e.g. demo_vro_01"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Display Label</label>
                  <input
                    type="text"
                    className="form-input w-full"
                    placeholder="e.g. Evaluator VRO 1"
                    value={newDisplayName}
                    onChange={(e) => setNewDisplayName(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Password (min 8 chars) *</label>
                  <div className="relative">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      className="form-input w-full pr-9"
                      placeholder="Enter secure password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-2.5 top-2.5 text-slate-500 cursor-pointer bg-transparent border-0"
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Account Status</label>
                  <select
                    className="form-input w-full"
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as DemoAccountStatus)}
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </div>
              </div>

              <div className="border border-slate-200 rounded-md p-3 bg-slate-50">
                <div className="font-bold text-slate-800 mb-2">Permitted VRO Workflow Features</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(Object.keys(DEMO_FEATURE_LABELS) as (keyof DemoFeaturePermissions)[]).map((key) => (
                    <label key={key} className="flex items-start gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newFeatures[key]}
                        onChange={(e) => setNewFeatures({ ...newFeatures, [key]: e.target.checked })}
                        className="mt-0.5"
                      />
                      <div>
                        <div className="font-semibold text-slate-800">{DEMO_FEATURE_LABELS[key].label}</div>
                        <div className="text-[10px] text-slate-500">{DEMO_FEATURE_LABELS[key].description}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded border border-slate-300 bg-white text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded bg-slate-900 text-white font-semibold cursor-pointer"
                >
                  {submitting ? 'Creating...' : 'Create Demo User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT DEMO USER & FEATURE RESTRICTIONS MODAL */}
      {editingAccount && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-5">
            <h3 className="text-base font-bold text-slate-900 mb-1">
              Edit Demo Account: {editingAccount.username}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Permission changes apply immediately to active sessions. Deactivating terminates all active sessions.
            </p>
            <form onSubmit={handleUpdateAccount} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Demo User ID</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={48}
                    className="form-input w-full"
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Display Label</label>
                  <input
                    type="text"
                    className="form-input w-full"
                    value={editDisplayName}
                    onChange={(e) => setEditDisplayName(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Reset Password (optional)</label>
                  <input
                    type="password"
                    minLength={8}
                    className="form-input w-full"
                    placeholder="Leave blank to keep existing"
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Account Status</label>
                  <select
                    className="form-input w-full"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as DemoAccountStatus)}
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </div>
              </div>

              <div className="border border-slate-200 rounded-md p-3 bg-slate-50">
                <div className="font-bold text-slate-800 mb-2">VRO Workflow Feature Restrictions</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(Object.keys(DEMO_FEATURE_LABELS) as (keyof DemoFeaturePermissions)[]).map((key) => (
                    <label key={key} className="flex items-start gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editFeatures[key]}
                        onChange={(e) => setEditFeatures({ ...editFeatures, [key]: e.target.checked })}
                        className="mt-0.5"
                      />
                      <div>
                        <div className="font-semibold text-slate-800">{DEMO_FEATURE_LABELS[key].label}</div>
                        <div className="text-[10px] text-slate-500">{DEMO_FEATURE_LABELS[key].description}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingAccount(null)}
                  className="px-4 py-2 rounded border border-slate-300 bg-white text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded bg-slate-900 text-white font-semibold cursor-pointer"
                >
                  {submitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
