import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./api/queryClient";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { fetchAuthMe } from "./queries/useAuth";
import { queryKeys } from "./queries/keys";
import { getOrCreateChatThreadForAd } from "./services/chat";
import { getAd } from "./services/listings";
import { LoadingProvider } from "./context/LoadingContext";
import Header from "./components/Header";
import Home, { HOME_LISTINGS_PREVIEW } from "./components/Home";
import Footer from "./components/Footer";
import FooterInfoPage from "./components/FooterInfoPage";
import LoginModal from "./components/LoginModal";
import OAuthCallbackPage from "./components/OAuthCallbackPage";
import ListingClaimPage from "./components/ListingClaimPage";
import MessagesDrawer from "./components/MessagesDrawer";
import MyAdsPage from "./components/MyAdsPage";
import MyFavouritesPage from "./components/MyFavouritesPage";
import VideoPlayerModal from "./components/VideoPlayerModal";
import EditAdModal from "./components/EditAdModal";
import CreateAdModal from "./components/CreateAdModal";
import AdminDashboard from "./components/AdminDashboard";
import ShopPage from "./components/ShopPage";
import ProductDetailPage from "./components/ProductDetailPage";
import ExternalProductDetailPage from "./components/ExternalProductDetailPage";
import TopSellersPage from "./components/TopSellersPage";
import {
  DEFAULT_LANGUAGE,
  LOCALE_STORAGE_KEY,
  SUPPORTED_LANGUAGES,
  applyLanguageToDocument,
  isRtlLanguage,
} from "./i18n";
import {
  isAdminDashboardPath,
  matchShopPath,
  matchListingPath,
  matchExternalListingPath,
  listingPathForId,
  externalListingPathForId,
  matchCheckoutPath,
  matchFooterInfoPath,
  normalizePathname,
  pushPath,
  shopPathForUser,
  subscribePathname,
  ADMIN_DASHBOARD_PATH,
  LISTINGS_PAGE_PATH,
  SELLERS_PAGE_PATH,
  MY_ADS_PAGE_PATH,
  MY_FAVOURITES_PAGE_PATH,
  isListingsPagePath,
  isSellersPagePath,
  isMyAdsPagePath,
  isMyFavouritesPagePath,
  isOAuthCallbackPath,
  matchClaimPath,
} from "./utils/routing";

const LISTING_PDP_RETURN_KEY = "marketplace-listing-pdp-return";
const LOGIN_RETURN_PATH_KEY = "marketplace-login-return-path";

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <LoadingProvider>
        <AuthProvider>
          <Shell />
        </AuthProvider>
      </LoadingProvider>
    </QueryClientProvider>
  );
}

