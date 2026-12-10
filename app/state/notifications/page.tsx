import React from 'react';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { WorkspaceHeader } from '@/components/workspace/WorkspaceHeader';
import { NotificationHierarchyPanel } from '@/components/notifications/NotificationHierarchyPanel';

export default function StateNotificationsPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: 'State Workspace', href: '/state/dashboard' }, { label: 'Notifications' }]} />
      <WorkspaceHeader
        title="STATE NOTIFICATIONS BROADCAST"
        subtitle="State-Wide Policy Announcements & Notification Governance"
      />
      <NotificationHierarchyPanel />
    </div>
  );
}
