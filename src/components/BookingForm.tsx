import React, { useState, useEffect, useRef } from 'react';
import { LocationPoint, VehicleTypeOption, VatDetails, SearchSuggestion, PriceBreakdown } from '../types';
import { PriceCalculator } from '../utils/PriceCalculator';
import { autoCompleteGoong, getPlaceDetailGoong, reverseGeocodeGoong } from '../utils/goong';
import { useLanguage } from '../i18n/LanguageContext';
import { MapPin, Navigation, Car, Clock, FileText, User, Phone, PhoneCall, Edit3, Sparkles, Check, AlertCircle, Calculator, Route, Tag, Heart, X, CheckCircle } from 'lucide-react';

interface BookingFormProps {
  customerName: string;
  setCustomerName: (name: string) => void;
  customerPhone: string;
  setCustomerPhone: (phone: string) => void;
  pickup: LocationPoint | null;
  setPickup: (loc: LocationPoint | null) => void;
  destination: LocationPoint | null;
  setDestination: (loc: LocationPoint | null) => void;
  vehicleType: VehicleTypeOption;
  setVehicleType: (type: VehicleTypeOption) => void;
  hourlyHours: number;
  setHourlyHours: (h: number) => void;
  dailyDays?: number;
  setDailyDays?: (d: number) => void;
  noteForDriver: string;
  setNoteForDriver: (note: string) => void;
  scheduledTime: Date;
  setScheduledTime: (d: Date) => void;
  needVat?: boolean;
  setNeedVat?: (vat: boolean) => void;
  vatDetails?: VatDetails;
  setVatDetails?: React.Dispatch<React.SetStateAction<VatDetails>>;
  priceBreakdown?: PriceBreakdown;
  isCalculatingRoute?: boolean;
  promoCode?: string;
  setPromoCode?: (code: string) => void;
  onFormValidationFail: (msg: string) => void;
  isAsPerPriceTable?: boolean;
  setIsAsPerPriceTable?: (val: boolean) => void;
  onOpenPriceTable?: () => void;
}

