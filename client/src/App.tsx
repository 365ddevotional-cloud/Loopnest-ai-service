import { getAudienceBrowserId, trackFeatureArrival } from "@/lib/feature-usage";
import PrayerReadingPlan from "@/pages/PrayerReadingPlan";
import LoopNestSeparated from "@/pages/LoopNestSeparated";
import { useEffect, useState } from "react";
import { Switch, Route, useLocation, useSearch } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { HelmetProvider } from "react-helmet-async";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Header } from "@/components/Header";
import Footer from "@/components/Footer";
import { AuthProvider } from "@/contexts/AuthContext";
import { UserProvider, useUser } from "@/contexts/UserContext";
import { NotificationProvider } from "@/contexts/NotificationContext";
import { TranslationProvider } from "@/contexts/TranslationContext";
import { MenuTransitionProvider, useMenuTransition } from "@/contexts/MenuTransitionContext";
import { FontSizeProvider } from "@/contexts/FontSizeContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { NotificationPrompt } from "@/components/NotificationPrompt";
import { NotificationTrigger } from "@/components/NotificationTrigger";
import { MenuTransitionOverlay } from "@/components/MenuTransitionOverlay";
import { WalkthroughModal } from "@/components/WalkthroughModal";
import { FloatingFeedbackButton } from "@/components/FloatingFeedbackButton";
import { AudioMiniPlayer } from "@/components/AudioMiniPlayer";
import MiniPlayer from "@/components/MiniPlayer";
import { stopAudioOnNavigate } from "@/hooks/useAudioReader";
import { MusicPlayerProvider } from "@/contexts/MusicPlayerContext";
import { useMusicPlayer } from "@/contexts/MusicPlayerContext";
import { useOfflineSync } from "@/hooks/use-offline-sync";
import { useLanguageAutoApply } from "@/components/LanguageSwitcher";
import Home from "@/pages/Home";
import ChildrensCorner from "@/pages/ChildrensCorner";
import { HolidayWelcome } from "@/components/HolidayWelcome";
import { HolidayEffects } from "@/components/HolidayEffects";
import { HolidaySeasonProvider, useHolidaySeason } from "@/contexts/HolidaySeasonContext";
import { getHolidayWelcome } from "@/lib/holiday-welcome";
import Archive from "@/pages/Archive";
import SingleDevotional from "@/pages/SingleDevotional";
import PublicDevotionalToday from "@/pages/PublicDevotionalToday";
import PublicArchive from "@/pages/PublicArchive";
import SundaySchool from "@/pages/SundaySchool";
import SundaySchoolTranslation from "@/pages/SundaySchoolTranslation";
import SundaySchoolLessonPage from "@/pages/SundaySchoolLesson";
import QuickPrayer from "@/pages/QuickPrayer";
import DailyPromise from "@/pages/DailyPromise";
import MyLibrary from "@/pages/MyLibrary";
import OfflineContent from "@/pages/OfflineContent";
import { OfflineStatusBanner } from "@/components/OfflineStatusBanner";
import PromisePopup from "@/components/PromisePopup";
import NotFound from "@/pages/not-found";
import { lazy, Suspense, memo } from "react";
import { Loader2 } from "lucide-react";
import { BIBLE_CARD_EDITOR_PATH } from "@/share/cardCampaign";
// Keep large feature pages out of the first-load bundle.
// Online/account/support screens load only when opened. Reading and offline screens stay eager.
const AdminLogin = lazy(() => import("@/pages/AdminLogin"));
const About = lazy(() => import("@/pages/About"));
const Updates = lazy(() => import("@/pages/Updates"));
const Promotions = lazy(() => import("@/pages/Promotions"));
const Discipleship = lazy(() => import("@/pages/Discipleship"));
const PrayerCounseling = lazy(() => import("@/pages/PrayerCounseling"));
const MyPrayerRequests = lazy(() => import("@/pages/MyPrayerRequests"));
const PrivacyPolicy = lazy(() => import("@/pages/PrivacyPolicy"));
const TermsOfUse = lazy(() => import("@/pages/TermsOfUse"));
const Disclaimer = lazy(() => import("@/pages/Disclaimer"));
const ChurchModePolicyPage = lazy(() => import("@/pages/ChurchModePolicyPage"));
const Contact = lazy(() => import("@/pages/Contact"));
const ContactCompose = lazy(() => import("@/pages/ContactCompose"));
const GeneralInquiries = lazy(() => import("@/pages/GeneralInquiries"));
const Feedback = lazy(() => import("@/pages/Feedback"));
const Partnership = lazy(() => import("@/pages/Partnership"));
const Support = lazy(() => import("@/pages/Support"));
const HowToUse = lazy(() => import("@/pages/HowToUse"));
const TestimonyWall = lazy(() => import("@/pages/TestimonyWall"));
const Inbox = lazy(() => import("@/pages/Inbox"));
const SignIn = lazy(() => import("@/pages/SignIn"));
const AccountPage = lazy(() => import("@/pages/AccountPage"));
const DailyEmail = lazy(() => import("@/pages/DailyEmail"));
const DailyEmailUnsubscribe = lazy(() => import("@/pages/DailyEmail").then(m => ({ default: m.DailyEmailUnsubscribe })));
const Admin = lazy(() => import("@/pages/Admin"));
const Bible = lazy(() => import("@/pages/Bible"));
const BibleCardStudio = lazy(() => import("@/pages/BibleCardStudio"));
const MinistryGifts = lazy(() => import("@/pages/MinistryGifts"));
const SongGift = lazy(() => import("@/pages/SongGift"));
const Music = lazy(() => import("@/pages/Music"));
const MusicPurchases = lazy(() => import("@/pages/MusicPurchases"));
const ShopBookReader = lazy(() => import("@/pages/ShopBookReader"));
const NaturalVoiceLibrary = lazy(() => import("@/pages/NaturalVoiceLibrary"));
const MinistryShop = lazy(() => import("@/pages/MinistryShop"));
const SongDetail = lazy(() => import("@/pages/SongDetail"));
const GamesHub = lazy(() => import("@/game-engine").then(m => ({ default: m.GamesHub })));
const CreateGamePage = lazy(() => import("@/game-engine").then(m => ({ default: m.CreateGamePage })));
const GamePage = lazy(() => import("@/game-engine").then(m => ({ default: m.GamePage })));
const ChurchLanding = lazy(() => import("@/pages/ChurchLanding"));
const ChurchCreate = lazy(() => import("@/pages/ChurchCreate"));
const ChurchJoin = lazy(() => import("@/pages/ChurchJoin"));
const ChurchHome = lazy(() => import("@/pages/ChurchHome"));
const ChurchMembers = lazy(() => import("@/pages/ChurchMembers"));
const ChurchAdminPage = lazy(() => import("@/pages/ChurchAdminPage"));
const ChurchSermons = lazy(() => import("@/pages/ChurchSermons"));
const ChurchAnnouncements = lazy(() => import("@/pages/ChurchAnnouncements"));
const ChurchGroups = lazy(() => import("@/pages/ChurchGroups"));
const ChurchPrayer = lazy(() => import("@/pages/ChurchPrayer"));
const ChurchMessaging = lazy(() => import("@/pages/ChurchMessaging"));
const ChurchMemberProfilePage = lazy(() => import("@/pages/ChurchMemberProfile"));
const ChurchMemberPublicProfile = lazy(() => import("@/pages/ChurchMemberPublicProfile"));
const ChurchDepartments = lazy(() => import("@/pages/ChurchDepartments"));
const ChurchDepartmentView = lazy(() => import("@/pages/ChurchDepartmentView"));
const ChurchPublicHome = lazy(() => import("@/pages/ChurchPublicHome"));
const ChurchPublicAbout = lazy(() => import("@/pages/ChurchPublicAbout"));
const ChurchPublicWatch = lazy(() => import("@/pages/ChurchPublicWatch"));
const ChurchPublicEvents = lazy(() => import("@/pages/ChurchPublicEvents"));
const ChurchPublicMinistries = lazy(() => import("@/pages/ChurchPublicMinistries"));
const ChurchPublicContact = lazy(() => import("@/pages/ChurchPublicContact"));
const ChurchPublicJoin = lazy(() => import("@/pages/ChurchPublicJoin"));
const ChurchPublicVisit = lazy(() => import("@/pages/ChurchPublicVisit"));
const PastorDashboard = lazy(() => import("@/pages/PastorDashboard"));
const ChurchPastorNotes = lazy(() => import("@/pages/ChurchPastorNotes"));
const ChurchDashboard = lazy(() => import("@/pages/ChurchDashboard"));

