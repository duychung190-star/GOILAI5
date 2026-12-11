import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { LocationPoint } from '../types';
import {
  MapPin,
  Navigation,
  Search,
  X,
  Sparkles,
  LocateFixed,
  Route,
  Loader2,
  CheckCircle2,
  Compass
} from 'lucide-react';
import {
  autoCompleteGoong,
  getPlaceDetailGoong,
  reverseGeocodeGoong,
  GoongAutoCompletePrediction,
  BAC_NINH_CENTER,
  GOONG_API_KEY_AUTOCOMPLETE,
} from '../utils/goong';

export interface InteractiveMapProps {
  pickup: LocationPoint | null;
  destination: LocationPoint | null;
  routeGeometry?: [number, number][] | null;
  isCalculatingRoute?: boolean;
  onSelectMapLocation?: (
    lat: number,
    lng: number,
    type: 'pickup' | 'destination',
    address?: string
  ) => void;
  targetMode?: 'pickup' | 'destination';
  onTargetModeChange?: (mode: 'pickup' | 'destination') => void;
}

// Preset popular hotspots in Bac Ninh and Hanoi for 1-click quick selection
const QUICK_PRESETS = [
  {
    name: 'Sân bay Nội Bài',
    icon: '✈️',
    lat: 21.2187,
    lng: 105.8042,
    address: 'Cảng hàng không Quốc tế Nội Bài, Phú Minh, Sóc Sơn, Hà Nội',
  },
  {
    name: 'KCN Yên Phong',
    icon: '🏢',
    lat: 21.2052,
    lng: 105.9734,
    address: 'Khu công nghiệp Yên Phong, Yên Phong, Bắc Ninh',
  },
  {
    name: 'TP. Bắc Ninh',
    icon: '🏛️',
    lat: 21.1861,
    lng: 106.0763,
    address: 'Thành phố Bắc Ninh, Tỉnh Bắc Ninh',
  },
  {
    name: 'KCN Quế Võ',
    icon: '🏭',
    lat: 21.1578,
    lng: 106.1362,
    address: 'Khu công nghiệp Quế Võ, Quế Võ, Bắc Ninh',
  },
  {
    name: 'Bến xe Mỹ Đình',
    icon: '🚌',
    lat: 21.0282,
    lng: 105.7783,
    address: 'Bến xe Mỹ Đình, Nam Từ Liêm, Hà Nội',
  },
  {
    name: 'Phố Cổ Hoàn Kiếm',
    icon: '🌆',
    lat: 21.0333,
    lng: 105.85,
    address: 'Khu phố cổ Hà Nội, Quận Hoàn Kiếm, Hà Nội',
  },
];

// Leaflet marker icons with clean SVG markers
const pickupIcon = L.divIcon({
  className: 'custom-leaflet-pickup-marker',
  html: `<div style="background-color: #10B981; width: 30px; height: 30px; border-radius: 50%; border: 3px solid white; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(16, 185, 129, 0.5);">
          <div style="background-color: white; width: 8px; height: 8px; border-radius: 50%;"></div>
        </div>`,
  iconSize: [30, 30],
  iconAnchor: [15, 15],
});

const destinationIcon = L.divIcon({
  className: 'custom-leaflet-destination-marker',
  html: `<div style="background-color: #EF4444; width: 30px; height: 30px; border-radius: 50%; border: 3px solid white; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(239, 68, 68, 0.5);">
          <div style="background-color: white; width: 8px; height: 8px; border-radius: 50%;"></div>
        </div>`,
  iconSize: [30, 30],
  iconAnchor: [15, 15],
});

