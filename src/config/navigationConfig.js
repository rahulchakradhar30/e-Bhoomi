/**
 * e-Bhoomi Role-Based Navigation & Contextual Header Configuration
 * Single source of truth for all role portals (Admin, State, District, RDO, MRO, Field Officer).
 */

export const ROLE_NAVIGATION_CONFIG = {
  FIELD_OFFICER: {
    appTitle: "FIELD / VILLAGE REVENUE PORTAL",
    contextLabel: "VILLAGE REVENUE OFFICER WORKSPACE",
    defaultUserName: "Village Revenue Officer",
    baseRoute: "/officer",
    navItems: [
      { label: "Dashboard", href: "/officer/dashboard", icon: "LayoutDashboard", featureKey: "dashboard" },
      { label: "New Digitization", href: "/officer/digitization/new", icon: "FilePlus", featureKey: "newDigitization" },
      { label: "AI Review Queue", href: "/officer/digitization/review", icon: "Sparkles", featureKey: "reviewQueue" },
      { label: "My Records", href: "/officer/records", icon: "FileText", featureKey: "historyArchive" },
      { label: "Digitization History", href: "/officer/history", icon: "History", featureKey: "historyArchive" },
      { label: "Pending Review", href: "/officer/review", icon: "Clock", featureKey: "reviewQueue" },
      { label: "Field Verification", href: "/officer/field-verification", icon: "MapPin", featureKey: "fieldVerification" },
      { label: "Corrections", href: "/officer/corrections", icon: "Edit3", featureKey: "reviewQueue" },
      { label: "Submitted Records", href: "/officer/submitted", icon: "CheckCircle", featureKey: "historyArchive" }
    ]
  },
  MRO: {
    appTitle: "MANDAL REVENUE ADMINISTRATION",
    contextLabel: "TAHSILDAR / MANDAL REVENUE OFFICER WORKSPACE",
    defaultUserName: "Mandal Revenue Officer",
    baseRoute: "/mro",
    navItems: [
      { label: "Dashboard", href: "/mro/dashboard", icon: "LayoutDashboard" },
      { label: "Field Officers", href: "/mro/field-officers", icon: "Users" },
      { label: "Villages", href: "/mro/villages", icon: "Building" },
      { label: "Pending Approvals", href: "/mro/approvals", icon: "FileCheck" },
      { label: "Corrections", href: "/mro/corrections", icon: "Edit3" },
      { label: "Field Verification", href: "/mro/field-verification", icon: "MapPin" },
      { label: "Reports", href: "/mro/reports", icon: "BarChart3" },
      { label: "Audit Log", href: "/mro/audit", icon: "History" }
    ]
  },
  RDO: {
    appTitle: "REVENUE DIVISION ADMINISTRATION",
    contextLabel: "REVENUE DIVISIONAL OFFICER WORKSPACE",
    defaultUserName: "Revenue Divisional Officer",
    baseRoute: "/rdo",
    navItems: [
      { label: "Dashboard", href: "/rdo/dashboard", icon: "LayoutDashboard" },
      { label: "Tahsildars / MROs", href: "/rdo/mros", icon: "Users" },
      { label: "Field Officers", href: "/rdo/field-officers", icon: "Users" },
      { label: "Division Cases", href: "/rdo/cases", icon: "FileCheck" },
      { label: "Notifications", href: "/rdo/notifications", icon: "Bell" },
      { label: "Reports", href: "/rdo/reports", icon: "BarChart3" },
      { label: "Audit Log", href: "/rdo/audit", icon: "History" }
    ]
  },
  DISTRICT: {
    appTitle: "DISTRICT LAND RECORD ADMINISTRATION",
    contextLabel: "DISTRICT COLLECTOR / DEPUTY COMMISSIONER WORKSPACE",
    defaultUserName: "District Collector & District Magistrate",
    baseRoute: "/district",
    navItems: [
      { label: "Dashboard", href: "/district/dashboard", icon: "LayoutDashboard" },
      { label: "MRO / Tahsildars", href: "/district/mros", icon: "Users" },
      { label: "Field Officers", href: "/district/field-officers", icon: "Users" },
      { label: "District Records", href: "/district/records", icon: "FileText" },
      { label: "Notifications", href: "/district/notifications", icon: "Bell" },
      { label: "Reports", href: "/district/reports", icon: "BarChart3" },
      { label: "Audit Log", href: "/district/audit", icon: "History" }
    ]
  },
  STATE: {
    appTitle: "STATE LAND RECORD ADMINISTRATION",
    contextLabel: "STATE LAND RECORDS AUTHORITY WORKSPACE",
    defaultUserName: "State Land Records Commissioner",
    baseRoute: "/state",
    navItems: [
      { label: "Dashboard", href: "/state/dashboard", icon: "LayoutDashboard" },
      { label: "Districts", href: "/state/districts", icon: "MapPin" },
      { label: "Revenue Divisions", href: "/state/rdo", icon: "Layers" },
      { label: "MRO / Tahsildars", href: "/state/mros", icon: "Users" },
      { label: "Field Officers", href: "/state/field-officers", icon: "Users" },
      { label: "Administrative Data", href: "/state/administrative-data", icon: "Database" },
      { label: "Notifications", href: "/state/notifications", icon: "Bell" },
      { label: "Reports", href: "/state/reports", icon: "BarChart3" },
      { label: "Audit Log", href: "/state/audit", icon: "History" },
      { label: "Settings", href: "/state/settings", icon: "Settings" }
    ]
  },
  SYSTEM_ADMIN: {
    appTitle: "SYSTEM ADMINISTRATION",
    contextLabel: "HIGH-SECURITY SYSTEM CONSOLE",
    defaultUserName: "System Administrator",
    baseRoute: "/admin",
    navItems: [
      { label: "Dashboard", href: "/admin/dashboard", icon: "LayoutDashboard" },
      { label: "Master Data", href: "/admin/master-data", icon: "Database" },
      { label: "Officer Directory", href: "/admin/officers", icon: "Users" },
      { label: "Provision Officer", href: "/admin/officers/create", icon: "UserPlus" },
      { label: "Transfer Officer", href: "/admin/officers/transfer", icon: "ArrowRightLeft" },
      { label: "Jurisdictions", href: "/admin/jurisdictions", icon: "MapPin" },
      { label: "Roles & Permissions", href: "/admin/roles", icon: "Shield" },
      { label: "Notifications", href: "/admin/notifications", icon: "Bell" },
      { label: "Audit Trail", href: "/admin/audit", icon: "History" },
      { label: "Demo Access", href: "/admin/demo-access", icon: "KeyRound" },
      { label: "Security", href: "/admin/security", icon: "Lock" },
      { label: "Settings", href: "/admin/settings", icon: "Settings" }
    ]
  }
};