// Group Mode pages
const GroupsHome = lazy(() => import("@/pages/GroupsHome"));
const GroupCreate = lazy(() => import("@/pages/GroupCreate"));
const GroupJoin = lazy(() => import("@/pages/GroupJoin"));
const GroupHome = lazy(() => import("@/pages/GroupHome"));
const GroupPrayers = lazy(() => import("@/pages/GroupPrayers"));
const GroupMessages = lazy(() => import("@/pages/GroupMessages"));
const GroupDevotionals = lazy(() => import("@/pages/GroupDevotionals"));
const GroupAnnouncements = lazy(() => import("@/pages/GroupAnnouncements"));
const GroupMembers = lazy(() => import("@/pages/GroupMembers"));
const GroupLeave = lazy(() => import("@/pages/GroupLeave"));

function GroupPageFallback() {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <Loader2 className="w-8 h-8 animate-spin" style={{ color: "#b8962e" }} />
    </div>
  );
}

function ChurchPageFallback() {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <Loader2 className="w-8 h-8 animate-spin" style={{ color: "#b8962e" }} />
    </div>
  );
}

function FeaturePageFallback() {
  return <div className="flex items-center justify-center min-h-[50vh]" role="status" aria-label="Loading page">
    <Loader2 className="w-8 h-8 animate-spin text-primary" />
  </div>;
}

