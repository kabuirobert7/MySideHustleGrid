import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export function AdSlot({ slotKey, domain }: { slotKey: string; domain?: string }) {
  const [snippet, setSnippet] = useState<string | null>(null);

  useEffect(() => {
    async function loadAd() {
      // 1. Check global settings
      const { data: settings } = await (supabase as any)
        .from("ad_settings")
        .select("global_ads_enabled")
        .eq("id", true)
        .single();

      if (!settings?.global_ads_enabled) return; 

      // 2. Find the website ID (default to the first one if domain isn't passed)
      let websiteId = null;
      if (domain) {
        const { data: site } = await (supabase as any)
          .from("ad_websites")
          .select("id, ads_enabled")
          .eq("domain", domain)
          .single();
        
        if (site?.ads_enabled) websiteId = site.id;
        else return; // Website specifically disabled ads
      } else {
        // Fallback: get the first website
        const { data: site } = await (supabase as any)
          .from("ad_websites")
          .select("id, ads_enabled")
          .limit(1)
          .single();
        if (site?.ads_enabled) websiteId = site.id;
        else return;
      }

      // 3. Fetch the placement
      const { data: placement } = await (supabase as any)
        .from("ad_placements")
        .select("embed_snippet")
        .eq("slot_key", slotKey)
        .eq("website_id", websiteId)
        .eq("enabled", true)
        .maybeSingle();

      if (placement?.embed_snippet) {
        setSnippet(placement.embed_snippet);
      }
    }
    loadAd();
  }, [slotKey, domain]);

  if (!snippet) return null;

  return (
    <div className="my-8 flex justify-center w-full overflow-hidden">
      <div dangerouslySetInnerHTML={{ __html: snippet }} />
    </div>
  );
}