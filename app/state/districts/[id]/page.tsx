import React from 'react';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { WorkspaceHeader } from '@/components/workspace/WorkspaceHeader';
import { OfficerHierarchyDetailView } from '@/components/officers/OfficerHierarchyDetailView';

export default function StateDistrictOfficerDetailViewPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs
        items={[
          { label: 'State Workspace', href: '/state/dashboard' },
          { label: 'Revenue Divisions', href: '/state/rdo' },
          { label: 'Officer Profile & Work History' },
        ]}
      />
      <WorkspaceHeader
        title="DIVISIONAL / DISTRICT OFFICER PROFILE & WORK HISTORY"
        subtitle="State Authority Inspection — Present Posting & Transfer Timeline"
      />
      <OfficerHierarchyDetailView portalPrefix="/state" />
    </div>
  );
}
