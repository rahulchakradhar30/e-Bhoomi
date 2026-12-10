import React from 'react';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { WorkspaceHeader } from '@/components/workspace/WorkspaceHeader';
import { NotificationHierarchyPanel } from '@/components/notifications/NotificationHierarchyPanel';

export default function AdminNotificationsPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: 'System Admin Console', href: '/admin/dashboard' }, { label: 'Notifications' }]} />
      <WorkspaceHeader
        title="SYSTEM NOTIFICATIONS & APPROVAL AUDIT"
        subtitle="Direct Broadcasts, Subordinate Approvals & Collector Verification Reasoning"
      />
      <NotificationHierarchyPanel />
    </div>
  );
}
