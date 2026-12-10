import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import PromiseCard3D, { getRandomThemeIndex } from "./PromiseCard3D";
import { sharePromiseAsImage } from "@/share/sharePromise";
import { useUser } from "@/contexts/UserContext";

const STORAGE_KEY = "promise-popup-state";
const MORNING_HOUR = 8;
const AFTERNOON_HOUR = 17;

interface PopupState {
  date: string;
  morningShown: boolean;
  afternoonShown: boolean;
}

function getState(): PopupState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const today = new Date().toDateString();
      if (parsed.date === today) return parsed;
    }
  } catch {}
  return { date: new Date().toDateString(), morningShown: false, afternoonShown: false };
}

function saveState(state: PopupState) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export default function PromisePopup() {
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const { user, emailVerified, getIdToken } = useUser();
  const isSignedIn = !!user && !!emailVerified;

  const { data: promiseData } = useQuery<{
    promise: { id: number; heading: string; text: string; reference: string };
    index: number;
    isEnabled: boolean;
  }>({
    queryKey: ["/api/promise/current"],
    staleTime: 5 * 60 * 1000,
    refetchInterval: 60 * 60 * 1000,
  });

  // Fetch user profile for picture preference (only when signed in)
  const { data: userProfile } = useQuery<{
    profilePictureUrl?: string | null;
    showPictureOnPromise?: boolean;
  } | null>({
    queryKey: ["/api/user/profile", user?.uid],
    queryFn: async () => {
      if (!isSignedIn) return null;
      const token = await getIdToken();
      if (!token) return null;
      const r = await fetch("/api/user/profile", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!r.ok) return null;
      return r.json();
    },
    enabled: isSignedIn,
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (!promiseData || !promiseData.isEnabled || dismissed) return;

    const now = new Date();
    const hour = now.getHours();
    const state = getState();

    let shouldShow = false;

    if (hour >= MORNING_HOUR && hour < AFTERNOON_HOUR && !state.morningShown) {
      shouldShow = true;
      state.morningShown = true;
    } else if (hour >= AFTERNOON_HOUR && !state.afternoonShown) {
      shouldShow = true;
      state.afternoonShown = true;
    }

    if (shouldShow) {
      saveState(state);
      const timer = setTimeout(() => setVisible(true), 2000);
      return () => clearTimeout(timer);
    }
  }, [promiseData, dismissed]);

  if (!visible || !promiseData) return null;

  const { promise, index } = promiseData;

  const handleClose = () => {
    setVisible(false);
    setDismissed(true);
  };

  // Resolve picture URL: profile picture is stored as object-storage path,
  // served via /api/user/profile/picture. Only pass it when the user opted in.
  const showUserPicture = isSignedIn && !!userProfile?.showPictureOnPromise;
  const userPictureUrl = showUserPicture && userProfile?.profilePictureUrl
    ? "/api/user/profile/picture"
    : undefined;

  return (
    <div
      data-testid="promise-popup-overlay"
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300"
      onClick={handleClose}
    >
      <div
        className="motion-safe:animate-in motion-safe:zoom-in-95 motion-safe:slide-in-from-bottom-4 motion-safe:duration-500"
        onClick={(e) => e.stopPropagation()}
      >
        <PromiseCard3D
          heading={promise.heading}
          scripture={promise.text}
          reference={promise.reference}
          promiseId={promise.id}
          themeIndex={getRandomThemeIndex(promise.id)}
          onShare={() => sharePromiseAsImage(promise.heading, promise.text, promise.reference, getRandomThemeIndex(promise.id))}
          onClose={handleClose}
          showUserPicture={showUserPicture}
          userPictureUrl={userPictureUrl}
        />
      </div>
    </div>
  );
}
