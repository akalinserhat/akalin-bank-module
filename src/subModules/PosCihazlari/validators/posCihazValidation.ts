/**
 * Webakus - Sistem Ayarları / POS Cihazı Formu Doğrulama Kuralları (posCihazValidation.ts)
 *
 * Başlıca Görevleri:
 * - POS Cihazı tanımlama ve düzenleme formunun hedefe göre koşullu zorunluluklarını kontrol etmek
 * - Geçerlilik tarih aralıklı çalışma kurallarında (PosCihazCalismaKurali) tarih çakışması,
 *   yürürlükteki dönem varlığı, blokeli gün sayısı ve toptancı fatura zorunluluğunu doğrulamak
 */

import { formatLocalDate, normalizeDateOnly } from '../defaults/posCihazDefaultValue';
import type { PosCihazCalismaKuraliDto } from '../dtos/PosCihazDtos';

type TranslateFn = (key: string, defaultOrOptions?: any) => string;

const translate = (t: TranslateFn, key: string, defaultValue: string): string => {
  try {
    const res = t(key, { defaultValue });
    return res && res !== key ? res : defaultValue;
  } catch {
    return defaultValue;
  }
};

export const validatePosCihazField = (
  field: string,
  formData: any,
  t: TranslateFn = (_k, d) => (typeof d === 'string' ? d : d?.defaultValue || '')
): string | null => {
  const hedefTuru = Number(formData?.tip) === 4 ? 2 : 1;

  switch (field) {
    case 'ad':
      if (!formData?.ad || String(formData.ad).trim() === '') {
        return translate(t, 'pos_val_ad_zorunlu', 'POS Tanımı Adı zorunludur.');
      }
      if (String(formData.ad).trim().length > 150) {
        return translate(t, 'pos_val_ad_uzunluk', 'POS Tanımı Adı en fazla 150 karakter olabilir.');
      }
      return null;

    case 'bankaId':
      if (hedefTuru === 1 && !formData?.bankaId) {
        return translate(t, 'pos_val_banka_zorunlu', 'Banka seçimi zorunludur.');
      }
      return null;

    case 'bankaHesapId':
      if (hedefTuru === 1 && !formData?.bankaHesapId) {
        return translate(t, 'pos_val_banka_hesap_zorunlu', 'Bağlı banka hesabı seçimi zorunludur.');
      }
      return null;

    case 'tedarikciCariId':
      if (hedefTuru === 2 && !formData?.tedarikciCariId) {
        return translate(t, 'pos_val_cari_hesap_zorunlu', 'Ortak POS için cari hesap seçimi zorunludur.');
      }
      return null;

    case 'tip':
      if (!formData?.tip) {
        return translate(t, 'pos_val_tip_zorunlu', 'POS Kanal Tipi zorunludur.');
      }
      return null;

    case 'paraBirimi':
      if (!formData?.paraBirimi) {
        return translate(t, 'pos_val_para_birimi_zorunlu', 'Para Birimi zorunludur.');
      }
      return null;

    default:
      return null;
  }
};

