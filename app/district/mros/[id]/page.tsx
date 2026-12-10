import React from 'react';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { WorkspaceHeader } from '@/components/workspace/WorkspaceHeader';
import { OfficerHierarchyDetailView } from '@/components/officers/OfficerHierarchyDetailView';

export default function DistrictMroDetailViewPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs
        items={[
          { label: 'District Workspace', href: '/district/dashboard' },
          { label: 'MRO / Tahsildars', href: '/district/mros' },
          { label: 'Officer Profile & Work History' },
        ]}
      />
      <WorkspaceHeader
        title="SUBORDINATE OFFICER PROFILE & WORK HISTORY"
        subtitle="District Collector Inspection — Present Posting, Transfer History & Credential Controls"
      />
      <OfficerHierarchyDetailView portalPrefix="/district" allowPasswordReset />
    </div>
  );
}
