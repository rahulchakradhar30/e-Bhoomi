import React from 'react';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { WorkspaceHeader } from '@/components/workspace/WorkspaceHeader';
import { OfficerHierarchyDetailView } from '@/components/officers/OfficerHierarchyDetailView';

export default function DistrictFieldOfficerDetailViewPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs
        items={[
          { label: 'District Workspace', href: '/district/dashboard' },
          { label: 'Field Officers', href: '/district/field-officers' },
          { label: 'Officer Profile & Work History' },
        ]}
      />
      <WorkspaceHeader
        title="SUBORDINATE FIELD OFFICER PROFILE & WORK HISTORY"
        subtitle="District Collector Inspection — Present Posting, Transfer History & Credential Controls"
      />
      <OfficerHierarchyDetailView portalPrefix="/district" allowPasswordReset />
    </div>
  );
}
