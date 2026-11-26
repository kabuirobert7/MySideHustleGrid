import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";

type AdminRole = "super_admin" | "admin";
type AdminSettings = {
  global_ads_enabled: boolean;
  test_mode: boolean;
  rollout_notes: string;
  updated_at: string;
};

type AdNetwork = {
  id: string;
  provider: "adsterra" | "monetag";
  publisher_id: string | null;
  site_id: string | null;
  verification_meta_tag: string | null;
  script_snippet: string | null;
  enabled: boolean;
  configuration_status: string;
};

type AdWebsite = {
  id: string;
  name: string;
  domain: string;
  ads_enabled: boolean;
  notes: string | null;
};

type AdPlacement = {
  id: string;
  website_id: string;
  network_id: string;
  slot_key: string;
  name: string;
  target_route: string;
  format: string;
  zone_id: string | null;
  device_target: string;
  embed_snippet: string | null;
  enabled: boolean;
};

type AdReport = {
  id: string;
  report_date: string;
  website_id: string;
  network_id: string;
  impressions: number;
  clicks: number;
  revenue: number;
};

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Admin — MySideHustleGrid" }] }),
  component: AdminPage,
});

function AdminPage() {
  const configured = Boolean(import.meta.env["VITE_SUPABASE_URL"] && import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<AdminRole | null>(null);
  const [settings, setSettings] = useState<AdminSettings | null>(null);
  
  const [networks, setNetworks] = useState<AdNetwork[]>([]);
  const [savingNetwork, setSavingNetwork] = useState<string | null>(null);

  const [websites, setWebsites] = useState<AdWebsite[]>([]);
  const [savingWebsite, setSavingWebsite] = useState<string | null>(null);

  const [placements, setPlacements] = useState<AdPlacement[]>([]);
  const [savingPlacement, setSavingPlacement] = useState<string | null>(null);

  // Reporting State
  const [reports, setReports] = useState<AdReport[]>([]);
  const [newReport, setNewReport] = useState({
    report_date: new Date().toISOString().split("T")[0],
    website_id: "",
    network_id: "",
    impressions: 0,
    clicks: 0,
    revenue: 0
  });
  const [savingReport, setSavingReport] = useState(false);

  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);
  const [message, setMessage] = useState("");

  async function loadAdmin() {
    if (!configured) { setChecking(false); setMessage("Supabase is not configured yet."); return; }
    setChecking(true);
    setMessage("");
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      const user = sessionData.session?.user;
      if (!user) { setRole(null); setSettings(null); return; }

      const { data: roleRows, error: roleError } = await (supabase as any)
        .from("user_roles").select("role").eq("user_id", user.id);
      if (roleError) throw roleError;
      const allowedRole = roleRows?.some((row: { role: string }) => row.role === "super_admin" || row.role === "admin");
      if (!allowedRole) {
        await supabase.auth.signOut();
        setRole(null);
        setMessage("This account has no administrator role.");
        return;
      }
      const assignedRole = roleRows.find((row: { role: string }) => row.role === "super_admin" || row.role === "admin").role as AdminRole;
      setRole(assignedRole);
      
      const { data: settingsData } = await (supabase as any).from("ad_settings").select("*").eq("id", true).single();
      setSettings(settingsData as AdminSettings);

      const { data: networksData } = await (supabase as any).from("ad_networks").select("*").order("provider", { ascending: true });
      setNetworks(networksData as AdNetwork[]);

      const { data: websitesData } = await (supabase as any).from("ad_websites").select("*").order("created_at", { ascending: true });
      setWebsites(websitesData as AdWebsite[]);

      const { data: placementsData } = await (supabase as any).from("ad_placements").select("*").order("created_at", { ascending: true });
      setPlacements(placementsData as AdPlacement[]);

      // Load Reports
      const { data: reportsData } = await (supabase as any).from("ad_reporting_daily").select("*").order("report_date", { ascending: false });
      setReports(reportsData as AdReport[]);

    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not verify administrator access.");
      setRole(null);
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    if (!configured) { void loadAdmin(); return; }
    void loadAdmin();
    const { data } = supabase.auth.onAuthStateChange(() => { void loadAdmin(); });
    return () => data.subscription.unsubscribe();
  }, []);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage("");
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      await loadAdmin();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Sign-in failed.");
    } finally { setBusy(false); }
  }

  async function signOut() {
    await supabase.auth.signOut();
    setRole(null); setSettings(null); setPassword(""); setNetworks([]); setWebsites([]); setPlacements([]); setReports([]);
  }

  async function updateSetting(field: "global_ads_enabled" | "test_mode", value: boolean) {
    if (!settings) return;
    const previous = settings;
    setSettings({ ...settings, [field]: value });
    const { error } = await (supabase as any).from("ad_settings").update({ [field]: value }).eq("id", true);
    if (error) { setSettings(previous); setMessage(error.message); }
    else setMessage("Setting saved.");
  }

  function handleNetworkChange(id: string, field: keyof AdNetwork, value: string | boolean) {
    setNetworks((prev) => prev.map((n) => (n.id === id ? { ...n, [field]: value } : n)));
  }

  async function saveNetwork(network: AdNetwork) {
    setSavingNetwork(network.id);
    setMessage("");
    try {
      const { error } = await (supabase as any).from("ad_networks").update({
        publisher_id: network.publisher_id || null,
        site_id: network.site_id || null,
        verification_meta_tag: network.verification_meta_tag || null,
        script_snippet: network.script_snippet || null,
        enabled: network.enabled,
        configuration_status: network.enabled ? "pending" : "unconfigured"
      }).eq("id", network.id);
      if (error) throw error;
      setMessage(`${network.provider} settings saved.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to save network.");
    } finally { setSavingNetwork(null); }
  }

  function addNewWebsite() {
    const newWebsite: AdWebsite = {
      id: `temp-${Date.now()}`,
      name: "",
      domain: "",
      ads_enabled: false,
      notes: ""
    };
    setWebsites([...websites, newWebsite]);
  }

  function handleWebsiteChange(id: string, field: keyof AdWebsite, value: string | boolean) {
    setWebsites((prev) => prev.map((w) => (w.id === id ? { ...w, [field]: value } : w)));
  }

  async function saveWebsite(website: AdWebsite) {
    setSavingWebsite(website.id);
    setMessage("");
    try {
      const payload = {
        name: website.name,
        domain: website.domain,
        ads_enabled: website.ads_enabled,
        notes: website.notes || null
      };

      const isNew = website.id.startsWith("temp-");
      
      let error;
      if (isNew) {
         const res = await (supabase as any).from("ad_websites").insert([payload]).select().single();
         error = res.error;
         if (!error && res.data) {
            setWebsites(prev => prev.map(w => w.id === website.id ? { ...res.data } : w));
         }
      } else {
         const res = await (supabase as any).from("ad_websites").update(payload).eq("id", website.id);
         error = res.error;
      }

      if (error) throw error;
      setMessage("Website saved successfully.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to save website.");
    } finally { setSavingWebsite(null); }
  }

  function addNewPlacement() {
    if (websites.length === 0 || networks.length === 0) return;
    const newPlacement: AdPlacement = {
      id: `temp-${Date.now()}`,
      website_id: websites[0]?.id || "",
      network_id: networks[0]?.id || "",
      slot_key: "",
      name: "",
      target_route: "/",
      format: "banner",
      zone_id: "",
      device_target: "all",
      embed_snippet: "",
      enabled: false
    };
    setPlacements([...placements, newPlacement]);
  }

  function handlePlacementChange(id: string, field: keyof AdPlacement, value: string | boolean) {
    setPlacements((prev) => prev.map((p) => (p.id === id ? { ...p, [field]: value } : p)));
  }

  async function savePlacement(placement: AdPlacement) {
    setSavingPlacement(placement.id);
    setMessage("");
    try {
      const payload = {
        website_id: placement.website_id,
        network_id: placement.network_id,
        slot_key: placement.slot_key,
        name: placement.name,
        target_route: placement.target_route,
        format: placement.format,
        zone_id: placement.zone_id || null,
        device_target: placement.device_target,
        embed_snippet: placement.embed_snippet || null,
        enabled: placement.enabled
      };

      const isNew = placement.id.startsWith("temp-");
      
      let error;
      if (isNew) {
         const res = await (supabase as any).from("ad_placements").insert([payload]).select().single();
         error = res.error;
         if (!error && res.data) {
            setPlacements(prev => prev.map(p => p.id === placement.id ? { ...res.data } : p));
         }
      } else {
         const res = await (supabase as any).from("ad_placements").update(payload).eq("id", placement.id);
         error = res.error;
      }

      if (error) throw error;
      setMessage("Placement saved successfully.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to save placement.");
    } finally { setSavingPlacement(null); }
  }

  // --- REPORT LOGIC ---
  async function saveReport(e: FormEvent) {
    e.preventDefault();
    setSavingReport(true);
    setMessage("");
    try {
      const { error } = await (supabase as any).from("ad_reporting_daily").insert([{
        report_date: newReport.report_date,
        website_id: newReport.website_id || websites[0]?.id,
        network_id: newReport.network_id || networks[0]?.id,
        impressions: Number(newReport.impressions),
        clicks: Number(newReport.clicks),
        revenue: Number(newReport.revenue)
      }]);
      if (error) throw error;
      
      // Reload reports
      const { data: reportsData } = await (supabase as any).from("ad_reporting_daily").select("*").order("report_date", { ascending: false });
      setReports(reportsData as AdReport[]);
      setNewReport({ ...newReport, impressions: 0, clicks: 0, revenue: 0 });
      setMessage("Daily report saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to save report.");
    } finally { setSavingReport(false); }
  }

  // Calculate totals
  const totalRevenue = reports.reduce((sum, r) => sum + Number(r.revenue), 0);
  const totalImpressions = reports.reduce((sum, r) => sum + Number(r.impressions), 0);
  const totalClicks = reports.reduce((sum, r) => sum + Number(r.clicks), 0);

  return (
    <main className="mx-auto min-h-[70vh] w-full max-w-5xl px-5 py-12">
      <div className="mb-8">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-lime-700">MySideHustleGrid</p>
        <h1 className="text-3xl font-extrabold tracking-tight">Administration</h1>
      </div>

      {checking ? <p className="rounded-xl border p-5">Checking permissions…</p> : null}

      {!checking && configured && !role ? (
        <form onSubmit={signIn} className="max-w-md space-y-4 rounded-2xl border bg-card p-6 shadow-sm">
          <h2 className="text-xl font-bold">Admin sign in</h2>
          <input className="mt-1 w-full rounded-lg border px-3 py-2" type="email" placeholder="Email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className="mt-1 w-full rounded-lg border px-3 py-2" type="password" placeholder="Password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <button disabled={busy} className="w-full rounded-lg bg-foreground px-4 py-2 font-semibold text-background">{busy ? "..." : "Sign in"}</button>
        </form>
      ) : null}

      {role && settings ? (
        <section className="space-y-6">
          <div className="flex items-center justify-between rounded-xl border bg-card p-4">
            <div><p className="font-semibold">Signed in as {role.replace("_", " ")}</p></div>
            <button onClick={signOut} className="rounded-lg border px-4 py-2 text-sm font-semibold">Sign out</button>
          </div>

          {/* DASHBOARD SUMMARY */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border bg-card p-5">
              <p className="text-sm text-muted-foreground">Total Revenue</p>
              <p className="text-3xl font-bold font-mono">${totalRevenue.toFixed(2)}</p>
            </div>
            <div className="rounded-xl border bg-card p-5">
              <p className="text-sm text-muted-foreground">Total Impressions</p>
              <p className="text-3xl font-bold font-mono">{totalImpressions.toLocaleString()}</p>
            </div>
            <div className="rounded-xl border bg-card p-5">
              <p className="text-sm text-muted-foreground">Total Clicks</p>
              <p className="text-3xl font-bold font-mono">{totalClicks.toLocaleString()}</p>
            </div>
          </div>

          <div className="rounded-2xl border bg-card p-6">
            <h2 className="text-xl font-bold mb-4">Global Controls</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <SettingToggle title="Global ads" description="Master switch." checked={settings.global_ads_enabled} onChange={(v) => updateSetting("global_ads_enabled", v)} />
              <SettingToggle title="Test mode" description="Safe testing." checked={settings.test_mode} onChange={(v) => updateSetting("test_mode", v)} />
            </div>
          </div>

          <div className="rounded-2xl border bg-card p-6">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="text-xl font-bold">Website Registry</h2>
                <p className="text-sm text-muted-foreground">Manage domains where ads are displayed.</p>
              </div>
              <button onClick={addNewWebsite} className="rounded-lg border px-4 py-2 text-sm font-semibold hover:bg-muted">+ Add Website</button>
            </div>
            
            <div className="space-y-6">
              {websites.map((website) => (
                <div key={website.id} className="rounded-xl border p-5 bg-background">
                  <div className="grid gap-4 sm:grid-cols-2 mb-4">
                    <label className="block text-sm font-medium">
                      Website Name
                      <input className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" value={website.name} onChange={(e) => handleWebsiteChange(website.id, "name", e.target.value)} placeholder="e.g. MySideHustleGrid" />
                    </label>
                    <label className="block text-sm font-medium">
                      Domain
                      <input className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-mono" value={website.domain} onChange={(e) => handleWebsiteChange(website.id, "domain", e.target.value)} placeholder="e.g. mysidehustlegrid.com" />
                    </label>
                    <label className="block text-sm font-medium sm:col-span-2">
                      Notes (Optional)
                      <input className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" value={website.notes || ""} onChange={(e) => handleWebsiteChange(website.id, "notes", e.target.value)} placeholder="Any internal notes about this site..." />
                    </label>
                  </div>
                  
                  <div className="flex items-center justify-between border-t pt-4">
                    <div className="flex items-center gap-3">
                      <span className="text-sm text-muted-foreground">{website.ads_enabled ? "Ads Enabled" : "Ads Disabled"}</span>
                      <SettingToggle title="" description="" checked={website.ads_enabled} onChange={(val) => handleWebsiteChange(website.id, "ads_enabled", val)} />
                    </div>
                    <button onClick={() => saveWebsite(website)} disabled={savingWebsite === website.id} className="rounded-lg bg-foreground px-4 py-2 text-sm font-semibold text-background">
                      {savingWebsite === website.id ? "Saving..." : "Save Website"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border bg-card p-6">
            <h2 className="text-xl font-bold mb-5">Ad Networks</h2>
            <div className="space-y-6">
              {networks.map((network) => (
                <div key={network.id} className="rounded-xl border p-5">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-bold capitalize">{network.provider}</h3>
                    <SettingToggle title="" description="" checked={network.enabled} onChange={(val) => handleNetworkChange(network.id, "enabled", val)} />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2 mb-4">
                    <input className="rounded-lg border px-3 py-2 text-sm" value={network.publisher_id || ""} onChange={(e) => handleNetworkChange(network.id, "publisher_id", e.target.value)} placeholder="Publisher ID" />
                    <input className="rounded-lg border px-3 py-2 text-sm" value={network.site_id || ""} onChange={(e) => handleNetworkChange(network.id, "site_id", e.target.value)} placeholder="Site ID" />
                    <input className="rounded-lg border px-3 py-2 text-sm sm:col-span-2" value={network.verification_meta_tag || ""} onChange={(e) => handleNetworkChange(network.id, "verification_meta_tag", e.target.value)} placeholder="Verification Meta Tag" />
                    <textarea className="rounded-lg border px-3 py-2 text-sm font-mono sm:col-span-2" rows={2} value={network.script_snippet || ""} onChange={(e) => handleNetworkChange(network.id, "script_snippet", e.target.value)} placeholder="Global Script Snippet" />
                  </div>
                  <button onClick={() => saveNetwork(network)} disabled={savingNetwork === network.id} className="rounded-lg bg-foreground px-4 py-2 text-sm font-semibold text-background">
                    {savingNetwork === network.id ? "Saving..." : "Save Network"}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border bg-card p-6">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="text-xl font-bold">Ad Placements</h2>
                <p className="text-sm text-muted-foreground">Create the specific ad slots for your pages.</p>
              </div>
              <button onClick={addNewPlacement} className="rounded-lg border px-4 py-2 text-sm font-semibold hover:bg-muted">+ Add Placement</button>
            </div>
            
            <div className="space-y-6">
              {placements.map((placement) => (
                <div key={placement.id} className="rounded-xl border p-5 bg-background">
                  <div className="grid gap-4 sm:grid-cols-2 mb-4">
                    <label className="block text-sm font-medium">
                      Website
                      <select className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" value={placement.website_id} onChange={(e) => handlePlacementChange(placement.id, "website_id", e.target.value)}>
                        {websites.map(w => <option key={w.id} value={w.id}>{w.name || w.domain}</option>)}
                      </select>
                    </label>
                    <label className="block text-sm font-medium">
                      Placement Name
                      <input className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" value={placement.name} onChange={(e) => handlePlacementChange(placement.id, "name", e.target.value)} placeholder="e.g. Header Banner" />
                    </label>
                    <label className="block text-sm font-medium">
                      Slot Key (unique identifier)
                      <input className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-mono" value={placement.slot_key} onChange={(e) => handlePlacementChange(placement.id, "slot_key", e.target.value)} placeholder="e.g. home-header" />
                    </label>
                    <label className="block text-sm font-medium">
                      Target Route
                      <input className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" value={placement.target_route} onChange={(e) => handlePlacementChange(placement.id, "target_route", e.target.value)} placeholder="e.g. / (or /compare)" />
                    </label>
                    <label className="block text-sm font-medium">
                      Network
                      <select className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" value={placement.network_id} onChange={(e) => handlePlacementChange(placement.id, "network_id", e.target.value)}>
                        {networks.map(n => <option key={n.id} value={n.id}>{n.provider}</option>)}
                      </select>
                    </label>
                    <label className="block text-sm font-medium">
                      Format
                      <select className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" value={placement.format} onChange={(e) => handlePlacementChange(placement.id, "format", e.target.value)}>
                        <option value="banner">Banner</option>
                        <option value="native">Native</option>
                        <option value="social_bar">Social Bar</option>
                        <option value="in_page_push">In-Page Push</option>
                        <option value="vignette">Vignette</option>
                      </select>
                    </label>
                    <label className="block text-sm font-medium">
                      Zone ID (from network)
                      <input className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-mono" value={placement.zone_id || ""} onChange={(e) => handlePlacementChange(placement.id, "zone_id", e.target.value)} placeholder="e.g. 1234567" />
                    </label>
                    <label className="block text-sm font-medium sm:col-span-2">
                      Embed Snippet (Script or Iframe)
                      <textarea className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-mono" rows={3} value={placement.embed_snippet || ""} onChange={(e) => handlePlacementChange(placement.id, "embed_snippet", e.target.value)} placeholder="<script>...</script> or <iframe>..." />
                    </label>
                  </div>
                  
                  <div className="flex items-center justify-between border-t pt-4">
                    <div className="flex items-center gap-3">
                      <span className="text-sm text-muted-foreground">{placement.enabled ? "Active" : "Inactive"}</span>
                      <SettingToggle title="" description="" checked={placement.enabled} onChange={(val) => handlePlacementChange(placement.id, "enabled", val)} />
                    </div>
                    <button onClick={() => savePlacement(placement)} disabled={savingPlacement === placement.id} className="rounded-lg bg-foreground px-4 py-2 text-sm font-semibold text-background">
                      {savingPlacement === placement.id ? "Saving..." : "Save Placement"}
                    </button>
                  </div>
                </div>
              ))}
              {placements.length === 0 && <p className="text-sm text-muted-foreground">No placements yet. Click "+ Add Placement" to create one.</p>}
            </div>
          </div>

          {/* NEW REPORTING SECTION */}
          <div className="rounded-2xl border bg-card p-6">
            <h2 className="text-xl font-bold mb-5">Daily Reporting</h2>
            
            <form onSubmit={saveReport} className="grid gap-4 sm:grid-cols-4 items-end mb-8 bg-background p-4 rounded-xl border">
              <label className="block text-sm font-medium">
                Date
                <input type="date" required className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" value={newReport.report_date} onChange={(e) => setNewReport({ ...newReport, report_date: e.target.value })} />
              </label>
              <label className="block text-sm font-medium">
                Network
                <select required className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" value={newReport.network_id} onChange={(e) => setNewReport({ ...newReport, network_id: e.target.value })}>
                  <option value="">Select Network</option>
                  {networks.map(n => <option key={n.id} value={n.id}>{n.provider}</option>)}
                </select>
              </label>
              <label className="block text-sm font-medium">
                Revenue ($)
                <input type="number" step="0.01" required className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" value={newReport.revenue} onChange={(e) => setNewReport({ ...newReport, revenue: Number(e.target.value) })} />
              </label>
              <button disabled={savingReport} className="h-[38px] rounded-lg bg-foreground px-4 font-semibold text-background">
                {savingReport ? "Saving..." : "Log Report"}
              </button>
              
              <label className="block text-sm font-medium sm:col-span-2">
                Impressions
                <input type="number" required className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" value={newReport.impressions} onChange={(e) => setNewReport({ ...newReport, impressions: Number(e.target.value) })} />
              </label>
              <label className="block text-sm font-medium sm:col-span-2">
                Clicks
                <input type="number" required className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" value={newReport.clicks} onChange={(e) => setNewReport({ ...newReport, clicks: Number(e.target.value) })} />
              </label>
            </form>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="border-b text-muted-foreground">
                  <tr>
                    <th className="pb-3 font-semibold">Date</th>
                    <th className="pb-3 font-semibold">Network</th>
                    <th className="pb-3 font-semibold text-right">Impressions</th>
                    <th className="pb-3 font-semibold text-right">Clicks</th>
                    <th className="pb-3 font-semibold text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {reports.map((r) => (
                    <tr key={r.id}>
                      <td className="py-3">{r.report_date}</td>
                      <td className="py-3 capitalize">{networks.find(n => n.id === r.network_id)?.provider || "Unknown"}</td>
                      <td className="py-3 text-right font-mono">{Number(r.impressions).toLocaleString()}</td>
                      <td className="py-3 text-right font-mono">{Number(r.clicks).toLocaleString()}</td>
                      <td className="py-3 text-right font-mono font-bold text-lime-700">${Number(r.revenue).toFixed(2)}</td>
                    </tr>
                  ))}
                  {reports.length === 0 && (
                    <tr><td colSpan={5} className="py-4 text-center text-muted-foreground">No reports logged yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          
        </section>
      ) : null}
      {message ? <p role="status" className="mt-5 rounded-lg border p-3 text-sm font-semibold text-lime-700">{message}</p> : null}
    </main>
  );
}

function SettingToggle({ title, description, checked, onChange }: { title: string; description: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <div className="flex items-center justify-between gap-4">
    {title && <div><h3 className="font-semibold">{title}</h3><p className="text-sm text-muted-foreground">{description}</p></div>}
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className={`relative h-7 w-12 shrink-0 rounded-full transition ${checked ? "bg-lime-600" : "bg-muted-foreground/40"}`}>
      <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition ${checked ? "left-6" : "left-1"}`} />
    </button>
  </div>;
}