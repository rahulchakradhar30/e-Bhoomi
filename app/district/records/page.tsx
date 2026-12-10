import React from 'react';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { WorkspaceHeader } from '@/components/workspace/WorkspaceHeader';
import { PortalCasesRegistryView } from '@/components/cases/PortalCasesRegistryView';

export default function DistrictRecordsPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: 'District Workspace', href: '/district/dashboard' }, { label: 'District Records' }]} />
      <WorkspaceHeader
        title="DISTRICT LAND RECORDS & EDIT APPROVALS"
        subtitle="District Collector Inspection & MRO Edit Permission Governance"
      />
      <PortalCasesRegistryView
        portalPrefix="/district"
        panelTitle="DISTRICT DIGITIZED RECORDS REGISTRY"
        panelGuidance="Open any case to inspect VRO digitized data & photos, or approve/reject MRO edit requests."
        actionLabel="Inspect / Approve"
      />
    </div>
  );
}
