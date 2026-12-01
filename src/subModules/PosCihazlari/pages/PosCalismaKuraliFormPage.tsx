/**
 * @file PosCalismaKuraliFormPage.tsx
 * @description
 * POS Tanımı kartına bağlı "Geçerlilik Dönemi (Çalışma ve Komisyon Kuralı)" ekleme ve düzenleme sayfası.
 * BaseCardPage mimarisinden türetilmiş olup subTrail ile hiyerarşik Breadcrumb yerleşimi sağlar.
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { CalendarClock, Lock, RefreshCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-hot-toast';
import {
  BaseCardPage,
  BaseTabItem,
  BaseDropdownSecici,
  PosGeriDonusTuruSecici,
  DateRangeInput,
  TamsayiInput,
  BasitInput,
  FieldError,
  AlertDialog,
  type DropdownOption,
} from '@akalin/ui';
import {
  addNextCalismaKuraliRow,
  createDefaultCalismaKurali,
  normalizeDateOnly,
} from '../defaults/posCihazDefaultValue';
import { posCihazlariService } from '../services/PosCihazlariService';
import type {
  PosCihazCalismaKuraliDto,
  PosCihazDetayDto,
  PosMetadataEnums,
  PosTahsilatHedefTuru,
} from '../dtos/PosCihazDtos';

const getDraftStorageKey = (posCihazId?: string) =>
  `webakus_pos_cihaz_form_draft_${posCihazId || 'yeni'}`;

const PosCalismaKuraliFormPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { posCihazId, ruleIndex } = useParams<{ posCihazId?: string; ruleIndex?: string }>();

  const isEditing = ruleIndex !== undefined && ruleIndex !== 'yeni';
  const parsedRuleIndex = isEditing ? Number(ruleIndex) : -1;
  const draftKey = getDraftStorageKey(posCihazId);
  const returnTo =
    (location.state as any)?.returnTo ||
    (posCihazId
      ? `/ayarlar/sistem-ayarlari/PosCihazlari/duzenle/${posCihazId}`
      : '/ayarlar/sistem-ayarlari/PosCihazlari/yeni');

  const [enums, setEnums] = useState<PosMetadataEnums>({});
  const [posDraft, setPosDraft] = useState<PosCihazDetayDto | null>(() => {
    try {
      const saved = sessionStorage.getItem(draftKey);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return null;
  });

  const [loading, setLoading] = useState<boolean>(() => !posDraft && Boolean(posCihazId));
  const [ruleData, setRuleData] = useState<PosCihazCalismaKuraliDto | null>(() => {
    if (!posDraft) return null;
    const hedefTuru: PosTahsilatHedefTuru = posDraft.tahsilatHedefTuru === 2 ? 2 : 1;
    if (isEditing && posDraft.calismaKurallari?.[parsedRuleIndex]) {
      const target = posDraft.calismaKurallari[parsedRuleIndex];
      return {
        ...target,
        baslangicTarihi: normalizeDateOnly(target.baslangicTarihi),
        bitisTarihi: normalizeDateOnly(target.bitisTarihi),
      };
    }
    return addNextCalismaKuraliRow(posDraft.calismaKurallari || [], hedefTuru)[0];
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isDirty, setIsDirty] = useState(false);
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

  useEffect(() => {
    posCihazlariService.getEnums().then(setEnums);
  }, []);

  // Eğer doğrudan URL ile gelindiyse ve sessionStorage taslağı yoksa POS verisini API'den yükle
  useEffect(() => {
    if (posDraft || !posCihazId) return;
    setLoading(true);
    posCihazlariService
      .getById(posCihazId)
      .then((res) => {
        const hedefTuru: PosTahsilatHedefTuru = Number(res?.tahsilatHedefTuru) === 2 ? 2 : 1;
        const kurallar: PosCihazCalismaKuraliDto[] = Array.isArray(res?.calismaKurallari)
          ? res.calismaKurallari
          : [];
        const loadedDraft: PosCihazDetayDto = {
          ...(res as PosCihazDetayDto),
          tahsilatHedefTuru: hedefTuru,
          calismaKurallari: kurallar,
        };
        setPosDraft(loadedDraft);
        if (isEditing && kurallar[parsedRuleIndex]) {
          const target = kurallar[parsedRuleIndex];
          setRuleData({
            ...target,
            baslangicTarihi: normalizeDateOnly(target.baslangicTarihi),
            bitisTarihi: normalizeDateOnly(target.bitisTarihi),
          });
        } else {
          setRuleData(addNextCalismaKuraliRow(kurallar, hedefTuru)[0]);
        }
      })
      .catch((err) => {
        console.error(err);
        toast.error(t('pos_cihaz_yuklenemedi', 'POS cihazı bilgileri yüklenemedi.'));
      })
      .finally(() => setLoading(false));
  }, [posDraft, posCihazId, isEditing, parsedRuleIndex, t]);

  // Yeni POS taslağı olmadan doğrudan /yeni/calisma-kurallari/yeni açılırsa boş kural oluştur
  useEffect(() => {
    if (!posDraft && !posCihazId && !ruleData) {
      setRuleData(createDefaultCalismaKurali(1));
    }
  }, [posDraft, posCihazId, ruleData]);

  const tahsilatHedefTuru: PosTahsilatHedefTuru =
    (posDraft?.tahsilatHedefTuru ?? (location.state as any)?.tahsilatHedefTuru) === 2 ? 2 : 1;
  const isToptanci = tahsilatHedefTuru === 2;
  const posCihazAdi =
    posDraft?.ad || (location.state as any)?.posCihazAdi || '';

  const mapEnumToOptions = useCallback(
    (enumList: { value: number; label: string }[] | undefined, fallback: DropdownOption[]): DropdownOption[] => {
      if (enumList && enumList.length > 0) {
        return enumList.map((e) => ({ id: String(e.value), label: t(e.label, e.label), rawValue: e.value }));
      }
      return fallback;
    },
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

  const handlePatch = useCallback(
    (patch: Partial<PosCihazCalismaKuraliDto>) => {
      setRuleData((prev) => {
        if (!prev) return prev;
        const merged: PosCihazCalismaKuraliDto = { ...prev, ...patch };
        if (patch.geriDonusTuru !== undefined) {
          if (Number(patch.geriDonusTuru) === 2 && !merged.blokeGunSayisi) {
            merged.blokeGunSayisi = 30;
          } else if (Number(patch.geriDonusTuru) === 1) {
            merged.blokeGunSayisi = null;
          }
        }
        if (isToptanci) {
          merged.komisyonTahsilatYontemi = 2;
        }
        return merged;
      });
      setIsDirty(true);
      setErrors({});
    },
    [isToptanci]
  );

  const handleSave = useCallback(() => {
    if (!ruleData) return;
    const nextErrors: Record<string, string> = {};

    const start = normalizeDateOnly(ruleData.baslangicTarihi);
    const end = normalizeDateOnly(ruleData.bitisTarihi);

    if (!start) {
      nextErrors.baslangicTarihi = t('baslangic_tarihi_zorunlu', 'Başlangıç tarihi zorunludur.');
    }
    if (start && end && end < start) {
      nextErrors.bitisTarihi = t(
        'bitis_tarihi_baslangictan_once_olamaz',
        'Bitiş tarihi başlangıç tarihinden önce olamaz.'
      );
    }
    if (
      Number(ruleData.geriDonusTuru) === 2 &&
      (ruleData.blokeGunSayisi === null ||
        ruleData.blokeGunSayisi === undefined ||
        Number(ruleData.blokeGunSayisi) < 0)
    ) {
      nextErrors.blokeGunSayisi = t('bloke_gun_zorunlu', 'Bloke gün sayısı 0 veya daha büyük olmalıdır.');
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      toast.error(t('form_hatalarini_duzeltin', 'Lütfen formdaki hataları düzeltin.'));
      return;
    }

    const normalizedRule: PosCihazCalismaKuraliDto = {
      ...ruleData,
      baslangicTarihi: start,
      bitisTarihi: end || null,
      blokeGunSayisi: Number(ruleData.geriDonusTuru) === 2 ? Number(ruleData.blokeGunSayisi ?? 30) : null,
      komisyonTahsilatYontemi: isToptanci ? 2 : ruleData.komisyonTahsilatYontemi,
    };

    try {
      const currentDraft: PosCihazDetayDto | null = posDraft || (() => {
        const raw = sessionStorage.getItem(draftKey);
        return raw ? JSON.parse(raw) : null;
      })();

      if (currentDraft) {
        const existingRules = Array.isArray(currentDraft.calismaKurallari)
          ? [...currentDraft.calismaKurallari]
          : [];

        let updatedRules: PosCihazCalismaKuraliDto[];
        if (isEditing && existingRules[parsedRuleIndex]) {
          updatedRules = existingRules;
          updatedRules[parsedRuleIndex] = normalizedRule;
        } else {
          updatedRules = addNextCalismaKuraliRow(existingRules, tahsilatHedefTuru);
          updatedRules[0] = normalizedRule;
        }

        sessionStorage.setItem(
          draftKey,
          JSON.stringify({
            ...currentDraft,
            calismaKurallari: updatedRules,
          })
        );
      }
    } catch {
      // sessionStorage yazılamazsa sessizce devam et
    }

    navigate(returnTo, {
      state: { activeTab: 'kurallar', ruleUpdated: true },
    });
  }, [ruleData, isToptanci, posDraft, draftKey, isEditing, parsedRuleIndex, tahsilatHedefTuru, navigate, returnTo, t]);

  const handleClose = useCallback(() => {
    const doClose = () => {
      navigate(returnTo, { state: { activeTab: 'kurallar' } });
    };

    if (isDirty) {
      setAlertDialog({
        isOpen: true,
        type: 'confirm',
        title: t('kaydedilmemis_degisiklikler', 'Kaydedilmemiş Değişiklikler'),
        message: t(
          'auto_degisiklikler_kaydedilmedi_onay',
          'Kaydedilmemiş değişiklikleriniz var. Çıkmak istediğinize emin misiniz?'
        ),
        onConfirm: doClose,
      });
    } else {
      doClose();
    }
  }, [isDirty, navigate, returnTo, t]);

  const subTrail = useMemo(
    () => [
      {
        label: t('Banka_baslik', 'Banka'),
        onClick: () => navigate('/ayarlar/sistem-ayarlari/Banka'),
      },
      {
        label: t('PosCihazlari_baslik', 'POS Tanımları'),
        onClick: () => navigate('/ayarlar/sistem-ayarlari/Banka?kategori=pos-tanimlari'),
      },
      {
        label: posCihazAdi || (posCihazId ? `#${posCihazId}` : t('yeni_pos_tanimi', 'Yeni POS Tanımı')),
        onClick: () => navigate(returnTo, { state: { activeTab: 'kurallar' } }),
      },
      {
        label: isEditing
          ? t('pos_donem_duzenle', 'Geçerlilik Dönemini Düzenle')
          : t('pos_yeni_donem_ekle', 'Yeni Geçerlilik Dönemi Ekle'),
      },
    ],
    [t, navigate, posCihazAdi, posCihazId, returnTo, isEditing]
  );

  const tabs: BaseTabItem[] = useMemo(
    () => [
      {
        id: 'bilgiler',
        label: t('pos_calisma_kurallari_tab', 'Çalışma ve Komisyon Kuralları'),
        icon: <CalendarClock size={18} />,
        content: ruleData ? (
          <div className="p-24 overflow-y-auto flex flex-col gap-20 flex-1">
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label required">
                  {t('pos_gecerlilik_tarih_araligi', 'Geçerlilik Tarih Aralığı (Bitiş opsiyonel)')}
                </label>
                <DateRangeInput
                  id="pos-kural-sayfa-tarih"
                  baslangicTarihi={normalizeDateOnly(ruleData.baslangicTarihi)}
                  bitisTarihi={normalizeDateOnly(ruleData.bitisTarihi)}
                  placeholderBaslangic={t('auto_baslangic_tarihi_0d33', 'Başlangıç Tarihi')}
                  placeholderBitis={t('suresiz', 'Süresiz')}
                  errorBaslangic={Boolean(errors.baslangicTarihi)}
                  errorBitis={Boolean(errors.bitisTarihi)}
                  onChange={(startDate, endDate) => {
                    handlePatch({
                      baslangicTarihi: startDate,
                      bitisTarihi: endDate || '',
                    });
                  }}
                />
                <FieldError error={errors.baslangicTarihi || errors.bitisTarihi} />
              </div>

              <div className="form-group">
                <label className="form-label required">
                  {t('auto_geri_donus_turu_c51a', 'Geri Dönüş / Çalışma Tipi')}
                </label>
                <PosGeriDonusTuruSecici
                  id="pos-kural-sayfa-geri-donus"
                  value={ruleData.geriDonusTuru}
                  options={geriDonusOptions}
                  onChange={(val: any) =>
                    handlePatch({ geriDonusTuru: (Number(val) === 2 ? 2 : 1) as 1 | 2 })
                  }
                />
              </div>

              {Number(ruleData.geriDonusTuru) === 2 && (
                <div className="form-group">
                  <label className="form-label required">
                    {t('pos_bloke_valor_gunu', 'Varsayılan Bloke / Taksit Günü')}
                  </label>
                  <TamsayiInput
                    value={ruleData.blokeGunSayisi ?? 30}
                    onChange={(e) =>
                      handlePatch({
                        blokeGunSayisi: Number(e.target.value) || 0,
                      })
                    }
                    placeholder="30"
                    suffix={` ${t('gun', 'gün')}`}
                  />
                  <FieldError error={errors.blokeGunSayisi} />
                </div>
              )}

              <div className="form-group">
                <label className="form-label required">
                  {t('pos_komisyon_tahsilat_yontemi', 'Komisyon Tahsilat Yöntemi')}
                </label>
                {isToptanci ? (
                  <div className="pos-locked-rule-value">
                    <Lock size={14} className="text-secondary" />
                    <span className="font-medium text-primary">
                      {t('pos_yontem_fatura_ile', 'Fatura ile Tahsilat')}
                    </span>
                    <span className="text-11 text-secondary">
                      ({t('pos_toptanci_fatura_sabit_not', 'Toptancı POS\'ta istisnasız fatura kesilir')})
                    </span>
                  </div>
                ) : (
                  <BaseDropdownSecici
                    id="pos-kural-sayfa-yontem"
                    value={String(ruleData.komisyonTahsilatYontemi)}
                    options={tahsilatYontemiOptions}
                    onChange={(selectedId) =>
                      handlePatch({
                        komisyonTahsilatYontemi: (Number(selectedId) === 2 ? 2 : 1) as 1 | 2,
                      })
                    }
                  />
                )}
              </div>

              <div className="form-group">
                <label className="form-label required">
                  {t('pos_komisyon_kesinti_zamani', 'Komisyon Kesinti / Faturalama Zamanı')}
                </label>
                <BaseDropdownSecici
                  id="pos-kural-sayfa-zaman"
                  value={String(ruleData.komisyonKesintiZamani)}
                  options={kesintiZamaniOptions}
                  onChange={(selectedId) =>
                    handlePatch({
                      komisyonKesintiZamani: (Number(selectedId) === 2 ? 2 : 1) as 1 | 2,
                    })
                  }
                />
              </div>

              <div className="form-group">
                <label className="form-label">{t('pos_donem_aciklama', 'Dönem Notu (Opsiyonel)')}</label>
                <BasitInput
                  type="text"
                  value={ruleData.aciklama || ''}
                  onChange={(e: any) => handlePatch({ aciklama: e.target.value })}
                  placeholder={t('pos_donem_aciklama_placeholder', 'Örn: 2026 Yeni Banka Sözleşmesi')}
                />
              </div>
            </div>
          </div>
        ) : null,
      },
    ],
    [
      t,
      ruleData,
      errors,
      geriDonusOptions,
      isToptanci,
      tahsilatYontemiOptions,
      kesintiZamaniOptions,
      handlePatch,
    ]
  );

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
        id="posCalismaKuraliFormCardPage"
        icon={<CalendarClock size={20} />}
        title={
          isEditing
            ? t('pos_donem_duzenle', 'Geçerlilik Dönemini Düzenle')
            : t('pos_yeni_donem_ekle', 'Yeni Geçerlilik Dönemi Ekle')
        }
        subtitleLeft={t(
          'pos_calisma_kurallari_aciklama',
          'Anlaşma şartları değiştiğinde geçmiş kayıtları bozmadan yeni geçerlilik dönemi ekleyebilirsiniz. Tüm oranlar KDV dahildir.'
        )}
        subTrail={subTrail}
        onSave={handleSave}
        onClose={handleClose}
        tabs={tabs}
        activeTabId="bilgiler"
        hideIfSingleTab={true}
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

export default PosCalismaKuraliFormPage;
