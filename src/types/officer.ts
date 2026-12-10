import { UserRole } from './role';

export type OfficerAccountStatus = 'ACTIVE' | 'INACTIVE' | 'TRANSFERRED' | 'SUSPENDED';

export type OfficerPostingStatus = 'REGULAR' | 'DEPUTATION' | 'TRANSFERRED';

export interface PostingHistoryEntry {
  postingId: string;
  districtId: string;
  revenueDivisionId?: string;
  mandalId?: string;
  sachivalayamId?: string;
  postingType: OfficerPostingStatus;
  fromDate: string;
  toDate: string;
  casesCompletedCount: number;
  casesDigitizedCount: number;
  remarks?: string;
}

export interface OfficerProfile {
  officerId: string;
  authUid: string;
  loginId?: string;
  name: string;
  designation: string;
  roleId: UserRole;
  stateId: string;
  districtId: string;
  revenueDivisionId?: string;
  mandalId?: string;
  mandalOrTalukId?: string;
  sachivalayamId?: string;
  assignedJurisdictionIds: string[];
  officialEmail: string;
  officialMobile: string;
  accountStatus: OfficerAccountStatus;
  isDeputation?: boolean;
  postingStatus?: OfficerPostingStatus;
  transferredAt?: string;
  postingHistory?: PostingHistoryEntry[];
  mustChangePassword: boolean;
  createdAt: string;
  updatedAt: string;
}
