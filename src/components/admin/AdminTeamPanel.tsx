import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  Clock,
  Cpu,
  Eye,
  Globe,
  KeyRound,
  LogOut,
  Monitor,
  Plus,
  RefreshCw,
  Shield,
  Smartphone,
  Tablet,
  Trash2,
  UserPlus,
  Wifi,
  X,
} from 'lucide-react';

export interface AdminDeviceSession {
  id: number;
  adminId: number;
  ipAddress: string;
  userAgent: string;
  deviceType: 'Desktop' | 'Mobile' | 'Tablet';
  browser: string;
  os: string;
  platform: string | null;
  screen: string | null;
  viewport: string | null;
  timezone: string | null;
  language: string | null;
  cores: number | null;
  memoryGb: number | null;
  touchSupport: boolean | null;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  isCurrentSession: boolean;
}

export interface AdminTeamMember {
  id: number;
  username: string | null;
  email: string;
  displayName: string;
  role: string;
  passwordCount: number;
  activeSessions: number;
  sessions?: AdminDeviceSession[];
  createdAt: string;
  canManage?: boolean;
  canDemoteOrDelete?: boolean;
}

interface AdminAuditEntry {
  id: number;
  action: string;
  actorId: string;
  details: Record<string, unknown> | null;
  createdAt: string;
}

function formatExactDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 15) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ${mins % 60}m ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function DeviceTypeIcon({ type, className = 'w-5 h-5' }: { type: string; className?: string }) {
  if (type === 'Mobile') return <Smartphone className={className} />;
  if (type === 'Tablet') return <Tablet className={className} />;
  return <Monitor className={className} />;
}

