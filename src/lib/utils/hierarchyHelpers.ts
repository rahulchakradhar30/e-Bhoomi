import { OfficerProfile } from '@/types/officer';
import {
  getDistricts,
  getSubdistricts,
  getSachivalayams,
} from '@/services/administrativeDataService';
import { APP_CONFIG } from '@/config/appConfig';

export function getHierarchyRank(roleId?: string): number {
  switch (roleId) {
    case 'SYSTEM_ADMIN':
      return 0;
    case 'STATE_ADMIN':
      return 1;
    case 'DISTRICT_COLLECTOR':
    case 'DISTRICT_ADMIN':
    case 'DISTRICT_DEPUTY_COMMISSIONER':
      return 2;
    case 'RDO':
    case 'RDO_OFFICER':
    case 'AC_OFFICER':
      return 3;
    case 'MRO':
    case 'TAHSILDAR_MRO':
    case 'TAHSILDAR':
      return 4;
    case 'FIELD_OFFICER':
    case 'FIELD_VRO':
    case 'FIELD_VA':
      return 5;
    default:
      return 99;
  }
}

export function isOfficerInSubordinateScope(
  viewerRole: string | undefined,
  viewerProfile: OfficerProfile | null | undefined,
  target: OfficerProfile
): boolean {
  if (!viewerRole) return true;
  if (viewerRole === 'SYSTEM_ADMIN' || viewerRole === 'STATE_ADMIN') {
    return true;
  }

  const targetRank = getHierarchyRank(target.roleId);

  if (['DISTRICT_COLLECTOR', 'DISTRICT_ADMIN', 'DISTRICT_DEPUTY_COMMISSIONER'].includes(viewerRole)) {
    if (targetRank < 3 || targetRank > 5) return false;
    if (viewerProfile?.districtId && target.districtId && target.districtId !== viewerProfile.districtId) {
      return false;
    }
    return true;
  }

  if (['RDO', 'RDO_OFFICER', 'AC_OFFICER'].includes(viewerRole)) {
    if (targetRank < 4 || targetRank > 5) return false;
    if (viewerProfile?.districtId && target.districtId && target.districtId !== viewerProfile.districtId) {
      return false;
    }
    if (
      viewerProfile?.revenueDivisionId &&
      target.revenueDivisionId &&
      target.revenueDivisionId !== viewerProfile.revenueDivisionId
    ) {
      return false;
    }
    return true;
  }

  if (['MRO', 'TAHSILDAR_MRO', 'TAHSILDAR'].includes(viewerRole)) {
    if (targetRank !== 5) return false;
    const viewerMandal = viewerProfile?.mandalId || viewerProfile?.mandalOrTalukId;
    const targetMandal = target.mandalId || target.mandalOrTalukId;
    if (viewerMandal && targetMandal) {
      return viewerMandal === targetMandal;
    }
    if (viewerProfile?.districtId && target.districtId) {
      return viewerProfile.districtId === target.districtId;
    }
    return true;
  }

  return target.officerId === viewerProfile?.officerId;
}

export function resolvePostingLabels(posting: {
  stateId?: string;
  districtId?: string;
  mandalId?: string;
  mandalOrTalukId?: string;
  sachivalayamId?: string;
}): {
  districtName: string;
  mandalName: string;
  villageName: string;
} {
  const stCode = posting.stateId || APP_CONFIG.activeStateCode;
  const distCode = posting.districtId || '';
  const mandalCode = posting.mandalId || posting.mandalOrTalukId || '';
  const sachCode = posting.sachivalayamId || '';

  const districts = getDistricts(stCode);
  const districtObj = districts.find(
    (d) => d.district_code === distCode || d.display_code === distCode
  );
  const districtName = districtObj ? districtObj.name : distCode ? `District ${distCode}` : 'Unassigned';

  const subdistricts = distCode ? getSubdistricts(stCode, distCode) : [];
  const mandalObj = subdistricts.find((m) => m.subdistrict_code === mandalCode);
  const mandalName = mandalObj ? mandalObj.name : mandalCode ? `Mandal ${mandalCode}` : '';

  const sachivalayams = mandalCode ? getSachivalayams(mandalCode) : [];
  const sachObj = sachivalayams.find((s) => s.sachivalayam_code === sachCode);
  const villageName = sachObj ? sachObj.name : sachCode ? `Village ${sachCode}` : '';

  return { districtName, mandalName, villageName };
}
