import React from 'react';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { WorkspaceHeader } from '@/components/workspace/WorkspaceHeader';
import { NotificationHierarchyPanel } from '@/components/notifications/NotificationHierarchyPanel';

export default function RdoNotificationsPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: 'RDO Workspace', href: '/rdo/dashboard' }, { label: 'Notifications' }]} />
      <WorkspaceHeader
        title="DIVISIONAL NOTIFICATIONS"
        subtitle="Submit Public Notifications for District Collector or Admin Approval"
      />
      <NotificationHierarchyPanel />
    </div>
  );
}
