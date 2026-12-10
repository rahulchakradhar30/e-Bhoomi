'use client';

import React, { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { WorkspaceHeader } from '@/components/workspace/WorkspaceHeader';
import { OfficerHierarchyDetailView } from '@/components/officers/OfficerHierarchyDetailView';
import { auth } from '@/lib/firebase/auth';
import { Trash2, X } from 'lucide-react';

export default function AdminOfficerDetailPage() {
  const params = useParams();
  const router = useRouter();
  const officerId = params.id as string;

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error('Not logged in');
      const token = await currentUser.getIdToken();

      const res = await fetch(`/api/admin/officers/${officerId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || 'Failed to delete');
      }
      router.push('/admin/officers');
    } catch (err: any) {
      alert(err.message);
      setDeleting(false);
      setDeleteModalOpen(false);
    }
  };

  return (
    <div className="space-y-4">
      <Breadcrumbs
        items={[
          { label: 'System Admin Console', href: '/admin/dashboard' },
          { label: 'Officer Directory', href: '/admin/officers' },
          { label: 'Officer Profile & Posting History' },
        ]}
      />
      <WorkspaceHeader
        title="OFFICER PROFILE, POSTING HISTORY & WORK DONE"
        subtitle="Present Posting, Deputation/Transfer Timeline & Digitized Tasks"
      />

      <OfficerHierarchyDetailView
        portalPrefix="/admin"
        allowPasswordReset
        adminActions={() => (
          <button
            type="button"
            onClick={() => setDeleteModalOpen(true)}
            className="gov-nav-btn"
            style={{
              width: '100%',
              justifyContent: 'center',
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#dc2626',
            }}
          >
            <Trash2 className="w-4 h-4" />
            <span>Revoke / Delete Officer</span>
          </button>
        )}
      />

      {deleteModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: 16,
          }}
        >
          <div style={{ backgroundColor: 'white', padding: 24, borderRadius: 12, width: 420, maxWidth: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0, color: '#dc2626', fontWeight: 700 }}>Confirm Officer Deletion</h3>
              <button type="button" onClick={() => setDeleteModalOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
            <p style={{ fontSize: '0.9rem', color: '#475569', marginBottom: 20 }}>
              This permanently revokes the officer&apos;s authentication account and directory profile. Existing audit logs and historical cases remain preserved.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                className="gov-nav-btn"
                style={{ backgroundColor: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="gov-nav-btn"
                style={{ backgroundColor: '#dc2626', color: '#ffffff' }}
              >
                {deleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
