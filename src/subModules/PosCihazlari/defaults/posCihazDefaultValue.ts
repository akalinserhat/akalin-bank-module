/**
 * Webakus - Sistem Ayarları / POS Cihazı Formu Varsayılan Değerleri (posCihazDefaultValue.ts)
 *
 * Başlıca Görevleri:
 * - POS Cihazı formu için ilk açılış varsayılan verilerini ve odaklanılacak alanı sunmak
 * - Tahsilat hedefine (Banka Hesabı vs. Toptancı Carisi) göre akıllı kural varsayılanları üretmek
 * - Geçerlilik tarih aralıklı yeni dönem satırı için çakışmasız başlangıç tarihi önermek
 */

import type {
  PosCihazCalismaKuraliDto,
  PosCihazDetayDto,
  PosTahsilatHedefTuru,
} from '../dtos/PosCihazDtos';
import { posCihazlariService } from '../services/PosCihazlariService';

export const formatLocalDate = (dateObj = new Date()): string => {
  const yyyy = dateObj.getFullYear();
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const dd = String(dateObj.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

export const normalizeDateOnly = (dateStr?: string | null): string => {
  if (!dateStr) return '';
  if (dateStr.includes('T')) return dateStr.split('T')[0];
  return dateStr.trim();
};

export const createDefaultCalismaKurali = (
  hedefTuru: PosTahsilatHedefTuru = 1,
  baslangicTarihi = formatLocalDate()
): PosCihazCalismaKuraliDto => {
  if (hedefTuru === 2) {
    // Toptancı POS: istisnasız Fatura ile Tahsilat + varsayılan Ay Sonu Toplu
    return {
      baslangicTarihi,
      bitisTarihi: '',
      geriDonusTuru: 1,
      blokeGunSayisi: null,
      komisyonTahsilatYontemi: 2,
      komisyonKesintiZamani: 2,
      aciklama: '',
    };
  }

  // Banka Hesabı POS: varsayılan Ertesi Gün + Hesaptan Kesinti + Hesaba Geçişte Anında
  return {
    baslangicTarihi,
    bitisTarihi: '',
    geriDonusTuru: 1,
    blokeGunSayisi: null,
    komisyonTahsilatYontemi: 1,
    komisyonKesintiZamani: 1,
    aciklama: '',
  };
};

export const applyTargetSmartDefaults = (
  currentForm: PosCihazDetayDto,
  newTarget: PosTahsilatHedefTuru,
  isNewRecord: boolean
): PosCihazDetayDto => {
  const currentRules =
    Array.isArray(currentForm.calismaKurallari) && currentForm.calismaKurallari.length > 0
      ? currentForm.calismaKurallari
      : [createDefaultCalismaKurali(newTarget)];

  const updatedRules: PosCihazCalismaKuraliDto[] = currentRules.map((rule, index) => {
    if (newTarget === 2) {
      // Toptancı POS'ta komisyon tahsilat yöntemi istisnasız Fatura ile Tahsilat'tır
      return {
        ...rule,
        komisyonTahsilatYontemi: 2,
        komisyonKesintiZamani: isNewRecord && index === 0 ? 2 : rule.komisyonKesintiZamani,
      };
    }

    // Banka Hesabı'na geçildiğinde yeni kayıtta akıllı banka varsayılanına dön
    if (isNewRecord && index === 0) {
      return {
        ...rule,
        komisyonTahsilatYontemi: 1,
        komisyonKesintiZamani: 1,
      };
    }

    return rule;
  });

  return {
    ...currentForm,
    tahsilatHedefTuru: newTarget,
    bankaHesapId: newTarget === 2 ? '' : currentForm.bankaHesapId,
    hesapAdi: newTarget === 2 ? '' : currentForm.hesapAdi,
    tedarikciCariId: newTarget === 1 ? '' : currentForm.tedarikciCariId,
    tedarikciCariUnvani: newTarget === 1 ? '' : currentForm.tedarikciCariUnvani,
    calismaKurallari: updatedRules,
  };
};

/**
 * Yeni dönem satırı eklendiğinde mevcut kurallarla çakışmayan bir sonraki başlangıç tarihini önerir
 * ve önceki açık uçlu (bitişsiz) kuralın bitiş tarihini 1 gün öncesi olarak opsiyonel kapatır.
 */
export const addNextCalismaKuraliRow = (
  existingRules: PosCihazCalismaKuraliDto[],
  hedefTuru: PosTahsilatHedefTuru
): PosCihazCalismaKuraliDto[] => {
  const todayStr = formatLocalDate();
  if (!existingRules || existingRules.length === 0) {
    return [createDefaultCalismaKurali(hedefTuru, todayStr)];
  }

  // En ileri tarihi bul (başlangıç veya bitiş)
  let maxDate = new Date();
  maxDate.setHours(0, 0, 0, 0);

  existingRules.forEach((r) => {
    const startStr = normalizeDateOnly(r.baslangicTarihi);
    const endStr = normalizeDateOnly(r.bitisTarihi);
    if (startStr) {
      const sd = new Date(`${startStr}T00:00:00`);
      if (!isNaN(sd.getTime()) && sd > maxDate) maxDate = sd;
    }
    if (endStr) {
      const ed = new Date(`${endStr}T00:00:00`);
      if (!isNaN(ed.getTime()) && ed > maxDate) maxDate = ed;
    }
  });

  // Bir sonraki ayın ilk günü veya en ileri tarihten 1 gün sonrası
  const nextStart = new Date(maxDate.getFullYear(), maxDate.getMonth() + 1, 1);
  if (nextStart <= maxDate) {
    nextStart.setTime(maxDate.getTime() + 24 * 60 * 60 * 1000);
  }
  const nextStartStr = formatLocalDate(nextStart);

  // Önceki en güncel satırın bitiş tarihi boşsa yeni başlangıçtan 1 gün önce olarak kapat
  const prevEnd = new Date(nextStart.getTime() - 24 * 60 * 60 * 1000);
  const prevEndStr = formatLocalDate(prevEnd);

  const sortedExisting = [...existingRules];
  let latestIdx = 0;
  for (let i = 1; i < sortedExisting.length; i++) {
    if (normalizeDateOnly(sortedExisting[i].baslangicTarihi) > normalizeDateOnly(sortedExisting[latestIdx].baslangicTarihi)) {
      latestIdx = i;
    }
  }

  const latestRule = sortedExisting[latestIdx];
  if (latestRule && !normalizeDateOnly(latestRule.bitisTarihi) && normalizeDateOnly(latestRule.baslangicTarihi) <= prevEndStr) {
    sortedExisting[latestIdx] = {
      ...latestRule,
      bitisTarihi: prevEndStr,
    };
  }

  const templateRule = latestRule
    ? {
        ...latestRule,
        id: undefined,
        baslangicTarihi: nextStartStr,
        bitisTarihi: '',
        komisyonTahsilatYontemi: hedefTuru === 2 ? (2 as const) : latestRule.komisyonTahsilatYontemi,
        aciklama: '',
      }
    : createDefaultCalismaKurali(hedefTuru, nextStartStr);

  return [templateRule, ...sortedExisting];
};

export const resolveActiveCalismaKurali = (
  kurallar?: PosCihazCalismaKuraliDto[],
  refDateStr = formatLocalDate()
): PosCihazCalismaKuraliDto | null => {
  if (!kurallar || kurallar.length === 0) return null;

  const aktifKurallar = kurallar.filter((k) => !k.silindiMi && !k.arsivlendiMi);
  if (aktifKurallar.length === 0) return null;

  const matching = aktifKurallar
    .filter((k) => {
      const start = normalizeDateOnly(k.baslangicTarihi);
      const end = normalizeDateOnly(k.bitisTarihi);
      if (!start) return false;
      return start <= refDateStr && (!end || end >= refDateStr);
    })
    .sort((a, b) => normalizeDateOnly(b.baslangicTarihi).localeCompare(normalizeDateOnly(a.baslangicTarihi)));

  if (matching.length > 0) return matching[0];

  const sorted = [...aktifKurallar].sort((a, b) =>
    normalizeDateOnly(b.baslangicTarihi).localeCompare(normalizeDateOnly(a.baslangicTarihi))
  );
  return sorted[0] || null;
};

export const getPosCihazDefaults = (): { values: PosCihazDetayDto; focusId: string } => {
  const initialRule = createDefaultCalismaKurali(1);
  return {
    values: {
      ad: '',
      aktifMi: true,
      tip: 3, // 3: Yazar Kasa POS (Varsayılan banka hesabına aktarılır)
      tahsilatHedefTuru: 1, // 1: Banka Hesabı
      bankaId: '',
      bankaAdi: '',
      bankaHesapId: '',
      hesapAdi: '',
      tedarikciCariId: '',
      tedarikciCariUnvani: '',
      paraBirimi: '',
      geriDonusTuru: 1,
      komisyonTahsilatYontemi: 1,
      komisyonKesintiZamani: 1,
      merchantId: '',
      terminalId: '',
      storeKey: '',
      apiUser: '',
      apiPassword: '',
      secure3DType: 1,
      calismaKurallari: [initialRule],
    },
    focusId: 'pos-tip-secici',
  };
};

/**
 * Sistemde tanımlı varsayılan para birimini dinamik olarak çeker
 * ve formun başlangıç değerlerine ekler.
 */
export const fetchPosCihazDefaultValues = async () => {
  const defaults = getPosCihazDefaults();
  try {
    const list = await posCihazlariService.getParaBirimleri();
    const varsayilan =
      list.find((p: any) => p.varsayilanMi && p.aktifMi !== false) ||
      list.find((p: any) => p.aktifMi !== false);
    if (varsayilan?.id) {
      defaults.values.paraBirimi = Number(varsayilan.id);
    }
  } catch (err) {
    console.error('Varsayılan para birimi yüklenemedi:', err);
  }
  return defaults;
};
