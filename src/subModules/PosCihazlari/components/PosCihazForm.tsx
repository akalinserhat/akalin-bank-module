/**
 * @file PosCihazForm.tsx
 * @description
 * POS Tanımı oluşturma ve düzenleme kartı bileşeni.
 * BaseCardPage altyapısını kullanarak:
 * - Banka Hesabı ve Toptancı / Tedarikçi Carisi tahsilat hedefi ayrımını,
 * - KDV Kartları modeline uygun geçerlilik tarih aralıklı çalışma/komisyon kurallarını (Ertesi Gün, Blokeli, Hesaptan Kesinti, Fatura ile Tahsilat, Anında / Ay Sonu Toplu),
 * - KDV dahil komisyon standartını ve canlı 10.000 ₺ akış özetini,
 * - Dönemsel komisyon belgelerini ve Sanal/Ortak POS API ayarlarını yönetir.
 */

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  CreditCard,
  Percent,
  Server,
  RefreshCcw,
  CalendarClock,
  Info,
  Layers,
  Archive,
  Trash2,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  BaseCardPage,
  BaseDropdownSecici,
  BankaSecici,
  BankaHesapSecici,
  CariSeciciInput,
  FieldError,
  PosTipiSecici,
  ParaBirimiSecici,
  BasitInput,
  AlertDialog,
  type DropdownOption,
} from '@akalin/ui';
import {
  getPosCihazDefaults,
  fetchPosCihazDefaultValues,
  applyTargetSmartDefaults,
  resolveActiveCalismaKurali,
  normalizeDateOnly,
  createDefaultCalismaKurali,
} from '../defaults/posCihazDefaultValue';
import { validatePosCihazForm, validatePosCihazField } from '../validators/posCihazValidation';
import { posCihazlariService } from '../services/PosCihazlariService';
import { usePosCihazAutoFocus } from '../hooks/usePosCihazAutoFocus';
import { usePosCihazActionMenu } from '../hooks/usePosCihazActionMenu';
import type {
  PosCihazCalismaKuraliDto,
  PosCihazDetayDto,
  PosCihazKaydetDto,
  PosKanalTipi,
  PosMetadataEnums,
  PosTahsilatHedefTuru,
} from '../dtos/PosCihazDtos';
import PosKomisyonBelgeleriTablosu from './PosKomisyonBelgeleriTablosu';
import PosCalismaKurallariTablosu from './PosCalismaKurallariTablosu';

export interface PosCihazFormProps {
  id?: string;
  initialData?: any;
  onSuccess?: (data?: any) => void;
  onCancel?: () => void;
  onSavingChange?: (isSaving: boolean) => void;
}

const getDraftStorageKey = (effectiveId?: string) => `webakus_pos_cihaz_form_draft_${effectiveId || 'yeni'}`;

const normalizeLoadedDetail = (data: any): PosCihazDetayDto => {
  const rawTip = Number(data?.tip);
  const rawHedef = Number(data?.tahsilatHedefTuru);
  // POS Kanal Tipi üzerinden hedef çıkarımı: Ortak POS (4) -> Cari Hesap (2); Yazar Kasa (3) / Sanal (2) -> Banka Hesabı (1)
  const tip: PosKanalTipi =
    rawHedef === 2
      ? 4
      : rawTip === 2
        ? 2
        : rawTip === 4
          ? 4
          : 3;
  const hedefTuru: PosTahsilatHedefTuru = tip === 4 ? 2 : 1;
  const rawKurallar: PosCihazCalismaKuraliDto[] =
    Array.isArray(data?.calismaKurallari) && data.calismaKurallari.length > 0
      ? data.calismaKurallari.map((k: any) => ({
          id: k.id,
          baslangicTarihi: normalizeDateOnly(k.baslangicTarihi),
          bitisTarihi: normalizeDateOnly(k.bitisTarihi),
          geriDonusTuru: (Number(k.geriDonusTuru) === 2 ? 2 : 1) as 1 | 2,
          blokeGunSayisi: k.blokeGunSayisi ?? (Number(k.geriDonusTuru) === 2 ? 30 : null),
          komisyonTahsilatYontemi: (hedefTuru === 2 ? 2 : Number(k.komisyonTahsilatYontemi) === 2 ? 2 : 1) as 1 | 2,
          komisyonKesintiZamani: (Number(k.komisyonKesintiZamani) === 2 ? 2 : 1) as 1 | 2,
          aciklama: k.aciklama || '',
          arsivlendiMi: Boolean(k.arsivlendiMi),
          silindiMi: Boolean(k.silindiMi),
        }))
      : [
          {
            ...createDefaultCalismaKurali(hedefTuru),
            geriDonusTuru: (Number(data?.geriDonusTuru) === 2 ? 2 : 1) as 1 | 2,
            blokeGunSayisi: Number(data?.geriDonusTuru) === 2 ? 30 : null,
            komisyonTahsilatYontemi: (hedefTuru === 2 ? 2 : Number(data?.komisyonTahsilatYontemi) === 2 ? 2 : 1) as 1 | 2,
            komisyonKesintiZamani: (Number(data?.komisyonKesintiZamani) === 2 ? 2 : 1) as 1 | 2,
          },
        ];

  return {
    id: data?.id,
    ad: data?.ad || '',
    tip,
    tahsilatHedefTuru: hedefTuru,
    bankaId: data?.bankaId ?? '',
    bankaAdi: data?.bankaAdi || '',
    bankaHesapId: data?.bankaHesapId ?? '',
    hesapAdi: data?.hesapAdi || '',
    tedarikciCariId: data?.tedarikciCariId ?? '',
    tedarikciCariUnvani: data?.tedarikciCariUnvani || '',
    paraBirimi: data?.paraBirimi ? Number(data.paraBirimi) : '',
    aktifMi: data?.aktifMi ?? true,
    geriDonusTuru: (Number(data?.geriDonusTuru) === 2 ? 2 : 1) as 1 | 2,
    komisyonTahsilatYontemi: (hedefTuru === 2 ? 2 : Number(data?.komisyonTahsilatYontemi) === 2 ? 2 : 1) as 1 | 2,
    komisyonKesintiZamani: (Number(data?.komisyonKesintiZamani) === 2 ? 2 : 1) as 1 | 2,
    merchantId: data?.merchantId || '',
    terminalId: data?.terminalId || '',
    storeKey: data?.storeKey || '',
    apiUser: data?.apiUser || '',
    apiPassword: data?.apiPassword || '',
    secure3DType: (Number(data?.secure3DType) || 1) as 1 | 2 | 3,
    aktifCalismaKurali: data?.aktifCalismaKurali || null,
    calismaKurallari: rawKurallar,
  };
};

