import React from 'react';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { WorkspaceHeader } from '@/components/workspace/WorkspaceHeader';
import { NotificationHierarchyPanel } from '@/components/notifications/NotificationHierarchyPanel';

export default function DistrictNotificationsPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: 'District Workspace', href: '/district/dashboard' }, { label: 'Notifications' }]} />
      <WorkspaceHeader
        title="DISTRICT NOTIFICATIONS & RDO APPROVALS"
        subtitle="Submit Collector Notifications (Admin Approval) & Approve RDO Notices with Reasoning"
      />
      <NotificationHierarchyPanel />
    </div>
  );
}
