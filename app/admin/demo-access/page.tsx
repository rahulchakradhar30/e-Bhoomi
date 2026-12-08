import React from 'react';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { WorkspaceHeader } from '@/components/workspace/WorkspaceHeader';
import { DemoAccessManager } from '@/components/admin/DemoAccessManager';

export default function AdminDemoAccessPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs
        items={[
          { label: 'System Admin Console', href: '/admin/dashboard' },
          { label: 'Demo User Access & Governance' },
        ]}
      />
      <WorkspaceHeader
        title="DEMO USER ACCESS, SESSION & AUDIT CONTROL"
        subtitle="Create and Manage Isolated Demo VRO Accounts, Feature Restrictions, Active Sessions, Approximate IP Locations & Audit Logs"
      />
      <DemoAccessManager />
    </div>
  );
}