function ChurchGateway() {
  const [location] = useLocation();
  const slug = location.split("/")[2] ?? "";
  const { user, emailVerified, getIdToken } = useUser();
  const [membership, setMembership] = useState<"loading" | "member" | "visitor">("loading");

  useEffect(() => {
    if (!user || !emailVerified) { setMembership("visitor"); return; }
    getIdToken().then(token => {
      if (!token) { setMembership("visitor"); return; }
      fetch(`/api/churches/slug/${slug}/my-role`, { headers: { Authorization: `Bearer ${token}` } })
        .then(r => r.json())
        .then(d => setMembership(d.status === "active" ? "member" : "visitor"))
        .catch(() => setMembership("visitor"));
    });
  }, [slug, user, emailVerified]);

  if (membership === "loading") return <ChurchPageFallback />;
  if (membership === "member") return <Suspense fallback={<ChurchPageFallback />}><ChurchHome /></Suspense>;
  return <Suspense fallback={<ChurchPageFallback />}><ChurchPublicHome /></Suspense>;
}

const Router = memo(function Router() {
  return (
    <Suspense fallback={<FeaturePageFallback />}>
    <Switch>
      {/* Group Mode routes */}
      <Route path="/groups/create" component={() => <Suspense fallback={<GroupPageFallback />}><GroupCreate /></Suspense>} />
      <Route path="/groups/join/:code" component={() => <Suspense fallback={<GroupPageFallback />}><GroupJoin /></Suspense>} />
      <Route path="/groups/join" component={() => <Suspense fallback={<GroupPageFallback />}><GroupJoin /></Suspense>} />
      <Route path="/groups" component={() => <Suspense fallback={<GroupPageFallback />}><GroupsHome /></Suspense>} />
      <Route path="/group/:id/prayers" component={() => <Suspense fallback={<GroupPageFallback />}><GroupPrayers /></Suspense>} />
      <Route path="/group/:id/messages" component={() => <Suspense fallback={<GroupPageFallback />}><GroupMessages /></Suspense>} />
      <Route path="/group/:id/devotionals" component={() => <Suspense fallback={<GroupPageFallback />}><GroupDevotionals /></Suspense>} />
      <Route path="/group/:id/announcements" component={() => <Suspense fallback={<GroupPageFallback />}><GroupAnnouncements /></Suspense>} />
      <Route path="/group/:id/members" component={() => <Suspense fallback={<GroupPageFallback />}><GroupMembers /></Suspense>} />
      <Route path="/group/:id/leave" component={() => <Suspense fallback={<GroupPageFallback />}><GroupLeave /></Suspense>} />
      <Route path="/group/:id" component={() => <Suspense fallback={<GroupPageFallback />}><GroupHome /></Suspense>} />
      {/* Church Mode routes */}
      <Route path="/church/create" component={() => <Suspense fallback={<ChurchPageFallback />}><ChurchCreate /></Suspense>} />
      <Route path="/church/join/:code" component={() => <Suspense fallback={<ChurchPageFallback />}><ChurchJoin /></Suspense>} />
      <Route path="/church/join" component={() => <Suspense fallback={<ChurchPageFallback />}><ChurchJoin /></Suspense>} />
      <Route path="/church/:slug/sermons" component={() => <Suspense fallback={<ChurchPageFallback />}><ChurchSermons /></Suspense>} />
      <Route path="/church/:slug/announcements" component={() => <Suspense fallback={<ChurchPageFallback />}><ChurchAnnouncements /></Suspense>} />
      <Route path="/church/:slug/groups" component={() => <Suspense fallback={<ChurchPageFallback />}><ChurchGroups /></Suspense>} />
      <Route path="/church/:slug/prayer" component={() => <Suspense fallback={<ChurchPageFallback />}><ChurchPrayer /></Suspense>} />
      <Route path="/church/:slug/messages" component={() => <Suspense fallback={<ChurchPageFallback />}><ChurchMessaging /></Suspense>} />
      <Route path="/church/:slug/members/:memberId" component={() => <Suspense fallback={<ChurchPageFallback />}><ChurchMemberPublicProfile /></Suspense>} />
      <Route path="/church/:slug/members" component={() => <Suspense fallback={<ChurchPageFallback />}><ChurchMembers /></Suspense>} />
      <Route path="/church/:slug/profile" component={() => <Suspense fallback={<ChurchPageFallback />}><ChurchMemberProfilePage /></Suspense>} />
      <Route path="/church/:slug/departments/:deptSlug" component={() => <Suspense fallback={<ChurchPageFallback />}><ChurchDepartmentView /></Suspense>} />
      <Route path="/church/:slug/departments" component={() => <Suspense fallback={<ChurchPageFallback />}><ChurchDepartments /></Suspense>} />
      <Route path="/church/:slug/dashboard" component={() => <Suspense fallback={<ChurchPageFallback />}><ChurchDashboard /></Suspense>} />
      <Route path="/church/:slug/pastor-dashboard" component={() => <Suspense fallback={<ChurchPageFallback />}><PastorDashboard /></Suspense>} />
      <Route path="/church/:slug/pastor-notes" component={() => <Suspense fallback={<ChurchPageFallback />}><ChurchPastorNotes /></Suspense>} />
      <Route path="/church/:slug/admin" component={() => <Suspense fallback={<ChurchPageFallback />}><ChurchAdminPage /></Suspense>} />
      {/* Public website sub-routes — no auth required */}
      <Route path="/church/:slug/about" component={() => <Suspense fallback={<ChurchPageFallback />}><ChurchPublicAbout /></Suspense>} />
      <Route path="/church/:slug/watch" component={() => <Suspense fallback={<ChurchPageFallback />}><ChurchPublicWatch /></Suspense>} />
      <Route path="/church/:slug/events" component={() => <Suspense fallback={<ChurchPageFallback />}><ChurchPublicEvents /></Suspense>} />
      <Route path="/church/:slug/ministries" component={() => <Suspense fallback={<ChurchPageFallback />}><ChurchPublicMinistries /></Suspense>} />
      <Route path="/church/:slug/contact" component={() => <Suspense fallback={<ChurchPageFallback />}><ChurchPublicContact /></Suspense>} />
      <Route path="/church/:slug/join-us" component={() => <Suspense fallback={<ChurchPageFallback />}><ChurchPublicJoin /></Suspense>} />
      <Route path="/church/:slug/visit" component={() => <Suspense fallback={<ChurchPageFallback />}><ChurchPublicVisit /></Suspense>} />
      {/* Smart gateway: members see ChurchHome, visitors see ChurchPublicHome */}
      <Route path="/church/:slug" component={ChurchGateway} />
      <Route path="/church" component={() => <Suspense fallback={<ChurchPageFallback />}><ChurchLanding /></Suspense>} />
      <Route path="/reading-plans/learning-to-pray" component={PrayerReadingPlan} />
      <Route path="/today/translation"><SundaySchoolTranslation today /></Route>
      <Route path="/" component={Home} />
      <Route path="/archive" component={Archive} />
      {/* Keep the admin component identity stable across parent renders and upload notifications. */}
      <Route path="/admin"><Suspense fallback={<FeaturePageFallback />}><Admin /></Suspense></Route>
      <Route path="/about" component={About} />
      <Route path="/updates" component={Updates} />
      <Route path="/promotions" component={Promotions} />
      <Route path="/shop/read/:editionId"><Suspense fallback={<FeaturePageFallback />}><ShopBookReader /></Suspense></Route>
      <Route path="/shop/natural-voice"><Suspense fallback={<FeaturePageFallback />}><NaturalVoiceLibrary /></Suspense></Route>
      <Route path="/shop/listen/:editionId"><Suspense fallback={<FeaturePageFallback />}><ShopBookReader /></Suspense></Route>
      <Route path="/shop/:productId"><Suspense fallback={<FeaturePageFallback />}><MinistryShop /></Suspense></Route>
      <Route path="/shop"><Suspense fallback={<FeaturePageFallback />}><MinistryShop /></Suspense></Route>
      <Route path="/discipleship" component={Discipleship} />
      <Route path="/prayer-counseling" component={PrayerCounseling} />
      <Route path="/my-requests" component={MyPrayerRequests} />
      <Route path="/testimonies" component={TestimonyWall} />
      <Route path="/quick-prayer" component={QuickPrayer} />
      <Route path="/daily-promise" component={DailyPromise} />
      <Route path="/gifts"><Suspense fallback={<FeaturePageFallback />}><MinistryGifts /></Suspense></Route>
        <Route path="/presente"><Suspense fallback={<FeaturePageFallback />}><SongGift /></Suspense></Route>
      <Route path="/music/purchases"><Suspense fallback={<FeaturePageFallback />}><MusicPurchases /></Suspense></Route>
      <Route path="/music/:slug"><Suspense fallback={<FeaturePageFallback />}><SongDetail /></Suspense></Route>
      <Route path="/music"><Suspense fallback={<FeaturePageFallback />}><Music /></Suspense></Route>
      <Route path="/signin" component={SignIn} />
      <Route path="/daily-email" component={DailyEmail} />
      <Route path="/my-library" component={MyLibrary} />
      <Route path="/account" component={AccountPage} />
      <Route path="/devotional/today" component={PublicDevotionalToday} />
      <Route path="/offline-content" component={OfflineContent} />
      <Route path="/devotional/:date" component={SingleDevotional} />
      <Route path="/public/archive" component={PublicArchive} />
      <Route path="/privacy-policy" component={PrivacyPolicy} />
      <Route path="/terms-of-use" component={TermsOfUse} />
      <Route path="/disclaimer" component={Disclaimer} />
      <Route path="/church-mode-policy" component={ChurchModePolicyPage} />
      <Route path="/contact" component={Contact} />
      <Route path="/contact/compose" component={ContactCompose} />
      <Route path="/contact/general" component={GeneralInquiries} />
      <Route path="/contact/feedback" component={Feedback} />
      <Route path="/contact/partnership" component={Partnership} />
      <Route path="/prayer" component={PrayerCounseling} />
      <Route path="/support" component={Support} />
      <Route path="/how-to-use" component={HowToUse} />
      <Route path={BIBLE_CARD_EDITOR_PATH}><Suspense fallback={<FeaturePageFallback />}><BibleCardStudio /></Suspense></Route>
      <Route path="/bible" component={() => <Suspense fallback={<FeaturePageFallback />}><Bible /></Suspense>} />
      <Route path="/sunday-school/translation"><SundaySchoolTranslation /></Route>
      <Route path="/sunday-school/:id" component={SundaySchoolLessonPage} />
      <Route path="/sunday-school" component={SundaySchool} />
      <Route path="/inbox" component={Inbox} />
      <Route path="/admin-login" component={AdminLogin} />
      <Route path="/interactive" component={() => <Suspense fallback={<FeaturePageFallback />}><GamesHub /></Suspense>} />
      <Route path="/interactive/create" component={() => <Suspense fallback={<FeaturePageFallback />}><CreateGamePage /></Suspense>} />
      <Route path="/interactive/:gameSlug" component={() => <Suspense fallback={<FeaturePageFallback />}><GamePage /></Suspense>} />
      <Route path="/loopnest" component={LoopNestSeparated} />
      <Route path="/loopnest/login" component={LoopNestSeparated} />
      <Route path="/loopnest/dashboard" component={LoopNestSeparated} />
      <Route path="/loopnest/builder" component={LoopNestSeparated} />
      <Route component={NotFound} />
    </Switch>
    </Suspense>
  );
});

