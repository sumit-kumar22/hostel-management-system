import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BedDouble,
  Bell,
  Building2,
  CalendarClock,
  ClipboardCheck,
  CreditCard,
  FileBarChart2,
  FileCheck2,
  FileText,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  PhoneCall,
  QrCode,
  ReceiptIndianRupee,
  ScrollText,
  Settings,
  ShieldAlert,
  UserCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useAcademicYear } from '../context/AcademicYearContext';
import { useHmsVersion } from '../hooks/useHmsSubscription';
import { noticeService } from '../services/noticeService';
import { getDefaultRouteForRole, hasModuleAccess, ROLE_LABELS, ROLES } from '../utils/permissions';
import { formatDateTimeIST } from '../utils/formatters';
import { BrandLogo } from '../components/BrandLogo';
import { DemoBadge } from '../components/FormField';

export function AppLayout() {
  const { user, logout, switchRole, demoUsers } = useAuth();
  const { academicYear, setAcademicYear, academicYears } = useAcademicYear();
  const navigate = useNavigate();
  const version = useHmsVersion();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [quickSearch, setQuickSearch] = useState('');

  useEffect(() => {
    if (!user) return;
    noticeService.listNotificationsForUser(user.id).then(setNotifications);
  }, [user, version]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleRoleSwitch = async (e) => {
    const nextRole = e.target.value;
    const nextUser = await switchRole(nextRole);
    navigate(getDefaultRouteForRole(nextUser.role));
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (!quickSearch.trim()) return;
    if (hasModuleAccess(user.role, 'students') && user.role !== ROLES.STUDENT && user.role !== ROLES.GUARDIAN) {
      navigate(`/app/students?q=${encodeURIComponent(quickSearch.trim())}`);
    } else if (hasModuleAccess(user.role, 'complaints')) {
      navigate(`/app/complaints?q=${encodeURIComponent(quickSearch.trim())}`);
    }
    setQuickSearch('');
  };

  const navGroups = [
    {
      label: 'Overview',
      items: [
        {
          to: getDefaultRouteForRole(user?.role),
          label: 'Dashboard',
          icon: LayoutDashboard,
          visible: true,
        },
      ],
    },
    {
      label: 'People',
      items: [
        {
          to: '/app/students',
          label: user?.role === ROLES.GUARDIAN ? 'Ward Profile' : user?.role === ROLES.STUDENT ? 'My Profile' : 'Students',
          icon: Users,
          visible: hasModuleAccess(user?.role, 'students'),
        },
        {
          to: '/app/admissions',
          label: user?.role === ROLES.GUARDIAN ? 'Consents' : 'Admissions',
          icon: UserCheck,
          visible: hasModuleAccess(user?.role, 'admissions'),
        },
        {
          to: '/app/documents',
          label: 'Documents',
          icon: FileText,
          visible: [ROLES.SUPER_ADMIN, ROLES.HOSTEL_ADMIN, ROLES.STUDENT, ROLES.GUARDIAN].includes(user?.role),
        },
        {
          to: '/app/id-cards',
          label: 'Student ID Cards',
          icon: CreditCard,
          visible: [ROLES.SUPER_ADMIN, ROLES.HOSTEL_ADMIN].includes(user?.role),
        },
        {
          to: '/app/my-id-card',
          label: 'My Hostel ID Card',
          icon: CreditCard,
          visible: user?.role === ROLES.STUDENT,
        },
      ],
    },
    {
      label: 'Smart Gate Entry',
      items: [
        {
          to: '/app/security/dashboard',
          label: 'QR Gate Scanner',
          icon: QrCode,
          visible: [ROLES.SECURITY, ROLES.SUPER_ADMIN, ROLES.HOSTEL_ADMIN].includes(user?.role),
        },
        {
          to: '/app/security/reports',
          label: 'Gate Entry Reports',
          icon: FileBarChart2,
          visible: [ROLES.SECURITY, ROLES.SUPER_ADMIN, ROLES.HOSTEL_ADMIN, ROLES.WARDEN].includes(user?.role),
        },
      ],
    },
    {
      label: 'Rooms & Stay',
      items: [
        {
          to: '/app/structure',
          label: 'Hostel Structure',
          icon: Building2,
          visible: [ROLES.SUPER_ADMIN, ROLES.HOSTEL_ADMIN].includes(user?.role),
        },
        {
          to: '/app/rooms',
          label: user?.role === ROLES.STUDENT ? 'My Room & Beds' : 'Rooms & Beds',
          icon: BedDouble,
          visible: hasModuleAccess(user?.role, 'rooms'),
        },
        {
          to: '/app/allocations',
          label: user?.role === ROLES.STUDENT ? 'Transfer Request' : 'Allocations & Check-In/Out',
          icon: ClipboardCheck,
          visible: hasModuleAccess(user?.role, 'allocations'),
        },
      ],
    },
    {
      label: 'Daily Operations',
      items: [
        {
          to: '/app/complaints',
          label: 'Complaints & Maintenance',
          icon: Wrench,
          visible: hasModuleAccess(user?.role, 'complaints'),
        },
        {
          to: '/app/leave',
          label: user?.role === ROLES.GUARDIAN ? 'Leave Approvals' : 'Leave & Outpass',
          icon: CalendarClock,
          visible: hasModuleAccess(user?.role, 'leave'),
        },
        {
          to: '/app/notices',
          label: 'Notices',
          icon: Megaphone,
          visible: hasModuleAccess(user?.role, 'notices'),
        },
      ],
    },
    {
      label: 'Money',
      items: [
        {
          to: '/app/fees',
          label: 'Fees, Invoices & Receipts',
          icon: ReceiptIndianRupee,
          visible: hasModuleAccess(user?.role, 'fees'),
        },
      ],
    },
    {
      label: 'Safety & Support',
      items: [
        {
          to: '/app/emergency',
          label: 'Emergency Info',
          icon: ShieldAlert,
          visible: true,
        },
        {
          to: '/app/help',
          label: 'Help & Rules',
          icon: HelpCircle,
          visible: true,
        },
      ],
    },
    {
      label: 'Admin',
      items: [
        {
          to: '/app/staff',
          label: 'Staff & Roles',
          icon: FileCheck2,
          visible: hasModuleAccess(user?.role, 'staff'),
        },
        {
          to: '/app/reports',
          label: 'Reports & Exports',
          icon: FileBarChart2,
          visible: hasModuleAccess(user?.role, 'reports'),
        },
        {
          to: '/app/audit-logs',
          label: 'Audit Logs',
          icon: ScrollText,
          visible: hasModuleAccess(user?.role, 'auditLogs'),
        },
        {
          to: '/app/settings',
          label: 'Settings',
          icon: Settings,
          visible: true,
        },
      ],
    },
  ];

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <div
        className={`sidebar-backdrop ${mobileOpen ? 'visible' : ''}`}
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
      />

      <aside className={`sidebar ${sidebarCollapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
        <div className="sidebar-brand" style={{ justifyContent: sidebarCollapsed ? 'center' : 'flex-start' }}>
          <BrandLogo compact={sidebarCollapsed} height={44} />
          {mobileOpen && (
            <button
              type="button"
              className="icon-btn"
              style={{ marginLeft: 'auto' }}
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
            >
              <X size={16} />
            </button>
          )}
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          {navGroups.map((group) => {
            const visibleItems = group.items.filter((item) => item.visible);
            if (visibleItems.length === 0) return null;
            return (
              <div key={group.label} className="nav-group">
                {!sidebarCollapsed && <div className="nav-group-label">{group.label}</div>}
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                      onClick={() => setMobileOpen(false)}
                      title={sidebarCollapsed ? item.label : undefined}
                    >
                      <Icon size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
                      {!sidebarCollapsed && <span>{item.label}</span>}
                    </NavLink>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {!sidebarCollapsed && (
          <div className="sidebar-footer">
            <div className="help-card">
              <h4>Need Help?</h4>
              <p>24/7 Warden & Emergency 112 contacts available.</p>
              <div style={{ display: 'flex', gap: 6 }}>
                <Link to="/app/help" className="btn btn-secondary btn-sm" style={{ flex: 1 }}>
                  <PhoneCall size={13} aria-hidden="true" />
                  Support
                </Link>
                <Link to="/app/emergency" className="btn btn-danger btn-sm">
                  SOS
                </Link>
              </div>
            </div>
          </div>
        )}
      </aside>

      <div className={`app-main ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
        <div className="demo-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <DemoBadge text="Phase 1 Demo (Mock Data)" />
            <span>Release 1.0 MVP — All payments, approvals, and resets are simulated locally.</span>
          </div>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
            <span>Demo Role Switcher:</span>
            <select
              aria-label="Switch demo role"
              value={user?.role || ''}
              onChange={handleRoleSwitch}
              style={{
                padding: '3px 8px',
                borderRadius: 6,
                border: '1px solid #d97706',
                background: '#fff',
                fontSize: 12,
              }}
            >
              {demoUsers.map((du) => (
                <option key={du.role} value={du.role}>
                  {ROLE_LABELS[du.role]} ({du.name})
                </option>
              ))}
            </select>
          </label>
        </div>

        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-btn"
              aria-label="Toggle navigation sidebar"
              onClick={() => {
                if (window.innerWidth <= 960) {
                  setMobileOpen((prev) => !prev);
                } else {
                  setSidebarCollapsed((prev) => !prev);
                }
              }}
            >
              <Menu size={18} aria-hidden="true" />
            </button>

            <form onSubmit={handleSearchSubmit} style={{ display: 'flex', alignItems: 'center' }}>
              <input
                type="search"
                className="form-control"
                placeholder="Quick search student, room, ticket..."
                aria-label="Quick search"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                style={{ width: 230, maxWidth: '38vw', minHeight: 36 }}
              />
            </form>
          </div>

          <div className="topbar-right">
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-secondary)' }}>
              <span className="desktop-only">Academic Year</span>
              <select
                aria-label="Academic Year"
                className="form-control"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                style={{ width: 'auto', minHeight: 36, padding: '4px 10px' }}
              >
                {academicYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </label>

            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="icon-btn"
                aria-label={`Notifications (${unreadCount} unread)`}
                onClick={() => setNotifOpen((o) => !o)}
              >
                <Bell size={18} aria-hidden="true" />
                {unreadCount > 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: -4,
                      right: -4,
                      background: 'var(--color-danger)',
                      color: '#fff',
                      fontSize: 10,
                      fontWeight: 700,
                      width: 18,
                      height: 18,
                      borderRadius: '9999px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  role="region"
                  aria-label="Notifications panel"
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: 46,
                    width: 320,
                    maxWidth: '90vw',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-light)',
                    borderRadius: 'var(--radius-md)',
                    boxShadow: 'var(--shadow-lg)',
                    zIndex: 'var(--z-dropdown)',
                    padding: 12,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <strong>Notifications</strong>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNotifOpen(false)}>
                      Close
                    </button>
                  </div>
                  {notifications.length === 0 ? (
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '12px 0' }}>
                      No notifications right now.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 280, overflowY: 'auto' }}>
                      {notifications.map((n) => (
                        <div
                          key={n.id}
                          style={{
                            padding: 10,
                            borderRadius: 8,
                            background: n.read ? 'var(--bg-subtle)' : 'var(--color-primary-soft)',
                            border: '1px solid var(--border-light)',
                          }}
                        >
                          <div style={{ fontWeight: 600, fontSize: 13 }}>{n.title}</div>
                          <div style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '2px 0 6px' }}>
                            {n.message}
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--text-muted)' }}>
                            <span>{formatDateTimeIST(n.createdAt)}</span>
                            <div style={{ display: 'flex', gap: 8 }}>
                              {n.link && (
                                <Link to={n.link} onClick={() => setNotifOpen(false)}>
                                  View
                                </Link>
                              )}
                              {!n.read && (
                                <button
                                  type="button"
                                  style={{ background: 'none', border: 'none', color: 'var(--color-primary)', cursor: 'pointer', padding: 0, fontSize: 11 }}
                                  onClick={() => noticeService.markNotificationRead(n.id)}
                                >
                                  Mark read
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingLeft: 6, borderLeft: '1px solid var(--border-light)' }}>
              <div style={{ textAlign: 'right', lineHeight: 1.2 }}>
                <div style={{ fontWeight: 600, fontSize: 13 }}>{user?.name}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{ROLE_LABELS[user?.role]}</div>
              </div>
              <button
                type="button"
                className="icon-btn"
                title="Sign out"
                aria-label="Sign out"
                onClick={() => {
                  logout();
                  navigate('/login');
                }}
              >
                <LogOut size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        <main id="main-content" className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