export const validatePosCihazForm = (
  formData: any,
  t: TranslateFn = (_k, d) => (typeof d === 'string' ? d : d?.defaultValue || '')
): { isValid: boolean; errors: Record<string, string> } => {
  const errors: Record<string, string> = {};
  const hedefTuru = Number(formData?.tip) === 4 ? 2 : 1;

  const fieldsToCheck = ['ad', 'tip', 'paraBirimi'];
  if (hedefTuru === 1) {
    fieldsToCheck.unshift('bankaId', 'bankaHesapId');
  } else {
    fieldsToCheck.unshift('tedarikciCariId');
  }

  fieldsToCheck.forEach((field) => {
    const err = validatePosCihazField(field, formData, t);
    if (err) errors[field] = err;
  });

  // Geçerlilik tarih aralıklı çalışma kuralları doğrulaması (yalnızca aktif kurallar)
  const tumKurallar: PosCihazCalismaKuraliDto[] = Array.isArray(formData?.calismaKurallari)
    ? formData.calismaKurallari
    : [];

  const aktifKurallar = tumKurallar
    .map((k, idx) => ({ k, idx }))
    .filter(({ k }) => !k.silindiMi && !k.arsivlendiMi);

  if (aktifKurallar.length === 0) {
    errors.calismaKurallari = translate(
      t,
      'pos_val_en_az_bir_kural',
      'En az bir aktif geçerlilik tarihli çalışma kuralı tanımlanmalıdır.'
    );
  } else {
    const todayStr = formatLocalDate();
    let hasActiveOrPast = false;

    const indexed = aktifKurallar.map(({ k, idx }) => ({
      idx,
      k,
      start: normalizeDateOnly(k.baslangicTarihi),
      end: normalizeDateOnly(k.bitisTarihi),
    }));

    indexed.forEach(({ idx, k, start, end }) => {
      if (!start) {
        errors[`calismaKurallari.${idx}.baslangicTarihi`] = translate(
          t,
          'pos_val_kural_baslangic_zorunlu',
          'Başlangıç tarihi zorunludur.'
        );
      } else if (start <= todayStr) {
        hasActiveOrPast = true;
      }

      if (start && end && end < start) {
        errors[`calismaKurallari.${idx}.bitisTarihi`] = translate(
          t,
          'pos_val_kural_bitis_once_olamaz',
          'Bitiş tarihi, başlangıç tarihinden önce olamaz.'
        );
      }

      if (!k.geriDonusTuru) {
        errors[`calismaKurallari.${idx}.geriDonusTuru`] = translate(
          t,
          'pos_val_geri_donus_zorunlu',
          'Geri Dönüş Türü zorunludur.'
        );
      }

      if (Number(k.geriDonusTuru) === 2 && k.blokeGunSayisi !== null && k.blokeGunSayisi !== undefined && Number(k.blokeGunSayisi) < 1) {
        errors[`calismaKurallari.${idx}.blokeGunSayisi`] = translate(
          t,
          'pos_val_bloke_gun_min',
          'Bloke / valör günü en az 1 olmalıdır.'
        );
      }

      if (hedefTuru === 2 && Number(k.komisyonTahsilatYontemi) !== 2) {
        errors[`calismaKurallari.${idx}.komisyonTahsilatYontemi`] = translate(
          t,
          'pos_val_toptanci_fatura_zorunlu',
          'Toptancı POS tanımlarında komisyon tahsilatı yalnızca Fatura ile Tahsilat olabilir.'
        );
      }

      if (!k.komisyonKesintiZamani) {
        errors[`calismaKurallari.${idx}.komisyonKesintiZamani`] = translate(
          t,
          'pos_val_kesinti_zamani_zorunlu',
          'Komisyon kesinti zamanı zorunludur.'
        );
      }
    });

    if (!hasActiveOrPast && !errors.calismaKurallari) {
      errors.calismaKurallari = translate(
        t,
        'pos_val_gecerli_kural_gerekli',
        'POS tanımının kullanılabilmesi için en az bir çalışma kuralının başlangıç tarihi bugüne veya geçmişe ait olmalıdır.'
      );
    }

    // Aynı başlangıç tarihi ve açık aralık çakışma kontrolü
    const validDated = indexed
      .filter((x) => Boolean(x.start))
      .sort((a, b) => a.start.localeCompare(b.start));

    for (let i = 0; i < validDated.length - 1; i++) {
      const curr = validDated[i];
      const next = validDated[i + 1];

      if (curr.start === next.start) {
        const msg = translate(
          t,
          'pos_val_ayni_baslangic_tarihi',
          'Aynı başlangıç tarihine sahip birden fazla çalışma kuralı tanımlanamaz.'
        );
        errors[`calismaKurallari.${next.idx}.baslangicTarihi`] = msg;
        if (!errors.calismaKurallari) errors.calismaKurallari = msg;
      } else if (curr.end && next.start <= curr.end) {
        const msg = translate(
          t,
          'pos_val_tarih_cakismasi',
          'Çalışma kurallarının geçerlilik tarih aralıkları birbiriyle çakışamaz.'
        );
        errors[`calismaKurallari.${next.idx}.baslangicTarihi`] = msg;
        if (!errors.calismaKurallari) errors.calismaKurallari = msg;
      }
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
};
