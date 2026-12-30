import { maps, getActiveMap } from './config';
import { getAllowedMapsForRole, resolveAllowedMapSelection } from './access';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { lazy, Suspense, useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { APP_VERSION } from '@/lib/version';
import { currentBirdOfYear } from '@/lib/birdOfYear';
import { featureVersionParam, type FeatureId } from '@/lib/featureVersions';
import { fetchSharedAvatars, getMergedAvatars, notifyIframe } from '@/lib/avatar-storage';
import { LINNULIIGID_SCOPE, RARILIIN_SCOPE, USA_CO_SCOPE, USA_PA_SCOPE, USA_I70_SCOPE, SPECIES_SCOPES, type SpeciesScopeConfig, type SpeciesScopeId } from '@/lib/mapScope';
import { resolveProxyBase } from '@/config/proxyEndpoint';
import { buildSpeciesMetaLookupFallback, getScopedSpeciesMeta, loadSpeciesMeta, seedSpeciesMetaFallback, upsertSpeciesMeta } from '@/lib/speciesMeta';
import { refreshSpeciesMetaFromCloud, saveSpeciesMetaToCloud, downloadSpeciesMetaJson, uploadSpeciesMetaJson } from '@/lib/speciesMetaCloud';
import { loadCustomSpecies } from '@/lib/customSpecies';
import { refreshCustomSpeciesFromCloud } from '@/lib/customSpeciesCloud';
import { addDiscoveredSpeciesBatch } from '@/lib/discoveredSpecies';
import { broadcastSupabaseConfigToMapIframes, getSupabaseAnonKey, getSupabaseUrl, isDeveloperModeEnabled, validateSupabaseConfig } from '@/config/supabaseConfig';
import { useAuth } from '@/features/auth/AuthContext';
import { PERMISSIONS } from '@/features/auth/permissions';
import { isPredictionRating, loadMyPredictionRatings, upsertPredictionRating } from '@/lib/predictionRatings';
import {
  AUTO_CROSSOUT_SCOPES, type MapScope, effectiveHidden, loadSpeciesVisibility, saveSpeciesVisibility, loadLocalBroughtBack, loadLocalHidden,
} from '@/lib/speciesVisibility';
import { AUTO_CROSSOUT_LIST_EVENT, getAutoCrossoutNames, refreshAutoCrossout, watchAutoCrossout } from '@/lib/autoCrossout';
import { getSpeciesScopeByMapId, SPECIES_PREDICTION_EVENT_TYPES, type SpeciesPredictionRequestPayload } from '@/lib/speciesPrediction';
import { loadSpeciesPredictionSettings } from '@/lib/speciesPredictionSettings';
import { runSpeciesPredictionRequest } from '@/lib/speciesPredictionRunner';
import { isSpeciesPredictionEnabled, isGpsEnabled } from '@/lib/settings';
import { ACTIVE_PREDICTION_IFRAME_READY_MESSAGE, ACTIVE_PREDICTION_SPECIES_EVENT, ACTIVE_PREDICTION_SPECIES_MESSAGE, getActivePredictionSpecies, setActivePredictionSpecies, type ActivePredictionSpecies } from '@/lib/activePredictionSpecies';
import { normalizeSpeciesName } from '@/lib/textNormalize';
import { DEFAULT_EBIRD_CODES } from '@/lib/defaultEbirdCodes';
import { runBundledSpeciesBackfill } from '@/lib/speciesMetaBackfill';
import { loadGbifPins, addGbifPin, removeGbifPin, type GbifPin } from '@/lib/gbifPins';
import { loadPoiPins, upsertPoiPin, upsertManyPoiPins, removePoiPin, type PoiPin } from '@/lib/poiPins';
import { loadEbirdPins, addEbirdPin, removeEbirdPin, type EbirdPin } from '@/lib/ebirdPins';
import { answerBirdweatherRequest, isBirdweatherRequest, parseBirdweatherWrong, saveBirdweatherWrong } from '@/lib/birdweather';
import { answerHotspotRequest, parseHotspotRequest } from '@/lib/hotspots';
import { answerProtectedExact, parseProtectedExactRequest } from '@/lib/protectedExact';
import { log } from '@/lib/eventLog';
import { toast } from 'sonner';
import {
  SPECIES_PREDICTION_DEBUG_PANEL_STATE_MESSAGE,
  SPECIES_PREDICTION_DEBUG_RESYNC_EVENT,
  SPECIES_PREDICTION_DEBUG_RERUN_EVENT,
  getSpeciesPredictionDebugSnapshot,
  setSpeciesPredictionDebugBackendResponse,
  setSpeciesPredictionDebugPanelPayload,
  setSpeciesPredictionDebugPanelState,
  setSpeciesPredictionTransportError,
  updateSpeciesPredictionTransport,
  updateSpeciesPredictionDebugContext,
} from '@/lib/speciesPredictionDebug';

// P227e: a sighting from a social media link; admins only, so nobody else downloads it.
const SightingSheet = lazy(() => import('@/features/sightings/SightingSheet'));

/* P40: half the iframe sidebar width per map, so the floating selector centres over the map area on desktop. */
const SIDEBAR_HALF: Record<string, number> = { 'linnuliigid-ee': 180, rariliin: 180, europe: 210 };
// P109: feature versions passed to each map iframe as ?fv= (first id = the map itself, shown in the sidebar footer).
const MAP_FEATURE_IDS: Record<string, readonly FeatureId[]> = {
  'linnuliigid-ee': ['linnuliigid', 'ebird-ee', 'tuulekaart', 'kevadranne', 'toenaosus', 'toenaosus-ruudud', 'randeajad', 'oodatavad-randajad', 'ennustus', 'trektellen', 'linnukohad', 'juhend'],
  europe: ['euroopa', 'juhend'],
  rariliin: ['rariliin', 'ebird-ee', 'juhend'],
};

const AUTO_REFRESH_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes

const MAP_ID_TO_SCOPE: Record<string, MapScope> = {
  'linnuliigid-ee': 'ee_map',
  'europe': 'europe_map',
  'rariliin': 'rariliin_map',
  'usa-co': 'usa_co_map',
  'usa-pa': 'usa_pa_map',
  'usa-i70': 'usa_i70_map',
};

const SCOPE_BY_MAP_ID: Record<string, SpeciesScopeConfig> = {
  'linnuliigid-ee': LINNULIIGID_SCOPE,
  'europe': LINNULIIGID_SCOPE, // intentional: Europe shares meta with EE
  'rariliin': RARILIIN_SCOPE,
  'usa-co': USA_CO_SCOPE,
  'usa-pa': USA_PA_SCOPE,
  'usa-i70': USA_I70_SCOPE,
};

const POI_SCOPE_BY_MAP_ID: Record<string, string> = {
  'usa-co-poi': 'usa_co_poi',
  'usa-pa-poi': 'usa_pa_poi',
  'usa-i70-poi': 'usa_i70_poi',
};

interface MapTabProps {
  isActive?: boolean;
  onMapChange?: (mapId: string) => void;
}

// P6: posted by the linnuliigid iframe's Ennustus popup. Both payload fields are optional because
// this crosses a postMessage boundary -- the iframe may be an older cached build.
export type OpenUlevaadeMessage = {
  type: 'OPEN_ULEVAADE';
  section?: string;
  ebird_code?: string;
};

export type SidebarStateMessage = {
  type: 'SIDEBAR_STATE';
  open: boolean;
};

type MapWindow = Window & { EBBack?: { leave: (done: () => void) => void } };

/** P243: the place of one rarity find; without it the map goes to the species' own pin. */
type FocusFind = { lat: number; lon: number; last: string; place: string | null; county: string | null; src: string };
type MapNavState = { estbirding?: { activeTab?: string; mapId?: string; focusSpecies?: string; focusFind?: FocusFind } } | null;
function readMapNav(state: unknown): { mapId?: string; focusSpecies?: string; focusFind?: FocusFind } | null {
  const nav = (state as MapNavState)?.estbirding;
  if (!nav || nav.activeTab !== 'kaart') return null;
  return { mapId: typeof nav.mapId === 'string' ? nav.mapId : undefined, focusSpecies: typeof nav.focusSpecies === 'string' ? nav.focusSpecies : undefined, focusFind: nav.focusFind };
}

export default function MapTab({ isActive = true, onMapChange }: MapTabProps) {
  const { user, isAdmin, hasPermission, role, permissions, session } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const availableMaps = useMemo(() => (
    getAllowedMapsForRole(role, permissions, maps)
  ), [permissions, role]);
  const initialMap = useMemo(
    () => resolveAllowedMapSelection({ role, permissions, maps, requestedId: getActiveMap().id }) ?? getActiveMap(),
    [permissions, role],
  );
  const [selectedId, setSelectedId] = useState(initialMap.id);
  // P85e2: a requested map + species from Ulevaade (Naita kaardil). Held until the iframe loads.
  const pendingFocusRef = useRef<{ mapId: string; species: string; find?: FocusFind } | null>(null);
  // P40: true while the iframe's mobile species list covers the map (posted by map-hamburger-control.js).
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // P40: ≥901px = iframe desktop layout (sidebar beside the map). Below that the capsule is positioned by utilities.
  const [isDesktopSelector, setIsDesktopSelector] = useState(() => (typeof window !== 'undefined' ? window.matchMedia('(min-width: 901px)').matches : true));
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 901px)');
    const onChange = () => setIsDesktopSelector(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const fallbackMap = resolveAllowedMapSelection({ role, permissions, maps, requestedId: selectedId }) ?? availableMaps[0] ?? getActiveMap();
  const current = availableMaps.find((m) => m.id === selectedId) ?? fallbackMap;
  const mapScope = MAP_ID_TO_SCOPE[current.id] as MapScope | undefined;
  const speciesScope = SCOPE_BY_MAP_ID[current.id] ?? LINNULIIGID_SCOPE;
  const canEditKevadranne = isAdmin || hasPermission(PERMISSIONS.kevadranneEdit);
  // P221: own Elurikkus species are crossed out automatically (Premium). The refs give late answers the current state.
  const autoAllowed = !!user?.id && hasPermission(PERMISSIONS.autoCrossout);
  const autoAllowedRef = useRef(autoAllowed);
  autoAllowedRef.current = autoAllowed;
  const visibilityTarget = `${mapScope}|${user?.id}`;
  const visibilityTargetRef = useRef(visibilityTarget);
  visibilityTargetRef.current = visibilityTarget;
  const speciesPredictionRuntimeMarker = `${APP_VERSION}|panel-runtime-fix001`;
  const iframeSrc = useMemo(() => {
    const proxyBase = resolveProxyBase();
    const params = new URLSearchParams();
    params.set('v', APP_VERSION);
    params.set('spv', speciesPredictionRuntimeMarker);
    const featureVersions = featureVersionParam(MAP_FEATURE_IDS[current.id] ?? []);
    if (featureVersions) params.set('fv', featureVersions);
    const birdOfYear = currentBirdOfYear();   // P204a: gold pins for the bird of the year
    if (birdOfYear) { params.set('al', birdOfYear.slug); params.set('aly', String(birdOfYear.year)); }
    if (proxyBase) params.set('proxyBase', proxyBase);
    const sep = current.source.includes('?') ? '&' : '?';
    return `${current.source}${sep}${params.toString()}`;
  }, [current.id, current.source, speciesPredictionRuntimeMarker]);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [error, setError] = useState<string | null>(null);
  const iframeReadyRef = useRef(false);
  const iframePredictionReadyRef = useRef(false);
  const iframePredictionStartupGuardRef = useRef<{ active: boolean; speciesName: string }>({ active: false, speciesName: '' });
  const latestPredictionRequestRef = useRef(0);
  const lastAutoRefreshRef = useRef(0);
  const activePredictionSpecies = useMemo(() => {
    const scopeCfg = getSpeciesScopeByMapId(current.id);
    return scopeCfg ? getActivePredictionSpecies(scopeCfg.id) : null;
  }, [current.id]);
  const iframeSyncKey = `${current.id}:${activePredictionSpecies?.scope || 'none'}:${activePredictionSpecies?.speciesKey || 'none'}`;

  useEffect(() => {
    onMapChange?.(selectedId);
  }, [onMapChange, selectedId]);

  useEffect(() => {
    console.debug('[speciesPrediction] iframe runtime src', {
      mapId: current.id,
      source: current.source,
      iframeSrc,
      runtimeMarker: speciesPredictionRuntimeMarker,
    });
    updateSpeciesPredictionDebugContext({
      mapScope: getSpeciesScopeByMapId(current.id)?.id || '',
      panelRuntimeMarker: `${current.id} | ${speciesPredictionRuntimeMarker}`,
    });
  }, [current.id, current.source, iframeSrc, speciesPredictionRuntimeMarker]);

  useEffect(() => {
    const resolved = resolveAllowedMapSelection({ role, permissions, maps, requestedId: selectedId });
    if (resolved && resolved.id !== selectedId) {
      setSelectedId(resolved.id);
    }
  }, [permissions, role, selectedId]);

  // P216c: the old map takes its back-button steps with it (public/maps/shared/back-button.js)
  const switchMap = useCallback((id: string) => {
    const back = (iframeRef.current?.contentWindow as MapWindow | null | undefined)?.EBBack;
    if (back) back.leave(() => setSelectedId(id));
    else setSelectedId(id);
  }, []);

  // Send a postMessage to the iframe (safe wrapper)
  const sendToIframe = useCallback((msg: Record<string, unknown>) => {
    try {
      iframeRef.current?.contentWindow?.postMessage(msg, '*');
    } catch (e) { /* cross-origin safety */ }
  }, []);

  useEffect(() => {
    const nav = readMapNav(location.state);
    if (!nav?.mapId) return;
    const allowed = resolveAllowedMapSelection({ role, permissions, maps, requestedId: nav.mapId });
    if (!allowed || allowed.id !== nav.mapId) return;
    pendingFocusRef.current = nav.focusSpecies ? { mapId: nav.mapId, species: nav.focusSpecies, find: nav.focusFind } : null;
    setSelectedId(nav.mapId);
    if (nav.mapId === selectedId && iframeReadyRef.current && nav.focusSpecies) {
      pendingFocusRef.current = null;
      sendToIframe({ type: 'FOCUS_SPECIES', species: nav.focusSpecies, find: nav.focusFind });
    }
    // consume: a later popstate/refresh must not re-fire the jump
    navigate('/', { replace: true, state: { estbirding: { activeTab: 'kaart' } } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  // Send MAP_SHOWN to iframe so Leaflet can invalidateSize
  const sendMapShown = useCallback(() => sendToIframe({ type: 'MAP_SHOWN' }), [sendToIframe]);

  // Send the GPS gate so the iframe knows whether geolocation is permitted
  const sendGpsConfig = useCallback(
    () => sendToIframe({ type: 'GPS_CONFIG', enabled: isGpsEnabled() }),
    [sendToIframe],
  );

  // Send MAP_REFRESH_VISIBLE to iframe
  const sendRefreshVisible = useCallback(() => {
    if (!iframeReadyRef.current) return;
    sendToIframe({ type: 'MAP_REFRESH_VISIBLE' });
  }, [sendToIframe]);

  // Send APP_INSETS to iframe so it can adjust layout for parent header/nav
  const sendAppInsets = useCallback(() => {
    try {
      const dock = document.querySelector('[data-app-nav="dock"]');
      const r = dock ? dock.getBoundingClientRect() : null;
      const bottomNavPx = r && r.height > 0 ? Math.round(window.innerHeight - r.top + 8) : 0;
      sendToIframe({ type: 'APP_INSETS', headerPx: 0, bottomNavPx });
    } catch (e) { /* cross-origin safety */ }
  }, [sendToIframe]);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 900px)');
    const onChange = () => sendAppInsets();
    mq.addEventListener('change', onChange);
    window.addEventListener('resize', onChange);
    return () => { mq.removeEventListener('change', onChange); window.removeEventListener('resize', onChange); };
  }, [sendAppInsets]);

  // Admin key no longer needed for refresh

  // Send shared avatars to iframe
  const sendAvatarsToIframe = useCallback(() => {
    const avatars = getMergedAvatars(speciesScope);
    notifyIframe(avatars, speciesScope);
  }, [speciesScope]);
  const sendSpeciesMetaToIframe = useCallback(() => {
    // P125: loadSpeciesMeta() never merges DEFAULT_EBIRD_CODES, so names whose stored meta has no
    // ebirdCode reached the iframe without one (no Liigiinfo button). Fill only missing codes;
    // the payload shape is unchanged and nothing is written back to storage here.
    const speciesMeta = loadSpeciesMeta(speciesScope);
    Object.keys(DEFAULT_EBIRD_CODES).forEach((name) => {
      const key = normalizeSpeciesName(name);
      if (!key) return;
      const prev = speciesMeta[key];
      if (prev?.ebirdCode) return;
      speciesMeta[key] = { ...(prev ?? { name: key }), ebirdCode: DEFAULT_EBIRD_CODES[name] };
    });
    sendToIframe({ type: 'SPECIES_META_DEFAULTS', speciesMeta });
  }, [sendToIframe, speciesScope]);
  const sendCustomSpeciesToIframe = useCallback(() => {
    sendToIframe({ type: 'CUSTOM_SPECIES_DEFAULTS', customSpecies: loadCustomSpecies() });
  }, [sendToIframe]);
  const seedScopeMetadata = useCallback(async () => {
    if (!speciesScope.speciesMetaAssetPath) return;
    try {
      const res = await fetch(speciesScope.speciesMetaAssetPath);
      if (!res.ok) return;
      const items = await res.json();
      const seeded = seedSpeciesMetaFallback(buildSpeciesMetaLookupFallback(items), speciesScope);
      if (seeded.changed) {
        window.dispatchEvent(new CustomEvent('species-meta-updated'));
      }
    } catch {
      // ignore metadata asset fetch issues and keep current local/cloud state
    }
  }, [speciesScope]);
  const sendSupabaseConfigToIframe = useCallback(() => {
    const validation = validateSupabaseConfig();
    if (validation.ok) {
      sendToIframe({
        type: 'SUPABASE_CONFIG',
        supabaseUrl: getSupabaseUrl(),
        supabaseAnonKey: getSupabaseAnonKey(),
      });
      return;
    }
    sendToIframe({
      type: 'SUPABASE_CONFIG',
      supabaseUrl: '',
      supabaseAnonKey: '',
    });
    sendToIframe({
      type: 'SUPABASE_CONFIG_ERROR',
      error: validation.error || 'Supabase config invalid',
    });
  }, [sendToIframe]);
  const sendPermissionsToIframe = useCallback(() => {
    sendToIframe({
      type: 'APP_PERMISSIONS',
      permissions: {
        kevadranneEdit: canEditKevadranne,
        hiddenPins: isAdmin, // P209c2: pin at the municipality/county centre when Elurikkus hides the place
        addSighting: isAdmin, // P227e: the chip "Lisa vaatlus lingist"
      },
    });
  }, [canEditKevadranne, isAdmin, sendToIframe]);
  const sendFeatureFlagsToIframe = useCallback(() => {
    sendToIframe({
      type: 'APP_FEATURE_FLAGS',
      flags: {
        speciesPredictionEnabled: isSpeciesPredictionEnabled(),
      },
    });
  }, [sendToIframe]);
  const sendActivePredictionSpeciesToIframe = useCallback((species: ActivePredictionSpecies | null) => {
    if (!species || !iframePredictionReadyRef.current) return;
    sendToIframe({
      type: ACTIVE_PREDICTION_SPECIES_MESSAGE,
      scope: species.scope,
      speciesName: species.speciesName,
      speciesKey: species.speciesKey,
    });
  }, [sendToIframe]);
  const sendPredictionContextToIframe = useCallback((scopeCfg: ReturnType<typeof getSpeciesScopeByMapId>, speciesName: string, speciesKey: string) => {
    if (!scopeCfg || !speciesName || !speciesKey || !iframePredictionReadyRef.current) return;
    loadSpeciesPredictionSettings(scopeCfg.id, speciesName)
      .then((settings) => {
        console.debug('[speciesPrediction] parent -> iframe context', { scope: scopeCfg.id, speciesName, speciesKey });
        sendToIframe({
          type: SPECIES_PREDICTION_EVENT_TYPES.context,
          scope: scopeCfg.id,
          speciesName,
          speciesKey,
          settings,
        });
      })
      .catch(() => {
        sendToIframe({
          type: SPECIES_PREDICTION_EVENT_TYPES.error,
          error: 'Species prediction settings could not be loaded',
        });
      });
  }, [sendToIframe]);

  // === Species visibility persistence ===
  const sendSpeciesVisibilityToIframe = useCallback((hidden: Set<string>) => {
    console.log(`[prefs] scope=${mapScope} sending SPECIES_VISIBILITY_RESTORE hiddenCount=${hidden.size}`, [...hidden].slice(0, 3));
    sendToIframe({
      type: 'SPECIES_VISIBILITY_RESTORE',
      hiddenSpecies: [...hidden],
    });
  }, [sendToIframe, mapScope]);

  // P221: the manual list, plus the automatic names minus the species brought back by hand
  const withAutoCrossouts = useCallback((scope: MapScope, userId: string, manual: Set<string>): Set<string> => {
    if (!autoAllowedRef.current || !AUTO_CROSSOUT_SCOPES.has(scope)) return manual;
    return effectiveHidden({ scope, manual, auto: getAutoCrossoutNames(userId), broughtBack: loadLocalBroughtBack(scope, userId) });
  }, []);
  const sendCloudVisibility = useCallback((scope: MapScope, userId: string, manual: Set<string>) => {
    // A late answer for the previous map or user must not put automatic names on this one.
    const late = visibilityTargetRef.current !== `${scope}|${userId}`;
    if (late && autoAllowedRef.current && AUTO_CROSSOUT_SCOPES.has(scope)) return;
    sendSpeciesVisibilityToIframe(withAutoCrossouts(scope, userId, manual));
  }, [sendSpeciesVisibilityToIframe, withAutoCrossouts]);

  // P221: the automatic list or the permission changed: send again from the device caches, also an empty list
  const resendVisibility = useCallback(() => {
    if (!user?.id || !mapScope || !AUTO_CROSSOUT_SCOPES.has(mapScope) || !iframeReadyRef.current) return;
    sendSpeciesVisibilityToIframe(withAutoCrossouts(mapScope, user.id, loadLocalHidden(mapScope, user.id)));
  }, [user?.id, mapScope, sendSpeciesVisibilityToIframe, withAutoCrossouts]);
  const sentAutoAllowedRef = useRef(autoAllowed);
  useEffect(() => {
    if (sentAutoAllowedRef.current === autoAllowed) return;
    sentAutoAllowedRef.current = autoAllowed;
    resendVisibility();
  }, [autoAllowed, resendVisibility]);
  useEffect(() => {
    if (!autoAllowed || !user?.id || !mapScope || !AUTO_CROSSOUT_SCOPES.has(mapScope)) return;
    window.addEventListener(AUTO_CROSSOUT_LIST_EVENT, resendVisibility);
    const stopWatching = watchAutoCrossout(user.id);
    void refreshAutoCrossout(user.id);
    return () => {
      window.removeEventListener(AUTO_CROSSOUT_LIST_EVENT, resendVisibility);
      stopWatching();
    };
  }, [autoAllowed, user?.id, mapScope, resendVisibility]);

  // On map load or user change, restore species visibility
  useEffect(() => {
    if (!user?.id || !mapScope || !iframeReadyRef.current) return;
    console.log(`[prefs] scope=${mapScope} user=${user.id.slice(0,8)} restoring visibility...`);
    // Immediately send local cache for fast render
    const localHidden = withAutoCrossouts(mapScope, user.id, loadLocalHidden(mapScope, user.id));
    if (localHidden.size > 0) {
      console.log(`[prefs] scope=${mapScope} local cache has ${localHidden.size} hidden species`);
      sendSpeciesVisibilityToIframe(localHidden);
    }
    // Then load from cloud and reconcile
    loadSpeciesVisibility(mapScope, user.id).then((cloudHidden) => {
      console.log(`[prefs] scope=${mapScope} cloud has ${cloudHidden.size} hidden species`);
      sendCloudVisibility(mapScope, user.id, cloudHidden);
    });
  }, [user?.id, mapScope, sendSpeciesVisibilityToIframe, sendCloudVisibility, withAutoCrossouts]);

  // Fetch shared avatars on mount, cache locally, then send to iframe
  useEffect(() => {
    const t0 = setTimeout(sendAvatarsToIframe, 600);
    fetchSharedAvatars(speciesScope).then(() => {
      sendAvatarsToIframe();
    });
    seedScopeMetadata()
      .then(() => refreshSpeciesMetaFromCloud({ force: true, scope: speciesScope }))
      .then(() => seedScopeMetadata())
      .then(() => sendSpeciesMetaToIframe())
      .catch(() => {
        sendSpeciesMetaToIframe();
      });
    refreshCustomSpeciesFromCloud({ force: true })
      .then(() => sendCustomSpeciesToIframe())
      .catch(() => sendCustomSpeciesToIframe());
    return () => clearTimeout(t0);
  }, [seedScopeMetadata, sendAvatarsToIframe, sendSpeciesMetaToIframe, sendCustomSpeciesToIframe, speciesScope]);

  // P220e: BirdWeather layer on Euroopa, admins only. A changed role (loaded late, signed out) is told to the map at once.
  const birdweatherAdminRef = useRef(isAdmin);
  useEffect(() => {
    let live = true;
    const answer = () => {
      const frame = iframeRef.current?.contentWindow;
      if (!frame) return;
      void answerBirdweatherRequest(isAdmin).then((reply) => {
        if (live) frame.postMessage(reply, window.location.origin);
      });
    };
    const handler = (ev: MessageEvent) => {
      if (ev.source !== iframeRef.current?.contentWindow || ev.origin !== window.location.origin) return;
      if (isBirdweatherRequest(ev.data)) answer();
      const wrong = parseBirdweatherWrong(ev.data);
      if (wrong && isAdmin) {
        const frame = iframeRef.current?.contentWindow;
        void saveBirdweatherWrong(wrong).then((saved) => {
          if (!live) return;
          if (saved) answer();
          else frame?.postMessage({ type: 'BIRDWEATHER_NOT_SAVED', ...wrong }, window.location.origin);
        });
      }
    };
    window.addEventListener('message', handler);
    if (birdweatherAdminRef.current !== isAdmin && current.id === 'europe') answer();
    birdweatherAdminRef.current = isAdmin;
    return () => { live = false; window.removeEventListener('message', handler); };
  }, [isAdmin, current.id]);

  // P227e: "Lisa vaatlus lingist" on Linnuliigid. The map has no user session, so the sheet is here.
  const [sighting, setSighting] = useState({ loaded: false, open: false });
  useEffect(() => {
    if (iframeReadyRef.current) sendPermissionsToIframe(); // the role can come after the map
    if (!isAdmin) { setSighting({ loaded: false, open: false }); return; }
    const handler = (ev: MessageEvent) => {
      if (ev.source !== iframeRef.current?.contentWindow || ev.origin !== window.location.origin) return;
      if (ev.data?.type === 'SIGHTING_LINK_OPEN') setSighting({ loaded: true, open: true });
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [isAdmin, sendPermissionsToIframe]);

  // Listen for AVATARS_REQUEST and INSETS_REQUEST from iframe
  useEffect(() => {
    const handler = (ev: MessageEvent) => {
      if (ev.origin !== window.location.origin) return;
      if (ev.data?.type === 'AVATARS_REQUEST') {
        sendAvatarsToIframe();
      }
      const hotspotRequest = parseHotspotRequest(ev.data);
      if (hotspotRequest) {
        void answerHotspotRequest(hotspotRequest).then(sendToIframe);
      }
      if (ev.data?.type === 'SPECIES_META_REQUEST') {
        sendSpeciesMetaToIframe();
      }
      if (ev.data?.type === 'CUSTOM_SPECIES_REQUEST') {
        sendCustomSpeciesToIframe();
      }
      if (ev.data?.type === 'INSETS_REQUEST') {
        sendAppInsets();
      }
      if (ev.data?.type === 'NOTIFY_SPECIES_CHANGED' && ev.data?.species && typeof ev.data?.notify === 'boolean') {
        const speciesName = String(ev.data.species);
        const notify = ev.data.notify as boolean;
        upsertSpeciesMeta(speciesName, { notify });
        log('🔔 ' + speciesName + (notify ? ' ON' : ' OFF'));
        saveSpeciesMetaToCloud(speciesName, { notify })
          .then(() => {
            console.log('[notify-sync] Cloud updated:', speciesName, notify);
            log('☁️ ' + speciesName + ' synced');
          })
          .catch((e: any) => {
            console.warn('[notify-sync] Cloud sync failed:', e);
            log('❌ sync fail: ' + String(e));
          });
      }
      if (ev.data?.type === 'LOG_EVENT' && ev.data?.msg) {
        log(String(ev.data.msg));
      }
      if (ev.data?.type === 'GPS_CONFIG_REQUEST') {
        sendToIframe({ type: 'GPS_CONFIG', enabled: isGpsEnabled() });
      }
      if (ev.data?.type === 'SUPABASE_CONFIG_REQUEST') {
        const validation = validateSupabaseConfig();
        if (validation.ok) {
          sendToIframe({
            type: 'SUPABASE_CONFIG',
            supabaseUrl: getSupabaseUrl(),
            supabaseAnonKey: getSupabaseAnonKey(),
          });
        } else {
          sendToIframe({
            type: 'SUPABASE_CONFIG',
            supabaseUrl: '',
            supabaseAnonKey: '',
          });
          sendToIframe({
            type: 'SUPABASE_CONFIG_ERROR',
            error: validation.error || 'Supabase config invalid',
          });
        }
      }
      if (ev.data?.type === ACTIVE_PREDICTION_IFRAME_READY_MESSAGE) {
        iframePredictionReadyRef.current = true;
        const scopeCfg = getSpeciesScopeByMapId(current.id);
        if (!scopeCfg) return;
        const species = getActivePredictionSpecies(scopeCfg.id);
        iframePredictionStartupGuardRef.current = {
          active: Boolean(species?.speciesName),
          speciesName: species?.speciesName || '',
        };
        if (species) {
          sendActivePredictionSpeciesToIframe(species);
          if (isSpeciesPredictionEnabled()) {
            sendPredictionContextToIframe(scopeCfg, species.speciesName, species.speciesKey);
          }
        }
      }
        if (ev.data?.type === SPECIES_PREDICTION_DEBUG_PANEL_STATE_MESSAGE) {
          setSpeciesPredictionDebugPanelState({
            speciesName: typeof ev.data.speciesName === 'string' ? ev.data.speciesName : '',
            speciesKey: typeof ev.data.speciesKey === 'string' ? ev.data.speciesKey : '',
            scope: typeof ev.data.scope === 'string' ? ev.data.scope : '',
            generatedAt: typeof ev.data.generatedAt === 'string' ? ev.data.generatedAt : '',
            analysisVersion: typeof ev.data.analysisVersion === 'string' ? ev.data.analysisVersion : '',
            insightSummary: typeof ev.data.insightSummary === 'string' ? ev.data.insightSummary : '',
            externalPressureScore: typeof ev.data.externalPressureScore === 'number' ? ev.data.externalPressureScore : undefined,
            countryScores: ev.data.countryScores && typeof ev.data.countryScores === 'object' ? ev.data.countryScores as Record<string, unknown> : undefined,
            topPredictedPoints: Array.isArray(ev.data.topPredictedPoints) ? ev.data.topPredictedPoints : [],
            sourceHealth: ev.data.sourceHealth && typeof ev.data.sourceHealth === 'object' ? ev.data.sourceHealth as Record<string, unknown> : undefined,
            foreignEvidence: Array.isArray(ev.data.foreignEvidence) ? ev.data.foreignEvidence : [],
            estoniaEvidence: ev.data.estoniaEvidence && typeof ev.data.estoniaEvidence === 'object' ? ev.data.estoniaEvidence as Record<string, unknown> : undefined,
            historicalEvidence: ev.data.historicalEvidence && typeof ev.data.historicalEvidence === 'object' ? ev.data.historicalEvidence as Record<string, unknown> : undefined,
            evidenceState: typeof ev.data.evidenceState === 'string' ? ev.data.evidenceState : '',
            hasUsableRecentEstoniaEvidence: typeof ev.data.hasUsableRecentEstoniaEvidence === 'boolean' ? ev.data.hasUsableRecentEstoniaEvidence : undefined,
            hasUsableEstoniaHistory: typeof ev.data.hasUsableEstoniaHistory === 'boolean' ? ev.data.hasUsableEstoniaHistory : undefined,
            hasUsableForeignPressure: typeof ev.data.hasUsableForeignPressure === 'boolean' ? ev.data.hasUsableForeignPressure : undefined,
            hasUsablePredictedTargets: typeof ev.data.hasUsablePredictedTargets === 'boolean' ? ev.data.hasUsablePredictedTargets : undefined,
            hasOnlyWeather: typeof ev.data.hasOnlyWeather === 'boolean' ? ev.data.hasOnlyWeather : undefined,
            activeEvidenceSources: Array.isArray(ev.data.activeEvidenceSources) ? ev.data.activeEvidenceSources : [],
            availableSources: Array.isArray(ev.data.availableSources) ? ev.data.availableSources : [],
            attemptedButUnavailable: Array.isArray(ev.data.attemptedButUnavailable) ? ev.data.attemptedButUnavailable : [],
            attemptedButReturnedNoUsableEvidence: Array.isArray(ev.data.attemptedButReturnedNoUsableEvidence) ? ev.data.attemptedButReturnedNoUsableEvidence : [],
            effectiveRankingMode: typeof ev.data.effectiveRankingMode === 'string' ? ev.data.effectiveRankingMode : '',
            summaryGuardrailApplied: typeof ev.data.summaryGuardrailApplied === 'boolean' ? ev.data.summaryGuardrailApplied : undefined,
            summaryGuardrailReason: typeof ev.data.summaryGuardrailReason === 'string' ? ev.data.summaryGuardrailReason : '',
            runtimeMarker: typeof ev.data.runtimeMarker === 'string' ? ev.data.runtimeMarker : '',
          });
        }
      // Species visibility changed from iframe
      if (ev.data?.type === 'SPECIES_VISIBILITY_CHANGED' && user?.id && mapScope) {
        const { speciesKey, isHidden } = ev.data;
        if (typeof speciesKey === 'string' && typeof isHidden === 'boolean') {
          console.log(`[prefs] scope=${mapScope} user=${user.id.slice(0,8)} save species=${speciesKey} hidden=${isHidden}`);
          saveSpeciesVisibility(mapScope, user.id, speciesKey, isHidden);
        }
      }
      if (ev.data?.type === SPECIES_PREDICTION_EVENT_TYPES.selected) {
        const scopeCfg = getSpeciesScopeByMapId(current.id);
        const speciesName = typeof ev.data.speciesName === 'string' ? ev.data.speciesName : '';
        const speciesKey = typeof ev.data.speciesKey === 'string' ? ev.data.speciesKey : '';
        if (!scopeCfg || !speciesName) return;
        const startupGuard = iframePredictionStartupGuardRef.current;
        const userInitiated = ev.data?.userInitiated === true;
        if (startupGuard.active && startupGuard.speciesName && speciesName !== startupGuard.speciesName && !userInitiated) {
          return;
        }
        iframePredictionStartupGuardRef.current = { active: false, speciesName };
        latestPredictionRequestRef.current += 1;
        setActivePredictionSpecies(scopeCfg.id, speciesName);
        const predictionFeatureEnabled = isSpeciesPredictionEnabled();
        if (!predictionFeatureEnabled) return;
        sendPredictionContextToIframe(scopeCfg, speciesName, speciesKey || speciesName);
      }
      if (ev.data?.type === SPECIES_PREDICTION_EVENT_TYPES.run) {
        const predictionFeatureEnabled = isSpeciesPredictionEnabled();
        if (!predictionFeatureEnabled) {
          return;
        }
        const scopeCfg = getSpeciesScopeByMapId(current.id);
        const speciesName = typeof ev.data.speciesName === 'string' ? ev.data.speciesName : '';
        const speciesKey = normalizeSpeciesName(typeof ev.data.speciesKey === 'string' ? ev.data.speciesKey : speciesName);
        if (!scopeCfg || !speciesName || !speciesKey) {
          sendToIframe({
            type: SPECIES_PREDICTION_EVENT_TYPES.error,
            error: 'Select a species before requesting prediction results',
          });
          return;
        }
        const requestId = latestPredictionRequestRef.current + 1;
        latestPredictionRequestRef.current = requestId;
        updateSpeciesPredictionDebugContext({
          speciesName,
          speciesKey,
          mapScope: scopeCfg.id,
          panelRuntimeMarker: `${current.id} | ${speciesPredictionRuntimeMarker}`,
          lastPredictionRequestAt: new Date().toISOString(),
          predictionStatus: 'loading',
        });
        updateSpeciesPredictionTransport({
          requestTimestamp: new Date().toISOString(),
          responseTimestamp: '',
          requestId: String(requestId),
          httpStatus: null,
          responseBody: null,
          error: null,
        });
        setSpeciesPredictionDebugBackendResponse(null);
        setSpeciesPredictionDebugPanelPayload(null);
        setSpeciesPredictionDebugPanelState(null);
        sendToIframe({ type: SPECIES_PREDICTION_EVENT_TYPES.loading });
        loadSpeciesPredictionSettings(scopeCfg.id, speciesName)
          .then(async (settings) => {
            const meta = getScopedSpeciesMeta(speciesName, scopeCfg);
            const ebirdSpeciesCodeOverride = meta.ebirdCode || '';
            if (!ebirdSpeciesCodeOverride) {
              sendToIframe({
                type: SPECIES_PREDICTION_EVENT_TYPES.error,
                error: 'Missing eBird mapping for this species',
              });
              return;
            }
            const payload: SpeciesPredictionRequestPayload = {
              requestType: typeof ev.data.requestType === 'string' ? ev.data.requestType : 'prediction_and_insight',
              species: {
                key: speciesKey,
                name: speciesName,
                latinName: meta.scientificName || '',
              },
              settings: {
                ...settings,
                ...((ev.data.runtimeSettingsOverride && typeof ev.data.runtimeSettingsOverride === 'object') ? ev.data.runtimeSettingsOverride : {}),
                ebirdSpeciesCodeOverride,
              },
            };
            console.info('[speciesPrediction] outgoing payload', {
              scope: scopeCfg.id,
              requestType: payload.requestType,
              speciesKey: payload.species.key,
              speciesName: payload.species.name,
              latinName: payload.species.latinName || null,
              ebirdSpeciesCodeOverride: payload.settings.ebirdSpeciesCodeOverride || null,
              predictionMode: payload.settings.predictionMode,
              outputCount: payload.settings.outputCount,
            });
            const response = await runSpeciesPredictionRequest(payload, scopeCfg.id);
            if (latestPredictionRequestRef.current !== requestId) {
              console.debug('[speciesPrediction] ignoring stale response', {
                scope: scopeCfg.id,
                speciesKey: payload.species.key,
                speciesName: payload.species.name,
                requestId,
              });
              return;
            }
            if (!response.ok || !response.result) {
              console.warn('[speciesPrediction] runtime request failed', {
                scope: scopeCfg.id,
                speciesKey: payload.species.key,
                speciesName: payload.species.name,
                stage: response.stage || null,
                message: response.error || 'Prediction request failed',
              });
              updateSpeciesPredictionTransport({
                requestUrl: response.diagnostics.requestUrl,
                requestTimestamp: response.diagnostics.requestTimestamp,
                responseTimestamp: response.diagnostics.responseTimestamp,
                requestId: response.diagnostics.requestId,
                httpStatus: response.diagnostics.httpStatus,
                responseBody: response.diagnostics.responseBody,
                error: response.diagnostics.error,
              });
              setSpeciesPredictionDebugBackendResponse(null);
              setSpeciesPredictionDebugPanelPayload(null);
              setSpeciesPredictionDebugPanelState(null);
              setSpeciesPredictionTransportError(response.diagnostics.error);
              sendToIframe({
                type: SPECIES_PREDICTION_EVENT_TYPES.error,
                error: response.disabled ? 'Species prediction integration is currently unavailable' : (response.error || 'Prediction request failed'),
              });
              updateSpeciesPredictionDebugContext({
                lastPredictionResponseAt: new Date().toISOString(),
                predictionStatus: 'error',
              });
              return;
            }
            console.debug('[speciesPrediction] parent -> iframe result', {
              scope: scopeCfg.id,
              speciesKey: response.result.speciesKey,
              generatedAt: response.result.generatedAt,
              analysisVersion: response.result.analysisVersion || null,
              insightSummary: String(response.result.insightSummary || '').slice(0, 140),
              externalPressureScore: response.result.externalPressureScore,
              springFitScore: response.result.springFitScore,
              windSupportScore: response.result.windSupportScore,
              countryScores: response.result.countryScores,
              topPredictedPoints: response.result.topPredictedPoints.slice(0, 3).map((point) => ({
                rank: point.rank,
                name: point.name,
                confidence: point.confidence,
                eta: point.eta,
                reason: point.reason,
              })),
            });
            const iframePayload = {
              type: SPECIES_PREDICTION_EVENT_TYPES.result,
              result: response.result,
            };
            setSpeciesPredictionDebugPanelPayload(iframePayload.result);
            updateSpeciesPredictionTransport({
              requestUrl: response.diagnostics.requestUrl,
              requestTimestamp: response.diagnostics.requestTimestamp,
              responseTimestamp: response.diagnostics.responseTimestamp,
              requestId: response.diagnostics.requestId,
              httpStatus: response.diagnostics.httpStatus,
              responseBody: response.diagnostics.responseBody,
              error: null,
            });
            setSpeciesPredictionTransportError(null);
            updateSpeciesPredictionDebugContext({
              speciesName: response.result.speciesName,
              speciesKey: response.result.speciesKey,
              mapScope: scopeCfg.id,
              panelRuntimeMarker: `${current.id} | ${speciesPredictionRuntimeMarker}`,
              lastPredictionResponseAt: new Date().toISOString(),
              predictionStatus: 'success',
            });
            console.debug('[speciesPrediction] compare iframe payload', {
              scope: scopeCfg.id,
              speciesKey: iframePayload.result.speciesKey,
              insightSummary: iframePayload.result.insightSummary || null,
              externalPressureScore: iframePayload.result.externalPressureScore,
              lithuania: iframePayload.result.countryScores?.lithuania ?? null,
              topPredictedPointReason: iframePayload.result.topPredictedPoints[0]?.reason || null,
            });
            if (isDeveloperModeEnabled()) {
              console.debug('[SpeciesPredictionDebug] payload', {
                speciesKey: iframePayload.result.speciesKey,
                insightSummary: iframePayload.result.insightSummary || null,
                externalPressureScore: iframePayload.result.externalPressureScore,
                lithuania: iframePayload.result.countryScores?.lithuania ?? null,
                topPredictedPointReason: iframePayload.result.topPredictedPoints[0]?.reason || null,
              });
            }
            sendToIframe(iframePayload);
          })
          .catch((predictionError: unknown) => {
            if (latestPredictionRequestRef.current !== requestId) {
              return;
            }
            const now = new Date().toISOString();
            const message = predictionError instanceof Error ? predictionError.message : 'Prediction request failed';
            updateSpeciesPredictionTransport({
              responseTimestamp: now,
              error: {
                stage: 'unknown',
                httpStatus: null,
                message,
                responseBody: null,
                requestUrl: '',
                requestId: String(requestId),
                timestamp: now,
                errorType: 'unknown',
              },
            });
            setSpeciesPredictionDebugBackendResponse(null);
            setSpeciesPredictionDebugPanelPayload(null);
            setSpeciesPredictionDebugPanelState(null);
            updateSpeciesPredictionDebugContext({
              lastPredictionResponseAt: new Date().toISOString(),
              predictionStatus: 'error',
            });
            sendToIframe({
              type: SPECIES_PREDICTION_EVENT_TYPES.error,
              error: message,
            });
          });
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [current.id, sendAvatarsToIframe, sendAppInsets, sendSpeciesMetaToIframe, sendSupabaseConfigToIframe, sendToIframe, user, mapScope, sendPredictionContextToIframe, sendActivePredictionSpeciesToIframe]);

  // P209c: admins get the exact places of protected species; the maps ask, because the iframe has no session.
  useEffect(() => {
    const handler = (ev: MessageEvent) => {
      const frame = iframeRef.current?.contentWindow;
      if (!frame || ev.source !== frame || ev.origin !== window.location.origin) return;
      const req = parseProtectedExactRequest(ev.data);
      if (!req) return;
      const post = (type: string, data?: unknown) => frame.postMessage({ type, reqId: req.reqId, data }, window.location.origin);
      if (!isAdmin) {
        post('PROTECTED_EXACT_RESULT', null);
        return;
      }
      post('PROTECTED_EXACT_ACK');
      void answerProtectedExact(req).then((data) => post('PROTECTED_EXACT_RESULT', data));
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [isAdmin]);

  // === Species discovery (USA maps only): ingest species the iframe found on eBird ===
  // Writes ONLY to the scope-keyed discoveredSpecies store + scoped speciesMeta.
  // Never touches the global customSpecies store, so Linnuliigid/Rariliin cannot be polluted.
  useEffect(() => {
    const handler = (ev: MessageEvent) => {
      if (!ev.data || ev.data.type !== 'MAP_DISCOVERED_SPECIES') return;
      const scopeId = String(ev.data.scopeId || '') as SpeciesScopeId;
      const scopeCfg = (SPECIES_SCOPES as Record<string, SpeciesScopeConfig>)[scopeId];
      if (!scopeCfg) {
        console.warn('[discovery] unknown scopeId', ev.data.scopeId);
        return;
      }
      // Only USA scopes receive discoveries. Linnuliigid/Rariliin never emit
      // MAP_DISCOVERED_SPECIES, but guard anyway to enforce the isolation invariant.
      if (scopeId !== 'usa_co' && scopeId !== 'usa_pa' && scopeId !== 'usa_i70') {
        console.warn('[discovery] refusing to apply discoveries to non-USA scope:', scopeId);
        return;
      }
      const items = Array.isArray(ev.data.species) ? ev.data.species : [];
      if (!items.length) return;

      const names: string[] = [];
      const metaPatches: { name: string; ebirdCode?: string; scientificName?: string }[] = [];
      for (const item of items) {
        const name = String(item?.name || '').trim();
        if (!name) continue;
        names.push(name);
        const code = String(item?.ebirdCode || '').trim();
        const sci = String(item?.sciName || '').trim();
        if (code || sci) {
          const patch: { ebirdCode?: string; scientificName?: string } = {};
          if (code) patch.ebirdCode = code;
          if (sci) patch.scientificName = sci;
          upsertSpeciesMeta(name, patch, scopeCfg);
          metaPatches.push({ name, ...patch });
        }
      }

      const addedCount = addDiscoveredSpeciesBatch(names, scopeId);
      console.log(`[discovery] scope=${scopeId} received=${items.length} newlyAdded=${addedCount} metaChanged=${metaPatches.length > 0}`);

      // One batched cloud meta sync per discovery batch (not per species). The real
      // saveSpeciesMetaToCloud signature is (name, patch, scope) — per-species — so a
      // batch is done with a single download+merge+upload to avoid racing writes.
      if (metaPatches.length > 0) {
        (async () => {
          try {
            const latest = (await downloadSpeciesMetaJson(scopeCfg)) || { version: 1 as const, updatedAt: '', items: {} };
            const metaItems = { ...latest.items };
            for (const patch of metaPatches) {
              metaItems[patch.name] = {
                ...(metaItems[patch.name] || {}),
                ...(patch.ebirdCode ? { ebirdCode: patch.ebirdCode } : {}),
                ...(patch.scientificName ? { scientificName: patch.scientificName } : {}),
              };
            }
            await uploadSpeciesMetaJson({ version: 1, updatedAt: new Date().toISOString(), items: metaItems }, scopeCfg);
          } catch (err) {
            console.warn('[discovery] cloud meta sync failed', err);
          }
        })();
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, []);

  useEffect(() => {
    const rerunHandler = () => {
      if (!iframePredictionReadyRef.current) return;
      const scopeCfg = getSpeciesScopeByMapId(current.id);
      const species = scopeCfg ? getActivePredictionSpecies(scopeCfg.id) : null;
      if (!scopeCfg || !species) return;
      sendToIframe({
        type: SPECIES_PREDICTION_EVENT_TYPES.run,
        scope: scopeCfg.id,
        speciesName: species.speciesName,
        speciesKey: species.speciesKey,
        requestType: 'prediction_and_insight',
      });
    };
    const resyncHandler = () => {
      const snapshot = getSpeciesPredictionDebugSnapshot();
      if (!snapshot.panelPayload || !iframePredictionReadyRef.current) return;
      sendToIframe({
        type: SPECIES_PREDICTION_EVENT_TYPES.result,
        result: snapshot.panelPayload,
      });
    };
    window.addEventListener(SPECIES_PREDICTION_DEBUG_RERUN_EVENT, rerunHandler as EventListener);
    window.addEventListener(SPECIES_PREDICTION_DEBUG_RESYNC_EVENT, resyncHandler as EventListener);
    return () => {
      window.removeEventListener(SPECIES_PREDICTION_DEBUG_RERUN_EVENT, rerunHandler as EventListener);
      window.removeEventListener(SPECIES_PREDICTION_DEBUG_RESYNC_EVENT, resyncHandler as EventListener);
    };
  }, [current.id, sendToIframe]);

  useEffect(() => {
    const scopeCfg = getSpeciesScopeByMapId(current.id);
    if (!scopeCfg) return;
    const syncSpecies = (species: ActivePredictionSpecies | null) => {
      if (!species || species.scope !== scopeCfg.id) return;
      iframePredictionStartupGuardRef.current = { active: false, speciesName: species.speciesName };
      sendActivePredictionSpeciesToIframe(species);
      if (isSpeciesPredictionEnabled()) {
        sendPredictionContextToIframe(scopeCfg, species.speciesName, species.speciesKey);
      }
    };
    syncSpecies(getActivePredictionSpecies(scopeCfg.id));
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<ActivePredictionSpecies>).detail;
      syncSpecies(detail || null);
    };
    window.addEventListener(ACTIVE_PREDICTION_SPECIES_EVENT, handler as EventListener);
    return () => window.removeEventListener(ACTIVE_PREDICTION_SPECIES_EVENT, handler as EventListener);
  }, [current.id, sendActivePredictionSpeciesToIframe, sendPredictionContextToIframe]);

  useEffect(() => {
    const t = setTimeout(sendMapShown, 500);
    const t2 = setTimeout(sendMapShown, 1500);
    return () => { clearTimeout(t); clearTimeout(t2); };
  }, [current.id, sendMapShown]);

  // --- Auto-refresh: on tab activation ---
  useEffect(() => {
    if (isActive && iframeReadyRef.current) {
      // Small delay to let iframe settle after tab switch
      const t = setTimeout(sendRefreshVisible, 500);
      return () => clearTimeout(t);
    }
  }, [isActive, sendRefreshVisible]);

  // --- Auto-refresh: on visibilitychange ---
  useEffect(() => {
    const handler = () => {
      if (document.visibilityState === 'visible' && isActive && iframeReadyRef.current) {
        // If >30 min since last refresh, refresh immediately
        const elapsed = Date.now() - lastAutoRefreshRef.current;
        const delay = elapsed > AUTO_REFRESH_INTERVAL_MS ? 300 : 500;
        setTimeout(sendRefreshVisible, delay);
      }
    };
    document.addEventListener('visibilitychange', handler);
    return () => document.removeEventListener('visibilitychange', handler);
  }, [isActive, sendRefreshVisible]);

  // --- Auto-refresh: 30 minute interval ---
  useEffect(() => {
    if (!isActive) return;
    const id = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      lastAutoRefreshRef.current = Date.now();
      sendRefreshVisible();
    }, AUTO_REFRESH_INTERVAL_MS);
    return () => clearInterval(id);
  }, [isActive, sendRefreshVisible]);

  const handleLoad = () => {
    setError(null);
    iframeReadyRef.current = true;
    iframePredictionReadyRef.current = false;
    const scopeCfg = getSpeciesScopeByMapId(current.id);
    const species = scopeCfg ? getActivePredictionSpecies(scopeCfg.id) : null;
    iframePredictionStartupGuardRef.current = {
      active: Boolean(species?.speciesName),
      speciesName: species?.speciesName || '',
    };
    sendMapShown();
    const pf = pendingFocusRef.current;
    if (pf && pf.mapId === current.id) {
      pendingFocusRef.current = null;
      sendToIframe({ type: 'FOCUS_SPECIES', species: pf.species, find: pf.find });
    }
    // Send avatars and insets when iframe loads
    setTimeout(sendAvatarsToIframe, 300);
    setTimeout(sendSpeciesMetaToIframe, 350);
    setTimeout(sendCustomSpeciesToIframe, 360);
    setTimeout(sendSupabaseConfigToIframe, 375);
    setTimeout(sendPermissionsToIframe, 380);
    setTimeout(sendFeatureFlagsToIframe, 390);
    setTimeout(broadcastSupabaseConfigToMapIframes, 390);
    setTimeout(sendGpsConfig, 395);
    setTimeout(sendAppInsets, 400);
    // Send species visibility preferences
    if (user?.id && mapScope) {
      setTimeout(() => {
        const localHidden = loadLocalHidden(mapScope, user.id);
        sendSpeciesVisibilityToIframe(withAutoCrossouts(mapScope, user.id, localHidden));
        loadSpeciesVisibility(mapScope, user.id).then((cloudHidden) => {
          sendCloudVisibility(mapScope, user.id, cloudHidden);
        });
      }, 450);
    }
    // Push the user's cloud-synced GBIF pins for this map into the iframe.
    if (['usa_co', 'usa_pa', 'usa_i70', 'linnuliigid'].includes(speciesScope.id)) {
      const pinScopeId = speciesScope.id;
      setTimeout(() => {
        loadGbifPins(pinScopeId).then((pins) => {
          try { sendToIframe({ type: 'GBIF_PINS_DEFAULTS', scopeId: pinScopeId, pins }); }
          catch (e) { console.warn('[MapTab] push GBIF pins failed', e); }
        });
      }, 500);
    }
    // Push the user's cloud-synced POI pins for this map into the iframe.
    const poiScopeId = POI_SCOPE_BY_MAP_ID[current.id];
    if (poiScopeId) {
      setTimeout(() => {
        loadPoiPins(poiScopeId).then((pins) => {
          try {
            if (pins.length > 0) {
              sendToIframe({ type: 'POI_PINS_DEFAULTS', scopeId: poiScopeId, pins });
            } else {
              // Empty cloud → ask the iframe for its local pins to bootstrap-migrate them up.
              sendToIframe({ type: 'POI_LOCAL_SNAPSHOT_REQUEST', scopeId: poiScopeId });
            }
          } catch (e) { console.warn('[MapTab] push POI pins failed', e); }
        });
      }, 500);
    }
    // Push the user's cloud-synced eBird obs pins for this map into the iframe.
    if (speciesScope.id === 'usa_co' || speciesScope.id === 'usa_pa' || speciesScope.id === 'usa_i70') {
      const ebirdPinScopeId = speciesScope.id;
      setTimeout(() => {
        loadEbirdPins(ebirdPinScopeId).then((pins) => {
          try { sendToIframe({ type: 'EBIRD_PINS_DEFAULTS', scopeId: ebirdPinScopeId, pins }); }
          catch (e) { console.warn('[MapTab] push eBird pins failed', e); }
        });
      }, 500);
    }
    // Auto-refresh after initial load
    setTimeout(() => {
      lastAutoRefreshRef.current = Date.now();
      sendRefreshVisible();
    }, 800);
    // One-time backfill of bundled species sciname/ebirdCode into cloud meta
    setTimeout(() => {
      runBundledSpeciesBackfill()
        .then((result) => {
          if (result.status === 'done') {
            console.log(`[backfill] Filled ${result.filled}/${result.checked} bundled species`);
            toast.success(`Täiendasin ${result.filled} liigi andmed`);
          } else if (result.status === 'no-changes') {
            console.log(`[backfill] No changes needed (${result.checked} checked)`);
          } else {
            console.log(`[backfill] Skipped: ${result.reason}`);
          }
        })
        .catch((e) => console.warn('[backfill] failed', e));
    }, 2000);
  };

  useEffect(() => {
    broadcastSupabaseConfigToMapIframes();
    sendSupabaseConfigToIframe();
  }, [selectedId, sendPermissionsToIframe, sendSupabaseConfigToIframe]);

  useEffect(() => {
    let prev = `${getSupabaseUrl()}|${getSupabaseAnonKey()}`;
    const syncIfChanged = () => {
      const next = `${getSupabaseUrl()}|${getSupabaseAnonKey()}`;
      if (next === prev) return;
      prev = next;
      sendSupabaseConfigToIframe();
    };
    const id = window.setInterval(syncIfChanged, 1000);
    window.addEventListener('focus', syncIfChanged);
    window.addEventListener('storage', syncIfChanged);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', syncIfChanged);
      window.removeEventListener('storage', syncIfChanged);
    };
  }, [sendSupabaseConfigToIframe]);

  useEffect(() => {
    const onMetaUpdated = () => sendSpeciesMetaToIframe();
    window.addEventListener('species-meta-updated', onMetaUpdated as EventListener);
    return () => window.removeEventListener('species-meta-updated', onMetaUpdated as EventListener);
  }, [sendSpeciesMetaToIframe]);

  useEffect(() => {
    const handler = async (ev: MessageEvent) => {
      const d = ev.data;
      if (!d || (d.type !== 'GBIF_PIN_ADD' && d.type !== 'GBIF_PIN_REMOVE')) return;
      const scopeId = String(d.scopeId || '');
      const allowed = ['usa_co', 'usa_pa', 'usa_i70', 'linnuliigid'];
      if (!allowed.includes(scopeId)) return;

      if (d.type === 'GBIF_PIN_ADD' && d.pin) {
        const pin: GbifPin = {
          gbifId: String(d.pin.gbifId || ''),
          species: String(d.pin.species || ''),
          lat: Number(d.pin.lat),
          lon: Number(d.pin.lon),
          date: d.pin.date ?? null,
          // Pass-through: the iframe owns the shape; we do not validate/reshape.
          // undefined (GBIF/eBird, or pre-step-3 elu) → null, harmless.
          details: d.pin.details ?? null,
        };
        if (!pin.gbifId || !Number.isFinite(pin.lat) || !Number.isFinite(pin.lon)) return;
        const ok = await addGbifPin(scopeId, pin);
        if (!ok) {
          const pins = await loadGbifPins(scopeId);
          try { sendToIframe({ type: 'GBIF_PINS_DEFAULTS', scopeId, pins }); } catch {}
        }
      } else if (d.type === 'GBIF_PIN_REMOVE') {
        const gbifId = String(d.gbifId || '');
        if (!gbifId) return;
        const ok = await removeGbifPin(scopeId, gbifId);
        if (!ok) {
          const pins = await loadGbifPins(scopeId);
          try { sendToIframe({ type: 'GBIF_PINS_DEFAULTS', scopeId, pins }); } catch {}
        }
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [sendToIframe]);

  // POI pin cloud-sync: iframe → parent → Supabase (mirrors the GBIF handler).
  useEffect(() => {
    const poiAllowed = ['usa_co_poi', 'usa_pa_poi', 'usa_i70_poi'];
    const handler = async (ev: MessageEvent) => {
      const d = ev.data;
      if (!d) return;
      const scopeId = String(d.scopeId || '');
      if (!poiAllowed.includes(scopeId)) return;

      if (d.type === 'POI_PIN_UPSERT' && d.pin) {
        const pin: PoiPin = {
          poiId: String(d.pin.poiId || ''),
          lat: Number(d.pin.lat),
          lon: Number(d.pin.lon),
          cat: String(d.pin.cat || 'other'),
          name: String(d.pin.name || ''),
          notes: String(d.pin.notes || ''),
          url: String(d.pin.url || ''),
          created: Number(d.pin.created) || 0,
        };
        if (!pin.poiId || !Number.isFinite(pin.lat) || !Number.isFinite(pin.lon)) return;
        const ok = await upsertPoiPin(scopeId, pin);
        if (!ok) {
          const pins = await loadPoiPins(scopeId);
          try { sendToIframe({ type: 'POI_PINS_DEFAULTS', scopeId, pins }); } catch {}
        }
      } else if (d.type === 'POI_PIN_REMOVE') {
        const poiId = String(d.poiId || '');
        if (!poiId) return;
        const ok = await removePoiPin(scopeId, poiId);
        if (!ok) {
          const pins = await loadPoiPins(scopeId);
          try { sendToIframe({ type: 'POI_PINS_DEFAULTS', scopeId, pins }); } catch {}
        }
      } else if (d.type === 'POI_LOCAL_SNAPSHOT' && Array.isArray(d.items)) {
        const pins: PoiPin[] = d.items.map((it: any) => ({
          poiId: String(it.id || ''),
          lat: Number(it.lat),
          lon: Number(it.lon),
          cat: String(it.cat || 'other'),
          name: String(it.name || ''),
          notes: String(it.notes || ''),
          url: String(it.url || ''),
          created: Number(it.created) || 0,
        })).filter((p: PoiPin) => p.poiId && Number.isFinite(p.lat) && Number.isFinite(p.lon));
        if (pins.length > 0) await upsertManyPoiPins(scopeId, pins);
        const fresh = await loadPoiPins(scopeId);
        try { sendToIframe({ type: 'POI_PINS_DEFAULTS', scopeId, pins: fresh }); } catch {}
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [sendToIframe]);

  useEffect(() => {
    const handler = async (ev: MessageEvent) => {
      const d = ev.data;
      if (!d || (d.type !== 'EBIRD_PIN_ADD' && d.type !== 'EBIRD_PIN_REMOVE')) return;
      const scopeId = String(d.scopeId || '');
      if (scopeId !== 'usa_co' && scopeId !== 'usa_pa' && scopeId !== 'usa_i70') return;

      if (d.type === 'EBIRD_PIN_ADD' && d.pin) {
        const pin: EbirdPin = {
          ebirdId: String(d.pin.ebirdId || ''),
          species: String(d.pin.species || ''),
          speciesCode: d.pin.speciesCode ?? null,
          lat: Number(d.pin.lat),
          lon: Number(d.pin.lon),
          obsDate: d.pin.obsDate ?? null,
          locationName: d.pin.locationName ?? null,
          countObserved: Number.isFinite(Number(d.pin.countObserved)) ? Number(d.pin.countObserved) : null,
          checklistSubId: d.pin.checklistSubId ?? null,
        };
        if (!pin.ebirdId || !Number.isFinite(pin.lat) || !Number.isFinite(pin.lon)) return;
        const ok = await addEbirdPin(scopeId, pin);
        if (!ok) {
          const pins = await loadEbirdPins(scopeId);
          try { sendToIframe({ type: 'EBIRD_PINS_DEFAULTS', scopeId, pins }); } catch {}
        }
      } else if (d.type === 'EBIRD_PIN_REMOVE') {
        const ebirdId = String(d.ebirdId || '');
        if (!ebirdId) return;
        const ok = await removeEbirdPin(scopeId, ebirdId);
        if (!ok) {
          const pins = await loadEbirdPins(scopeId);
          try { sendToIframe({ type: 'EBIRD_PINS_DEFAULTS', scopeId, pins }); } catch {}
        }
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [sendToIframe]);

  // P7a prediction ratings. Two iframe messages, one effect: the iframe reports
  // which raport it loaded (PREDICTION_RAPORT) and we answer with that user's
  // existing ratings; and it forwards each chip tap (PREDICTION_RATE), which we
  // write and acknowledge. The iframe is optimistic; this handler corrects it.
  useEffect(() => {
    const handler = async (ev: MessageEvent) => {
      const d = ev.data;
      if (!d || (d.type !== 'PREDICTION_RATE' && d.type !== 'PREDICTION_RAPORT')) return;

      const raportId = String(d.raport_id || '');
      if (!raportId) return;

      if (d.type === 'PREDICTION_RAPORT') {
        if (!session) return; // anonymous: nothing to seed
        const rows = await loadMyPredictionRatings(raportId);
        try {
          sendToIframe({
            type: 'PREDICTION_RATINGS',
            raport_id: raportId,
            ratings: rows.map((r) => ({
              ebird_code: r.ebirdCode,
              site_index: r.siteIndex,
              rating: r.rating,
              note: r.note,
            })),
          });
        } catch { /* iframe gone */ }
        return;
      }

      // PREDICTION_RATE — coerce, then drop silently on anything malformed.
      const ebirdCode = String(d.ebird_code || '');
      const siteIndex = Number(d.site_index);
      const rating: unknown = d.rating;
      if (!ebirdCode || !Number.isFinite(siteIndex) || !isPredictionRating(rating)) return;

      const reply = (ok: boolean, reason?: 'anon' | 'error') => {
        try {
          sendToIframe({
            type: 'PREDICTION_RATE_RESULT',
            raport_id: raportId,
            ebird_code: ebirdCode,
            site_index: siteIndex,
            ok,
            rating: ok ? rating : null,
            ...(reason ? { reason } : {}),
          });
        } catch { /* iframe gone */ }
      };

      if (!session) { reply(false, 'anon'); return; }

      const note = typeof d.note === 'string' ? d.note : null;
      const res = await upsertPredictionRating({
        raportId,
        ebirdCode,
        siteIndex,
        rating,
        note,
      });
      reply(res.ok, res.reason);
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [sendToIframe, session]);

  // P6: the Ennustus popup's "Ava Ülevaates" button has posted this since P6b with nothing
  // listening. The species code travels as router state rather than a query param or a store:
  // OverviewTab mounts fresh on every tab switch, so mount-time state is all it needs.
  useEffect(() => {
    const handler = (ev: MessageEvent) => {
      const d = ev.data as OpenUlevaadeMessage | null | undefined;
      if (!d || d.type !== 'OPEN_ULEVAADE') return;
      // The wire field is snake_case ebird_code; the router state uses ebirdCode.
      const ebirdCode = typeof d.ebird_code === 'string' && d.ebird_code ? d.ebird_code : null;
      navigate('/ulevaade', { state: { estbirding: { section: 'toenaosus', ebirdCode } } });
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [navigate]);

  // P40: hide the floating map selector while the mobile list is open; reset on map switch.
  useEffect(() => {
    setSidebarOpen(false);
    const handler = (ev: MessageEvent) => {
      const d = ev.data as SidebarStateMessage | null | undefined;
      if (!d || d.type !== 'SIDEBAR_STATE' || typeof d.open !== 'boolean') return;
      setSidebarOpen(d.open);
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [current.id]);

  useEffect(() => {
    const onCustomSpeciesUpdated = () => sendCustomSpeciesToIframe();
    window.addEventListener('custom-species-updated', onCustomSpeciesUpdated as EventListener);
    return () => window.removeEventListener('custom-species-updated', onCustomSpeciesUpdated as EventListener);
  }, [sendCustomSpeciesToIframe]);

  useEffect(() => {
    const id = window.setInterval(() => {
      refreshSpeciesMetaFromCloud({ scope: speciesScope }).catch(() => {});
      refreshCustomSpeciesFromCloud().catch(() => {});
    }, 60000);
    return () => window.clearInterval(id);
  }, [speciesScope]);

  const handleError = () => {
    setError('Võrguühenduse viga või ressurss puudub');
  };

  const retry = () => {
    setError(null);
    iframeReadyRef.current = false;
    if (iframeRef.current) {
      iframeRef.current.src = iframeSrc;
    }
  };

  return (
    <div className="flex flex-col h-full" style={{ minHeight: 0 }}>
      <div className="flex-1 relative" style={{ minHeight: 0 }}>
        {/* P40: floating map selector (mock D2). Desktop: centred over the map area to the right of the
            iframe sidebar (360px; Europe 420px) via inline left. ≤900px (iframe drawer mode): full-width
            capsule clearing the hamburger (top-left) and Leaflet zoom (top-right); hidden while the list is open. */}
        <div
          className={`absolute top-2 z-10 left-14 right-14 min-[901px]:right-auto min-[901px]:-translate-x-1/2 transition-opacity ${sidebarOpen ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
          style={isDesktopSelector ? { left: `calc(50% + ${SIDEBAR_HALF[current.id] ?? 180}px)` } : undefined}
        >
          <Tabs value={current.id} onValueChange={switchMap}>
            <TabsList
              aria-label="Kaardi valik"
              className="h-9 w-full min-[901px]:w-auto rounded-full bg-background/90 backdrop-blur-sm p-1 shadow-md border border-border/60"
            >
              {availableMaps.map((m) => {
                const shortName = m.name.replace(/\s*\([^)]*\)\s*$/, '');
                return (
                  <TabsTrigger
                    key={m.id}
                    value={m.id}
                    disabled={!m.enabled}
                    title={m.enabled ? m.name : `${m.name} (varsti)`}
                    className="group h-7 flex-1 min-[901px]:flex-none rounded-full px-1.5 min-[901px]:px-4 text-[12px] min-[901px]:text-[13px] font-semibold gap-1.5 data-[state=active]:bg-background data-[state=active]:shadow-sm"
                  >
                    <span aria-hidden="true" className="hidden min-[901px]:inline-block h-1.5 w-1.5 rounded-full bg-border group-data-[state=active]:bg-primary" />
                    <span className="min-[901px]:hidden">{shortName}</span>
                    <span className="hidden min-[901px]:inline">{m.name}</span>
                    {!m.enabled && <span className="hidden min-[901px]:inline text-muted-foreground font-normal">(varsti)</span>}
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </Tabs>
        </div>
        {error ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-destructive/10 p-6 text-center">
            <AlertTriangle className="w-10 h-10 text-destructive" />
            <h2 className="text-lg font-semibold text-foreground">Kaardi laadimine ebaõnnestus</h2>
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button onClick={retry} variant="outline" className="gap-2">
              <RefreshCw className="w-4 h-4" />
              Proovi uuesti
            </Button>
          </div>
        ) : (
          <iframe
            ref={iframeRef}
            data-map-iframe="true"
            key={iframeSyncKey}
            src={iframeSrc}
            title={current.name}
            className="absolute inset-0 w-full h-full border-0 block"
            sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms"
            allow="geolocation"
            onLoad={handleLoad}
            onError={handleError}
          />
        )}
        {sighting.loaded && (
          <Suspense fallback={null}>
            <SightingSheet open={sighting.open} onOpenChange={(open) => setSighting({ loaded: true, open })} />
          </Suspense>
        )}
      </div>
    </div>
  );
}
