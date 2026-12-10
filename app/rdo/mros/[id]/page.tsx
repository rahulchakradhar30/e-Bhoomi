import React from 'react';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { WorkspaceHeader } from '@/components/workspace/WorkspaceHeader';
import { OfficerHierarchyDetailView } from '@/components/officers/OfficerHierarchyDetailView';

export default function RdoMroDetailViewPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs
        items={[
          { label: 'RDO Workspace', href: '/rdo/dashboard' },
          { label: 'Tahsildars / MROs', href: '/rdo/mros' },
          { label: 'Officer Profile & Work History' },
        ]}
      />
      <WorkspaceHeader
        title="MRO / TAHSILDAR PROFILE & WORK HISTORY"
        subtitle="Revenue Divisional Officer Inspection — Present Posting & Mandal Activity"
      />
      <OfficerHierarchyDetailView portalPrefix="/rdo" />
    </div>
  );
}