function Shell() {
  const { user } = useAuth();
  const { i18n } = useTranslation();
  const [pathname, setPathname] = useState(() =>
    normalizePathname(window.location.pathname),
  );
  const [page, setPage] = useState("listings");
  const [navId, setNavId] = useState(() => {
    if (typeof window === "undefined") return "home";
    return isListingsPagePath(normalizePathname(window.location.pathname))
      ? "listings"
      : "home";
  });
  const [locale, setLocaleState] = useState(() => {
    if (typeof window === "undefined") return DEFAULT_LANGUAGE;
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved && SUPPORTED_LANGUAGES.includes(saved)) return saved;
    return i18n.language && SUPPORTED_LANGUAGES.includes(i18n.language)
      ? i18n.language
      : DEFAULT_LANGUAGE;
  });

  const setLocale = useCallback(
    (next) => {
      if (!next || !SUPPORTED_LANGUAGES.includes(next)) return;
      setLocaleState(next);
      if (i18n.language !== next) {
        i18n.changeLanguage(next);
      }
      applyLanguageToDocument(next);
    },
    [i18n],
  );

  useEffect(() => {
    if (i18n.language !== locale) {
      i18n.changeLanguage(locale);
    }
    applyLanguageToDocument(locale);
  }, [locale, i18n]);

  // Keep local state in sync if i18n.changeLanguage() is invoked from elsewhere
  // (e.g. another component). This guarantees that `dir` and the active locale
  // always reflect the real i18next state, so the whole tree re-renders.
  useEffect(() => {
    function onLanguageChanged(lang) {
      if (!lang || !SUPPORTED_LANGUAGES.includes(lang)) return;
      setLocaleState((prev) => (prev === lang ? prev : lang));
      applyLanguageToDocument(lang);
    }
    i18n.on("languageChanged", onLanguageChanged);
    return () => i18n.off("languageChanged", onLanguageChanged);
  }, [i18n]);

  const isRtl = isRtlLanguage(locale);
  const [searchQuery, setSearchQuery] = useState("");
  const [category, setCategory] = useState(null);
  const [cityFilter, setCityFilter] = useState(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginAuthIntent, setLoginAuthIntent] = useState("signin");
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [messagesThreadId, setMessagesThreadId] = useState(null);
  const [videoSession, setVideoSession] = useState(null);
  const [editingAd, setEditingAd] = useState(null);
  const [createAdOpen, setCreateAdOpen] = useState(false);
  const pendingAuthActionRef = useRef(null);

  const openVideoPlayer = useCallback((ad, playlist) => {
    if (!ad) return;
    const list =
      Array.isArray(playlist) && playlist.length > 0 ? playlist : [ad];
    const index = Math.max(
      0,
      list.findIndex((a) => a.id === ad.id),
    );
    setVideoSession({ ad: list[index] ?? ad, playlist: list, index });
  }, []);

  const setVideoIndex = useCallback((index) => {
    setVideoSession((s) => {
      if (!s?.playlist?.length) return s;
      const next =
        ((index % s.playlist.length) + s.playlist.length) % s.playlist.length;
      return { ...s, index: next, ad: s.playlist[next] };
    });
  }, []);

  const openMessages = useCallback((threadId) => {
    if (threadId && typeof threadId === "string") {
      setMessagesThreadId(threadId);
    } else {
      setMessagesThreadId(null);
    }
    setNavId("messages");
    setMessagesOpen(true);
  }, []);

  const closeMessages = useCallback(() => {
    setMessagesOpen(false);
    setMessagesThreadId(null);
  }, []);

  const openLoginModal = useCallback((intent = "signin") => {
    try {
      sessionStorage.setItem(
        LOGIN_RETURN_PATH_KEY,
        normalizePathname(window.location.pathname),
      );
    } catch {
      /* private mode / quota */
    }
    setLoginAuthIntent(intent === "signup" ? "signup" : "signin");
    setLoginOpen(true);
  }, []);

  const requireLogin = useCallback(
    () => openLoginModal("signin"),
    [openLoginModal],
  );

  const clearPendingAuthAction = useCallback(() => {
    pendingAuthActionRef.current = null;
  }, []);

  const requireLoginForContactSeller = useCallback(
    (listingId) => {
      if (!listingId) {
        requireLogin();
        return;
      }
      pendingAuthActionRef.current = { type: "contactSeller", listingId };
      openLoginModal("signup");
    },
    [openLoginModal, requireLogin],
  );

  const openCreateAd = useCallback(() => {
    if (!user) {
      requireLogin();
      return;
    }
    setCreateAdOpen(true);
  }, [user, requireLogin]);

  const resetPathToHome = useCallback(() => {
    pushPath("/");
    setPathname(normalizePathname("/"));
  }, []);

  const goShop = useCallback((uid) => {
    if (!uid) return;
    const path = shopPathForUser(uid);
    pushPath(path);
    setPathname(normalizePathname(path));
  }, []);

  const goListingsPage = useCallback(() => {
    pushPath(LISTINGS_PAGE_PATH);
    setPathname(normalizePathname(LISTINGS_PAGE_PATH));
    setNavId("listings");
    setPage("listings");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const goAdminDashboard = useCallback(() => {
    pushPath(ADMIN_DASHBOARD_PATH);
    setPathname(normalizePathname(ADMIN_DASHBOARD_PATH));
  }, []);

  const goListingDetail = useCallback((adId) => {
    if (!adId) return;
    try {
      const cur = normalizePathname(window.location.pathname);
      if (!matchListingPath(cur) && !matchExternalListingPath(cur)) {
        sessionStorage.setItem(LISTING_PDP_RETURN_KEY, cur);
      }
    } catch {
      /* ignore private mode / quota */
    }
    const path = listingPathForId(adId);
    pushPath(path);
    setPathname(normalizePathname(path));
    window.scrollTo(0, 0);
  }, []);

  const goExternalListingDetail = useCallback((listingOrId) => {
    const id =
      typeof listingOrId === "string" ? listingOrId : listingOrId?.id;
    if (!id) return;
    try {
      const cur = normalizePathname(window.location.pathname);
      if (!matchListingPath(cur) && !matchExternalListingPath(cur)) {
        sessionStorage.setItem(LISTING_PDP_RETURN_KEY, cur);
      }
    } catch {
      /* ignore */
    }
    const path = externalListingPathForId(id);
    pushPath(path);
    setPathname(normalizePathname(path));
    window.scrollTo(0, 0);
  }, []);

  const closeListingDetail = useCallback(() => {
    let ret = "/";
    try {
      const stored = sessionStorage.getItem(LISTING_PDP_RETURN_KEY);
      if (stored) {
        const n = normalizePathname(stored);
        if (!matchListingPath(n) && !matchExternalListingPath(n)) ret = n;
      }
      sessionStorage.removeItem(LISTING_PDP_RETURN_KEY);
    } catch {
      /* ignore */
    }
    pushPath(ret);
    setPathname(normalizePathname(ret));
    if (isListingsPagePath(normalizePathname(ret))) setNavId("listings");
    else if (normalizePathname(ret) === "/") setNavId("home");
    window.scrollTo(0, 0);
  }, []);

  const goSellersPage = useCallback(() => {
    pushPath(SELLERS_PAGE_PATH);
    setPathname(normalizePathname(SELLERS_PAGE_PATH));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const goHome = useCallback(() => {
    resetPathToHome();
    setPage("listings");
    setNavId("home");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [resetPathToHome]);

  const navigateToPath = useCallback((nextPath) => {
    const next = normalizePathname(nextPath || "/");
    pushPath(next);
    setPathname(next);
    window.scrollTo(0, 0);
  }, []);

  const resumePendingAuthAction = useCallback(async () => {
    const action = pendingAuthActionRef.current;
    pendingAuthActionRef.current = null;
    if (!action) return;

    if (action.type === "contactSeller" && action.listingId) {
      try {
        const session = await queryClient.fetchQuery({
          queryKey: queryKeys.auth.me(),
          queryFn: fetchAuthMe,
        });
        const currentUser = session?.user;
        const ad = await getAd(action.listingId);
        if (!ad) return;
        if (currentUser?.uid && ad.ownerUid === currentUser.uid) {
          openMessages();
          return;
        }
        const threadId = await getOrCreateChatThreadForAd(ad);
        queryClient.invalidateQueries({ queryKey: queryKeys.chat.all });
        openMessages(threadId);
      } catch (err) {
        console.error("resumePendingAuthAction contactSeller", err);
        openMessages();
      }
    }
  }, [openMessages]);

  /** After phone sign-in: return to the page the user was on, or home. */
  const navigateAfterPhoneLogin = useCallback(() => {
    let path = "/";
    try {
      const stored = sessionStorage.getItem(LOGIN_RETURN_PATH_KEY);
      sessionStorage.removeItem(LOGIN_RETURN_PATH_KEY);
      if (stored) path = normalizePathname(stored);
    } catch {
      /* ignore */
    }
    if (!path) path = "/";
    pushPath(path);
    setPathname(path);
    if (path === "/" || path === "") {
      setPage("listings");
      setNavId("home");
    } else if (isListingsPagePath(path)) {
      setPage("listings");
      setNavId("listings");
    } else if (matchListingPath(path)?.listingId) {
      setPage("listings");
    } else if (matchCheckoutPath(path)?.listingId) {
      setPage("listings");
    } else if (isSellersPagePath(path)) {
      setPage("listings");
    } else if (isAdminDashboardPath(path)) {
      setPage("listings");
    } else if (matchShopPath(path)?.userId) {
      setPage("listings");
    } else if (matchFooterInfoPath(path)) {
      setPage("listings");
    } else if (isMyAdsPagePath(path)) {
      setPage("listings");
    } else if (isMyFavouritesPagePath(path)) {
      setPage("listings");
    }
    window.scrollTo(0, 0);
  }, []);

  const handleAuthSuccess = useCallback(async () => {
    setLoginOpen(false);
    navigateAfterPhoneLogin();
    await resumePendingAuthAction();
  }, [navigateAfterPhoneLogin, resumePendingAuthAction]);

  const closeLoginModal = useCallback(() => {
    setLoginOpen(false);
    clearPendingAuthAction();
  }, [clearPendingAuthAction]);

  useEffect(() => {
    return subscribePathname(() =>
      setPathname(normalizePathname(window.location.pathname)),
    );
  }, []);

  // Checkout removed: old /checkout/:id links go to the listing PDP.
  useLayoutEffect(() => {
    const m = matchCheckoutPath(pathname);
    if (!m?.listingId) return;
    const target = listingPathForId(m.listingId);
    if (normalizePathname(pathname) === normalizePathname(target)) return;
    pushPath(target);
    setPathname(normalizePathname(target));
    window.scrollTo(0, 0);
  }, [pathname]);

  function scrollToId(id) {
    requestAnimationFrame(() => {
      document
        .getElementById(id)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function handleNavigate(id) {
    if (
      isAdminDashboardPath(pathname) ||
      matchShopPath(pathname) ||
      matchListingPath(pathname) ||
      matchCheckoutPath(pathname) ||
      isSellersPagePath(pathname) ||
      isMyAdsPagePath(pathname) ||
      isMyFavouritesPagePath(pathname) ||
      matchFooterInfoPath(pathname)
    ) {
      resetPathToHome();
    }

    if (id === "messages") {
      if (!user) {
        requireLogin();
        return;
      }
      openMessages();
      return;
    }

    if (id === "myads") {
      if (!user) {
        requireLogin();
        return;
      }
      pushPath(MY_ADS_PAGE_PATH);
      setPathname(normalizePathname(MY_ADS_PAGE_PATH));
      setNavId("myads");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (id === "myfavourites") {
      if (!user) {
        requireLogin();
        return;
      }
      pushPath(MY_FAVOURITES_PAGE_PATH);
      setPathname(normalizePathname(MY_FAVOURITES_PAGE_PATH));
      setNavId("myfavourites");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    setPage("listings");
    if (id === "home") {
      if (normalizePathname(pathname) !== "/") {
        pushPath("/");
        setPathname(normalizePathname("/"));
      }
      setNavId("home");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (id === "categories") {
      if (normalizePathname(pathname) !== "/") {
        pushPath("/");
        setPathname(normalizePathname("/"));
      }
      setNavId("categories");
      scrollToId("categories");
    } else if (id === "listings") {
      setNavId("listings");
      pushPath(LISTINGS_PAGE_PATH);
      setPathname(normalizePathname(LISTINGS_PAGE_PATH));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      setNavId("home");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  const adminRoute = isAdminDashboardPath(pathname);
  const shopMatch = matchShopPath(pathname);
  const shopRoute = !!shopMatch?.userId;
  const listingMatch = matchListingPath(pathname);
  const listingRoute = !!listingMatch?.listingId;
  const externalListingMatch = matchExternalListingPath(pathname);
  const externalListingRoute = !!externalListingMatch?.listingId;
  const checkoutMatch = matchCheckoutPath(pathname);
  const checkoutRoute = !!checkoutMatch?.listingId;
  const sellersRoute = isSellersPagePath(pathname);
  const myAdsRoute = isMyAdsPagePath(pathname);
  const myFavouritesRoute = isMyFavouritesPagePath(pathname);
  const footerInfoPath = matchFooterInfoPath(pathname);
  const footerInfoRoute = !!footerInfoPath;
  const oauthCallbackRoute = isOAuthCallbackPath(pathname);
  const claimMatch = matchClaimPath(pathname);
  const claimRoute = !!claimMatch?.token;
  const isListings = page === "listings";
  const pathNorm = normalizePathname(pathname);
  const isHomeMarketplace =
    !shopRoute &&
    !adminRoute &&
    !listingRoute &&
    !externalListingRoute &&
    !checkoutRoute &&
    !sellersRoute &&
    !myAdsRoute &&
    !myFavouritesRoute &&
    !footerInfoRoute &&
    !claimRoute &&
    isListings &&
    pathNorm === "/";
  const isListingsStandalone =
    !shopRoute &&
    !adminRoute &&
    !listingRoute &&
    !externalListingRoute &&
    !checkoutRoute &&
    !sellersRoute &&
    !myAdsRoute &&
    !myFavouritesRoute &&
    !footerInfoRoute &&
    !claimRoute &&
    isListings &&
    isListingsPagePath(pathname);
  const headerNavId =
    !isListings ||
    adminRoute ||
    shopRoute ||
    listingRoute ||
    externalListingRoute ||
    checkoutRoute ||
    sellersRoute ||
    myAdsRoute ||
    myFavouritesRoute ||
    footerInfoRoute ||
    claimRoute
      ? ""
      : isListingsStandalone
        ? "listings"
        : navId;

  if (oauthCallbackRoute) {
    return (
      <div
        dir={isRtl ? "rtl" : "ltr"}
        lang={locale}
        className="min-h-screen bg-slate-50 text-slate-900 antialiased"
      >
        <OAuthCallbackPage onSuccess={handleAuthSuccess} onGoHome={goHome} />
      </div>
    );
  }

  if (claimRoute) {
    return (
      <div
        dir={isRtl ? "rtl" : "ltr"}
        lang={locale}
        className="min-h-screen bg-slate-50 text-slate-900 antialiased"
      >
        <ListingClaimPage
          token={claimMatch.token}
          onGoHome={goHome}
          onClaimed={(listingId) => {
            if (listingId) goListingDetail(listingId);
            else goHome();
          }}
        />
      </div>
    );
  }

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      lang={locale}
      className="min-h-screen bg-slate-50 text-slate-900 antialiased"
    >
      <Header
        activeNavId={headerNavId}
        locale={locale}
        onLocaleChange={setLocale}
        onNavigate={handleNavigate}
        onOpenListing={goListingDetail}
        onOpenMessages={() => {
          if (!user) {
            requireLogin();
            return;
          }
          openMessages();
        }}
        onLogin={openLoginModal}
        onVisitOwnShop={() => {
          if (!user?.uid) return;
          goShop(user.uid);
        }}
        onAdminDashboard={goAdminDashboard}
        onCreateAd={openCreateAd}
        transparent={isHomeMarketplace}
      />

      {shopRoute && !footerInfoRoute && (
        <ShopPage
          sellerId={shopMatch.userId}
          onRequireLogin={requireLogin}
          onPlay={openVideoPlayer}
          onOpenListing={goListingDetail}
          onEdit={(ad) => {
            if (!user) {
              requireLogin();
              return;
            }
            setEditingAd(ad);
          }}
          onCreateAd={openCreateAd}
          onNavigateHome={resetPathToHome}
          onVisitShop={goShop}
        />
      )}

      {!shopRoute &&
        !adminRoute &&
        !checkoutRoute &&
        !sellersRoute &&
        !footerInfoRoute &&
        listingRoute && (
          <ProductDetailPage
            listingId={listingMatch.listingId}
            onBack={closeListingDetail}
            onPlay={openVideoPlayer}
            onVisitShop={goShop}
            onRequireLogin={() =>
              requireLoginForContactSeller(listingMatch.listingId)
            }
            onOpenMessages={(threadId) => openMessages(threadId)}
            onEdit={(ad) => {
              if (!user) {
                requireLogin();
                return;
              }
              setEditingAd(ad);
            }}
          />
        )}

      {!shopRoute &&
        !adminRoute &&
        !checkoutRoute &&
        !sellersRoute &&
        !footerInfoRoute &&
        externalListingRoute && (
          <ExternalProductDetailPage
            listingId={externalListingMatch.listingId}
            onBack={closeListingDetail}
          />
        )}

      {!shopRoute &&
        !adminRoute &&
        !checkoutRoute &&
        !listingRoute &&
        !externalListingRoute &&
        !footerInfoRoute &&
        sellersRoute && (
          <TopSellersPage
            onClose={resetPathToHome}
            onNavigateHome={resetPathToHome}
            onVisitShop={goShop}
          />
        )}

      {!shopRoute &&
        !checkoutRoute &&
        !sellersRoute &&
        !footerInfoRoute &&
        adminRoute && (
          <main className="min-h-screen">
            <AdminDashboard
              onRequireLogin={requireLogin}
              onNavigateHome={resetPathToHome}
            />
          </main>
        )}

      {!shopRoute &&
        !adminRoute &&
        !listingRoute &&
        !externalListingRoute &&
        !checkoutRoute &&
        !sellersRoute &&
        !myAdsRoute &&
        !myFavouritesRoute &&
        !footerInfoRoute &&
        isListings && (
          <main>
            <Home
              isHomeMarketplace={isHomeMarketplace}
              isListingsStandalone={isListingsStandalone}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              category={category}
              onCategoryChange={setCategory}
              cityFilter={cityFilter}
              onCityChange={setCityFilter}
              onHeroSearchSubmit={() => scrollToId("listings")}
              onCreateAd={openCreateAd}
              onRequireLogin={requireLogin}
              onPlay={openVideoPlayer}
              onOpenListing={goListingDetail}
              onOpenExternalListing={goExternalListingDetail}
              onEditAd={(ad) => {
                if (!user) {
                  requireLogin();
                  return;
                }
                setEditingAd(ad);
              }}
              onVisitShop={goShop}
              previewLimitHome={
                isHomeMarketplace ? HOME_LISTINGS_PREVIEW : undefined
              }
              onViewAllHome={isHomeMarketplace ? goListingsPage : undefined}
              onViewAllSellers={goSellersPage}
            />
          </main>
        )}

      {!shopRoute &&
        !adminRoute &&
        !listingRoute &&
        !externalListingRoute &&
        !checkoutRoute &&
        !sellersRoute &&
        !footerInfoRoute &&
        myAdsRoute && (
          <main className="min-h-screen pt-4">
            <MyAdsPage
              onRequireLogin={requireLogin}
              onEditAd={(ad) => {
                if (!user) {
                  requireLogin();
                  return;
                }
                setEditingAd(ad);
              }}
              onCreateAd={openCreateAd}
            />
          </main>
        )}

      {!shopRoute &&
        !adminRoute &&
        !listingRoute &&
        !externalListingRoute &&
        !checkoutRoute &&
        !sellersRoute &&
        !footerInfoRoute &&
        myFavouritesRoute && (
          <main className="min-h-screen pt-4">
            <MyFavouritesPage
              onRequireLogin={requireLogin}
              onOpenListing={goListingDetail}
              onBrowseListings={goListingsPage}
            />
          </main>
        )}

      {!shopRoute && !adminRoute && footerInfoRoute && (
        <FooterInfoPage
          path={footerInfoPath}
          onBack={goHome}
          onNavigate={navigateToPath}
        />
      )}

      {!adminRoute && (
        <Footer onHome={goHome} onNavigatePath={navigateToPath} />
      )}

      <LoginModal
        open={loginOpen}
        authIntent={loginAuthIntent}
        onClose={closeLoginModal}
        onSignedIn={handleAuthSuccess}
      />
      <MessagesDrawer
        open={messagesOpen}
        onClose={closeMessages}
        initialThreadId={messagesThreadId}
        onRequireLogin={requireLogin}
      />
      <VideoPlayerModal
        open={!!videoSession}
        ad={videoSession?.ad}
        playlist={videoSession?.playlist}
        currentIndex={videoSession?.index ?? 0}
        onChangeIndex={setVideoIndex}
        onClose={() => setVideoSession(null)}
      />
      <EditAdModal
        open={!!editingAd}
        ad={editingAd}
        onClose={() => setEditingAd(null)}
        onSaved={() => {}}
      />
      <CreateAdModal
        open={createAdOpen}
        onClose={() => setCreateAdOpen(false)}
        onCreated={() => {}}
      />
    </div>
  );
}
