import { PriceBreakdown, VehicleTypeOption } from '../types';

/**
 * Bảng giá lái xe hộ tính theo Kilomet (theo bảng giá niêm yết):
 * - 1 - 3 km: 200.000 VNĐ
 * - 4 - 5 km: 250.000 VNĐ
 * - 6 - 7 km: 280.000 VNĐ
 * - 8 - 9 km: 300.000 VNĐ
 * - 10 - 12 km: 350.000 VNĐ
 * - 13 - 15 km: 400.000 VNĐ
 * - 16 - 19 km: 450.000 VNĐ
 * - 20 - 25 km: 500.000 VNĐ
 * - Trên 25 km: 500.000 VNĐ + 10.000 VNĐ/km tính từ km số 26
 */
export function calculateDriverTripFare(dist: number): number {
  if (dist <= 0) return 0;
  if (dist <= 3) return 200000;
  if (dist <= 5) return 250000;
  if (dist <= 7) return 280000;
  if (dist <= 9) return 300000;
  if (dist <= 12) return 350000;
  if (dist <= 15) return 400000;
  if (dist <= 19) return 450000;
  if (dist <= 25) return 500000;

  // Trên 25 km: 500k + 10k/km tính từ km số 26
  const extraKm = Math.ceil(dist - 25);
  return 500000 + extraKm * 10000;
}

/**
 * Tính giá thuê lái theo giờ:
 * - Combo 3h đầu: 450.000 VNĐ/3h
 * - Mỗi giờ tiếp theo: +100.000 VNĐ/h (khóa block 10h)
 * - 1 Block 10h = 450.000 + 7 * 100.000 = 1.150.000 VNĐ
 */
export function calculateHourlyFare(hours: number): number {
  const h = Math.max(1, hours);
  const fullBlocks = Math.floor(h / 10);
  const remainder = h % 10;
  const block10Price = 450000 + 7 * 100000; // 1.150.000 VNĐ cho 1 block 10 tiếng

  let remainderPrice = 0;
  if (remainder > 0) {
    if (remainder <= 3) {
      remainderPrice = 450000;
    } else {
      remainderPrice = 450000 + (remainder - 3) * 100000;
    }
  }

  return fullBlocks * block10Price + remainderPrice;
}

export class PriceCalculator {
  /**
   * Phụ phí phát sinh giờ chờ:
   * - Trước 19h: 30.000đ / 30 phút
   * - Sau 19h: 40.000đ / 30 phút
   */
  static getWaitingFeePer30Min(date: Date = new Date()): number {
    const hour = date.getHours();
    return hour >= 19 ? 40000 : 30000;
  }

  static calculateDistance(
    _lat1: number,
    _lng1: number,
    _lat2: number,
    _lng2: number
  ): number {
    return 0;
  }