export function AdminTeamPanel({
  adminFetch,
  currentAdminId,
  notify,
}: {
  adminFetch: (url: string, options?: RequestInit) => Promise<Response>;
  currentAdminId?: number;
  notify: (kind: 'INFO' | 'SUCCESS' | 'ERROR', text: string) => void;
}) {
  const [members, setMembers] = useState<AdminTeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [revokingSessionId, setRevokingSessionId] = useState<number | null>(null);

  // Create new admin form
  const [showCreate, setShowCreate] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newRole, setNewRole] = useState<'ADMIN' | 'SUPER_ADMIN'>('ADMIN');
  const [newPassword, setNewPassword] = useState('');
  const [createBusy, setCreateBusy] = useState(false);

  // Password change modal
  const [pwTarget, setPwTarget] = useState<AdminTeamMember | null>(null);
  const [pwValue, setPwValue] = useState('');
  const [pwMode, setPwMode] = useState<'REPLACE' | 'APPEND'>('REPLACE');
  const [pwBusy, setPwBusy] = useState(false);

  // Confirm delete state
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // Account & Active Devices Inspector Modal (works for EVERY Admin and Super Admin)
  const [inspectedAdmin, setInspectedAdmin] = useState<AdminTeamMember | null>(null);
  const [inspectedSessions, setInspectedSessions] = useState<AdminDeviceSession[]>([]);
  const [inspectedLogs, setInspectedLogs] = useState<AdminAuditEntry[]>([]);
  const [inspectLoading, setInspectLoading] = useState(false);

  const loadTeam = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch('/api/admin/team');
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Could not load administrator team.');
        return;
      }
      const list: AdminTeamMember[] = Array.isArray(data.admins) ? data.admins : [];
      setMembers(list);
      setInspectedAdmin((prev) => {
        if (!prev) return prev;
        const refreshed = list.find((m) => m.id === prev.id);
        return refreshed || prev;
      });
    } catch {
      notify('ERROR', 'Network error while loading administrator team.');
    } finally {
      setLoading(false);
    }
  }, [adminFetch, notify]);

  const loadInspector = useCallback(
    async (member: AdminTeamMember) => {
      setInspectedAdmin(member);
      setInspectedSessions(member.sessions || []);
      setInspectLoading(true);
      try {
        const res = await adminFetch(`/api/admin/team/${member.id}/sessions`);
        const data = await res.json();
        if (!res.ok) {
          notify('ERROR', data.error || 'Could not load device details.');
          return;
        }
        if (data.admin) {
          setInspectedAdmin({
            ...member,
            ...data.admin,
            sessions: Array.isArray(data.sessions) ? data.sessions : [],
          });
        }
        setInspectedSessions(Array.isArray(data.sessions) ? data.sessions : []);
        setInspectedLogs(Array.isArray(data.recentActivity) ? data.recentActivity : []);
      } catch {
        notify('ERROR', 'Network error while loading device sessions.');
      } finally {
        setInspectLoading(false);
      }
    },
    [adminFetch, notify]
  );

  useEffect(() => {
    void loadTeam();
  }, [loadTeam]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!newUsername.trim() || !newDisplayName.trim() || newPassword.length < 8) {
      notify('ERROR', 'Enter username, display name, and a password of at least 8 characters.');
      return;
    }
    setCreateBusy(true);
    try {
      const res = await adminFetch('/api/admin/team', {
        method: 'POST',
        body: JSON.stringify({
          username: newUsername.trim().toLowerCase(),
          displayName: newDisplayName.trim(),
          role: newRole,
          password: newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Failed to create administrator.');
        return;
      }
      notify('SUCCESS', `Created ${newRole === 'SUPER_ADMIN' ? 'S Admin' : 'Admin'} @${data.admin.username}.`);
      setNewUsername('');
      setNewDisplayName('');
      setNewPassword('');
      setNewRole('ADMIN');
      setShowCreate(false);
      await loadTeam();
    } catch {
      notify('ERROR', 'Network error while creating administrator.');
    } finally {
      setCreateBusy(false);
    }
  };

  const handleToggleRole = async (member: AdminTeamMember) => {
    const nextRole = member.role === 'SUPER_ADMIN' ? 'ADMIN' : 'SUPER_ADMIN';
    setBusyId(member.id);
    try {
      const res = await adminFetch(`/api/admin/team/${member.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Failed to change role.');
        return;
      }
      notify('SUCCESS', `${member.displayName} is now ${nextRole === 'SUPER_ADMIN' ? 'S ADMIN' : 'ADMIN'}.`);
      await loadTeam();
      if (inspectedAdmin?.id === member.id) {
        await loadInspector({ ...member, role: nextRole });
      }
    } catch {
      notify('ERROR', 'Network error while updating role.');
    } finally {
      setBusyId(null);
    }
  };

  const handleLogoutSingleDevice = async (adminId: number, session: AdminDeviceSession) => {
    setRevokingSessionId(session.id);
    try {
      const res = await adminFetch(`/api/admin/team/${adminId}/sessions/${session.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Failed to log out device.');
        return;
      }
      notify('SUCCESS', data.message || `Logged out device #${session.id}.`);
      setInspectedSessions((prev) => prev.filter((s) => s.id !== session.id));
      await loadTeam();
      if (inspectedAdmin && inspectedAdmin.id === adminId && !data.loggedOutSelf) {
        await loadInspector(inspectedAdmin);
      }
    } catch {
      notify('ERROR', 'Network error while logging out device.');
    } finally {
      setRevokingSessionId(null);
    }
  };

  const handleSignOutAllDevices = async (member: AdminTeamMember, excludeCurrent = false) => {
    setBusyId(member.id);
    try {
      const res = await adminFetch(`/api/admin/team/${member.id}/revoke-sessions`, {
        method: 'POST',
        body: JSON.stringify({ excludeCurrent }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Failed to sign out devices.');
        return;
      }
      notify('SUCCESS', data.message || `Signed out devices for ${member.displayName}.`);
      await loadTeam();
      if (inspectedAdmin?.id === member.id) {
        await loadInspector(member);
      }
    } catch {
      notify('ERROR', 'Network error while signing out devices.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (member: AdminTeamMember) => {
    setBusyId(member.id);
    try {
      const res = await adminFetch(`/api/admin/team/${member.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Failed to delete administrator.');
        return;
      }
      notify('SUCCESS', `Removed administrator @${data.deletedUsername}.`);
      setConfirmDeleteId(null);
      if (inspectedAdmin?.id === member.id) {
        setInspectedAdmin(null);
      }
      await loadTeam();
    } catch {
      notify('ERROR', 'Network error while deleting administrator.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSavePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!pwTarget || pwValue.length < 8) {
      notify('ERROR', 'Password must be at least 8 characters.');
      return;
    }
    setPwBusy(true);
    try {
      const res = await adminFetch(`/api/admin/team/${pwTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ password: pwValue, passwordMode: pwMode }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('ERROR', data.error || 'Failed to update password.');
        return;
      }
      notify(
        'SUCCESS',
        pwMode === 'REPLACE'
          ? `Replaced password for @${pwTarget.username || pwTarget.email}.`
          : `Added extra password for @${pwTarget.username || pwTarget.email} (${data.admin?.passwordCount ?? 1} active).`
      );
      const updatedId = pwTarget.id;
      setPwTarget(null);
      setPwValue('');
      await loadTeam();
      if (inspectedAdmin?.id === updatedId) {
        await loadInspector(inspectedAdmin);
      }
    } catch {
      notify('ERROR', 'Network error while updating password.');
    } finally {
      setPwBusy(false);
    }
  };

  const sAdmins = members.filter((m) => m.role === 'SUPER_ADMIN');
  const standardAdmins = members.filter((m) => m.role !== 'SUPER_ADMIN');
  const orderedMembers = [...sAdmins, ...standardAdmins];
  const activeAccountCount = members.reduce((sum, m) => sum + (m.activeSessions > 0 ? 1 : 0), 0);
  const totalActiveDevices = members.reduce((sum, m) => sum + m.activeSessions, 0);

  return (
    <div className="space-y-6">
      {/* Header + Summary */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#FFB800] flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5" />
            <span>ADMIN COMMAND // TEAM, DEVICES &amp; ACCESS CONTROL</span>
          </div>
          <h2 className="font-display text-xl font-bold text-[#F5F8FC] mt-1">
            Administrator Roster &amp; Active Device Sessions
          </h2>
          <p className="text-xs text-[#B8C4D4] mt-0.5">
            Click any S Admin or Admin to inspect every logged-in device, IP, browser, OS, hardware specs, and remotely log out individual devices.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadTeam()}
            className="px-3.5 py-2 rounded-lg bg-[#020408] border border-[#212B3B] hover:border-[#00F0FF] text-xs font-medium text-[#F5F8FC] inline-flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="px-4 py-2 rounded-lg bg-[#00F0FF] text-[#020408] hover:bg-[#35D9FF] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{showCreate ? 'Close Form' : 'Add Administrator'}</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#020408] border border-[#FFB800]/30 rounded-xl p-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#FFB800]">S ADMINS</div>
          <div className="font-mono text-2xl font-bold text-white mt-1 tabular-nums">{sAdmins.length}</div>
          <div className="text-xs text-[#B8C4D4] mt-0.5">Full Root Command · X-Ray · Device Control</div>
        </div>
        <div className="bg-[#020408] border border-[#00F0FF]/25 rounded-xl p-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#35D9FF]">ADMINS</div>
          <div className="font-mono text-2xl font-bold text-white mt-1 tabular-nums">{standardAdmins.length}</div>
          <div className="text-xs text-[#B8C4D4] mt-0.5">Full Ops · Question Sets · No X-Ray</div>
        </div>
        <div className="bg-[#020408] border border-[#00FF9D]/25 rounded-xl p-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#00FF9D]">LOGGED-IN DEVICES</div>
          <div className="font-mono text-2xl font-bold text-white mt-1 tabular-nums">
            {totalActiveDevices}{' '}
            <span className="text-xs font-normal text-[#B8C4D4]">
              across {activeAccountCount} {activeAccountCount === 1 ? 'account' : 'accounts'}
            </span>
          </div>
          <div className="text-xs text-[#B8C4D4] mt-0.5">Dual login enabled · Click any row to inspect &amp; kick devices</div>
        </div>
      </div>

      {/* Create New Admin Form */}
      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="bg-[#020408] border border-[#00F0FF]/35 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="font-display text-base font-bold text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#35D9FF]" />
              <span>Create New Administrator Account</span>
            </div>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="text-[#B8C4D4] hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-[#F5F8FC] mb-1">Full Name</label>
              <input
                required
                value={newDisplayName}
                onChange={(e) => setNewDisplayName(e.target.value)}
                placeholder="e.g. Rohan Verma"
                className="w-full px-3 py-2 rounded-lg bg-[#020408] border border-[#212B3B] text-sm text-white focus:outline-none focus:border-[#00F0FF]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#F5F8FC] mb-1">Username</label>
              <input
                required
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))}
                placeholder="e.g. rohanverma"
                className="w-full px-3 py-2 rounded-lg bg-[#020408] border border-[#212B3B] font-mono text-sm text-white focus:outline-none focus:border-[#00F0FF]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#F5F8FC] mb-1">Tier / Clearance</label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as 'ADMIN' | 'SUPER_ADMIN')}
                className="w-full px-3 py-2 rounded-lg bg-[#020408] border border-[#212B3B] text-sm text-white focus:outline-none focus:border-[#00F0FF]"
              >
                <option value="ADMIN">ADMIN (Standard · No X-Ray)</option>
                <option value="SUPER_ADMIN">S ADMIN (Full Root Command)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#F5F8FC] mb-1">Initial Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 characters"
                className="w-full px-3 py-2 rounded-lg bg-[#020408] border border-[#212B3B] text-sm text-white focus:outline-none focus:border-[#00F0FF]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 rounded-lg bg-[#070A11] border border-[#212B3B] text-xs font-semibold text-[#F5F8FC]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createBusy}
              className="px-4 py-2 rounded-lg bg-[#00F0FF] text-[#020408] hover:bg-[#35D9FF] text-xs font-bold disabled:opacity-50"
            >
              {createBusy ? 'Creating...' : 'Create Account'}
            </button>
          </div>
        </form>
      )}

      {/* Team Table — S Admins strictly above Admins; ONLY a subtle tiny 's' prefix marks S Admins */}
      <div className="bg-[#020408] border border-[#212B3B] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#020408] border-b border-[#212B3B] text-xs text-[#B8C4D4]">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Administrator</th>
                <th className="text-left px-4 py-3 font-medium">Username</th>
                <th className="text-left px-4 py-3 font-medium">Active Devices</th>
                <th className="text-right px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#070A11]">
              {loading && orderedMembers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-xs text-[#B8C4D4]">
                    Loading administrator roster...
                  </td>
                </tr>
              ) : (
                orderedMembers.map((m) => {
                  const isSelf = m.id === currentAdminId;
                  const isSuper = m.role === 'SUPER_ADMIN';
                  const canManage = m.canManage !== false;
                  const canDemoteOrDelete = m.canDemoteOrDelete !== false;
                  const isBusy = busyId === m.id;
                  const primaryDevice = m.sessions?.[0] || null;
                  return (
                    <tr
                      key={m.id}
                      onClick={() => void loadInspector(m)}
                      className="hover:bg-[#070A11] transition-colors cursor-pointer group"
                      title={`Click to open ${m.displayName} and inspect logged-in devices`}
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#F5F8FC] group-hover:text-[#35D9FF] transition-colors flex items-center gap-2">
                          <span className="inline-flex items-baseline">
                            {isSuper && (
                              <span
                                className="font-mono text-[9px] leading-none text-[#FFB800]/85 mr-1 align-super select-none"
                                aria-label="S Admin"
                              >
                                s
                              </span>
                            )}
                            <span>{m.displayName}</span>
                          </span>
                          {isSelf && (
                            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#00F0FF]/15 border border-[#00F0FF]/40 text-[#35D9FF]">
                              YOU
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-[#B8C4D4]">{m.email}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#35D9FF]">
                        {m.username ? `@${m.username}` : '—'}
                        <div className="text-[10px] text-[#B8C4D4] mt-0.5">
                          {m.passwordCount} {m.passwordCount === 1 ? 'password' : 'passwords'}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        {m.activeSessions > 0 ? (
                          <div className="space-y-0.5">
                            <div className="text-[#00FF9D] font-semibold flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-[#00FF9D] shadow-[0_0_22px_rgba(0,240,255,0.22)]" />
                              <span>
                                {m.activeSessions} {m.activeSessions === 1 ? 'Device' : 'Devices'} Online
                              </span>
                            </div>
                            {primaryDevice && (
                              <div className="text-[10px] text-[#B8C4D4] truncate max-w-[210px]">
                                {primaryDevice.browser} · {primaryDevice.os}
                                {m.activeSessions > 1 ? ` +${m.activeSessions - 1} more` : ''}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#B8C4D4]">○ No active devices</span>
                        )}
                      </td>
                      <td
                        className="px-4 py-3 text-right whitespace-nowrap space-x-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => void loadInspector(m)}
                          className={`px-2.5 py-1.5 rounded-md border text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                            m.activeSessions > 0
                              ? 'bg-[#00FF9D]/12 border-[#00FF9D]/45 text-[#00FF9D] hover:brightness-110/22'
                              : 'bg-[#020408] border-[#212B3B] hover:border-[#00F0FF] text-[#F5F8FC] hover:text-[#35D9FF]'
                          }`}
                          title="Open administrator profile & active devices"
                        >
                          <Eye className="w-3 h-3" /> Open ({m.activeSessions})
                        </button>

                        {canManage && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setPwTarget(m);
                              setPwValue('');
                              setPwMode('REPLACE');
                            }}
                            className="px-2.5 py-1.5 rounded-md bg-[#020408] border border-[#212B3B] hover:border-[#00F0FF] text-xs text-[#F5F8FC] hover:text-[#35D9FF] inline-flex items-center gap-1 transition-colors disabled:opacity-50"
                          >
                            <KeyRound className="w-3 h-3" /> Password
                          </button>
                        )}

                        {!isSelf && canDemoteOrDelete && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleRole(m)}
                            className="px-2.5 py-1.5 rounded-md bg-[#020408] border border-[#212B3B] hover:border-[#FFB800] text-xs text-[#F5F8FC] hover:text-[#FFB800] inline-flex items-center gap-1 transition-colors disabled:opacity-50"
                          >
                            {isSuper ? 'Demote' : 'Promote'}
                          </button>
                        )}

                        {!isSelf &&
                          canDemoteOrDelete &&
                          (confirmDeleteId === m.id ? (
                            <span className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDelete(m)}
                                className="px-2.5 py-1.5 rounded-md bg-[#FF2A5F] text-white text-xs font-bold"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1.5 rounded-md bg-white/[0.08] text-xs text-[#F5F8FC]"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteId(m.id)}
                              className="px-2.5 py-1.5 rounded-md bg-[#020408] border border-[#212B3B] hover:border-[#FF2A5F] text-xs text-[#B8C4D4] hover:text-[#FF2A5F] inline-flex items-center transition-colors disabled:opacity-50"
                              title="Remove administrator"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ))}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ====================================================================
          OPENED ADMIN / SUPER ADMIN INSPECTOR MODAL (ALL DEVICES + DETAILS)
          ==================================================================== */}
      {inspectedAdmin && (
        <div
          className="fixed inset-0 z-50 bg-[#020408]/88 flex items-center justify-center p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={`Inspect ${inspectedAdmin.displayName}`}
          onClick={() => setInspectedAdmin(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[90vh] bg-[#020408] border border-[#212B3B] rounded-2xl shadow-[0_0_22px_rgba(0,240,255,0.22)] flex flex-col overflow-hidden"
          >
            {/* Top Header Bar */}
            <div className="px-6 py-5 border-b border-[#212B3B] bg-[#020408] flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-[#35D9FF]">
                    @{inspectedAdmin.username || inspectedAdmin.email}
                  </span>
                  {inspectedAdmin.id === currentAdminId && (
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#00FF9D]/15 border border-[#00FF9D]/40 text-[#00FF9D]">
                      YOUR ACCOUNT
                    </span>
                  )}
                </div>
                <h3 className="font-display text-2xl font-bold text-white leading-tight inline-flex items-baseline">
                  {inspectedAdmin.role === 'SUPER_ADMIN' && (
                    <span className="font-mono text-[10px] leading-none text-[#FFB800]/85 mr-1 align-super select-none">
                      s
                    </span>
                  )}
                  <span>{inspectedAdmin.displayName}</span>
                </h3>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-[#B8C4D4]">
                  <span>ID #{inspectedAdmin.id}</span>
                  <span>{inspectedAdmin.email}</span>
                  <span>
                    {inspectedAdmin.passwordCount}{' '}
                    {inspectedAdmin.passwordCount === 1 ? 'Active Password' : 'Active Passwords'}
                  </span>
                  <span>Joined {formatExactDateTime(inspectedAdmin.createdAt)}</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadInspector(inspectedAdmin)}
                  className="px-3 py-2 rounded-lg bg-[#070A11] border border-[#212B3B] hover:border-[#00F0FF] text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${inspectLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectedAdmin(null)}
                  className="p-2 rounded-lg bg-[#070A11] border border-[#212B3B] hover:border-white/40 text-[#F5F8FC] hover:text-white transition-colors"
                  aria-label="Close inspector"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Quick Account Action Bar */}
            <div className="px-6 py-3 bg-[#020408] border-b border-[#070A11] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-mono">
                <Wifi className={`w-4 h-4 ${inspectedSessions.length > 0 ? 'text-[#00FF9D]' : 'text-[#B8C4D4]'}`} />
                <span className="text-white font-semibold">
                  {inspectedSessions.length} Active {inspectedSessions.length === 1 ? 'Device' : 'Devices'}
                </span>
                <span className="text-[#B8C4D4]">· Real-time PostgreSQL session records</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {inspectedAdmin.canManage !== false && (
                  <button
                    type="button"
                    onClick={() => {
                      setPwTarget(inspectedAdmin);
                      setPwValue('');
                      setPwMode('REPLACE');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#070A11] border border-[#212B3B] hover:border-[#00F0FF] text-xs font-semibold text-[#F5F8FC] hover:text-[#35D9FF] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <KeyRound className="w-3.5 h-3.5" /> Change Password
                  </button>
                )}

                {inspectedAdmin.id !== currentAdminId && inspectedAdmin.canDemoteOrDelete !== false && (
                  <button
                    type="button"
                    disabled={busyId === inspectedAdmin.id}
                    onClick={() => void handleToggleRole(inspectedAdmin)}
                    className="px-3 py-1.5 rounded-lg bg-[#070A11] border border-[#212B3B] hover:border-[#FFB800] text-xs font-semibold text-[#F5F8FC] hover:text-[#FFB800] inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    {inspectedAdmin.role === 'SUPER_ADMIN' ? 'Demote to Admin' : 'Promote to S Admin'}
                  </button>
                )}

                {inspectedSessions.length > 0 && inspectedAdmin.canManage !== false && (
                  <button
                    type="button"
                    disabled={busyId === inspectedAdmin.id}
                    onClick={() =>
                      void handleSignOutAllDevices(
                        inspectedAdmin,
                        inspectedAdmin.id === currentAdminId
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-[#FF2A5F]/15 border border-[#FF2A5F]/55 hover:bg-[#FF2A5F]/28 text-xs font-bold text-[#F5F8FC] inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>
                      {inspectedAdmin.id === currentAdminId
                        ? 'Log Out All Other Devices'
                        : 'Log Out All Devices'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable Body: Active Devices + Recent Activity */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Active Devices Cards */}
              <div className="space-y-3">
                <div className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#35D9FF]">
                  Logged-In Devices &amp; Telemetry ({inspectedSessions.length})
                </div>

                {inspectLoading && inspectedSessions.length === 0 ? (
                  <div className="rounded-xl bg-[#020408] border border-[#212B3B] p-8 text-center text-xs font-mono text-[#B8C4D4]">
                    Loading active device telemetry...
                  </div>
                ) : inspectedSessions.length === 0 ? (
                  <div className="rounded-xl bg-[#020408] border border-[#212B3B] p-8 text-center space-y-1.5">
                    <div className="text-sm font-semibold text-white">No Active Logged-In Devices</div>
                    <div className="text-xs text-[#B8C4D4]">
                      {inspectedAdmin.displayName} is not currently signed in on any device.
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {inspectedSessions.map((sess) => {
                      const isRevoking = revokingSessionId === sess.id;
                      return (
                        <div
                          key={sess.id}
                          className={`rounded-xl border p-4 sm:p-5 space-y-4 transition-colors ${
                            sess.isCurrentSession
                              ? 'bg-[#020408] border-[#00F0FF]/45 shadow-[0_0_22px_rgba(0,240,255,0.22)]'
                              : 'bg-[#020408] border-[#212B3B]'
                          }`}
                        >
                          {/* Device Card Header */}
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-start gap-3">
                              <div
                                className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 ${
                                  sess.isCurrentSession
                                    ? 'bg-[#00F0FF]/15 border-[#00F0FF]/50 text-[#35D9FF]'
                                    : 'bg-[#070A11] border-[#212B3B] text-[#35D9FF]'
                                }`}
                              >
                                <DeviceTypeIcon type={sess.deviceType} className="w-5 h-5" />
                              </div>
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-display text-base font-bold text-white">
                                    {sess.browser} on {sess.os}
                                  </span>
                                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white/[0.06] border border-white/[0.12] text-[#35D9FF]">
                                    {sess.deviceType}
                                  </span>
                                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#00FF9D]/12 border border-[#00FF9D]/35 text-[#00FF9D]">
                                    SESSION #{sess.id}
                                  </span>
                                  {sess.isCurrentSession && (
                                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#00F0FF]/18 border border-[#00F0FF]/55 text-[#35D9FF] font-bold">
                                      THIS DEVICE
                                    </span>
                                  )}
                                </div>
                                <div className="font-mono text-xs text-[#B8C4D4] mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                                  <span className="text-[#F5F8FC]">IP: {sess.ipAddress}</span>
                                  <span>· Last active {formatRelativeTime(sess.lastSeenAt)}</span>
                                  <span>· Signed in {formatRelativeTime(sess.createdAt)}</span>
                                </div>
                              </div>
                            </div>

                            {inspectedAdmin.canManage !== false && (
                              <button
                                type="button"
                                disabled={isRevoking}
                                onClick={() => void handleLogoutSingleDevice(inspectedAdmin.id, sess)}
                                className="px-3.5 py-2 rounded-lg bg-[#FF2A5F]/16 border border-[#FF2A5F]/60 hover:bg-[#FF2A5F] text-[#F5F8FC] hover:text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 shrink-0"
                              >
                                <LogOut className="w-3.5 h-3.5" />
                                <span>
                                  {isRevoking
                                    ? 'Logging Out...'
                                    : sess.isCurrentSession
                                      ? 'Log Out This Device'
                                      : 'Log Out Device'}
                                </span>
                              </button>
                            )}
                          </div>

                          {/* Complete Device Metadata Grid */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                            <div className="rounded-lg bg-[#020408] border border-white/[0.06] px-3 py-2">
                              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#B8C4D4] flex items-center gap-1">
                                <Globe className="w-3 h-3 text-[#35D9FF]" /> IP Address &amp; Network
                              </div>
                              <div className="font-mono text-[#F5F8FC] mt-0.5 break-all">{sess.ipAddress}</div>
                            </div>

                            <div className="rounded-lg bg-[#020408] border border-white/[0.06] px-3 py-2">
                              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#B8C4D4] flex items-center gap-1">
                                <Monitor className="w-3 h-3 text-[#35D9FF]" /> Browser &amp; OS
                              </div>
                              <div className="text-[#F5F8FC] mt-0.5">
                                {sess.browser} · {sess.os}
                              </div>
                            </div>

                            <div className="rounded-lg bg-[#020408] border border-white/[0.06] px-3 py-2">
                              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#B8C4D4] flex items-center gap-1">
                                <Cpu className="w-3 h-3 text-[#35D9FF]" /> Hardware &amp; Platform
                              </div>
                              <div className="font-mono text-[#F5F8FC] mt-0.5">
                                {[
                                  sess.platform || sess.deviceType,
                                  sess.cores ? `${sess.cores} cores` : null,
                                  sess.memoryGb ? `${sess.memoryGb} GB RAM` : null,
                                  sess.touchSupport !== null ? (sess.touchSupport ? 'Touch' : 'No Touch') : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            </div>

                            <div className="rounded-lg bg-[#020408] border border-white/[0.06] px-3 py-2">
                              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#B8C4D4]">
                                Screen &amp; Viewport
                              </div>
                              <div className="font-mono text-[#F5F8FC] mt-0.5">
                                {sess.screen || '—'}
                                {sess.viewport ? ` · View ${sess.viewport}` : ''}
                              </div>
                            </div>

                            <div className="rounded-lg bg-[#020408] border border-white/[0.06] px-3 py-2">
                              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#B8C4D4]">
                                Timezone &amp; Locale
                              </div>
                              <div className="font-mono text-[#F5F8FC] mt-0.5">
                                {sess.timezone || '—'}
                                {sess.language ? ` · ${sess.language}` : ''}
                              </div>
                            </div>

                            <div className="rounded-lg bg-[#020408] border border-white/[0.06] px-3 py-2">
                              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#B8C4D4] flex items-center gap-1">
                                <Clock className="w-3 h-3 text-[#00FF9D]" /> Session Timeline
                              </div>
                              <div className="font-mono text-[11px] text-[#F5F8FC] mt-0.5 space-y-0.5">
                                <div>In: {formatExactDateTime(sess.createdAt)}</div>
                                <div>Seen: {formatExactDateTime(sess.lastSeenAt)}</div>
                                <div className="text-[#B8C4D4]">Exp: {formatExactDateTime(sess.expiresAt)}</div>
                              </div>
                            </div>
                          </div>

                          {/* Raw User-Agent */}
                          <div className="rounded-lg bg-[#020408] border border-white/[0.06] px-3 py-2">
                            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#B8C4D4] mb-0.5">
                              Raw User-Agent Signature
                            </div>
                            <div className="font-mono text-[11px] text-[#B8C4D4] break-all leading-relaxed">
                              {sess.userAgent}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Recent Login & Security Audit History */}
              <div className="space-y-3">
                <div className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#FFB800] flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5" />
                  <span>Recent Account Activity &amp; Login Trail</span>
                </div>

                {inspectedLogs.length === 0 ? (
                  <div className="rounded-xl bg-[#020408] border border-[#212B3B] p-4 text-xs font-mono text-[#B8C4D4]">
                    No recorded login or administrative security events yet for this account.
                  </div>
                ) : (
                  <div className="rounded-xl bg-[#020408] border border-[#212B3B] divide-y divide-white/[0.05] overflow-hidden">
                    {inspectedLogs.map((log) => {
                      const d = log.details || {};
                      const metaParts = [
                        typeof d.ipAddress === 'string' ? `IP ${d.ipAddress}` : null,
                        typeof d.browser === 'string' ? d.browser : null,
                        typeof d.os === 'string' ? d.os : null,
                        typeof d.sessionId === 'number' ? `Session #${d.sessionId}` : null,
                      ].filter(Boolean);
                      const isDanger = log.action.includes('FAILED') || log.action.includes('LOGGED_OUT') || log.action.includes('REVOKED');
                      return (
                        <div
                          key={log.id}
                          className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                isDanger
                                  ? 'bg-[#FF2A5F]/15 text-[#FF2A5F] border border-[#FF2A5F]/35'
                                  : 'bg-[#00FF9D]/12 text-[#00FF9D] border border-[#00FF9D]/30'
                              }`}
                            >
                              {log.action}
                            </span>
                            {metaParts.length > 0 && (
                              <span className="text-[#35D9FF]">{metaParts.join(' · ')}</span>
                            )}
                            <span className="text-[#B8C4D4]">by {log.actorId}</span>
                          </div>
                          <span className="text-[#B8C4D4] text-[11px]">
                            {formatExactDateTime(log.createdAt)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Password Update Modal */}
      {pwTarget && (
        <div
          className="fixed inset-0 z-[60] bg-[#020408]/85 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPwTarget(null)}
        >
          <form
            onSubmit={handleSavePassword}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#020408] border border-[#212B3B] rounded-xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#35D9FF]" />
                <span>Update Password — {pwTarget.displayName}</span>
              </h3>
              <button type="button" onClick={() => setPwTarget(null)} className="text-[#B8C4D4] hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-xs font-mono text-[#B8C4D4]">
              Account: <span className="text-[#35D9FF]">@{pwTarget.username || pwTarget.email}</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPwMode('REPLACE')}
                className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                  pwMode === 'REPLACE'
                    ? 'bg-[#00F0FF]/15 border-[#00F0FF] text-[#35D9FF]'
                    : 'bg-[#020408] border-[#212B3B] text-[#B8C4D4]'
                }`}
              >
                Replace Password
              </button>
              <button
                type="button"
                onClick={() => setPwMode('APPEND')}
                className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                  pwMode === 'APPEND'
                    ? 'bg-[#00F0FF]/15 border-[#00F0FF] text-[#35D9FF]'
                    : 'bg-[#020408] border-[#212B3B] text-[#B8C4D4]'
                }`}
              >
                Add Extra Password
              </button>
            </div>

            <div>
              <label className="block text-xs text-[#F5F8FC] mb-1">New Password (min 8 characters)</label>
              <input
                type="password"
                required
                minLength={8}
                autoFocus
                value={pwValue}
                onChange={(e) => setPwValue(e.target.value)}
                placeholder="Enter strong password"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#020408] border border-[#212B3B] text-sm text-white focus:outline-none focus:border-[#00F0FF]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPwTarget(null)}
                className="px-4 py-2 rounded-lg bg-[#070A11] border border-[#212B3B] text-xs font-semibold text-[#F5F8FC]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={pwBusy || pwValue.length < 8}
                className="px-4 py-2 rounded-lg bg-[#00F0FF] text-[#020408] hover:bg-[#35D9FF] text-xs font-bold disabled:opacity-50"
              >
                {pwBusy ? 'Saving...' : 'Save Password'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
