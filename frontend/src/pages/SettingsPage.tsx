import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  User,
  ShieldCheck,
  Cpu,
  Building,
  Key,
  Save,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  LogOut,
  Sliders,
  Plus,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { settingsService } from '../services/settingsService';
import { StatusBadge } from '../components/common/StatusBadge';
import { SafetyRule } from '../types';
import toast from 'react-hot-toast';

export const SettingsPage: React.FC = () => {
  const { user, logout, refreshUser } = useAuth();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<
    'profile' | 'rules' | 'model' | 'organization' | 'session'
  >('profile');

  // Profile Form state
  const [fullName, setFullName] = useState<string>(user?.full_name || '');
  const [profileSaving, setProfileSaving] = useState<boolean>(false);

  // New Site form state
  const [newSiteName, setNewSiteName] = useState<string>('');
  const [newSiteLocation, setNewSiteLocation] = useState<string>('');

  // Org Name form state
  const [orgName, setOrgName] = useState<string>('Apex Manufacturing Inc.');

  // Data queries
  const { data: rules, isLoading: rulesLoading } = useQuery({
    queryKey: ['settings-rules'],
    queryFn: () => settingsService.getRules(),
  });

  const { data: modelHealth, isLoading: modelLoading } = useQuery({
    queryKey: ['settings-model-health'],
    queryFn: () => settingsService.getModelHealth(),
  });

  const { data: sites, isLoading: sitesLoading } = useQuery({
    queryKey: ['settings-sites'],
    queryFn: () => settingsService.getSites(),
  });

  // Mutations
  const updateRuleMutation = useMutation({
    mutationFn: ({ ruleId, data }: { ruleId: string; data: Partial<SafetyRule> }) =>
      settingsService.updateRule(ruleId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings-rules'] });
      toast.success('Safety rule updated');
    },
    onError: () => {
      toast.error('Failed to update safety rule');
    },
  });

  const createSiteMutation = useMutation({
    mutationFn: (data: { name: string; location?: string }) => settingsService.createSite(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings-sites'] });
      setNewSiteName('');
      setNewSiteLocation('');
      toast.success('New worksite added');
    },
    onError: () => {
      toast.error('Failed to create worksite');
    },
  });

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    try {
      await settingsService.updateProfile({ full_name: fullName });
      await refreshUser();
      toast.success('Profile details updated');
    } catch {
      toast.error('Failed to update profile');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleToggleRule = (rule: SafetyRule) => {
    updateRuleMutation.mutate({
      ruleId: rule.id,
      data: { enabled: !rule.enabled },
    });
  };

  const handleConfidenceChange = (rule: SafetyRule, confidence: number) => {
    updateRuleMutation.mutate({
      ruleId: rule.id,
      data: { minimum_confidence: confidence },
    });
  };

  const handleCreateSite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSiteName.trim()) return;
    createSiteMutation.mutate({
      name: newSiteName.trim(),
      location: newSiteLocation.trim() || undefined,
    });
  };

  const tabs = [
    { id: 'profile', label: 'User Profile', icon: User },
    { id: 'rules', label: 'Safety Rules & Logic', icon: ShieldCheck },
    { id: 'model', label: 'AI Model & Health', icon: Cpu },
    { id: 'organization', label: 'Organization & Sites', icon: Building },
    { id: 'session', label: 'Security & Session', icon: Key },
  ] as const;

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-text-primary">
          System &amp; Safety Configuration
        </h2>
        <p className="text-xs sm:text-sm text-text-secondary">
          Configure PPE detection policies, review AI vision runtime parameters, and manage facilities
        </p>
      </div>

      {/* Tabs Bar */}
      <div className="flex border-b border-border overflow-x-auto gap-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap transition-colors ${
                isActive
                  ? 'border-accent-cyan text-accent-cyan bg-accent-cyan/5'
                  : 'border-transparent text-text-secondary hover:text-text-primary hover:border-border'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Profile */}
      {activeTab === 'profile' && (
        <div className="max-w-2xl space-y-6">
          <form onSubmit={handleUpdateProfile} className="card space-y-4">
            <h3 className="text-base font-semibold text-text-primary border-b border-border pb-3">
              Personal Information
            </h3>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-text-secondary uppercase tracking-wider">
                Full Name
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="input text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-text-secondary uppercase tracking-wider">
                Work Email Address
              </label>
              <input
                type="email"
                disabled
                value={user?.email || ''}
                className="input text-xs opacity-60 cursor-not-allowed bg-bg-card"
              />
              <span className="text-[10px] text-text-secondary">
                Email addresses are bound to enterprise authentication.
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-1">
              <div>
                <label className="block text-xs font-semibold text-text-secondary uppercase tracking-wider mb-1">
                  Access Role
                </label>
                <span className="inline-block px-3 py-1.5 rounded-lg bg-bg-elevated border border-border text-xs font-bold text-accent-cyan uppercase">
                  {user?.role || 'Supervisor'}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-text-secondary uppercase tracking-wider mb-1">
                  Account Status
                </label>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs font-bold text-accent-green">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Active &amp; Authorized</span>
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={profileSaving}
              className="btn-primary text-xs py-2 px-4 flex items-center gap-1.5 mt-2 shadow-md shadow-accent-cyan/15"
            >
              {profileSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>Save Profile Changes</span>
            </button>
          </form>
        </div>
      )}

      {/* Tab 2: Safety Rules */}
      {activeTab === 'rules' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-text-primary">
                OSHA PPE Compliance Policies
              </h3>
              <p className="text-xs text-text-secondary">
                Configure automated rule evaluation, trigger thresholds, and severity classifications
              </p>
            </div>
          </div>

          {rulesLoading ? (
            <div className="py-8 flex justify-center">
              <Loader2 className="w-6 h-6 text-accent-cyan animate-spin" />
            </div>
          ) : !rules || rules.length === 0 ? (
            <div className="card p-8 text-center text-text-secondary">
              <p className="text-sm">No safety rules registered in the system database.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {rules.map((rule) => (
                <div
                  key={rule.id}
                  className={`card transition-all ${
                    rule.enabled
                      ? 'border-border bg-bg-card'
                      : 'border-border/40 bg-bg-sidebar/50 opacity-70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <StatusBadge status={rule.severity} size="sm" />
                        <span className="text-[10px] font-mono text-text-secondary">
                          {rule.rule_key}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-text-primary">{rule.name}</h4>
                    </div>

                    {/* Enable/Disable Toggle Switch */}
                    <button
                      type="button"
                      onClick={() => handleToggleRule(rule)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        rule.enabled ? 'bg-accent-cyan' : 'bg-bg-elevated'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-bg-primary shadow ring-0 transition duration-200 ease-in-out ${
                          rule.enabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <p className="text-xs text-text-secondary leading-relaxed mb-4">
                    {rule.description}
                  </p>

                  <div className="space-y-1.5 pt-3 border-t border-border">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-text-secondary flex items-center gap-1">
                        <Sliders className="w-3.5 h-3.5 text-accent-cyan" />
                        Minimum Confidence:
                      </span>
                      <span className="font-bold text-text-primary">
                        {Math.round(rule.minimum_confidence * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0.1"
                      max="0.9"
                      step="0.05"
                      disabled={!rule.enabled}
                      value={rule.minimum_confidence}
                      onChange={(e) =>
                        handleConfidenceChange(rule, parseFloat(e.target.value))
                      }
                      className="w-full accent-[#35C6E8] cursor-pointer disabled:opacity-40"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Model Health */}
      {activeTab === 'model' && (
        <div className="max-w-2xl space-y-4">
          <div className="card space-y-4">
            <h3 className="text-base font-semibold text-text-primary border-b border-border pb-3 flex items-center gap-2">
              <Cpu className="w-5 h-5 text-accent-cyan" />
              <span>Vision Inference Runtime Engine</span>
            </h3>

            {modelLoading ? (
              <div className="py-6 flex justify-center">
                <Loader2 className="w-6 h-6 text-accent-cyan animate-spin" />
              </div>
            ) : (
              <div className="space-y-4">
                {modelHealth?.demo_mode && (
                  <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-accent-amber shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-xs font-bold text-accent-amber uppercase tracking-wider">
                        Synthetic Simulation Mode Active
                      </h4>
                      <p className="mt-1 text-xs text-text-secondary leading-relaxed">
                        Neural weights for YOLOv8-Safety were not loaded or are running in mock
                        demonstration mode. Real-world frame coordinates and mock detections are
                        synthesized for simulation testing.
                      </p>
                    </div>
                  </div>
                )}

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between py-2 border-b border-border">
                    <span className="text-text-secondary">Model Architecture</span>
                    <span className="font-bold text-text-primary">
                      {modelHealth?.model_name || 'YOLOv8-WorkSafe'}
                    </span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-border">
                    <span className="text-text-secondary">Runtime Device</span>
                    <span className="font-mono text-accent-cyan font-semibold">
                      {modelHealth?.device || 'CUDA:0 (Auto-Fallback CPU)'}
                    </span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-border">
                    <span className="text-text-secondary">PPE Support Capability</span>
                    <span className="font-semibold text-accent-green">
                      {modelHealth?.supports_ppe ? 'Fully Certified' : 'Active'}
                    </span>
                  </div>
                  <div className="flex justify-between py-2">
                    <span className="text-text-secondary">Runtime Status</span>
                    <StatusBadge status={modelHealth?.status || 'available'} size="sm" />
                  </div>
                </div>

                {modelHealth?.class_names && modelHealth.class_names.length > 0 && (
                  <div className="pt-2 border-t border-border">
                    <span className="block text-xs font-semibold text-text-secondary uppercase tracking-wider mb-2">
                      Recognized Vision Classes ({modelHealth.class_names.length})
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {modelHealth.class_names.map((name, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 rounded text-[11px] bg-bg-elevated border border-border text-text-primary"
                        >
                          {name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 4: Organization & Sites */}
      {activeTab === 'organization' && (
        <div className="max-w-3xl space-y-6">
          {/* Org details */}
          <div className="card space-y-4">
            <h3 className="text-base font-semibold text-text-primary border-b border-border pb-3">
              Corporate Organization Details
            </h3>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-text-secondary uppercase tracking-wider">
                Organization Name
              </label>
              <input
                type="text"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="input text-xs"
              />
            </div>
            <button
              onClick={() => toast.success('Organization updated')}
              className="btn-secondary text-xs"
            >
              Update Organization
            </button>
          </div>

          {/* Worksite Locations */}
          <div className="card space-y-4">
            <h3 className="text-base font-semibold text-text-primary border-b border-border pb-3">
              Worksite Locations &amp; Facilities
            </h3>

            {sitesLoading ? (
              <div className="py-4">
                <Loader2 className="w-5 h-5 text-accent-cyan animate-spin" />
              </div>
            ) : !sites || sites.length === 0 ? (
              <p className="text-xs text-text-secondary">No sites registered yet.</p>
            ) : (
              <div className="divide-y divide-border">
                {sites.map((site) => (
                  <div key={site.id} className="py-2.5 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-text-primary block">
                        {site.name}
                      </span>
                      {site.location && (
                        <span className="text-[11px] text-text-secondary">{site.location}</span>
                      )}
                    </div>
                    <span className="text-[10px] text-accent-green bg-accent-green/10 px-2 py-0.5 rounded border border-accent-green/30">
                      Active
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Add New Site Form */}
            <form onSubmit={handleCreateSite} className="pt-3 border-t border-border space-y-3">
              <span className="block text-xs font-semibold text-text-secondary uppercase tracking-wider">
                Add New Facility / Worksite
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Facility Name (e.g. Bay 4 Fabrication)"
                  value={newSiteName}
                  onChange={(e) => setNewSiteName(e.target.value)}
                  className="input text-xs"
                  required
                />
                <input
                  type="text"
                  placeholder="Geographic Location / Floor"
                  value={newSiteLocation}
                  onChange={(e) => setNewSiteLocation(e.target.value)}
                  className="input text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={createSiteMutation.isPending || !newSiteName.trim()}
                className="btn-primary text-xs flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Register Facility</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Tab 5: Session & Security */}
      {activeTab === 'session' && (
        <div className="max-w-2xl space-y-4">
          <div className="card space-y-4">
            <h3 className="text-base font-semibold text-text-primary border-b border-border pb-3">
              Security Tokens &amp; Active Session
            </h3>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-2 border-b border-border">
                <span className="text-text-secondary">Session Authorization</span>
                <span className="font-mono text-accent-green font-semibold">Bearer JWT Active</span>
              </div>
              <div className="flex justify-between py-2 border-b border-border">
                <span className="text-text-secondary">Token Storage</span>
                <span className="font-mono text-text-primary">Encrypted LocalStorage</span>
              </div>
              <div className="flex justify-between py-2 border-b border-border">
                <span className="text-text-secondary">User Identity</span>
                <span className="font-mono text-text-primary">{user?.email}</span>
              </div>
            </div>

            <div className="pt-3">
              <button
                onClick={async () => {
                  await logout();
                  toast.success('Logged out successfully');
                }}
                className="btn-danger text-xs flex items-center gap-1.5"
              >
                <LogOut className="w-4 h-4" />
                <span>Terminate Session &amp; Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