const seasonalReadingPages = new Set(["/", "/sunday-school", "/daily-promise", "/reading-plans/learning-to-pray", "/shop"]);

function AppContent() {
  useOfflineSync();
  useLanguageAutoApply();
  const { isTransitioning, completeTransition } = useMenuTransition();
  const [location] = useLocation();
  const { currentSong } = useMusicPlayer();
  const search = useSearch();
  const { date, stage, paused, reducedMotion } = useHolidaySeason();
  const seasonalPage = seasonalReadingPages.has(location);
  const previewWelcome = new URLSearchParams(search).has("holiday-preview");
  const welcome = (location === "/" || location === "/sunday-school") && !paused && !reducedMotion
    ? getHolidayWelcome(date, search)
    : null;
  // The inline banner handles the new year without interrupting reading.
  const holiday = welcome === "christmas" || previewWelcome ? welcome : null;
  const holidayKey = holiday ? `${location}:${holiday}` : null;
  const [dismissedHoliday, setDismissedHoliday] = useState<string | null>(null);
  const showHoliday = !!holiday && dismissedHoliday !== holidayKey;
  useEffect(() => { setDismissedHoliday(null); }, [holidayKey]);

  useEffect(() => {
    stopAudioOnNavigate();
    trackFeatureArrival(location);
  }, [location]);

  useEffect(() => {
    if (location.startsWith("/admin") || (window as any).Capacitor?.isNativePlatform?.()) return;
    try {
      const browserId = getAudienceBrowserId();
      // One browser per UTC day, regardless of how many pages it opens.
      fetch("/api/analytics/visit", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ browserId }), keepalive: true,
      }).catch(() => {});
    } catch { /* Analytics must never interrupt the site. */ }
  }, []);

  const isPublicRoute =
    location.startsWith("/devotional") || location.startsWith("/public") || location.startsWith("/interactive") || location.startsWith("/loopnest");


  // Group mode shell routes (have their own header/layout via GroupModeShell)
  const groupIdPath = location.startsWith("/group/") && !isNaN(Number(location.split("/")[2]));
  if (groupIdPath) {
    return <Router />;
  }

  // Church mode shell routes (have their own header/layout)
  const churchSlugPath = location.startsWith("/church/") && !["create", "join"].includes(location.split("/")[2] ?? "");
  if (churchSlugPath) {
    return <Router />;
  }

  if (isPublicRoute) {
    return (
      <>
        <Router />
        <PromisePopup />
        <AudioMiniPlayer />
      </>
    );
  }

  return (
    <>
      <div className="min-h-screen flex flex-col bg-background font-sans text-foreground">
        <Header />
        <main
          className={`flex-grow container mx-auto px-4 pt-6 sm:pt-8 ${currentSong ? "pb-28 sm:pb-32" : "pb-12 sm:pb-16"} ${seasonalPage ? "devotional-holiday-page" : ""}`}
          data-holiday-stage={seasonalPage ? stage : undefined}
        >
          {seasonalPage && <HolidayEffects />}
          <Router />
        </main>
        <Footer />
        <Toaster />
        {location !== BIBLE_CARD_EDITOR_PATH && !showHoliday && <>
          <NotificationPrompt />
          <NotificationTrigger />
          {location !== "/daily-promise" && <PromisePopup />}
        </>}
        {!showHoliday && <WalkthroughModal />}
        {showHoliday && holiday && <HolidayWelcome key={holidayKey} holiday={holiday} onClose={() => setDismissedHoliday(holidayKey)} />}
        <FloatingFeedbackButton />
        <AudioMiniPlayer />
        <OfflineStatusBanner />
      </div>
      <MenuTransitionOverlay isVisible={isTransitioning} onComplete={completeTransition} />
    </>
  );
}

function App() {
  const [location] = useLocation();
  // These standalone routes do not mount account, notifications, music or audience analytics providers.
  if (location === "/childrens-corner" || location === "/daily-email/unsubscribe") {
    return <ThemeProvider><Suspense fallback={<FeaturePageFallback />}>{location === "/childrens-corner" ? <ChildrensCorner /> : <DailyEmailUnsubscribe />}</Suspense></ThemeProvider>;
  }
  return (
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AuthProvider>
            <UserProvider>
            <MusicPlayerProvider>
            <NotificationProvider>
              <TranslationProvider>
                <FontSizeProvider>
                  <MenuTransitionProvider>
                    <TooltipProvider>
                      <HolidaySeasonProvider><AppContent /></HolidaySeasonProvider>
                      {/* MiniPlayer rendered here (above all route branches) so it
                          persists across normal, church-mode, and group-mode routes */}
                      <MiniPlayer />
                    </TooltipProvider>
                  </MenuTransitionProvider>
                </FontSizeProvider>
              </TranslationProvider>
            </NotificationProvider>
            </MusicPlayerProvider>
            </UserProvider>
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </HelmetProvider>
  );
}

export default App;