  /**
   * Thuật toán Tính giá D.GO 247 Cập Nhật Mới:
   * 1. Lái hộ theo cuốc (Km thực tế):
   *    - 1-3km: 200k, 4-5km: 250k, 6-7km: 280k, 8-9km: 300k, 10-12km: 350k,
   *      13-15km: 400k, 16-19km: 450k, 20-25km: 500k, trên 25km: 500k + 10k/km (từ km 26).
   * 2. Giá thuê lái theo giờ:
   *    - Combo 3h đầu là 450k/3h + 100k/h tiếp theo (block 10h: 1.150.000đ).
   * 3. Thuê lái theo ngày (gói 24h):
   *    - 1.500.000đ / ngày (1.500k/ngày).
   * 4. Phụ phí đêm:
   *    - Sau 23h đêm (23:00 - 23:59): Giá cước +10%
   *    - Sau 24h đêm (00:00 - 04:59): Giá cước +20%
   * 5. Khách đi theo bảng giá (nhiều điểm / chưa có điểm đến cụ thể):
   *    - Áp dụng mã DGO10 giảm 10% sau chuyến đi.
   */
  static calculatePrice(
    distanceKm: number,
    vehicleType: VehicleTypeOption,
    isHourly: boolean = false,
    hourlyHours: number = 3,
    dailyDays: number = 1,
    scheduledTimeDate: Date = new Date(),
    _needVat: boolean = false,
    roadDurationMinutes: number | null = null,
    promoCode: string = 'GOILAI10',
    isAsPerPriceTable: boolean = false
  ): PriceBreakdown {
    // Trường hợp khách chọn dịch vụ đi theo bảng giá (hoặc chưa có điểm đến cụ thể / đi nhiều điểm)
    if (isAsPerPriceTable) {
      return {
        basePrice: 0,
        nightSurcharge: 0,
        nightPercent: 0,
        vatAmount: 0,
        totalBeforeVat: 0,
        originalPrice: 0,
        discountPercent: 10,
        discountAmount: 0,
        totalPrice: 0,
        promoCode: 'DGO10',
        discountCodeName: 'Voucher giảm 10% sau chuyến đi (DGO10)',
        promoMessage: 'Áp dụng mã DGO10 để được giảm 10% tổng cước thực tế sau khi hoàn thành chuyến đi',
        distanceKm: 0,
        estimatedMinutes: 0,
        isHourly: false,
        hourlyHours: 0,
        isDaily: false,
        dailyDays: 0,
        isAsPerPriceTable: true
      };
    }

    let basePrice = 0;
    const isHourlyMode = isHourly || vehicleType.includes('Thuê theo giờ');
    const isDailyMode = vehicleType.includes('Thuê theo ngày');

    if (isDailyMode) {
      // Thuê lái theo ngày gói 24h: 1.500.000đ / ngày
      const days = Math.max(1, dailyDays);
      basePrice = days * 1500000;
    } else if (isHourlyMode) {
      // Thuê lái theo giờ: combo 3h đầu 450k + 100k/h tiếp theo (block 10h)
      const hours = Math.max(1, hourlyHours);
      basePrice = calculateHourlyFare(hours);
    } else {
      // Lái hộ theo cuốc (Km thực tế)
      const dist = Math.max(0, distanceKm);
      if (dist === 0) {
        basePrice = 0;
      } else {
        basePrice = calculateDriverTripFare(dist);
      }
    }

    // Phụ phí đêm:
    // Sau 23h đêm (23:00 - 23:59): +10%
    // Sau 24h đêm (00:00 - 04:59): +20%
    const currentHour = scheduledTimeDate ? scheduledTimeDate.getHours() : new Date().getHours();
    let nightPercent = 0;

    if (currentHour === 23) {
      nightPercent = 10;
    } else if (currentHour >= 0 && currentHour < 5) {
      nightPercent = 20;
    }

    const nightSurcharge = Math.round(basePrice * (nightPercent / 100));
    const totalBeforeVat = basePrice + nightSurcharge;

    // Doanh nghiệp: Bỏ tính năng xuất hóa đơn doanh nghiệp (VAT = 0)
    const vatAmount = 0;
    const originalPrice = totalBeforeVat;

    // Xử lý mã giảm giá / Voucher khuyến mãi
    const cleanPromo = (promoCode || '').trim().toUpperCase();
    let discountPercent = 0;
    let discountAmount = 0;
    let discountCodeName = '';
    let promoMessage = '';
    let promoError = '';
    let appliedCode = cleanPromo;

    if (!cleanPromo) {
      discountPercent = 0;
      discountAmount = 0;
      appliedCode = '';
      discountCodeName = '';
      promoMessage = '';
    } else if (cleanPromo === 'GOILAI10' || cleanPromo === 'GOILAI247' || cleanPromo === 'APP10' || cleanPromo === 'DGO10') {
      discountPercent = 10;
      discountAmount = Math.round(originalPrice * 0.10);
      appliedCode = cleanPromo === 'DGO10' ? 'DGO10' : 'GOILAI10';
      discountCodeName = `Mã ${appliedCode} (-10%)`;
      promoMessage = 'Đã áp dụng mã giảm 10% cho chuyến đi';
    } else if (cleanPromo === 'GOILAI15' || cleanPromo === 'TRIAN15' || cleanPromo === 'BANMOI' || cleanPromo === 'CHAO2026') {
      discountPercent = 15;
      discountAmount = Math.round(originalPrice * 0.15);
      appliedCode = cleanPromo === 'TRIAN15' ? 'TRIAN15' : 'GOILAI15';
      discountCodeName = `Mã Khuyến Mãi ${appliedCode} (-15%)`;
      promoMessage = `Đã áp dụng mã giảm 15% (${appliedCode})`;
    } else if (cleanPromo === 'DGOVIP20' || cleanPromo === 'VIP20' || cleanPromo === 'GOILAI20' || cleanPromo === 'VIP') {
      discountPercent = 20;
      discountAmount = Math.round(originalPrice * 0.20);
      appliedCode = cleanPromo === 'DGOVIP20' ? 'DGOVIP20' : 'VIP20';
      discountCodeName = `Mã VIP ${appliedCode} (-20%)`;
      promoMessage = `Đã áp dụng mã giảm 20% (${appliedCode})`;
    } else if (cleanPromo === 'VIP15') {
      discountPercent = 15;
      discountAmount = Math.round(originalPrice * 0.15);
      appliedCode = 'VIP15';
      discountCodeName = 'Mã Khách VIP15 (-15%)';
      promoMessage = 'Đã áp dụng mã Khách VIP (-15%)';
    } else if (cleanPromo === 'TRIAN10') {
      discountPercent = 10;
      discountAmount = Math.round(originalPrice * 0.10);
      appliedCode = 'TRIAN10';
      discountCodeName = 'Mã Tri Ân TRIAN10 (-10%)';
      promoMessage = 'Đã áp dụng mã Tri Ân (-10%)';
    } else if (cleanPromo === 'DGO50K' || cleanPromo === '50K' || cleanPromo === 'GIAM50K') {
      discountAmount = Math.min(originalPrice, 50000);
      discountPercent = originalPrice > 0 ? Math.round((discountAmount / originalPrice) * 100) : 0;
      appliedCode = 'DGO50K';
      discountCodeName = 'Voucher DGO50K (-50.000 VNĐ)';
      promoMessage = 'Đã áp dụng Voucher DGO50K (-50.000 VNĐ)';
    } else if (cleanPromo.startsWith('GIAM') && !isNaN(Number(cleanPromo.replace('GIAM', '')))) {
      const pct = Math.min(80, Math.max(1, Number(cleanPromo.replace('GIAM', ''))));
      discountPercent = pct;
      discountAmount = Math.round(originalPrice * (pct / 100));
      appliedCode = cleanPromo;
      discountCodeName = `Mã Ưu Đãi ${cleanPromo} (-${pct}%)`;
      promoMessage = `Đã áp dụng mã giảm ${pct}%`;
    } else {
      discountPercent = 0;
      discountAmount = 0;
      appliedCode = cleanPromo;
      discountCodeName = '';
      promoError = `Mã "${cleanPromo}" không hợp lệ hoặc đã hết hạn`;
    }

    const totalPrice = Math.max(0, originalPrice - discountAmount);

    // Thời gian di chuyển ước tính
    const estimatedMinutes = isDailyMode
      ? dailyDays * 24 * 60
      : isHourlyMode
      ? hourlyHours * 60
      : (roadDurationMinutes !== null && roadDurationMinutes > 0)
      ? roadDurationMinutes
      : 0;

    return {
      basePrice,
      nightSurcharge,
      nightPercent,
      vatAmount: 0,
      totalBeforeVat,
      originalPrice,
      discountPercent,
      discountAmount,
      totalPrice,
      promoCode: appliedCode,
      discountCodeName,
      promoMessage,
      promoError,
      distanceKm: Math.round(distanceKm * 10) / 10,
      estimatedMinutes,
      isHourly: isHourlyMode,
      hourlyHours,
      isDaily: isDailyMode,
      dailyDays,
      isAsPerPriceTable: false
    };
  }

  /**
   * Format số tiền sang định dạng VNĐ chuẩn
   */
  static formatCurrency(amount: number): string {
    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND',
      maximumFractionDigits: 0
    }).format(amount);
  }
}