const PosCihazForm: React.FC<PosCihazFormProps> = ({
  id: propId,
  initialData,
  onSuccess,
  onCancel,
  onSavingChange,
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { id: urlId } = useParams<{ id: string }>();

  const effectiveId = propId || (urlId && urlId !== 'yeni' ? urlId : undefined);
  const isEditing = !!effectiveId;
  const draftKey = getDraftStorageKey(effectiveId);
  const activeTabStorageKey = `${draftKey}_active_tab`;

  const [enums, setEnums] = useState<PosMetadataEnums>({});
  const [formData, setFormData] = useState<PosCihazDetayDto>(() => {
    // Alt seçim ekranından (/cari-secim) dönüldüyse taslak form durumunu geri yükle
    try {
      const savedDraft = sessionStorage.getItem(draftKey);
      if (savedDraft) {
        return JSON.parse(savedDraft);
      }
    } catch {
      // sessionStorage erişilemezse varsayılana düş
    }
    if (initialData) return normalizeLoadedDetail(initialData);
    return getPosCihazDefaults().values;
  });

  const [loading, setLoading] = useState<boolean>(() => {
    if (initialData) return false;
    try {
      if (sessionStorage.getItem(draftKey)) return false;
    } catch {
      // ignore
    }
    return isEditing;
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [kurallarViewMode, setKurallarViewMode] = useState<'active' | 'archive' | 'trash'>('active');
  const [oranlarViewMode, setOranlarViewMode] = useState<'active' | 'archive' | 'trash'>('active');
  const [activeTab, setActiveTab] = useState<string | number>(() => {
    const stateTab = (location.state as any)?.activeTab;
    if (stateTab) return stateTab;
    try {
      const savedTab = sessionStorage.getItem(activeTabStorageKey);
      if (savedTab) return savedTab;
    } catch {
      // ignore
    }
    return 'genel';
  });
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState<boolean>(
    () => Boolean((location.state as any)?.ruleUpdated)
  );
  const [alertDialog, setAlertDialog] = useState<{
    isOpen: boolean;
    type?: 'confirm' | 'info' | 'error' | 'warning';
    title: string;
    message: string;
    onConfirm?: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
  });

  const isNavigatingToSubRouteRef = useRef(false);
  const returnTo = (location.state as any)?.returnTo || (location.state as any)?.returnUrl || '/ayarlar/sistem-ayarlari/Banka?kategori=pos-tanimlari';

  const { focusFirstErrorField } = usePosCihazAutoFocus(isEditing, loading, formData.tahsilatHedefTuru);

  // Backend Metadata Enums yükle (Tek Otorite)
  useEffect(() => {
    posCihazlariService.getEnums().then(setEnums);
  }, []);

  // Düzenleme modunda mevcut veriyi yükle (eğer /cari-secim taslağı yoksa)
  useEffect(() => {
    if (!isEditing || initialData) return;
    try {
      if (sessionStorage.getItem(draftKey)) return;
    } catch {
      // ignore
    }

    setLoading(true);
    posCihazlariService
      .getById(effectiveId!)
      .then((res) => {
        setFormData(normalizeLoadedDetail(res));
      })
      .catch((err) => {
        console.error(err);
        toast.error(t('pos_cihaz_yuklenemedi', 'POS cihazı bilgileri yüklenemedi.'));
      })
      .finally(() => setLoading(false));
  }, [effectiveId, isEditing, initialData, draftKey, t]);

  // Yeni kayıtta varsayılan para birimini otomatik yükle
  useEffect(() => {
    if (!isEditing && !initialData) {
      fetchPosCihazDefaultValues().then((def) => {
        if (def?.values?.paraBirimi) {
          setFormData((prev) => {
            if (!prev.paraBirimi) {
              return { ...prev, paraBirimi: def.values.paraBirimi };
            }
            return prev;
          });
        }
      });
    }
  }, [isEditing, initialData]);

  // /cari-secim alt rotasından dönen cari seçimini forma yansıt
  useEffect(() => {
    const state = location.state as any;
    if (state?.selectedCari) {
      const cari = state.selectedCari;
      const cId = cari.id ?? cari.Id;
      const cName =
        cari.unvan ||
        cari.Unvan ||
        `${cari.ad || cari.Ad || ''} ${cari.soyad || cari.Soyad || ''}`.trim() ||
        cari.kod ||
        cari.Kod ||
        '';
      if (cId) {
        setFormData((prev) => ({
          ...prev,
          tedarikciCariId: Number(cId),
          tedarikciCariUnvani: cName,
        }));
        setErrors((prev) => {
          const next = { ...prev };
          delete next.tedarikciCariId;
          return next;
        });
        setIsDirty(true);
      }
    }
  }, [location.state]);

  // Form verisini /cari-secim dönüşleri için sessionStorage'da sakla
  useEffect(() => {
    if (loading) return;
    try {
      if (location.pathname.endsWith('/cari-secim')) {
        isNavigatingToSubRouteRef.current = true;
      }
      if (isDirty || location.pathname.endsWith('/cari-secim')) {
        sessionStorage.setItem(draftKey, JSON.stringify(formData));
      }
    } catch {
      // ignore
    }
  }, [formData, isDirty, loading, draftKey, location.pathname]);

  // Aktif sekmeyi alt sayfa dönüşleri için sessionStorage'da sakla
  useEffect(() => {
    try {
      sessionStorage.setItem(activeTabStorageKey, String(activeTab));
    } catch {
      // ignore
    }
  }, [activeTab, activeTabStorageKey]);

  // Gerçek unmount'ta taslağı temizle (alt sayfalara geçişte koru)
  useEffect(() => {
    return () => {
      const path = window.location.pathname;
      const isPosSubPage =
        path.endsWith('/cari-secim') ||
        path.includes('/komisyon-belgeleri') ||
        path.includes('/calisma-kurallari');
      if (!isNavigatingToSubRouteRef.current && !isPosSubPage) {
        try {
          sessionStorage.removeItem(draftKey);
          sessionStorage.removeItem(activeTabStorageKey);
        } catch {
          // ignore
        }
      }
    };
  }, [draftKey, activeTabStorageKey]);

  const clearDraft = useCallback(() => {
    isNavigatingToSubRouteRef.current = false;
    try {
      sessionStorage.removeItem(draftKey);
      sessionStorage.removeItem(activeTabStorageKey);
    } catch {
      // ignore
    }
  }, [draftKey, activeTabStorageKey]);

  const clearFieldError = useCallback((field: string) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }, []);

  const handleChange = useCallback(
    (field: keyof PosCihazDetayDto, value: any) => {
      setFormData((prev) => ({ ...prev, [field]: value }));
      setIsDirty(true);
      clearFieldError(String(field));
    },
    [clearFieldError]
  );

  const handleFieldBlur = useCallback(
    (field: string) => {
      const err = validatePosCihazField(field, formData, t);
      setErrors((prev) => {
        if (!err) {
          if (!prev[field]) return prev;
          const next = { ...prev };
          delete next[field];
          return next;
        }
        return { ...prev, [field]: err };
      });
    },
    [formData, t]
  );

  const handleKanalTipiChange = useCallback(
    (val: any) => {
      const newTip = (Number(val) || 3) as PosKanalTipi;
      const newTarget: PosTahsilatHedefTuru = newTip === 4 ? 2 : 1;
      setFormData((prev) => applyTargetSmartDefaults({ ...prev, tip: newTip }, newTarget, !isEditing));
      setIsDirty(true);
      setErrors((prev) => {
        const next = { ...prev };
        delete next.tip;
        delete next.bankaId;
        delete next.bankaHesapId;
        delete next.tedarikciCariId;
        return next;
      });
    },
    [isEditing]
  );

  const handleNavigateAddRule = useCallback(() => {
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(formData));
    } catch {
      // ignore
    }
    isNavigatingToSubRouteRef.current = true;
    const baseSegment = effectiveId ? `duzenle/${effectiveId}` : 'yeni';
    navigate(`/ayarlar/sistem-ayarlari/PosCihazlari/${baseSegment}/calisma-kurallari/yeni`, {
      state: {
        returnTo: location.pathname,
        posCihazAdi: formData.ad,
        tahsilatHedefTuru: formData.tahsilatHedefTuru,
      },
    });
  }, [draftKey, formData, effectiveId, navigate, location.pathname]);

  const handleNavigateEditRule = useCallback(
    (index: number) => {
      try {
        sessionStorage.setItem(draftKey, JSON.stringify(formData));
      } catch {
        // ignore
      }
      isNavigatingToSubRouteRef.current = true;
      const baseSegment = effectiveId ? `duzenle/${effectiveId}` : 'yeni';
      navigate(`/ayarlar/sistem-ayarlari/PosCihazlari/${baseSegment}/calisma-kurallari/duzenle/${index}`, {
        state: {
          returnTo: location.pathname,
          posCihazAdi: formData.ad,
          tahsilatHedefTuru: formData.tahsilatHedefTuru,
        },
      });
    },
    [draftKey, formData, effectiveId, navigate, location.pathname]
  );

  const handlePatchRuleFlags = useCallback(
    (index: number, patch: Partial<PosCihazCalismaKuraliDto>) => {
      setFormData((prev) => {
        const nextRules = [...(prev.calismaKurallari || [])];
        if (!nextRules[index]) return prev;
        nextRules[index] = { ...nextRules[index], ...patch };
        return { ...prev, calismaKurallari: nextRules };
      });
      setIsDirty(true);
    },
    []
  );

  const handleArchiveRule = useCallback(
    (index: number) => handlePatchRuleFlags(index, { arsivlendiMi: true }),
    [handlePatchRuleFlags]
  );

  const handleUnarchiveRule = useCallback(
    (index: number) => handlePatchRuleFlags(index, { arsivlendiMi: false }),
    [handlePatchRuleFlags]
  );

  const handleSoftDeleteRule = useCallback(
    (index: number) => handlePatchRuleFlags(index, { silindiMi: true }),
    [handlePatchRuleFlags]
  );

  const handleRestoreRule = useCallback(
    (index: number) => handlePatchRuleFlags(index, { silindiMi: false }),
    [handlePatchRuleFlags]
  );

  const handleHardDeleteRule = useCallback((index: number) => {
    setFormData((prev) => {
      const nextRules = [...(prev.calismaKurallari || [])];
      nextRules.splice(index, 1);
      return { ...prev, calismaKurallari: nextRules };
    });
    setIsDirty(true);
  }, []);

  const buildPayload = useCallback(
    (data: PosCihazDetayDto): PosCihazKaydetDto => {
      const tip = (Number(data.tip) || 3) as PosKanalTipi;
      const hedefTuru: PosTahsilatHedefTuru = tip === 4 ? 2 : 1;
      const aktifKural = resolveActiveCalismaKurali(data.calismaKurallari);

      return {
        ad: data.ad.trim(),
        tip,
        tahsilatHedefTuru: hedefTuru,
        bankaId: data.bankaId ? Number(data.bankaId) : null,
        bankaHesapId: hedefTuru === 1 && data.bankaHesapId ? Number(data.bankaHesapId) : null,
        tedarikciCariId: hedefTuru === 2 && data.tedarikciCariId ? Number(data.tedarikciCariId) : null,
        paraBirimi: Number(data.paraBirimi),
        aktifMi: data.aktifMi ?? true,
        geriDonusTuru: aktifKural?.geriDonusTuru || 1,
        komisyonTahsilatYontemi: hedefTuru === 2 ? 2 : aktifKural?.komisyonTahsilatYontemi || 1,
        komisyonKesintiZamani: aktifKural?.komisyonKesintiZamani || 1,
        merchantId: data.merchantId || null,
        terminalId: data.terminalId || null,
        storeKey: data.storeKey || null,
        apiUser: data.apiUser || null,
        apiPassword: data.apiPassword || null,
        secure3DType: (Number(data.secure3DType) || 1) as 1 | 2 | 3,
        calismaKurallari: (data.calismaKurallari || []).map((k) => ({
          id: k.id,
          baslangicTarihi: normalizeDateOnly(k.baslangicTarihi),
          bitisTarihi: normalizeDateOnly(k.bitisTarihi) || null,
          geriDonusTuru: (Number(k.geriDonusTuru) === 2 ? 2 : 1) as 1 | 2,
          blokeGunSayisi: Number(k.geriDonusTuru) === 2 ? Number(k.blokeGunSayisi || 30) : null,
          komisyonTahsilatYontemi: (hedefTuru === 2 ? 2 : Number(k.komisyonTahsilatYontemi) === 2 ? 2 : 1) as 1 | 2,
          komisyonKesintiZamani: (Number(k.komisyonKesintiZamani) === 2 ? 2 : 1) as 1 | 2,
          aciklama: k.aciklama?.trim() || null,
          arsivlendiMi: Boolean(k.arsivlendiMi),
          silindiMi: Boolean(k.silindiMi),
        })),
      };
    },
    []
  );

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const { isValid, errors: validationErrors } = validatePosCihazForm(formData, t);
    if (!isValid) {
      setErrors(validationErrors);
      const hasGenelError = Object.keys(validationErrors).some(
        (k) => k !== 'calismaKurallari' && !k.startsWith('calismaKurallari.')
      );
      setActiveTab(hasGenelError ? 'genel' : 'kurallar');
      toast.error(t('form_hatalarini_duzeltin', 'Lütfen formdaki hataları düzeltin.'));
      focusFirstErrorField(validationErrors);
      return;
    }

    setIsSaving(true);
    if (onSavingChange) onSavingChange(true);

    try {
      const payload = buildPayload(formData);
      let saved: PosCihazDetayDto;

      if (effectiveId) {
        saved = await posCihazlariService.update(effectiveId, payload);
        toast.success(t('pos_cihaz_guncellendi', 'POS tanımı başarıyla güncellendi.'));
      } else {
        saved = await posCihazlariService.create(payload);
        toast.success(t('pos_cihaz_eklendi', 'Yeni POS tanımı eklendi.'));
      }

      clearDraft();
      setIsDirty(false);

      if (onSuccess) {
        onSuccess(saved);
      } else {
        navigate(returnTo);
      }
    } catch (err: any) {
      console.error(err);
      toast.error(
        err?.response?.data?.mesaj ||
          err?.response?.data?.message ||
          t('pos_cihaz_kayit_hata', 'POS tanımı kaydedilirken bir hata oluştu.')
      );
    } finally {
      setIsSaving(false);
      if (onSavingChange) onSavingChange(false);
    }
  };

  // "Komisyon ve Oranlar" sekmesindeki "Ekle" düğmesine tıklandığında çalışan metot
  const handleSaveAndAddKomisyon = async () => {
    const { isValid, errors: validationErrors } = validatePosCihazForm(formData, t);
    if (!isValid) {
      setErrors(validationErrors);
      setActiveTab('genel');
      toast.error(
        t(
          'pos_eksik_alanlar_var_uyari',
          'Komisyon ekleyebilmek için lütfen Temel Bilgiler alanındaki zorunlu alanları doldurunuz.'
        )
      );
      focusFirstErrorField(validationErrors);
      return;
    }

    setIsSaving(true);
    if (onSavingChange) onSavingChange(true);

    try {
      const payload = buildPayload(formData);
      const saved = await posCihazlariService.create(payload);
      const newId = saved?.id;
      toast.success(t('pos_cihaz_kaydedildi', 'POS tanımı başarıyla kaydedildi.'));
      clearDraft();
      setIsDirty(false);

      if (newId) {
        const aktifGeriDonus = saved?.aktifCalismaKurali?.geriDonusTuru || saved?.geriDonusTuru || 1;
        navigate(`/ayarlar/sistem-ayarlari/PosCihazlari/${newId}/komisyon-belgeleri/yeni?geriDonusTuru=${aktifGeriDonus}`, {
          state: { returnTo: `/ayarlar/sistem-ayarlari/PosCihazlari/duzenle/${newId}` },
        });
      }
    } catch (err: any) {
      console.error('POS Cihazı kaydetme hatası:', err);
      toast.error(
        err?.response?.data?.mesaj ||
          err?.response?.data?.message ||
          t('pos_cihaz_kayit_hata', 'POS tanımı kaydedilirken bir hata oluştu.')
      );
    } finally {
      setIsSaving(false);
      if (onSavingChange) onSavingChange(false);
    }
  };

  const handleClose = () => {
    const doClose = () => {
      clearDraft();
      if (onCancel) {
        onCancel();
      } else {
        navigate(returnTo);
      }
    };

    if (isDirty) {
      setAlertDialog({
        isOpen: true,
        type: 'confirm',
        title: t('kaydedilmemis_degisiklikler', 'Kaydedilmemiş Değişiklikler'),
        message: t('auto_degisiklikler_kaydedilmedi_onay', 'Kaydedilmemiş değişiklikleriniz var. Çıkmak istediğinize emin misiniz?'),
        onConfirm: doClose,
      });
    } else {
      doClose();
    }
  };

  // ActionMenu Aktiflik Switch'i (BaseCardPage kuralı)
  const { extraDropdownActions } = usePosCihazActionMenu({
    aktifMi: formData.aktifMi ?? true,
    onAktifMiChange: (aktif) => handleChange('aktifMi', aktif),
  });

  // Backend Enum seçenekleri -> BaseDropdownSecici uyumu
  const mapEnumToOptions = useCallback(
    (enumList: { value: number; label: string }[] | undefined, fallback: DropdownOption[]): DropdownOption[] => {
      if (enumList && enumList.length > 0) {
        return enumList.map((e) => ({ id: String(e.value), label: t(e.label, e.label), rawValue: e.value }));
      }
      return fallback;
    },
    [t]
  );

  const posTipiOptions = useMemo<DropdownOption[]>(
    () => [
      { id: '3', label: t('pos_kanal_yazar_kasa', 'Yazar Kasa POS'), rawValue: 3 },
      { id: '2', label: t('PosTipi_Sanal', 'Sanal POS'), rawValue: 2 },
      { id: '4', label: t('pos_kanal_ortak', 'Ortak POS'), rawValue: 4 },
    ],
    [t]
  );

  const geriDonusOptions = useMemo<DropdownOption[]>(
    () =>
      mapEnumToOptions(enums.PosGeriDonusTuru, [
        { id: '1', label: t('PosGeriDonusTuru_ErtesiGun', 'Ertesi Gün (Peşin Aktarım)'), rawValue: 1 },
        { id: '2', label: t('PosGeriDonusTuru_Blokeli', 'Blokeli (Taksit Günlerinde Aktarım)'), rawValue: 2 },
      ]),
    [enums.PosGeriDonusTuru, mapEnumToOptions, t]
  );

  const tahsilatYontemiOptions = useMemo<DropdownOption[]>(
    () =>
      mapEnumToOptions(enums.PosKomisyonTahsilatYontemi, [
        { id: '1', label: t('pos_yontem_hesaptan_kesinti', 'Hesaptan Kesinti'), rawValue: 1 },
        { id: '2', label: t('pos_yontem_fatura_ile', 'Fatura ile Tahsilat'), rawValue: 2 },
      ]),
    [enums.PosKomisyonTahsilatYontemi, mapEnumToOptions, t]
  );

  const kesintiZamaniOptions = useMemo<DropdownOption[]>(
    () =>
      mapEnumToOptions(enums.PosKomisyonKesintiZamani, [
        { id: '1', label: t('pos_zaman_aninda', 'Hesaba Geçişte / Anında'), rawValue: 1 },
        { id: '2', label: t('pos_zaman_ay_sonu', 'Ay Sonu Toplu'), rawValue: 2 },
      ]),
    [enums.PosKomisyonKesintiZamani, mapEnumToOptions, t]
  );

  const secure3DOptions = useMemo<DropdownOption[]>(
    () =>
      mapEnumToOptions(enums.PosSecure3DType, [
        { id: '1', label: t('auto_zorunlu_sadece_3d_il_ce25', 'Zorunlu (Sadece 3D İle Ödeme)'), rawValue: 1 },
        { id: '2', label: t('opsiyonel', 'Opsiyonel'), rawValue: 2 },
        { id: '3', label: t('auto_kapali_nonsecure_bc1a', 'Kapalı (Non-Secure)'), rawValue: 3 },
      ]),
    [enums.PosSecure3DType, mapEnumToOptions, t]
  );

  // Yürürlükteki (bugünü kapsayan) çalışma kuralı ve canlı akış özeti
  const activeRule = useMemo(
    () => resolveActiveCalismaKurali(formData.calismaKurallari),
    [formData.calismaKurallari]
  );

  const isSanalOrOrtakPos = [2, 4].includes(Number(formData.tip));

  const tabs = useMemo(() => {
    const tabList = [
      {
        id: 'genel',
        label: t('pos_temel_bilgiler', 'Temel Bilgiler'),
        icon: <CreditCard size={18} />,
        content: (
          <div className="flex-col gap-20">
            {/* Bölüm 1: POS Kanal Tipi, Hedef & POS Kimlik Alanları */}
            <div className="surface-card p-24 rounded-16 border-glass flex-col gap-20">
              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label required">{t('pos_tipi', 'POS Kanal Tipi')}</label>
                  <PosTipiSecici
                    id="pos-tip-secici"
                    className={`form-control ${errors.tip ? 'is-invalid' : ''}`}
                    value={formData.tip}
                    options={posTipiOptions}
                    onChange={handleKanalTipiChange}
                  />
                  <FieldError error={errors.tip} />
                </div>

                {Number(formData.tip) !== 4 ? (
                  <>
                    <div className="form-group">
                      <label className="form-label required">{t('auto_banka_secimi_011b', 'Banka Seçimi')}</label>
                      <BankaSecici
                        id="pos-banka-secici"
                        className={`form-control ${errors.bankaId ? 'is-invalid' : ''}`}
                        value={formData.bankaId}
                        sadeceHesapliBankalar={true}
                        onChange={(val: any, raw?: any) => {
                          handleChange('bankaId', val);
                          handleChange('bankaAdi', raw?.label || raw?.ad || '');
                          handleChange('bankaHesapId', '');
                          handleChange('hesapAdi', '');
                        }}
                      />
                      <FieldError error={errors.bankaId} />
                    </div>

                    <div className="form-group">
                      <label className="form-label required">{t('auto_bagli_banka_hesabi_d5cc', 'Bağlı Banka Hesabı')}</label>
                      <BankaHesapSecici
                        id="pos-banka-hesap-secici"
                        className={`form-control ${errors.bankaHesapId ? 'is-invalid' : ''}`}
                        value={formData.bankaHesapId}
                        bankaId={formData.bankaId}
                        onChange={(val: any, raw?: any) => {
                          handleChange('bankaHesapId', val);
                          handleChange('hesapAdi', raw?.label || raw?.hesapAdi || '');
                        }}
                        hideBalance={true}
                      />
                      <FieldError error={errors.bankaHesapId} />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="form-group">
                      <label className="form-label required">{t('cari_hesap', 'Cari Hesap')}</label>
                      <CariSeciciInput
                        id="pos-tedarikci-cari-secici"
                        value={formData.tedarikciCariUnvani || ''}
                        cariId={formData.tedarikciCariId}
                        hasSelection={Boolean(formData.tedarikciCariId)}
                        error={Boolean(errors.tedarikciCariId)}
                        placeholder={t('pos_cari_hesap_placeholder', 'Cari hesap seçiniz...')}
                        modalTitle={t('pos_cari_hesap_sec', 'Cari Hesap Seçimi')}
                        onSelect={(cari: any) => {
                          const cId = cari?.id ?? cari?.Id;
                          const cName =
                            cari?.unvan ||
                            cari?.Unvan ||
                            `${cari?.ad || cari?.Ad || ''} ${cari?.soyad || cari?.Soyad || ''}`.trim() ||
                            cari?.kod ||
                            '';
                          handleChange('tedarikciCariId', cId ? Number(cId) : '');
                          handleChange('tedarikciCariUnvani', cName);
                        }}
                        onClear={() => {
                          handleChange('tedarikciCariId', '');
                          handleChange('tedarikciCariUnvani', '');
                        }}
                      />
                      <FieldError error={errors.tedarikciCariId} />
                    </div>

                    <div className="form-group">
                      <label className="form-label">
                        {t('pos_banka_opsiyonel', 'Banka / Kart Programı (Opsiyonel)')}
                      </label>
                      <BankaSecici
                        id="pos-banka-opsiyonel-secici"
                        value={formData.bankaId}
                        sadeceHesapliBankalar={false}
                        clearable={true}
                        onChange={(val: any, raw?: any) => {
                          handleChange('bankaId', val || '');
                          handleChange('bankaAdi', raw?.label || raw?.ad || '');
                        }}
                      />
                    </div>
                  </>
                )}

                <div className="form-group">
                  <label className="form-label required">{t('auto_pos_tanimi_adi_ca46', 'POS Tanımı Adı')}</label>
                  <BasitInput
                    id="pos-ad-input"
                    type="text"
                    error={!!errors.ad}
                    value={formData.ad || ''}
                    onChange={(e: any) => handleChange('ad', e.target.value)}
                    onBlur={() => handleFieldBlur('ad')}
                    placeholder={
                      Number(formData.tip) === 4
                        ? t('pos_ad_toptanci_placeholder', 'Örn: ABC Toptancı Sanal POS')
                        : t('pos_ad_placeholder', 'Örn: Garanti Sanal POS')
                    }
                  />
                  <FieldError error={errors.ad} />
                </div>

                <div className="form-group">
                  <label className="form-label required">{t('para_birimi', 'Para Birimi')}</label>
                  <ParaBirimiSecici
                    id="pos-para-birimi-secici"
                    className={`form-control ${errors.paraBirimi ? 'is-invalid' : ''}`}
                    value={formData.paraBirimi}
                    onChange={(val: any) => handleChange('paraBirimi', val)}
                    selectDefault={!isEditing && !initialData}
                  />
                  <FieldError error={errors.paraBirimi} />
                </div>
              </div>
            </div>
          </div>
        ),
      },
      {
        id: 'kurallar',
        label: t('pos_calisma_kurallari_tab', 'Çalışma Kuralları'),
        icon: <CalendarClock size={18} />,
        content: (
          <PosCalismaKurallariTablosu
            rules={formData.calismaKurallari || []}
            activeRule={activeRule}
            tahsilatHedefTuru={formData.tahsilatHedefTuru}
            geriDonusOptions={geriDonusOptions}
            tahsilatYontemiOptions={tahsilatYontemiOptions}
            kesintiZamaniOptions={kesintiZamaniOptions}
            errors={errors}
            onAddRule={handleNavigateAddRule}
            onEditRule={handleNavigateEditRule}
            onArchiveRule={handleArchiveRule}
            onUnarchiveRule={handleUnarchiveRule}
            onSoftDeleteRule={handleSoftDeleteRule}
            onRestoreRule={handleRestoreRule}
            onHardDeleteRule={handleHardDeleteRule}
            viewMode={kurallarViewMode}
          />
        ),
      },
      {
        id: 'oranlar',
        label: t('pos_komisyon_ve_oranlar', 'Oranlar'),
        icon: <Percent size={18} />,
        content: (
          <PosKomisyonBelgeleriTablosu
            posCihazId={effectiveId ? Number(effectiveId) : undefined}
            geriDonusTuru={activeRule?.geriDonusTuru || formData.geriDonusTuru || 1}
            onAddOverride={!effectiveId ? handleSaveAndAddKomisyon : undefined}
            viewMode={oranlarViewMode}
          />
        ),
      },
    ];

    if (isSanalOrOrtakPos) {
      tabList.push({
        id: 'api',
        label: t('pos_api_entegrasyon', 'API & Entegrasyon'),
        icon: <Server size={18} />,
        content: (
          <div className="surface-card p-24 rounded-16 border-glass flex-col gap-16">
            <div className="surface-card p-16 rounded-12 border-primary bg-primary-light mb-8">
              <div className="flex items-center gap-8 text-primary mb-8 font-600">
                <Info size={18} /> {t('api_bilgileri_guvenligi', 'API Bilgileri Güvenliği')}
              </div>
              <p className="m-0 text-13 text-secondary leading-relaxed">
                {t(
                  'api_guvenlik_uyari',
                  'Aşağıda girdiğiniz API şifreleri ve gizli anahtarlar veritabanında kriptolanarak saklanacaktır. Lütfen bilgileri bankanızın / ödeme kuruluşunuzun entegrasyon paneline birebir uyumlu şekilde giriniz.'
                )}
              </p>
            </div>

            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">{t('auto_uye_isyeri_no_mercha_15a2', 'Üye İşyeri No (Merchant ID)')}</label>
                <BasitInput
                  type="text"
                  value={formData.merchantId || ''}
                  onChange={(e: any) => handleChange('merchantId', e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">{t('terminal_no', 'Terminal No (Terminal ID)')}</label>
                <BasitInput
                  type="text"
                  value={formData.terminalId || ''}
                  onChange={(e: any) => handleChange('terminalId', e.target.value)}
                />
              </div>

              <div className="form-group span-2">
                <label className="form-label">{t('auto_magaza_kodu_store_ke_1907', 'Mağaza Kodu (Store Key)')}</label>
                <BasitInput
                  type="text"
                  value={formData.storeKey || ''}
                  onChange={(e: any) => handleChange('storeKey', e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">{t('auto_api_kullanici_adi_ap_1c32', 'API Kullanıcı Adı (API User)')}</label>
                <BasitInput
                  type="text"
                  value={formData.apiUser || ''}
                  onChange={(e: any) => handleChange('apiUser', e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">{t('auto_api_sifresi_api_pass_8dbf', 'API Şifresi (API Password)')}</label>
                <BasitInput
                  type="password"
                  value={formData.apiPassword || ''}
                  onChange={(e: any) => handleChange('apiPassword', e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">{t('secure_3d_tercihi', '3D Secure Tercihi')}</label>
                <BaseDropdownSecici
                  id="pos-secure-3d-secici"
                  value={String(formData.secure3DType || 1)}
                  options={secure3DOptions}
                  onChange={(selectedId) => handleChange('secure3DType', Number(selectedId) || 1)}
                />
              </div>
            </div>
          </div>
        ),
      });
    }

    return tabList;
  }, [
    t,
    formData,
    errors,
    activeRule,
    effectiveId,
    isEditing,
    initialData,
    isSaving,
    isSanalOrOrtakPos,
    posTipiOptions,
    geriDonusOptions,
    tahsilatYontemiOptions,
    kesintiZamaniOptions,
    secure3DOptions,
    handleChange,
    handleFieldBlur,
    handleKanalTipiChange,
    handleNavigateEditRule,
    handleNavigateAddRule,
    handleArchiveRule,
    handleUnarchiveRule,
    handleSoftDeleteRule,
    handleRestoreRule,
    handleHardDeleteRule,
    kurallarViewMode,
    oranlarViewMode,
  ]);

  const tabRightContent = useMemo(() => {
    const isKurallarTab = activeTab === 'kurallar';
    const isOranlarTab = activeTab === 'oranlar' && Boolean(effectiveId);
    if (!isKurallarTab && !isOranlarTab) return undefined;

    const currentMode = isKurallarTab ? kurallarViewMode : oranlarViewMode;
    const setMode = isKurallarTab ? setKurallarViewMode : setOranlarViewMode;

    return (
      <div className="view-mode-segmented-track shrink-0">
        <button
          type="button"
          className={`view-mode-segment-btn ${currentMode === 'active' ? 'active mode-active' : ''}`}
          onClick={() => setMode('active')}
          title={t('auto_aktif_kayitlar', 'Aktif Kayıtlar')}
          aria-label={t('auto_aktif_kayitlar', 'Aktif Kayıtlar')}
        >
          <Layers size={14} />
          <span className="segment-label">{t('auto_aktif_18de', 'Aktif')}</span>
        </button>
        <button
          type="button"
          className={`view-mode-segment-btn ${currentMode === 'archive' ? 'active mode-archive' : ''}`}
          onClick={() => setMode('archive')}
          title={t('auto_arsivdekileri_goster', 'Arşivdekileri Göster')}
          aria-label={t('auto_arsivdekileri_goster', 'Arşivdekileri Göster')}
        >
          <Archive size={14} />
          <span className="segment-label">{t('auto_arsiv', 'Arşiv')}</span>
        </button>
        <button
          type="button"
          className={`view-mode-segment-btn ${currentMode === 'trash' ? 'active mode-trash' : ''}`}
          onClick={() => setMode('trash')}
          title={t('auto_cop_kutusu', 'Çöp Kutusu')}
          aria-label={t('auto_cop_kutusu', 'Çöp Kutusu')}
        >
          <Trash2 size={14} />
          <span className="segment-label">{t('auto_cop_kutusu', 'Çöp Kutusu')}</span>
        </button>
      </div>
    );
  }, [activeTab, effectiveId, kurallarViewMode, oranlarViewMode, t]);

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-40">
        <RefreshCcw size={32} className="spinning text-secondary mb-12" />
        <p className="text-secondary m-0">{t('auto_yukleniyor_4deb', 'Yükleniyor...')}</p>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <BaseCardPage
        id="posCihazFormCardPage"
        icon={<CreditCard size={20} />}
        title={
          isEditing
            ? formData.ad || t('pos_tanimi_duzenle', 'POS Tanımı Düzenle')
            : t('yeni_pos_tanimi', 'Yeni POS Tanımı')
        }
        subtitleLeft={t(
          'pos_cihaz_aciklama',
          'Banka ve toptancı POS tanımları, geçerlilik tarihli çalışma kuralları ve KDV dahil komisyon anlaşmaları'
        )}
        isSaving={isSaving}
        onSave={handleSave}
        onClose={handleClose}
        tabs={tabs}
        activeTabId={activeTab}
        onTabChange={setActiveTab}
        tabRightContent={tabRightContent}
        extraDropdownActions={extraDropdownActions}
      />

      <AlertDialog
        isOpen={alertDialog.isOpen}
        onClose={() => setAlertDialog((prev) => ({ ...prev, isOpen: false }))}
        type={alertDialog.type || 'confirm'}
        title={alertDialog.title}
        message={alertDialog.message}
        onConfirm={() => {
          if (alertDialog.onConfirm) alertDialog.onConfirm();
          setAlertDialog((prev) => ({ ...prev, isOpen: false }));
        }}
        confirmText={t('evet_cik', 'Evet, Çık')}
        cancelText={t('auto_iptal', 'İptal')}
      />
    </div>
  );
};

export default PosCihazForm;