export const InteractiveMap: React.FC<InteractiveMapProps> = ({
  pickup,
  destination,
  routeGeometry,
  isCalculatingRoute,
  onSelectMapLocation,
  targetMode = 'pickup',
  onTargetModeChange,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const pickupMarkerRef = useRef<L.Marker | null>(null);
  const destinationMarkerRef = useRef<L.Marker | null>(null);
  const routePolylineRef = useRef<L.Polyline | null>(null);
  const routeBgPolylineRef = useRef<L.Polyline | null>(null);

  // Search toolbar state
  const [searchQuery, setSearchQuery] = useState('');
  const [predictions, setPredictions] = useState<GoongAutoCompletePrediction[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [statusNotification, setStatusNotification] = useState<string | null>(null);
  const [activeTarget, setActiveTarget] = useState<'pickup' | 'destination'>(targetMode);

  // Sync internal activeTarget with prop
  useEffect(() => {
    setActiveTarget(targetMode);
  }, [targetMode]);

  const searchBoxContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const activeTargetRef = useRef(activeTarget);

  const resetHorizontalScroll = () => {
    if (typeof window === 'undefined') return;
    const reset = () => {
      window.scrollTo({ left: 0, top: window.scrollY, behavior: 'instant' as ScrollBehavior });
      if (document.documentElement) document.documentElement.scrollLeft = 0;
      if (document.body) document.body.scrollLeft = 0;
    };
    reset();
    setTimeout(reset, 60);
    setTimeout(reset, 260);
  };
  activeTargetRef.current = activeTarget;

  const onSelectMapLocationRef = useRef(onSelectMapLocation);
  onSelectMapLocationRef.current = onSelectMapLocation;

  // Initial center: Bac Ninh / Hanoi corridor
  const defaultCenter = [BAC_NINH_CENTER.lat, BAC_NINH_CENTER.lng];

  // Helper to switch active target
  const handleToggleTarget = (newTarget: 'pickup' | 'destination') => {
    setActiveTarget(newTarget);
    if (onTargetModeChange) {
      onTargetModeChange(newTarget);
    }
  };

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        searchBoxContainerRef.current &&
        !searchBoxContainerRef.current.contains(e.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounced Goong Places Autocomplete search
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setPredictions([]);
      setIsSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        // Bias search towards current map center or Bac Ninh center
        const center = mapInstanceRef.current
          ? mapInstanceRef.current.getCenter()
          : BAC_NINH_CENTER;

        const results = await autoCompleteGoong(
          trimmed,
          GOONG_API_KEY_AUTOCOMPLETE,
          center.lat,
          center.lng
        );

        setPredictions(Array.isArray(results) ? results : []);
        setIsDropdownOpen(true);
      } catch (err) {
        console.error('Goong Autocomplete error:', err);
      } finally {
        setIsSearching(false);
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Handle selecting a place prediction from Goong
  const handleSelectPrediction = async (item: GoongAutoCompletePrediction) => {
    setIsDropdownOpen(false);
    setIsSearching(true);
    searchInputRef.current?.blur();
    resetHorizontalScroll();

    try {
      // Fetch exact lat/lng coordinates via Goong Place Detail
      const detail = await getPlaceDetailGoong(
        item.place_id,
        GOONG_API_KEY_AUTOCOMPLETE,
        item.description
      );

      if (detail && detail.location?.lat && detail.location?.lng) {
        const { lat, lng } = detail.location;
        const resolvedAddress = detail.formatted_address || item.description;

        // Fly map to selected coordinates
        if (mapInstanceRef.current) {
          mapInstanceRef.current.flyTo([lat, lng], 16, { animate: true, duration: 1 });
        }

        // Notify parent handler
        if (onSelectMapLocationRef.current) {
          onSelectMapLocationRef.current(lat, lng, activeTargetRef.current, resolvedAddress);
        }

        // Visual feedback
        const targetLabel = activeTargetRef.current === 'pickup' ? 'Điểm đón' : 'Điểm đến';
        setStatusNotification(`Đã chọn ${targetLabel}: ${item.structured_formatting?.main_text || item.description.split(',')[0]}`);
        setTimeout(() => setStatusNotification(null), 4000);

        setSearchQuery(item.structured_formatting?.main_text || item.description.split(',')[0]);
        resetHorizontalScroll();
      }
    } catch (err) {
      console.error('Error selecting Goong place detail:', err);
    } finally {
      setIsSearching(false);
    }
  };

  // Quick Preset Selection
  const handleSelectPreset = (preset: typeof QUICK_PRESETS[0]) => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.flyTo([preset.lat, preset.lng], 16, {
        animate: true,
        duration: 1,
      });
    }

    if (onSelectMapLocationRef.current) {
      onSelectMapLocationRef.current(
        preset.lat,
        preset.lng,
        activeTargetRef.current,
        preset.address
      );
    }

    const targetLabel = activeTargetRef.current === 'pickup' ? 'Điểm đón' : 'Điểm đến';
    setStatusNotification(`Đã chọn ${targetLabel}: ${preset.name}`);
    setTimeout(() => setStatusNotification(null), 3500);
    setSearchQuery(preset.name);
    setIsDropdownOpen(false);
  };

  // GPS Current Location Button in Toolbar
  const handleToolbarGps = () => {
    if (!navigator.geolocation) {
      alert('Trình duyệt không hỗ trợ GPS');
      return;
    }

    setIsLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const address = await reverseGeocodeGoong(latitude, longitude);
          if (mapInstanceRef.current) {
            mapInstanceRef.current.flyTo([latitude, longitude], 16, { animate: true });
          }
          if (onSelectMapLocationRef.current) {
            onSelectMapLocationRef.current(
              latitude,
              longitude,
              activeTargetRef.current,
              address
            );
          }
          const targetLabel = activeTargetRef.current === 'pickup' ? 'Điểm đón' : 'Điểm đến';
          setStatusNotification(`Đã lấy GPS cho ${targetLabel}: ${address.split(',')[0]}`);
          setTimeout(() => setStatusNotification(null), 3500);
        } catch (err) {
          console.warn('GPS reverse geocode error:', err);
        } finally {
          setIsLocatingGps(false);
        }
      },
      (err) => {
        console.warn('GPS error:', err);
        setIsLocatingGps(false);
        setStatusNotification('Không thể lấy vị trí GPS. Vui lòng bật định vị trên thiết bị.');
        setTimeout(() => setStatusNotification(null), 3500);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Fit bounds to show both points & route
  const handleFitRouteBounds = () => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const points: [number, number][] = [];
    if (pickup?.lat && pickup?.lng) points.push([pickup.lat, pickup.lng]);
    if (destination?.lat && destination?.lng) points.push([destination.lat, destination.lng]);
    if (routeGeometry && routeGeometry.length > 0) {
      routeGeometry.forEach((pt) => points.push(pt));
    }

    if (points.length >= 2) {
      map.fitBounds(L.latLngBounds(points), { padding: [60, 60], maxZoom: 16, animate: true });
    } else if (points.length === 1) {
      map.flyTo(points[0], 15, { animate: true });
    }
  };

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: defaultCenter as [number, number],
        zoom: 12,
        zoomControl: false, // Zoom control moved to bottomright so top toolbar is clean
      });

      // Add Zoom control at bottom-right
      L.control.zoom({ position: 'bottomright' }).addTo(map);

      // Add Tile Layer
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution:
          '&copy; <a href="https://goong.io" target="_blank" rel="noreferrer">Goong Maps</a> &copy; OpenStreetMap | D.GO 247',
        maxZoom: 19,
      }).addTo(map);

      // Map Click Handler: always uses latest activeTargetRef
      map.on('click', async (e: L.LeafletMouseEvent) => {
        const { lat, lng } = e.latlng;
        try {
          const address = await reverseGeocodeGoong(lat, lng);
          if (onSelectMapLocationRef.current) {
            onSelectMapLocationRef.current(lat, lng, activeTargetRef.current, address);
          }
          const targetLabel = activeTargetRef.current === 'pickup' ? 'Điểm đón' : 'Điểm đến';
          setStatusNotification(`Đã ghim ${targetLabel}: ${address.split(',')[0]}`);
          setTimeout(() => setStatusNotification(null), 3000);
        } catch {
          if (onSelectMapLocationRef.current) {
            onSelectMapLocationRef.current(
              lat,
              lng,
              activeTargetRef.current,
              `Tọa độ (${lat.toFixed(4)}, ${lng.toFixed(4)})`
            );
          }
        }
      });

      mapInstanceRef.current = map;
    }
  }, []);

  // Update Markers & Route
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    map.invalidateSize();

    // Clean previous layers
    if (pickupMarkerRef.current) map.removeLayer(pickupMarkerRef.current);
    if (destinationMarkerRef.current) map.removeLayer(destinationMarkerRef.current);
    if (routePolylineRef.current) map.removeLayer(routePolylineRef.current);
    if (routeBgPolylineRef.current) map.removeLayer(routeBgPolylineRef.current);

    const bounds: L.LatLngExpression[] = [];

    // Add Pickup Marker
    if (pickup && pickup.lat && pickup.lng) {
      const pickupLatLng: [number, number] = [pickup.lat, pickup.lng];
      pickupMarkerRef.current = L.marker(pickupLatLng, { icon: pickupIcon })
        .addTo(map)
        .bindPopup(
          `<div style="font-family: sans-serif; font-size: 12px; line-height: 1.4;">
            <b style="color: #10B981;">📍 ĐIỂM ĐÓN KHÁCH:</b><br/>
            <span>${pickup.address || 'Vị trí điểm đón'}</span>
          </div>`
        );
      bounds.push(pickupLatLng);
    }

    // Add Destination Marker
    if (destination && destination.lat && destination.lng) {
      const destLatLng: [number, number] = [destination.lat, destination.lng];
      destinationMarkerRef.current = L.marker(destLatLng, { icon: destinationIcon })
        .addTo(map)
        .bindPopup(
          `<div style="font-family: sans-serif; font-size: 12px; line-height: 1.4;">
            <b style="color: #EF4444;">🏁 ĐIỂM ĐẾN:</b><br/>
            <span>${destination.address || 'Vị trí điểm đến'}</span>
          </div>`
        );
      bounds.push(destLatLng);
    }

    // Render driving route polyline
    if (routeGeometry && routeGeometry.length > 0) {
      // Glow background line
      routeBgPolylineRef.current = L.polyline(routeGeometry, {
        color: '#3B82F6',
        weight: 10,
        opacity: 0.35,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(map);

      // Main vector route line
      routePolylineRef.current = L.polyline(routeGeometry, {
        color: '#1D4ED8',
        weight: 6,
        opacity: 0.95,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(map);

      routeGeometry.forEach((pt) => bounds.push(pt));
    } else if (
      pickup &&
      pickup.lat &&
      pickup.lng &&
      destination &&
      destination.lat &&
      destination.lng
    ) {
      // Dashed connector fallback
      const latlngs: [number, number][] = [
        [pickup.lat, pickup.lng],
        [destination.lat, destination.lng],
      ];
      routePolylineRef.current = L.polyline(latlngs, {
        color: '#F59E0B',
        weight: 4,
        opacity: 0.9,
        dashArray: '6, 8',
      }).addTo(map);
    }

    // Auto fit bounds
    if (bounds.length >= 2) {
      map.fitBounds(L.latLngBounds(bounds), {
        padding: [60, 60],
        maxZoom: 16,
        animate: true,
      });
    } else if (bounds.length === 1) {
      map.flyTo(bounds[0], 15, { animate: true });
    }
  }, [pickup, destination, routeGeometry]);

  return (
    <div className="relative w-full max-w-full min-w-0 h-full min-h-[340px] rounded-xl overflow-hidden border border-slate-200 shadow-inner bg-slate-100 flex flex-col">
      {/* =========================================================================
          ADVANCED SEARCH & LOCATION TOOLBAR (POWERED BY GOONG PLACES AUTOCOMPLETE)
          ========================================================================= */}
      <div
        ref={searchBoxContainerRef}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className="absolute top-2.5 left-2.5 right-2.5 z-[500] flex flex-col gap-1.5 pointer-events-auto max-w-[calc(100%-1.25rem)] min-w-0"
      >
        {/* Main Toolbar Bar */}
        <div className="bg-white/95 backdrop-blur-md rounded-xl p-1.5 shadow-lg border border-slate-200/90 flex items-center gap-1.5 w-full max-w-full min-w-0">
          {/* Target Mode Toggle Button */}
          <div className="flex items-center bg-slate-100 rounded-lg p-0.5 border border-slate-200 shrink-0">
            <button
              type="button"
              onClick={() => handleToggleTarget('pickup')}
              className={`px-2 py-1 rounded-md text-[11px] font-black flex items-center gap-1 transition-all ${
                activeTarget === 'pickup'
                  ? 'bg-emerald-500 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Đang tìm cho Điểm đón - Nhấn để chọn"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-200 inline-block"></span>
              <span>Đón</span>
            </button>
            <button
              type="button"
              onClick={() => handleToggleTarget('destination')}
              className={`px-2 py-1 rounded-md text-[11px] font-black flex items-center gap-1 transition-all ${
                activeTarget === 'destination'
                  ? 'bg-rose-500 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Đang tìm cho Điểm đến - Nhấn để chọn"
            >
              <span className="w-2 h-2 rounded-full bg-rose-200 inline-block"></span>
              <span>Đến</span>
            </button>
          </div>

          {/* Autocomplete Search Input */}
          <div className="relative flex-1 min-w-0">
            <div className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 flex items-center pointer-events-none">
              <Search className="w-4 h-4 text-slate-500" />
            </div>

            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsDropdownOpen(true);
              }}
              onFocus={() => {
                if (predictions.length > 0 || searchQuery.trim().length >= 2) {
                  setIsDropdownOpen(true);
                }
              }}
              onBlur={() => {
                resetHorizontalScroll();
                setTimeout(() => {
                  setIsDropdownOpen(false);
                  resetHorizontalScroll();
                }, 200);
              }}
              placeholder={
                activeTarget === 'pickup'
                  ? 'Tìm điểm đón qua Goong...'
                  : 'Tìm điểm đến qua Goong...'
              }
              className="w-full min-w-0 max-w-full bg-slate-50/90 hover:bg-slate-50 focus:bg-white text-base sm:text-sm text-slate-900 placeholder:text-slate-400 font-medium pl-8 pr-10 py-2 rounded-lg border border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none transition-all shadow-inner"
            />

            {/* Right Icons: Spinner or Clear */}
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {isSearching && (
                <Loader2 className="w-3.5 h-3.5 text-amber-600 animate-spin" />
              )}
              {searchQuery && !isSearching && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setPredictions([]);
                    setIsDropdownOpen(false);
                  }}
                  className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-full transition-colors"
                  title="Xóa tìm kiếm"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* GPS Quick Button */}
          <button
            type="button"
            onClick={handleToolbarGps}
            disabled={isLocatingGps}
            className="p-2 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 hover:border-emerald-300 transition-all active:scale-95 shrink-0"
            title="Định vị GPS vị trí hiện tại của tôi"
          >
            <LocateFixed
              className={`w-4 h-4 ${isLocatingGps ? 'animate-spin text-emerald-600' : ''}`}
            />
          </button>

          {/* Re-center / Fit Route Bounds Button */}
          {(pickup || destination) && (
            <button
              type="button"
              onClick={handleFitRouteBounds}
              className="p-2 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 hover:border-blue-300 transition-all active:scale-95 shrink-0"
              title="Căn chỉnh toàn bộ lộ trình và điểm ghim"
            >
              <Route className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Quick Location Preset Chips Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 w-full max-w-full min-w-0">
          {QUICK_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              onClick={() => handleSelectPreset(preset)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/90 hover:bg-white backdrop-blur-md text-[11px] font-bold text-slate-700 hover:text-slate-900 border border-slate-200 shadow-xs hover:shadow-sm active:scale-95 shrink-0 transition-all cursor-pointer"
            >
              <span>{preset.icon}</span>
              <span>{preset.name}</span>
            </button>
          ))}
        </div>

        {/* Autocomplete Predictions Dropdown Menu */}
        {isDropdownOpen && (predictions.length > 0 || isSearching) && (
          <div className="w-full max-w-full bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden overflow-x-hidden max-h-64 overflow-y-auto mt-0.5 animate-fadeIn">
            {/* Header info */}
            <div className="bg-slate-50 px-3 py-1.5 border-b border-slate-200 flex items-center justify-between text-[11px] text-slate-600 font-semibold">
              <span className="flex items-center gap-1 text-amber-700 font-bold">
                <Sparkles className="w-3 h-3 text-amber-500" />
                <span>Goong Places Autocomplete</span>
              </span>
              <span className="text-[10px] text-slate-500">
                Gợi ý cho {activeTarget === 'pickup' ? '🟢 Điểm đón' : '🔴 Điểm đến'}
              </span>
            </div>

            {/* Loading Indicator */}
            {isSearching && predictions.length === 0 && (
              <div className="p-4 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 text-amber-600 animate-spin" />
                <span>Đang tìm kiếm gợi ý từ Goong Places...</span>
              </div>
            )}

            {/* Results List */}
            {predictions.map((item) => (
              <button
                key={item.place_id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelectPrediction(item);
                }}
                className="w-full text-left px-3.5 py-2.5 hover:bg-amber-50/70 border-b border-slate-100 flex items-start gap-2.5 transition-colors cursor-pointer group"
              >
                <div
                  className={`mt-0.5 p-1 rounded-md shrink-0 ${
                    activeTarget === 'pickup'
                      ? 'bg-emerald-100 text-emerald-700 group-hover:bg-emerald-200'
                      : 'bg-rose-100 text-rose-700 group-hover:bg-rose-200'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">
                    {item.structured_formatting?.main_text ||
                      item.description.split(',')[0]}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {item.structured_formatting?.secondary_text || item.description}
                  </p>
                </div>
                {item.compound?.province && (
                  <span className="text-[10px] font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 shrink-0 self-center">
                    {item.compound.province}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Map Leaflet Container Canvas */}
      <div ref={mapContainerRef} className="w-full h-full min-h-[340px]" />

      {/* Floating Status / Notification Banner */}
      {statusNotification && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 z-[450] bg-slate-950/90 text-white backdrop-blur-md px-3.5 py-1.5 rounded-full shadow-xl border border-slate-700 text-xs font-semibold flex items-center gap-1.5 animate-fadeIn pointer-events-none">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          <span className="truncate max-w-[280px] sm:max-w-md">{statusNotification}</span>
        </div>
      )}

      {/* Route & Calculation Indicator Overlay */}
      <div className="absolute bottom-2.5 left-2.5 z-[400] bg-white/95 backdrop-blur-md px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 shadow-lg space-y-1 max-w-[240px] sm:max-w-xs pointer-events-auto">
        {isCalculatingRoute ? (
          <div className="flex items-center gap-1.5 text-blue-700 font-bold">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Đang vẽ tuyến đường Goong...</span>
          </div>
        ) : (
          <div className="flex items-center gap-1 text-slate-500 text-[11px]">
            <Compass className="w-3.5 h-3.5 text-amber-600" />
            <span>Click bản đồ để ghim điểm {activeTarget === 'pickup' ? 'đón' : 'đến'}</span>
          </div>
        )}

        <div className="flex items-center gap-1.5 text-[11px] pt-0.5 border-t border-slate-100">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block shrink-0"></span>
          <span className="font-semibold text-slate-700 shrink-0">Đón:</span>
          <span className="text-slate-600 truncate">
            {pickup?.address ? pickup.address.split(',')[0] : 'Chưa chọn'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-[11px]">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block shrink-0"></span>
          <span className="font-semibold text-slate-700 shrink-0">Đến:</span>
          <span className="text-slate-600 truncate">
            {destination?.address ? destination.address.split(',')[0] : 'Chưa chọn'}
          </span>
        </div>
      </div>
    </div>
  );
};
