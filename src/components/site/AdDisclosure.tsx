import { useState, useEffect } from "react";
import { X } from "lucide-react";

export function AdDisclosure() {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    // Check if the user has already dismissed it in this session
    const dismissed = sessionStorage.getItem("ad-disclosure-dismissed");
    if (!dismissed) {
      setIsVisible(true);
    }
  }, []);

  const handleDismiss = () => {
    setIsVisible(false);
    sessionStorage.setItem("ad-disclosure-dismissed", "true");
  };

  if (!isVisible) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-border bg-card p-4 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)] sm:p-5">
      <div className="mx-auto flex max-w-7xl items-start justify-between gap-4 sm:items-center">
        <p className="text-sm text-muted-foreground">
          <strong>Ad Disclosure:</strong> This site uses third-party advertising networks (such as Adsterra and Monetag) to display ads. We may earn a commission when you click on certain links or sign up for platforms listed in our directory. This never affects our honest ratings or minimum payout data.
        </p>
        <button 
          onClick={handleDismiss} 
          className="shrink-0 rounded-lg p-1 hover:bg-muted transition-colors"
          aria-label="Dismiss disclosure"
        >
          <X className="size-5" />
        </button>
      </div>
    </div>
  );
}