export const BookingForm: React.FC<BookingFormProps> = ({
  customerName,
  setCustomerName,
  customerPhone,
  setCustomerPhone,
  pickup,
  setPickup,
  destination,
  setDestination,
  vehicleType,
  setVehicleType,
  hourlyHours,
  setHourlyHours,
  dailyDays = 1,
  setDailyDays,
  noteForDriver,
  setNoteForDriver,
  scheduledTime,
  setScheduledTime,
  needVat,
  setNeedVat,
  vatDetails,
  setVatDetails,
  priceBreakdown,
  isCalculatingRoute,
  promoCode = 'GOILAI10',
  setPromoCode,
  onFormValidationFail,
  isAsPerPriceTable = false,
  setIsAsPerPriceTable,
  onOpenPriceTable
}) => {
  const { t } = useLanguage();
  const [pickupInput, setPickupInput] = useState(pickup?.address || '');
  const [destInput, setDestInput] = useState(destination?.address || '');
  
  const [pickupSuggestions, setPickupSuggestions] = useState<SearchSuggestion[]>([]);
  const [destSuggestions, setDestSuggestions] = useState<SearchSuggestion[]>([]);
  
  const [isLoadingGps, setIsLoadingGps] = useState(false);
  const [isSearchingPickup, setIsSearchingPickup] = useState(false);
  const [isSearchingDest, setIsSearchingDest] = useState(false);

  const [pickupDropdownOpen, setPickupDropdownOpen] = useState(false);
  const [destDropdownOpen, setDestDropdownOpen] = useState(false);
  
  const [timeOption, setTimeOption] = useState<'NOW' | 'SCHEDULED'>('NOW');
  const [isGpsDenied, setIsGpsDenied] = useState(false);
  const pickupInputRef = useRef<HTMLInputElement>(null);
  const destInputRef = useRef<HTMLInputElement>(null);

  // Favorite Places state & LocalStorage sync
  const [favoriteLocations, setFavoriteLocations] = useState<Array<{ id: string; label: string; address: string; lat: number; lng: number }>>(() => {
    try {
      const saved = localStorage.getItem('dgo_favorite_locations');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      console.error('Failed to load favorites from localStorage', e);
    }
    return [];
  });

  const [isSaveFavoriteModalOpen, setIsSaveFavoriteModalOpen] = useState(false);
  const [targetLocationToSave, setTargetLocationToSave] = useState<{ address: string; lat: number; lng: number; defaultType?: 'pickup' | 'dest' } | null>(null);
  const [favoriteLabelInput, setFavoriteLabelInput] = useState('');
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  // Sync favorites to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('dgo_favorite_locations', JSON.stringify(favoriteLocations));
    } catch (e) {
      console.error('Failed to save favorites to localStorage', e);
    }
  }, [favoriteLocations]);

  // Check if an address is already saved as favorite
  const isAddressFavorite = (addr: string) => {
    const clean = addr.trim().toLowerCase();
    if (!clean) return false;
    return favoriteLocations.some((f) => f.address.trim().toLowerCase() === clean);
  };

  // Handle open save favorite modal or toggle off
  const handleToggleFavorite = (loc: LocationPoint | null, defaultType: 'pickup' | 'dest') => {
    if (!loc || !loc.address || !loc.address.trim()) {
      onFormValidationFail('Vui lòng nhập hoặc chọn địa chỉ trước khi lưu vào Yêu thích.');
      return;
    }
    const cleanAddr = loc.address.trim().toLowerCase();
    const existing = favoriteLocations.find((f) => f.address.trim().toLowerCase() === cleanAddr);
    if (existing) {
      setFavoriteLocations((prev) => prev.filter((item) => item.id !== existing.id));
      setSaveSuccessMsg(`Đã bỏ "${existing.label}" khỏi Danh sách Yêu thích.`);
      setTimeout(() => setSaveSuccessMsg(null), 2500);
      return;
    }
    setTargetLocationToSave({
      address: loc.address.trim(),
      lat: loc.lat || 21.0285,
      lng: loc.lng || 105.8542,
      defaultType
    });
    setFavoriteLabelInput(defaultType === 'pickup' ? '📍 Điểm đón quen' : '📍 Điểm đến quen');
    setIsSaveFavoriteModalOpen(true);
  };

  // Confirm save favorite
  const handleConfirmSaveFavorite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetLocationToSave || !targetLocationToSave.address) return;

    const label = favoriteLabelInput.trim() || '📍 Địa điểm yêu thích';
    const newFav = {
      id: 'fav-' + Date.now(),
      label,
      address: targetLocationToSave.address,
      lat: targetLocationToSave.lat,
      lng: targetLocationToSave.lng
    };

    setFavoriteLocations(prev => [newFav, ...prev]);
    setIsSaveFavoriteModalOpen(false);
    setTargetLocationToSave(null);

    setSaveSuccessMsg(`Đã lưu "${label}" vào Danh sách Yêu thích!`);
    setTimeout(() => setSaveSuccessMsg(null), 3500);
  };

  // Sync internal input string when pickup/destination state changes externally (e.g. via map click)
  useEffect(() => {
    if (pickup?.address) setPickupInput(pickup.address);
  }, [pickup?.address]);

  useEffect(() => {
    if (destination?.address) setDestInput(destination.address);
  }, [destination?.address]);

  // Reset horizontal scroll back to 0 when virtual keyboard closes or address is selected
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

  // Handle selection of a pickup suggestion
  const handleSelectPickupSuggestion = async (item: SearchSuggestion) => {
    setPickupInput(item.display_name);
    setPickupDropdownOpen(false);
    pickupInputRef.current?.blur();
    resetHorizontalScroll();

    if (item.lat !== undefined && item.lng !== undefined && !isNaN(item.lat) && !isNaN(item.lng)) {
      setPickup({ address: item.display_name, lat: item.lat, lng: item.lng });
    } else {
      // Resolve place details for lat/lng using Goong place detail API
      try {
        const detail = await getPlaceDetailGoong(String(item.place_id), undefined, item.display_name);
        if (detail && detail.location?.lat && detail.location?.lng) {
          setPickup({ address: detail.formatted_address || item.display_name, lat: detail.location.lat, lng: detail.location.lng });
          if (detail.formatted_address) setPickupInput(detail.formatted_address);
          resetHorizontalScroll();
          return;
        }
      } catch (err) {
        console.warn("Error fetching Goong place details for pickup:", err);
      }

      setPickup((prev) => ({ address: item.display_name, lat: prev?.lat || 21.0285, lng: prev?.lng || 105.8542 }));
    }
  };

  // Handle selection of a destination suggestion
  const handleSelectDestSuggestion = async (item: SearchSuggestion) => {
    setDestInput(item.display_name);
    setDestDropdownOpen(false);
    destInputRef.current?.blur();
    resetHorizontalScroll();

    if (item.lat !== undefined && item.lng !== undefined && !isNaN(item.lat) && !isNaN(item.lng)) {
      setDestination({ address: item.display_name, lat: item.lat, lng: item.lng });
    } else {
      // Resolve place details for lat/lng using Goong place detail API
      try {
        const detail = await getPlaceDetailGoong(String(item.place_id), undefined, item.display_name);
        if (detail && detail.location?.lat && detail.location?.lng) {
          setDestination({ address: detail.formatted_address || item.display_name, lat: detail.location.lat, lng: detail.location.lng });
          if (detail.formatted_address) setDestInput(detail.formatted_address);
          resetHorizontalScroll();
          return;
        }
      } catch (err) {
        console.warn("Error fetching Goong place details for destination:", err);
      }

      setDestination((prev) => ({ address: item.display_name, lat: prev?.lat || 21.0285, lng: prev?.lng || 105.8542 }));
    }
  };

  // Handle manual typing blur for Pickup (geocode typed address if no dropdown item clicked)
  const handlePickupBlur = () => {
    resetHorizontalScroll();
    setTimeout(async () => {
      setPickupDropdownOpen(false);
      resetHorizontalScroll();
      if (!pickupInput || pickupInput.trim().length < 3) return;
      if (pickup?.address === pickupInput) return;

      try {
        const predictions = await autoCompleteGoong(pickupInput);
        if (predictions.length > 0) {
          const firstDetail = await getPlaceDetailGoong(predictions[0].place_id, undefined, pickupInput);
          if (firstDetail && firstDetail.location?.lat && firstDetail.location?.lng) {
            setPickup({ address: pickupInput, lat: firstDetail.location.lat, lng: firstDetail.location.lng });
          }
        }
      } catch (err) {
        console.warn("Error resolving manual pickup address:", err);
      }
    }, 200);
  };

  // Handle manual typing blur for Destination
  const handleDestBlur = () => {
    resetHorizontalScroll();
    setTimeout(async () => {
      setDestDropdownOpen(false);
      resetHorizontalScroll();
      if (!destInput || destInput.trim().length < 3) return;
      if (destination?.address === destInput) return;

      try {
        const predictions = await autoCompleteGoong(destInput);
        if (predictions.length > 0) {
          const firstDetail = await getPlaceDetailGoong(predictions[0].place_id, undefined, destInput);
          if (firstDetail && firstDetail.location?.lat && firstDetail.location?.lng) {
            setDestination({ address: destInput, lat: firstDetail.location.lat, lng: firstDetail.location.lng });
          }
        }
      } catch (err) {
        console.warn("Error resolving manual destination address:", err);
      }
    }, 200);
  };

  // Handle Autocomplete Search for Pickup Input with Goong API & 300ms debounce
  useEffect(() => {
    if (!pickupInput || pickupInput.trim().length < 2 || !pickupDropdownOpen) {
      setPickupSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearchingPickup(true);
      try {
        const predictions = await autoCompleteGoong(pickupInput);
        if (Array.isArray(predictions)) {
          setPickupSuggestions(
            predictions.map((item) => ({
              place_id: item.place_id,
              display_name: item.description,
            }))
          );
        }
      } catch (err) {
        console.error("Error searching pickup location:", err);
      } finally {
        setIsSearchingPickup(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [pickupInput, pickupDropdownOpen]);

  // Handle Autocomplete Search for Destination Input with Goong API & 300ms debounce
  useEffect(() => {
    if (!destInput || destInput.trim().length < 2 || !destDropdownOpen) {
      setDestSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearchingDest(true);
      try {
        const predictions = await autoCompleteGoong(destInput);
        if (Array.isArray(predictions)) {
          setDestSuggestions(
            predictions.map((item) => ({
              place_id: item.place_id,
              display_name: item.description,
            }))
          );
        }
      } catch (err) {
        console.error("Error searching destination location:", err);
      } finally {
        setIsSearchingDest(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [destInput, destDropdownOpen]);

  // GPS Location button click ("Lấy vị trí hiện tại của tôi")
  const handleGetCurrentLocation = () => {
    if (!navigator.geolocation) {
      setIsGpsDenied(true);
      onFormValidationFail('Trình duyệt của bạn không hỗ trợ định vị GPS. Đã chuyển sang chế độ tự nhập địa chỉ thủ công.');
      setPickupDropdownOpen(true);
      setTimeout(() => pickupInputRef.current?.focus(), 100);
      return;
    }

    setIsLoadingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        setIsGpsDenied(false);
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;

        try {
          let address = await reverseGeocodeGoong(lat, lng);
          if (!address) {
            address = `Vị trí điểm đón GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
          }
          
          setPickupInput(address);
          setPickup({ address, lat, lng });
        } catch (err) {
          console.error("GPS Reverse Geocoding Error:", err);
          const fallbackAddress = `Vị trí điểm đón GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
          setPickupInput(fallbackAddress);
          setPickup({ address: fallbackAddress, lat, lng });
        } finally {
          setIsLoadingGps(false);
        }
      },
      (error) => {
        setIsLoadingGps(false);
        if (error.code === error.PERMISSION_DENIED) {
          setIsGpsDenied(true);
          setPickupDropdownOpen(true);
          setTimeout(() => pickupInputRef.current?.focus(), 100);
          onFormValidationFail('Quyền định vị GPS bị từ chối. Đã chuyển sang chế độ gõ tìm kiếm địa chỉ thủ công (Google Places / Goong Map).');
        } else {
          let msg = 'Không thể lấy vị trí GPS hiện tại. Vui lòng tự gõ địa chỉ thủ công.';
          if (error.code === error.POSITION_UNAVAILABLE) {
            msg = 'Tín hiệu GPS không khả dụng. Vui lòng tự nhập địa chỉ thủ công.';
          } else if (error.code === error.TIMEOUT) {
            msg = 'Hết thời gian chờ GPS. Vui lòng tự nhập địa chỉ thủ công.';
          }
          onFormValidationFail(msg);
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  return (
    <div className="w-full max-w-full min-w-0 bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-lg shadow-slate-200/50 space-y-6">
      
      {/* Section 1: Customer Info */}
      <div className="space-y-4 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2">
          <h3 className="text-sm font-bold text-amber-700 uppercase tracking-wider flex items-center gap-2">
            <User className="w-4 h-4" />
            <span>{t.form.secCustomer}</span>
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
          
          {/* Customer Name */}
          <div className="min-w-0">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              {t.form.nameLabel} <span className="text-rose-500">*</span>
            </label>
            <div className="relative min-w-0">
              <User className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
              <input
                type="text"
                placeholder={t.form.namePlaceholder}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                onBlur={resetHorizontalScroll}
                className="w-full min-w-0 max-w-full bg-slate-50 border border-slate-300 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 rounded-xl py-2.5 pl-9 pr-3 text-base sm:text-sm text-slate-900 placeholder-slate-400 outline-none transition-all"
              />
            </div>
          </div>

          {/* Customer Phone */}
          <div className="min-w-0">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              {t.form.phoneLabel} <span className="text-rose-500">*</span>
            </label>
            <div className="relative min-w-0">
              <Phone className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
              <input
                type="tel"
                placeholder={t.form.phonePlaceholder}
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                onBlur={resetHorizontalScroll}
                className="w-full min-w-0 max-w-full bg-slate-50 border border-slate-300 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 rounded-xl py-2.5 pl-9 pr-3 text-base sm:text-sm text-slate-900 placeholder-slate-400 outline-none transition-all"
              />
            </div>
          </div>

        </div>
      </div>

      {/* Section 2: Pickup & Destination Locations */}
      <div className="space-y-4">
        <h3 className="text-sm font-bold text-amber-700 uppercase tracking-wider flex items-center gap-2 border-b border-slate-200 pb-2">
          <MapPin className="w-4 h-4" />
          <span>{t.form.secRoute}</span>
        </h3>

        {/* Banner Đặt xe đi tỉnh, đường dài */}
        <div className="p-3.5 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 border-2 border-amber-400 rounded-xl shadow-xs space-y-2 animate-fadeIn">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 flex-1">
              <div className="w-8 h-8 rounded-lg bg-amber-400 text-slate-950 flex items-center justify-center font-black shrink-0 shadow-xs mt-0.5 sm:mt-0">
                <PhoneCall className="w-4.5 h-4.5" />
              </div>
              <div>
                <p className="text-xs font-black text-amber-950 uppercase leading-snug tracking-wide">
                  QUÝ KHÁCH CẦN ĐẶT TÀI XẾ ĐI TỈNH, ĐƯỜNG DÀI VUI LÒNG LIÊN HỆ TRỰC TIẾP ĐỂ ĐƯỢC HỖ TRỢ TƯ VẤN GIÁ TỐT NHẤT
                </p>
                <p className="text-[11px] text-slate-600 font-medium mt-0.5">
                  Báo giá trọn gói cạnh tranh • Hotline 24/7: <strong className="text-amber-900">0877.683.536</strong>
                </p>
              </div>
            </div>
            <a
              href="tel:0877683536"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-amber-400 hover:bg-amber-300 active:scale-95 text-slate-950 font-black text-xs sm:text-sm rounded-xl border border-amber-500 shadow-sm transition-all cursor-pointer shrink-0"
            >
              <PhoneCall className="w-4 h-4 fill-slate-950" />
              <span>GỌI NGAY</span>
            </a>
          </div>
        </div>

        {/* Pickup Address Field */}
        <div className="relative w-full max-w-full min-w-0">
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            {t.form.pickupLabel} <span className="text-rose-500">*</span>
          </label>

          <div className="flex items-center gap-2 w-full max-w-full min-w-0">
            {/* GPS Location Button (Left of input, icon only) */}
            <button
              type="button"
              onClick={handleGetCurrentLocation}
              disabled={isLoadingGps}
              className="h-[44px] w-[44px] flex items-center justify-center rounded-xl text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 transition-all cursor-pointer shadow-xs active:scale-95 shrink-0 disabled:opacity-70"
              title={isLoadingGps ? t.form.gettingGps : t.form.getGpsBtn}
              aria-label={t.form.getGpsBtn}
            >
              <Navigation className={`w-4 h-4 text-emerald-600 ${isLoadingGps ? 'animate-spin text-amber-500' : ''}`} />
            </button>

            {/* Pickup Input */}
            <div className="relative flex-1 min-w-0">
              <span className="w-3 h-3 rounded-full bg-emerald-500 absolute left-3.5 top-1/2 -translate-y-1/2 border-2 border-white shadow-sm pointer-events-none"></span>
              <input
                ref={pickupInputRef}
                type="text"
                placeholder={isLoadingGps ? 'Đang định vị GPS...' : isGpsDenied ? 'Gõ tên đường, địa điểm...' : t.form.pickupPlaceholder}
                value={pickupInput}
                onChange={(e) => {
                  setPickupInput(e.target.value);
                  setPickupDropdownOpen(true);
                }}
                onFocus={() => setPickupDropdownOpen(true)}
                onBlur={handlePickupBlur}
                disabled={isLoadingGps}
                className={`w-full min-w-0 max-w-full bg-slate-50 border rounded-xl py-2.5 pl-9 pr-10 text-base sm:text-sm text-slate-900 placeholder-slate-400 outline-none transition-all disabled:opacity-80 ${
                  isGpsDenied ? 'border-amber-400 ring-2 ring-amber-400/30' : 'border-slate-300 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500'
                }`}
              />
              {(isSearchingPickup || isLoadingGps) && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5 pointer-events-none">
                  <div className="w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
                </div>
              )}
            </div>

            {/* Favorite Heart Button (Right of pickup input, icon only) */}
            <button
              type="button"
              onClick={() => handleToggleFavorite(pickup || (pickupInput.trim() ? { address: pickupInput, lat: 21.0285, lng: 105.8542 } : null), 'pickup')}
              className={`h-[44px] w-[44px] flex items-center justify-center rounded-xl border transition-all cursor-pointer shadow-xs active:scale-95 shrink-0 ${
                isAddressFavorite(pickupInput)
                  ? 'bg-rose-500 border-rose-500 text-white'
                  : 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-500'
              }`}
              title="Lưu điểm đón này vào danh sách Yêu thích"
              aria-label="Lưu điểm đón yêu thích"
            >
              <Heart className={`w-4 h-4 ${isAddressFavorite(pickupInput) ? 'fill-white text-white' : 'text-rose-500'}`} />
            </button>
          </div>

          {/* Autocomplete Dropdown for Pickup (bounded within field width, max 100%) */}
          {pickupDropdownOpen && (pickupSuggestions.length > 0 || isSearchingPickup) && (
            <div className="absolute z-50 left-0 right-0 w-full max-w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden overflow-x-hidden max-h-64 overflow-y-auto">
              <div className="bg-slate-50 px-3 py-1.5 border-b border-slate-200 flex items-center justify-between gap-2 text-[11px] text-slate-600 font-semibold min-w-0">
                <span className="flex items-center gap-1 text-emerald-700 truncate">
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span className="truncate">Google Places Autocomplete</span>
                </span>
                <span className="shrink-0">Gợi ý địa chỉ</span>
              </div>
              {isSearchingPickup && pickupSuggestions.length === 0 && (
                <div className="p-4 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                  <div className="w-3.5 h-3.5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
                  <span>Đang tìm kiếm gợi ý địa chỉ...</span>
                </div>
              )}
              {pickupSuggestions.map((item) => (
                <button
                  key={item.place_id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelectPickupSuggestion(item);
                  }}
                  className="w-full min-w-0 text-left px-3.5 py-2.5 hover:bg-amber-50 text-xs text-slate-800 border-b border-slate-100 flex items-start gap-2.5 transition-colors cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span className="flex-1 min-w-0 break-words line-clamp-2 leading-relaxed">{item.display_name}</span>
                </button>
              ))}
            </div>
          )}

          {/* GPS Denied Fallback Notice */}
          {isGpsDenied && (
            <div className="mt-2 p-3 bg-amber-50 border border-amber-300/80 rounded-xl flex items-start gap-2.5 text-xs text-amber-950 shadow-sm animate-fadeIn">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1 flex-1 min-w-0">
                <div className="flex items-center justify-between flex-wrap gap-1">
                  <p className="font-bold text-amber-900">
                    Chế độ tự nhập địa chỉ thủ công
                  </p>
                  <span className="text-[10px] bg-amber-200 text-amber-900 font-extrabold px-2 py-0.5 rounded">
                    Quyền GPS bị từ chối
                  </span>
                </div>
                <p className="text-[11px] text-amber-800 leading-snug">
                  Trình duyệt bị từ chối quyền vị trí. Bạn có thể tự gõ địa chỉ hoặc chọn bất kỳ địa điểm nào bên trên để Google Places / Goong Map tìm kiếm chính xác.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Destination Address Field */}
        <div className="relative w-full max-w-full min-w-0">
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            {t.form.destLabel}
          </label>

          {/* Top Row above Destination Input: "Đi theo bảng giá" on left, "Xem bảng giá" on right */}
          <div className="flex items-center gap-2 flex-wrap mb-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                const currentlyActive = isAsPerPriceTable || !destInput.trim();
                const nextActive = !currentlyActive;
                if (setIsAsPerPriceTable) setIsAsPerPriceTable(nextActive);
                if (nextActive) {
                  setDestInput('');
                  setDestination(null);
                } else {
                  setTimeout(() => destInputRef.current?.focus(), 50);
                }
              }}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wide border transition-all cursor-pointer active:scale-95 shadow-2xs ${
                isAsPerPriceTable || !destInput.trim()
                  ? 'bg-amber-400 text-slate-950 border-amber-500 ring-2 ring-amber-300/60'
                  : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
              }`}
            >
              <span
                className={`w-4 h-4 rounded flex items-center justify-center border ${
                  isAsPerPriceTable || !destInput.trim()
                    ? 'bg-slate-950 border-slate-950 text-amber-400'
                    : 'bg-white border-amber-400 text-transparent'
                }`}
              >
                <Check className="w-3 h-3 stroke-[3]" />
              </span>
              <span>Đi theo bảng giá</span>
            </button>

            {onOpenPriceTable && (
              <button
                type="button"
                onClick={onOpenPriceTable}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-amber-50 text-amber-900 font-bold rounded-lg text-xs border border-amber-300 transition-all shadow-2xs cursor-pointer active:scale-95"
                title="Xem BẢNG GIÁ niêm yết"
              >
                <FileText className="w-3.5 h-3.5 text-amber-700" />
                <span>Xem bảng giá</span>
              </button>
            )}
          </div>

          {/* Destination Input + Right Favorite Heart Button */}
          <div className="flex items-center gap-2 w-full max-w-full min-w-0">
            <div className="relative flex-1 min-w-0">
              <span className="w-3 h-3 rounded-full bg-rose-500 absolute left-3.5 top-1/2 -translate-y-1/2 border-2 border-white shadow-sm pointer-events-none"></span>
              <input
                ref={destInputRef}
                type="text"
                placeholder={isAsPerPriceTable || !destInput ? "Đi nhiều điểm / Chưa có điểm đến (ĐI THEO BẢNG GIÁ)" : t.form.destPlaceholder}
                value={destInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setDestInput(val);
                  setDestDropdownOpen(true);
                  if (val.trim().length > 0 && setIsAsPerPriceTable) {
                    setIsAsPerPriceTable(false);
                  }
                }}
                onFocus={() => setDestDropdownOpen(true)}
                onBlur={handleDestBlur}
                className={`w-full min-w-0 max-w-full bg-slate-50 border rounded-xl py-2.5 pl-9 pr-10 text-base sm:text-sm text-slate-900 placeholder-slate-400 outline-none transition-all ${
                  isAsPerPriceTable || !destInput.trim() 
                    ? 'border-amber-400 bg-amber-50/40 focus:border-amber-500 focus:ring-1 focus:ring-amber-500'
                    : 'border-slate-300 focus:border-rose-500 focus:ring-1 focus:ring-rose-500'
                }`}
              />
              {isSearchingDest && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                  <div className="w-4 h-4 border-2 border-rose-500 border-t-transparent rounded-full animate-spin" />
                </div>
              )}
              {destInput && !isSearchingDest && (
                <button
                  type="button"
                  onClick={() => {
                    setDestInput('');
                    setDestination(null);
                    if (setIsAsPerPriceTable) setIsAsPerPriceTable(true);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                  title="Xóa điểm đến để chọn ĐI THEO BẢNG GIÁ"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Favorite Heart Button (Right of destination input, icon only) */}
            <button
              type="button"
              onClick={() => handleToggleFavorite(destination || (destInput.trim() ? { address: destInput, lat: 21.0285, lng: 105.8542 } : null), 'dest')}
              className={`h-[44px] w-[44px] flex items-center justify-center rounded-xl border transition-all cursor-pointer shadow-xs active:scale-95 shrink-0 ${
                isAddressFavorite(destInput)
                  ? 'bg-rose-500 border-rose-500 text-white'
                  : 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-500'
              }`}
              title="Lưu điểm đến này vào danh sách Yêu thích"
              aria-label="Lưu điểm đến yêu thích"
            >
              <Heart className={`w-4 h-4 ${isAddressFavorite(destInput) ? 'fill-white text-white' : 'text-rose-500'}`} />
            </button>
          </div>

          {/* Autocomplete Dropdown for Destination (bounded within field width, max 100%) */}
          {destDropdownOpen && (destSuggestions.length > 0 || isSearchingDest) && (
            <div className="absolute z-50 left-0 right-0 w-full max-w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden overflow-x-hidden max-h-64 overflow-y-auto">
              <div className="bg-slate-50 px-3 py-1.5 border-b border-slate-200 flex items-center justify-between gap-2 text-[11px] text-slate-600 font-semibold min-w-0">
                <span className="flex items-center gap-1 text-rose-700 truncate">
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span className="truncate">Google Places Autocomplete</span>
                </span>
                <span className="shrink-0">Gợi ý địa chỉ</span>
              </div>
              {isSearchingDest && destSuggestions.length === 0 && (
                <div className="p-4 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                  <div className="w-3.5 h-3.5 border-2 border-rose-500 border-t-transparent rounded-full animate-spin" />
                  <span>Đang tìm kiếm gợi ý địa chỉ...</span>
                </div>
              )}
              {destSuggestions.map((item) => (
                <button
                  key={item.place_id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelectDestSuggestion(item);
                  }}
                  className="w-full min-w-0 text-left px-3.5 py-2.5 hover:bg-rose-50 text-xs text-slate-800 border-b border-slate-100 flex items-start gap-2.5 transition-colors cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                  <span className="flex-1 min-w-0 break-words line-clamp-2 leading-relaxed">{item.display_name}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Favorite save feedback notification */}
        {saveSuccessMsg && (
          <div className="p-2.5 bg-emerald-100 text-emerald-950 border border-emerald-300 rounded-xl text-xs font-bold flex items-center gap-1.5 animate-fadeIn">
            <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{saveSuccessMsg}</span>
          </div>
        )}

        {/* Driving Route Calculation Status Indicator */}
        {isCalculatingRoute && (
          <div className="flex items-center gap-2 p-2.5 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-800 shadow-sm">
            <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin shrink-0" />
            <span className="font-semibold">Đang tính toán tuyến đường ô tô và khoảng cách thực tế...</span>
          </div>
        )}

      </div>

      {/* Section 3: Vehicle Type & Service Mode Selection */}
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <h3 className="text-sm font-bold text-amber-700 uppercase tracking-wider flex items-center gap-2">
            <Car className="w-4 h-4" />
            <span>2. Chọn hình thức dịch vụ lái hộ</span>
          </h3>
        </div>

        {/* 3 Main Service Options */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          
          {/* Option 1: Theo chuyến (Km) */}
          <button
            type="button"
            onClick={() => setVehicleType('Lái xe hộ (Theo chuyến / Km)')}
            className={`p-3.5 rounded-xl border text-left transition-all relative flex items-center gap-3 cursor-pointer ${
              vehicleType === 'Lái xe hộ (Theo chuyến / Km)' || vehicleType === 'Ô tô / Xe máy'
                ? 'bg-amber-500 text-slate-950 border-amber-500 font-bold shadow-md ring-2 ring-amber-400'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-amber-300 hover:bg-amber-50/50'
            }`}
          >
            <div className={`p-2 rounded-lg shrink-0 ${vehicleType === 'Lái xe hộ (Theo chuyến / Km)' || vehicleType === 'Ô tô / Xe máy' ? 'bg-slate-950 text-amber-400' : 'bg-slate-200 text-slate-700'}`}>
              <Route className="w-5 h-5" />
            </div>
            <p className="font-extrabold text-xs sm:text-sm">Theo Chuyến (Km)</p>
          </button>

          {/* Option 2: Thuê theo giờ */}
          <button
            type="button"
            onClick={() => {
              setVehicleType('Thuê theo giờ');
              if (hourlyHours < 3) setHourlyHours(3);
            }}
            className={`p-3.5 rounded-xl border text-left transition-all relative flex items-center gap-3 cursor-pointer ${
              vehicleType.includes('Thuê theo giờ')
                ? 'bg-amber-500 text-slate-950 border-amber-500 font-bold shadow-md ring-2 ring-amber-400'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-amber-300 hover:bg-amber-50/50'
            }`}
          >
            <div className={`p-2 rounded-lg shrink-0 ${vehicleType.includes('Thuê theo giờ') ? 'bg-slate-950 text-amber-400' : 'bg-slate-200 text-slate-700'}`}>
              <Clock className="w-5 h-5" />
            </div>
            <p className="font-extrabold text-xs sm:text-sm">Thuê Theo Giờ</p>
          </button>

          {/* Option 3: Thuê theo ngày (24h) */}
          <button
            type="button"
            onClick={() => setVehicleType('Thuê theo ngày (24h)')}
            className={`p-3.5 rounded-xl border text-left transition-all relative flex items-center gap-3 cursor-pointer ${
              vehicleType.includes('Thuê theo ngày')
                ? 'bg-amber-500 text-slate-950 border-amber-500 font-bold shadow-md ring-2 ring-amber-400'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-amber-300 hover:bg-amber-50/50'
            }`}
          >
            <div className={`p-2 rounded-lg shrink-0 ${vehicleType.includes('Thuê theo ngày') ? 'bg-slate-950 text-amber-400' : 'bg-slate-200 text-slate-700'}`}>
              <Car className="w-5 h-5" />
            </div>
            <p className="font-extrabold text-xs sm:text-sm">Theo Ngày (24h)</p>
          </button>

        </div>

        {/* Hourly Hours Input Box (If vehicleType includes 'Thuê theo giờ') */}
        {vehicleType.includes('Thuê theo giờ') && (
          <div className="bg-amber-50/80 p-4 rounded-xl border border-amber-300 space-y-2 shadow-xs animate-fadeIn">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold text-slate-900 block">
                Số giờ thuê tài xế (Tối thiểu 3 tiếng):
              </label>
              <span className="text-[11px] font-bold text-amber-900 bg-amber-200/90 px-2 py-0.5 rounded border border-amber-300">
                Combo 3h đầu: 450.000đ (+100k/h tiếp)
              </span>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="number"
                min={3}
                max={24}
                value={hourlyHours}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  setHourlyHours(isNaN(val) ? 3 : Math.max(3, val));
                }}
                onBlur={resetHorizontalScroll}
                placeholder="Nhập số giờ (tối thiểu 3h)"
                className="w-full sm:w-56 px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-base sm:text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-inner"
              />
              <span className="text-xs font-bold text-slate-700 shrink-0">giờ</span>
            </div>
            <p className="text-[11px] text-slate-600">
              * Khóa block 10 tiếng (1.150.000đ). Từ tiếng thứ 4 trở đi cộng thêm 100.000đ/giờ.
            </p>
          </div>
        )}

        {/* Daily Days Input Box (If vehicleType includes 'Thuê theo ngày') */}
        {vehicleType.includes('Thuê theo ngày') && (
          <div className="bg-emerald-50/80 p-4 rounded-xl border border-emerald-300 space-y-2 shadow-xs animate-fadeIn">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold text-slate-900 block">
                Nhập số ngày thuê tài xế (Gói 24h/ngày):
              </label>
              <span className="text-[11px] font-bold text-emerald-900 bg-emerald-200/90 px-2 py-0.5 rounded border border-emerald-300">
                1.500.000đ / ngày
              </span>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="number"
                min={1}
                max={30}
                value={dailyDays}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (setDailyDays) {
                    setDailyDays(isNaN(val) ? 1 : Math.max(1, val));
                  }
                }}
                onBlur={resetHorizontalScroll}
                placeholder="Nhập số ngày (ví dụ: 1)"
                className="w-full sm:w-56 px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-base sm:text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-inner"
              />
              <span className="text-xs font-bold text-slate-700 shrink-0">ngày</span>
            </div>
            <p className="text-[11px] text-amber-900 font-bold">
              (Lưu ý: Giá trên chưa bao gồm hỗ trợ chi phí ăn ở cho tài xế nếu đi xa hoặc qua đêm)
            </p>
          </div>
        )}

      </div>

        {/* Prominent Banner for Default Offer */}
        <div className="bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 p-3.5 rounded-xl border border-amber-600 shadow-xs flex items-center gap-3 text-slate-950 font-black text-xs sm:text-sm">
          <Sparkles className="w-5 h-5 text-slate-950 shrink-0 animate-pulse" />
          <div className="leading-snug flex-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
            <p className="font-extrabold text-slate-950 text-xs sm:text-sm">
              Đã áp dụng mã giảm 10% cho chuyến đi (Mã GOILAI10 (-10%))
            </p>
            <span className="font-black text-emerald-950 bg-white/75 px-2.5 py-0.5 rounded-lg border border-amber-700/20 text-xs shrink-0 self-start sm:self-auto">
              Tiết kiệm {priceBreakdown && priceBreakdown.discountAmount > 0 ? PriceCalculator.formatCurrency(priceBreakdown.discountAmount) : '10%'}
            </span>
          </div>
        </div>

        {/* Live Distance & Estimated Total Price Banner (Google Maps Distance Matrix / Directions API) */}
        {priceBreakdown && (
          <div className="bg-amber-50/90 border border-amber-300 p-4 rounded-xl shadow-sm transition-all animate-fadeIn">
            {priceBreakdown.isAsPerPriceTable ? (
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-amber-200/80 pb-2.5">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Calculator className="w-4 h-4 text-amber-700" />
                      <span className="text-xs font-black uppercase text-amber-950 tracking-wider bg-amber-200/90 px-2 py-0.5 rounded-md border border-amber-400">
                        CHUYẾN ĐI THEO BẢNG GIÁ NIÊM YẾT ({vehicleType})
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-700 flex items-center gap-1.5">
                      <Route className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>Lộ trình: Đi nhiều điểm / <strong className="text-amber-950 font-black uppercase">ĐI THEO BẢNG GIÁ</strong></span>
                    </p>
                  </div>

                  {onOpenPriceTable && (
                    <button
                      type="button"
                      onClick={onOpenPriceTable}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black rounded-lg text-xs transition-all shadow-xs cursor-pointer active:scale-95 shrink-0 self-start sm:self-center"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Xem BẢNG GIÁ</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white/80 p-3 rounded-xl border border-amber-200">
                  <div>
                    <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      <span>Giá cước tính theo BẢNG GIÁ khi kết thúc chuyến đi</span>
                    </p>
                  </div>

                  <div className="inline-flex items-center gap-2 bg-emerald-600 text-white px-3 py-1.5 rounded-lg shadow-sm shrink-0">
                    <Tag className="w-4 h-4" />
                    <div>
                      <span className="text-[10px] font-medium block leading-none">Mã voucher giảm 10%</span>
                      <span className="text-sm font-black tracking-wider leading-none">DGO10</span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Calculator className="w-4 h-4 text-amber-700" />
                    <span className="text-xs font-black uppercase text-amber-800 tracking-wider">
                      {t.form.liveTotalTitle} ({vehicleType})
                    </span>
                    {isCalculatingRoute && (
                      <span className="flex items-center gap-1 text-[11px] text-amber-700 font-normal">
                        <span className="w-3 h-3 border-2 border-amber-600 border-t-transparent rounded-full animate-spin" />
                        {t.form.calculatingRoute}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-700 flex items-center gap-1.5">
                    <Route className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    {priceBreakdown.isDaily ? (
                      <span>Thuê theo ngày: <strong>{priceBreakdown.dailyDays} ngày (24h)</strong></span>
                    ) : priceBreakdown.isHourly ? (
                      <span>{t.form.hourlyRentalFor} <strong>{priceBreakdown.hourlyHours}h</strong></span>
                    ) : priceBreakdown.distanceKm > 0 ? (
                      <span>{t.form.roadDistance} <strong className="text-slate-900">{priceBreakdown.distanceKm} km</strong> (~ <strong className="text-emerald-700">{priceBreakdown.estimatedMinutes} {t.form.estimatedDuration}</strong>)</span>
                    ) : (
                      <span className="text-slate-500">{t.form.enterAddressPrompt}</span>
                    )}
                  </p>
                </div>

                <div className="text-left sm:text-right shrink-0">
                  {priceBreakdown.discountAmount > 0 ? (
                    <>
                      <div className="text-[11px] text-slate-500 flex items-center justify-start sm:justify-end gap-1">
                        <span className="line-through decoration-slate-400 font-medium">{PriceCalculator.formatCurrency(priceBreakdown.originalPrice)}</span>
                        <span className="bg-emerald-100 text-emerald-800 text-[10px] font-extrabold px-1.5 py-0.2 rounded border border-emerald-300">
                          Mã {priceBreakdown.promoCode}
                        </span>
                      </div>
                      <span className="text-xl sm:text-2xl font-black text-amber-700 tracking-tight">
                        {PriceCalculator.formatCurrency(priceBreakdown.totalPrice)}
                      </span>
                      <p className="text-[10px] text-emerald-700 font-semibold">
                        Đã giảm {PriceCalculator.formatCurrency(priceBreakdown.discountAmount)} (Mã {priceBreakdown.promoCode})
                      </p>
                    </>
                  ) : (
                    <>
                      <span className="text-xl sm:text-2xl font-black text-amber-700 tracking-tight">
                        {PriceCalculator.formatCurrency(priceBreakdown.totalPrice)}
                      </span>
                      <p className="text-[10px] text-slate-500 font-normal">
                        Ưu đãi giảm 10% áp dụng mặc định
                      </p>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

      {/* Section 4: Scheduled Pickup Time */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-amber-700 uppercase tracking-wider flex items-center gap-2 border-b border-slate-200 pb-2">
          <Clock className="w-4 h-4" />
          <span>{t.form.secTime}</span>
        </h3>

        <div className="flex items-center gap-3 flex-wrap">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="radio"
              name="timeOpt"
              checked={timeOption === 'NOW'}
              onChange={() => {
                setTimeOption('NOW');
                setScheduledTime(new Date());
              }}
              className="accent-amber-500 w-4 h-4"
            />
            <span className="text-xs font-semibold text-slate-800">{t.form.pickupNow}</span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="radio"
              name="timeOpt"
              checked={timeOption === 'SCHEDULED'}
              onChange={() => setTimeOption('SCHEDULED')}
              className="accent-amber-500 w-4 h-4"
            />
            <span className="text-xs font-semibold text-slate-800">{t.form.schedulePickup}</span>
          </label>
        </div>

        {timeOption === 'SCHEDULED' && (
          <div className="pt-2">
            <input
              type="datetime-local"
              value={new Date(scheduledTime.getTime() - scheduledTime.getTimezoneOffset() * 60000)
                .toISOString()
                .slice(0, 16)}
              onChange={(e) => {
                if (e.target.value) {
                  setScheduledTime(new Date(e.target.value));
                }
              }}
              onBlur={resetHorizontalScroll}
              className="w-full sm:w-auto max-w-full bg-slate-50 border border-slate-300 focus:border-amber-500 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-900 outline-none"
            />
          </div>
        )}
      </div>

      {/* Section 5: Note for Driver */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-amber-700 uppercase tracking-wider flex items-center gap-2 border-b border-slate-200 pb-2">
          <Edit3 className="w-4 h-4" />
          <span>{t.form.noteLabel}</span>
        </h3>

        <textarea
          rows={2}
          placeholder={t.form.notePlaceholder}
          value={noteForDriver}
          onChange={(e) => setNoteForDriver(e.target.value)}
          onBlur={resetHorizontalScroll}
          className="w-full min-w-0 max-w-full bg-slate-50 border border-slate-300 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 rounded-xl p-3 text-base sm:text-xs text-slate-900 placeholder-slate-400 outline-none transition-all"
        />

        {/* Quick note option chips */}
        <div className="flex flex-wrap gap-1.5">
          {['Tài xế lái được xe số sàn', 'Khách say rượu cần hỗ trợ', 'Xe đỗ ở hầm B2', 'Cần tài xế kinh nghiệm xe sang'].map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => {
                setNoteForDriver(noteForDriver ? `${noteForDriver}, ${chip}` : chip);
              }}
              className="px-2.5 py-1 text-[11px] bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg border border-slate-200"
            >
              + {chip}
            </button>
          ))}
        </div>
      </div>



      {/* Modal Save Favorite Location */}
      {isSaveFavoriteModalOpen && targetLocationToSave && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-200 space-y-4 animate-scaleUp">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h4 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Heart className="w-5 h-5 text-rose-500 fill-rose-500" />
                <span>Lưu Địa Điểm Yêu Thích</span>
              </h4>
              <button
                type="button"
                onClick={() => setIsSaveFavoriteModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmSaveFavorite} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Đặt tên gợi nhớ địa điểm
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: Nhà riêng, Công ty, Căn hộ A..."
                  value={favoriteLabelInput}
                  onChange={(e) => setFavoriteLabelInput(e.target.value)}
                  onBlur={resetHorizontalScroll}
                  className="w-full min-w-0 max-w-full bg-slate-50 border border-slate-300 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 rounded-xl px-3 py-2 text-base sm:text-sm text-slate-900 outline-none"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {['🏠 Nhà riêng', '🏢 Cơ quan / Công ty', '❤️ Nhà bạn', '☕ Quán quen', '✈️ Sân bay'].map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setFavoriteLabelInput(tag)}
                      className="text-[11px] bg-slate-100 hover:bg-amber-100 text-slate-700 font-medium px-2 py-0.5 rounded border border-slate-200"
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Địa chỉ chi tiết
                </label>
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 line-clamp-2 leading-relaxed font-medium">
                  📍 {targetLocationToSave.address}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsSaveFavoriteModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-extrabold text-slate-950 bg-amber-400 hover:bg-amber-500 rounded-xl shadow-sm transition-all"
                >
                  Lưu địa điểm
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
