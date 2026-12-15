/**
 * @file PosKomisyonBelgesiFormPage.tsx
 * @description 
 * POS Komisyon Belgesi tanımlama ve düzenleme sayfası.
 * BaseDocumentPage mimarisinden türetilmiş olup Header (Geçerlilik ve Durum) - Detail (Taksit & Komisyon Tablosu) - Footer (Özet Panel)
 * yapısını standart belge mimarisine uygun şekilde sunar.
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { Percent, Calendar, AlignLeft, Plus, Power, Trash2, CreditCard, Briefcase, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import { toast } from 'react-hot-toast';
import { 
  BaseDocumentPage, 
  DocumentHeaderPanel, 
  DocumentHeaderField, 
  DocumentResultPanel, 
  DocumentResultPanelsGroup,
  BasitInput, 
  TamsayiInput,
  YuzdelikInput, 
  AlertDialog,
  DateRangeInput,
  BaseSwitch,
  TabLayout,
  SpreadsheetGrid
} from '@akalin/ui';

export interface PosKomisyonSatir {
  id?: number;
  taksitSayisi: number;
  aciklama: string;
  bankaKesintiOrani: number;
  digerBankaKesintiOrani?: number | null;
  debitKartKesintiOrani?: number | null;
  vadeGunu: number;
  ticariKartMi?: boolean;
  kampanyaliMi?: boolean;
  dusukKomisyonIndirimiUygula?: boolean;
}

export interface PosKomisyonFormData {
  id?: number;
  posCihazId: number;
  baslangicTarihi: string;
  bitisTarihi?: string | null;
  aktifMi: boolean;
  geriDonusTuru: number;
  ticariKartAyniOranMi: boolean;
  aciklama?: string;
  satirlar: PosKomisyonSatir[];
}

const parseExcelRateCell = (raw: string): number | null => {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-') return null;
  const cleaned = trimmed
    .replace(/%/g, '')
    .replace(/\*/g, '')
    .replace(/\s+/g, '')
    .replace(',', '.');
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (Number.isNaN(num) || !Number.isFinite(num)) return null;
  return Number(num.toFixed(4));
};

const PosKomisyonBelgesiFormPage: React.FC = () => {
  const { t } = useTranslation();
  const { posCihazId, id } = useParams<{ posCihazId: string; id?: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const isEditing = !!(id && id !== 'yeni');
  const returnTo = location.state?.returnTo || `/ayarlar/sistem-ayarlari/PosCihazlari/duzenle/${posCihazId}`;

  const [posCihazAdi, setPosCihazAdi] = useState<string>('');
  const [geriDonusTuru, setGeriDonusTuru] = useState<number>(
    Number(searchParams.get('geriDonusTuru') || '1')
  );
  const [varsayilanBlokeGunu, setVarsayilanBlokeGunu] = useState<number>(30);

  const [formData, setFormData] = useState<PosKomisyonFormData>({
    posCihazId: Number(posCihazId),
    baslangicTarihi: '',
    bitisTarihi: '',
    aktifMi: true,
    geriDonusTuru: Number(searchParams.get('geriDonusTuru') || '1'),
    ticariKartAyniOranMi: true,
    aciklama: '',
    satirlar: [
      { taksitSayisi: 1, aciklama: 'Tek Çekim', bankaKesintiOrani: 0, vadeGunu: 1, ticariKartMi: false }
    ]
  });

  const [loading, setLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [activeHeaderTab, setActiveHeaderTab] = useState<string>('genel');
  const [activeRateTab, setActiveRateTab] = useState<'bireysel' | 'ticari'>('bireysel');
  const [alertDialog, setAlertDialog] = useState<{
    isOpen: boolean;
    type?: 'confirm' | 'info' | 'error' | 'warning';
    title: string;
    message: string;
    onConfirm?: () => void;
  }>({
    isOpen: false,
    title: '',
    message: ''
  });

  // POS Cihazı bilgilerini yükle (cihaz adı ve yürürlükteki kural geri dönüş/bloke günü)
  useEffect(() => {
    if (posCihazId) {
      axios.get(`/api/PosCihazlari/${posCihazId}`)
        .then(res => {
          if (res.data) {
            setPosCihazAdi(res.data.ad || '');
            const aktifKural = res.data.aktifCalismaKurali;
            const resolvedGeriDonus = Number(aktifKural?.geriDonusTuru || res.data.geriDonusTuru || 1);
            const resolvedBloke = Number(aktifKural?.blokeGunSayisi || 30);
            setGeriDonusTuru(resolvedGeriDonus);
            setVarsayilanBlokeGunu(resolvedBloke);
            setFormData(prev => ({ ...prev, geriDonusTuru: resolvedGeriDonus }));
          }
        })
        .catch(err => {
          console.error('POS cihazı yüklenemedi:', err);
        });
    }
  }, [posCihazId]);

  // Belge verisini yükle veya yeni kayıt için akıllı tarih aralığı hesapla
  useEffect(() => {
    if (isEditing) {
      setLoading(true);
      axios.get(`/api/poskomisyonbelgeleri/${id}`)
        .then(res => {
          const data = res.data;
          setFormData({
            ...data,
            ticariKartAyniOranMi: data.ticariKartAyniOranMi ?? true,
            baslangicTarihi: data.baslangicTarihi ? data.baslangicTarihi.split('T')[0] : '',
            bitisTarihi: data.bitisTarihi ? data.bitisTarihi.split('T')[0] : '',
            satirlar: Array.isArray(data.satirlar) && data.satirlar.length > 0 
              ? data.satirlar.map((s: any) => ({ ...s, ticariKartMi: Boolean(s.ticariKartMi) }))
              : [{ taksitSayisi: 1, aciklama: 'Tek Çekim', bankaKesintiOrani: 0, vadeGunu: 1, ticariKartMi: false }]
          });
          if (data.geriDonusTuru) {
            setGeriDonusTuru(Number(data.geriDonusTuru));
          }
        })
        .catch(err => {
          console.error(err);
          toast.error(t('komisyon_belgesi_yuklenemedi', 'Komisyon belgesi yüklenemedi.'));
          navigate(returnTo);
        })
        .finally(() => setLoading(false));
    } else {
      // Yeni kayıtta mevcut komisyon belgelerine göre çakışmayan ay aralığı belirle
      const fetchAndSetDates = async () => {
        setLoading(true);
        try {
          const response = await axios.get(`/api/poskomisyonbelgeleri/byposcihaz/${posCihazId}`);
          const existingRecords = response.data || [];

          let currentDate = new Date();
          let startOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
          let endOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0);

          let found = false;
          while (!found) {
            const hasRecord = existingRecords.some((record: any) => {
              if (!record.baslangicTarihi) return false;
              const rStart = new Date(record.baslangicTarihi);
              const rEnd = record.bitisTarihi ? new Date(record.bitisTarihi) : new Date(8640000000000000);
              return rStart <= endOfMonth && rEnd >= startOfMonth;
            });

            if (hasRecord) {
              startOfMonth.setMonth(startOfMonth.getMonth() + 1);
              startOfMonth.setDate(1);
              endOfMonth = new Date(startOfMonth.getFullYear(), startOfMonth.getMonth() + 1, 0);
            } else {
              found = true;
            }
          }

          const formatString = (date: Date) => {
            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, '0');
            const day = String(date.getDate()).padStart(2, '0');
            return `${year}-${month}-${day}`;
          };

          setFormData(prev => ({
            ...prev,
            baslangicTarihi: formatString(startOfMonth),
            bitisTarihi: formatString(endOfMonth)
          }));
        } catch (error) {
          console.error('Tarih hesaplanırken hata oluştu:', error);
        } finally {
          setLoading(false);
        }
      };

      fetchAndSetDates();
    }
  }, [id, isEditing, posCihazId, returnTo, t, navigate]);

  const handleChange = (field: keyof PosKomisyonFormData, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    setIsDirty(true);
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const updateGroupRows = useCallback(
    (isTicari: boolean, updater: (group: PosKomisyonSatir[]) => PosKomisyonSatir[]) => {
      setFormData(prev => {
        const currentGroup = prev.satirlar.filter(s => Boolean(s.ticariKartMi) === isTicari);
        const otherGroup = prev.satirlar.filter(s => Boolean(s.ticariKartMi) !== isTicari);
        const updatedGroup = updater(currentGroup).map(s => ({ ...s, ticariKartMi: isTicari }));
        return {
          ...prev,
          satirlar: isTicari ? [...otherGroup, ...updatedGroup] : [...updatedGroup, ...otherGroup]
        };
      });
      setIsDirty(true);
    },
    []
  );

  const handleToggleTicariKartAyniOran = useCallback(
    (checked: boolean) => {
      setFormData(prev => {
        const hasTicariRows = prev.satirlar.some(s => Boolean(s.ticariKartMi));
        const nextSatirlar =
          !checked && !hasTicariRows
            ? [
                ...prev.satirlar,
                {
                  taksitSayisi: 1,
                  aciklama: t('tek_cekim', 'Tek Çekim'),
                  bankaKesintiOrani: 0,
                  vadeGunu: geriDonusTuru === 2 ? varsayilanBlokeGunu : 1,
                  ticariKartMi: true
                }
              ]
            : prev.satirlar;
        return {
          ...prev,
          ticariKartAyniOranMi: checked,
          satirlar: nextSatirlar
        };
      });
      if (checked) {
        setActiveRateTab('bireysel');
      }
      setIsDirty(true);
    },
    [geriDonusTuru, varsayilanBlokeGunu, t]
  );

  const handleToggleKampanyaliSatir = useCallback((isTicari: boolean, idx: number) => {
    setFormData(prev => {
      const groupRows = prev.satirlar.filter(s => Boolean(s.ticariKartMi) === isTicari);
      const targetRow = groupRows[idx];
      if (!targetRow || Number(targetRow.taksitSayisi) <= 0) return prev;

      const nextKampanya = !targetRow.kampanyaliMi;
      return {
        ...prev,
        satirlar: prev.satirlar.map(row =>
          row === targetRow
            ? { ...row, kampanyaliMi: nextKampanya }
            : { ...row, kampanyaliMi: nextKampanya ? false : Boolean(row.kampanyaliMi) }
        )
      };
    });
    setIsDirty(true);
  }, []);

  const handleRowFieldChange = useCallback(
    (isTicari: boolean, idx: number, field: keyof PosKomisyonSatir, value: any) => {
      updateGroupRows(isTicari, group => {
        const newRows = [...group];
        const prevRow = newRows[idx];
        if (!prevRow) return newRows;
        const currentRow = { ...prevRow, [field]: value };

        // Tek çekim oranı değiştiğinde, kullanıcı özel değer girmemişse Diğer Banka ve Debit oranlarını da otomatik eşitle
        if (field === 'bankaKesintiOrani' && Number(currentRow.taksitSayisi) === 1) {
          const prevRate = Number(prevRow.bankaKesintiOrani ?? 0);
          const nextRate = Number(value ?? 0);
          if (
            prevRow.digerBankaKesintiOrani === undefined ||
            prevRow.digerBankaKesintiOrani === null ||
            Number(prevRow.digerBankaKesintiOrani) === prevRate
          ) {
            currentRow.digerBankaKesintiOrani = nextRate;
          }
          if (
            prevRow.debitKartKesintiOrani === undefined ||
            prevRow.debitKartKesintiOrani === null ||
            Number(prevRow.debitKartKesintiOrani) === prevRate
          ) {
            currentRow.debitKartKesintiOrani = nextRate;
          }
        }

        // Taksit sayısı değiştiğinde otomatik açıklama güncelle (kullanıcı özel girmemişse)
        if (field === 'taksitSayisi') {
          const n = Number(value);
          const autoAciklama = (taksit: number) =>
            taksit === 1 ? t('tek_cekim', 'Tek Çekim') : `${taksit} ${t('taksit', 'Taksit')}`;
          const prevAciklama = prevRow.aciklama || '';
          const prevN = prevRow.taksitSayisi;
          const wasAuto = prevAciklama === '' || prevAciklama === autoAciklama(prevN);
          if (wasAuto && n > 0) {
            currentRow.aciklama = autoAciklama(n);
          }
        }

        newRows[idx] = currentRow;
        return newRows;
      });
    },
    [updateGroupRows, t]
  );

  const handleAddRow = useCallback(
    (isTicari: boolean = activeRateTab === 'ticari') => {
      updateGroupRows(isTicari, group => {
        const maxTaksit = group.reduce((max, r) => Math.max(max, Number(r.taksitSayisi) || 0), 0);
        const nextTaksit = maxTaksit + 1;
        const newRow: PosKomisyonSatir = {
          taksitSayisi: nextTaksit,
          aciklama: nextTaksit === 1 ? t('tek_cekim', 'Tek Çekim') : `${nextTaksit} ${t('taksit', 'Taksit')}`,
          bankaKesintiOrani: 0,
          vadeGunu: geriDonusTuru === 2 ? varsayilanBlokeGunu : 1,
          ticariKartMi: isTicari
        };
        return [...group, newRow];
      });
    },
    [activeRateTab, updateGroupRows, geriDonusTuru, varsayilanBlokeGunu, t]
  );

  const handleRemoveRow = useCallback(
    (isTicari: boolean, idx: number) => {
      updateGroupRows(isTicari, group => {
        const newRows = [...group];
        newRows.splice(idx, 1);
        return newRows;
      });
    },
    [updateGroupRows]
  );

  const handleGridPaste = useCallback(
    (isTicari: boolean, e: React.ClipboardEvent<HTMLDivElement>) => {
      const rawText = e.clipboardData?.getData('text/plain') || '';
      if (!rawText || !rawText.includes('\t')) return;

      const lines = rawText
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean);
      if (lines.length === 0) return;

      const rawCells = lines[0].split('\t');
      if (rawCells.length < 2) return;

      const parsedRates = rawCells.map(parseExcelRateCell);
      const validCount = parsedRates.filter(v => v !== null).length;
      if (validCount === 0) return;

      e.preventDefault();
      e.stopPropagation();

      // Odaklı numeric input'un eski displayValue değerini blur sırasında geri yazmasını önle
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }

      updateGroupRows(isTicari, group => {
        const nextRows = group.map(r => ({ ...r }));
        const defaultVade = geriDonusTuru === 2 ? varsayilanBlokeGunu : 1;

        const upsertRow = (taksitNo: number, updater: (row: PosKomisyonSatir) => PosKomisyonSatir) => {
          const existingIdx = nextRows.findIndex(r => Number(r.taksitSayisi) === taksitNo);
          if (existingIdx >= 0) {
            nextRows[existingIdx] = updater(nextRows[existingIdx]);
          } else {
            const baseRow: PosKomisyonSatir = {
              taksitSayisi: taksitNo,
              aciklama: taksitNo === 1 ? t('tek_cekim', 'Tek Çekim') : `${taksitNo} ${t('taksit', 'Taksit')}`,
              bankaKesintiOrani: 0,
              vadeGunu: defaultVade,
              ticariKartMi: isTicari
            };
            nextRows.push(updater(baseRow));
          }
        };

        const tekCekimOrani = parsedRates[0];
        const digerBankaOrani = parsedRates.length > 1 ? parsedRates[1] : null;
        const debitKartOrani = parsedRates.length > 2 ? parsedRates[2] : null;

        if (tekCekimOrani !== null || digerBankaOrani !== null || debitKartOrani !== null) {
          upsertRow(1, row => ({
            ...row,
            bankaKesintiOrani: tekCekimOrani !== null ? tekCekimOrani : row.bankaKesintiOrani,
            digerBankaKesintiOrani: digerBankaOrani !== null ? digerBankaOrani : row.digerBankaKesintiOrani,
            debitKartKesintiOrani: debitKartOrani !== null ? debitKartOrani : row.debitKartKesintiOrani
          }));
        }

        for (let i = 3; i < parsedRates.length; i++) {
          const rate = parsedRates[i];
          if (rate === null) continue;
          const taksitNo = i - 1;
          upsertRow(taksitNo, row => ({
            ...row,
            bankaKesintiOrani: rate
          }));
        }

        return nextRows.sort((a, b) => Number(a.taksitSayisi) - Number(b.taksitSayisi));
      });

      toast.success(
        t('pos_oranlar_excelden_yapistirildi', "{{count}} adet oran Excel'den aktarıldı.", {
          count: validCount
        })
      );
    },
    [updateGroupRows, geriDonusTuru, varsayilanBlokeGunu, t]
  );

  // Validasyon
  const validateForm = () => {
    const errs: Record<string, string> = {};
    if (!formData.baslangicTarihi) {
      errs.baslangicTarihi = t('validation.required_field', 'Başlangıç tarihi zorunludur.');
    }
    const gecerliSatirlar = formData.satirlar.filter(s => Number(s.taksitSayisi) > 0);
    if (gecerliSatirlar.length === 0) {
      errs.satirlar = t('en_az_bir_taksit_orani_giriniz', 'En az 1 adet geçerli taksit ve komisyon satırı girilmelidir.');
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async () => {
    if (!validateForm()) {
      toast.error(t('form_hatalarini_duzeltin', 'Lütfen formdaki eksik alanları doldurunuz.'));
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        ...formData,
        baslangicTarihi: new Date(formData.baslangicTarihi).toISOString(),
        bitisTarihi: formData.bitisTarihi ? new Date(formData.bitisTarihi).toISOString() : null,
        satirlar: formData.satirlar.filter(
          s => Number(s.taksitSayisi) > 0 && (!formData.ticariKartAyniOranMi || !s.ticariKartMi)
        )
      };

      if (isEditing) {
        await axios.put(`/api/poskomisyonbelgeleri/${id}`, payload);
        toast.success(t('komisyon_belgesi_guncellendi', 'Komisyon belgesi başarıyla güncellendi.'));
      } else {
        await axios.post('/api/poskomisyonbelgeleri', payload);
        toast.success(t('komisyon_belgesi_olusturuldu', 'Komisyon belgesi başarıyla oluşturuldu.'));
      }

      setIsDirty(false);
      navigate(returnTo);
    } catch (err: any) {
      console.error('Kaydetme hatası:', err);
      toast.error(err?.response?.data?.message || t('pos_cihaz_kayit_hata', 'Belge kaydedilirken hata oluştu.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleBack = () => {
    if (isDirty) {
      setAlertDialog({
        isOpen: true,
        type: 'confirm',
        title: t('kaydedilmemis_degisiklikler', 'Kaydedilmemiş Değişiklikler'),
        message: t('auto_degisiklikler_kaydedilmedi_onay', 'Kaydedilmemiş değişiklikleriniz var. Çıkmak istediğinize emin misiniz?'),
        onConfirm: () => navigate(returnTo)
      });
    } else {
      navigate(returnTo);
    }
  };

  // Izgara Sütunları (Bireysel / Ticari için ortak üreteç)
  const buildGridColumns = useCallback(
    (isTicari: boolean) => [
      {
        id: 'taksitSayisi',
        header: t('taksit', 'Taksit'),
        width: '90px',
        render: (row: any, idx: number) => (
          <input
            type="number"
            className="grid-input text-center font-medium"
            value={row.taksitSayisi || ''}
            onChange={e => handleRowFieldChange(isTicari, idx, 'taksitSayisi', Number(e.target.value))}
            min={1}
          />
        )
      },
      {
        id: 'aciklama',
        header: t('aciklama', 'Açıklama'),
        width: '220px',
        render: (row: any, idx: number) => {
          const autoLabel = row.taksitSayisi === 1
            ? t('tek_cekim', 'Tek Çekim')
            : row.taksitSayisi > 1
              ? `${row.taksitSayisi} ${t('taksit', 'Taksit')}`
              : '';
          const isAuto = !row.aciklama || row.aciklama === autoLabel;
          return (
            <div className="flex items-center gap-2 w-full">
              <input
                type="text"
                className="grid-input flex-1"
                value={isAuto ? autoLabel : row.aciklama}
                placeholder={autoLabel}
                onChange={e => handleRowFieldChange(isTicari, idx, 'aciklama', e.target.value)}
              />
              {row.kampanyaliMi && (
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-primary/15 text-primary shrink-0"
                  title={t('pos_kampanyali_satir', 'Kampanyalı Satır')}
                >
                  <Sparkles size={12} />
                  <span>{t('pos_kampanyali_rozet', 'Kampanya')}</span>
                </span>
              )}
            </div>
          );
        }
      },
      {
        id: 'bankaKesintiOrani',
        header: t('banka_kesinti_orani_kdv_dahil', 'Kesinti Oranı (% KDV Dahil)'),
        width: '190px',
        render: (row: any, idx: number) => (
          <YuzdelikInput
            className="grid-input text-right font-semibold"
            value={row.bankaKesintiOrani}
            onChange={(e: any) => handleRowFieldChange(isTicari, idx, 'bankaKesintiOrani', Number(e.target.value))}
            decimalPlaces={2}
          />
        )
      },
      ...(geriDonusTuru === 2 ? [{
        id: 'vadeGunu',
        header: t('vade_bloke_gunu', 'Bloke / Taksit Günü'),
        width: '150px',
        render: (row: any, idx: number) => (
          <TamsayiInput
            className="grid-input text-right"
            value={row.vadeGunu ?? varsayilanBlokeGunu}
            onChange={(e) => handleRowFieldChange(isTicari, idx, 'vadeGunu', Number(e.target.value))}
          />
        )
      }] : [])
    ],
    [geriDonusTuru, varsayilanBlokeGunu, handleRowFieldChange, t]
  );

  const bireyselSatirlar = useMemo(
    () => formData.satirlar.filter(s => !s.ticariKartMi),
    [formData.satirlar]
  );

  const ticariSatirlar = useMemo(
    () => formData.satirlar.filter(s => Boolean(s.ticariKartMi)),
    [formData.satirlar]
  );

  const renderRateGrid = useCallback(
    (isTicari: boolean) => {
      const rows = isTicari ? ticariSatirlar : bireyselSatirlar;
      return (
        <div
          className="flex-1 flex flex-col min-h-0"
          onPasteCapture={(e) => handleGridPaste(isTicari, e)}
        >
          <SpreadsheetGrid
            bordered={false}
          columns={buildGridColumns(isTicari)}
          data={rows}
          onAddRow={() => handleAddRow(isTicari)}
          onRemoveRow={(idx: number) => handleRemoveRow(isTicari, idx)}
          isEmptyRow={(row: any) =>
            !row?.taksitSayisi ||
            (!row?.id &&
              Number(row.taksitSayisi) > 1 &&
              Number(row.bankaKesintiOrani || 0) === 0 &&
              !row.digerBankaKesintiOrani &&
              !row.debitKartKesintiOrani)
          }
          maxOneEmptyRow={true}
          newRowFocusColId="bankaKesintiOrani"
          rowActions={(row: PosKomisyonSatir, idx: number) => {
            const actions: any[] = [];
            if (Number(row.taksitSayisi) === 1) {
              actions.push({
                custom: (
                  <div
                    className="pos-tek-cekim-menu-panel"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="pos-tek-cekim-menu-header">
                      <CreditCard size={14} className="text-primary" />
                      <span>{t('pos_tek_cekim_kart_oranlari', 'Tek Çekim Kart Oranları')}</span>
                    </div>

                    <div className="pos-tek-cekim-menu-field">
                      <label className="pos-tek-cekim-menu-label">
                        {t('pos_diger_banka_karti', 'Diğer Banka Kartı')}
                      </label>
                      <div className="pos-tek-cekim-menu-input">
                        <YuzdelikInput
                          value={row.digerBankaKesintiOrani ?? row.bankaKesintiOrani ?? 0}
                          placeholder={String(row.bankaKesintiOrani ?? 0)}
                          onChange={(e: any) =>
                            handleRowFieldChange(
                              isTicari,
                              idx,
                              'digerBankaKesintiOrani',
                              e.target.value === '' ? null : Number(e.target.value)
                            )
                          }
                          decimalPlaces={2}
                        />
                      </div>
                    </div>

                    <div className="pos-tek-cekim-menu-field">
                      <label className="pos-tek-cekim-menu-label">
                        {t('pos_debit_kart', 'Debit Kart')}
                      </label>
                      <div className="pos-tek-cekim-menu-input">
                        <YuzdelikInput
                          value={row.debitKartKesintiOrani ?? row.bankaKesintiOrani ?? 0}
                          placeholder={String(row.bankaKesintiOrani ?? 0)}
                          onChange={(e: any) =>
                            handleRowFieldChange(
                              isTicari,
                              idx,
                              'debitKartKesintiOrani',
                              e.target.value === '' ? null : Number(e.target.value)
                            )
                          }
                          decimalPlaces={2}
                        />
                      </div>
                    </div>
                  </div>
                ),
                dividerAbove: false
              });
            }
            if (Number(row.taksitSayisi) > 0) {
              actions.push({
                icon: <Sparkles size={16} />,
                dividerAbove: Number(row.taksitSayisi) === 1,
                label: row.kampanyaliMi
                  ? t('pos_kampanyayi_kaldir', 'Kampanyayı Kaldır')
                  : t('pos_kampanyali_satir', 'Kampanyalı Satır'),
                onClick: () => handleToggleKampanyaliSatir(isTicari, idx)
              });
            }
            actions.push({
              icon: <Trash2 size={16} />,
              danger: true,
              dividerAbove: Number(row.taksitSayisi) > 0,
              label: t('satiri_sil', 'Satırı Sil'),
              onClick: () => handleRemoveRow(isTicari, idx)
            });
            return actions;
          }}
        />
        </div>
      );
    },
    [
      bireyselSatirlar,
      ticariSatirlar,
      buildGridColumns,
      handleAddRow,
      handleRemoveRow,
      handleRowFieldChange,
      handleToggleKampanyaliSatir,
      handleGridPaste,
      t
    ]
  );

  const rateTabs = useMemo(() => {
    const list: any[] = [
      {
        id: 'bireysel',
        label: formData.ticariKartAyniOranMi
          ? t('pos_komisyon_oranlari', 'Komisyon Oranları')
          : t('pos_bireysel_kartlar', 'Bireysel Kartlar'),
        icon: <CreditCard size={16} />,
        content: renderRateGrid(false)
      }
    ];

    if (!formData.ticariKartAyniOranMi) {
      list.push({
        id: 'ticari',
        label: t('pos_ticari_kartlar', 'Ticari Kartlar'),
        icon: <Briefcase size={16} />,
        content: renderRateGrid(true)
      });
    }

    return list;
  }, [formData.ticariKartAyniOranMi, renderRateGrid, t]);

  // Özet İstatistikler (Footer için)
  const gecerliSatirlar = useMemo(() => 
    formData.satirlar.filter(s => Number(s.taksitSayisi) > 0),
    [formData.satirlar]
  );

  const tekCekimSatiri = gecerliSatirlar.find(s => Number(s.taksitSayisi) === 1);
  const tekCekimOrani = tekCekimSatiri ? Number(tekCekimSatiri.bankaKesintiOrani || 0) : 0;
  const ortalamaKesinti = gecerliSatirlar.length > 0 
    ? (gecerliSatirlar.reduce((acc, curr) => acc + (Number(curr.bankaKesintiOrani) || 0), 0) / gecerliSatirlar.length)
    : 0;

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-40">
        <Percent size={36} className="spinning text-primary mb-12" />
        <p className="text-secondary m-0">{t('auto_yukleniyor_4deb', 'Yükleniyor...')}</p>
      </div>
    );
  }

  const pageTitle = isEditing
    ? (posCihazAdi ? `${posCihazAdi} - ${t('komisyon_belgesi_duzenle', 'Komisyon Belgesi Düzenle')}` : t('komisyon_belgesi_duzenle', 'Komisyon Belgesi Düzenle'))
    : (posCihazAdi ? `${posCihazAdi} - ${t('yeni_pos_komisyon_belgesi', 'Yeni POS Komisyon Belgesi')}` : t('yeni_pos_komisyon_belgesi', 'Yeni POS Komisyon Belgesi'));

  return (
    <>
      <BaseDocumentPage
        formId="posKomisyonBelgesiForm"
        pageTitle={pageTitle}
        onBack={handleBack}
        onSubmit={(e) => { e?.preventDefault(); handleSubmit(); }}
        onSave={handleSubmit}
        isSaving={isSaving}
        isDirty={isDirty}
        onDirtyChange={setIsDirty}
        documentType="PosKomisyonBelgesi"
        documentId={isEditing ? Number(id) : undefined}
        formData={formData}
        errors={errors}
        tabs={[
          { id: 'genel', title: t('temel_bilgiler', 'Temel Bilgiler'), icon: <Calendar size={16} /> },
          { id: 'notlar', title: t('notlar', 'Açıklama / Not'), icon: <AlignLeft size={16} /> }
        ]}
        activeTabId={activeHeaderTab}
        onTabChange={(tabId) => setActiveHeaderTab(String(tabId))}
        extraDropdownActions={[
          {
            custom: (
              <BaseSwitch
                id="actionMenuPosKomisyonBelgesiAktifSwitch"
                checked={formData.aktifMi ?? true}
                onChange={(e) => handleChange('aktifMi', e.target.checked)}
                label={
                  <span className="flex items-center gap-8">
                    <Power size={15} className={formData.aktifMi ? "text-success" : "text-secondary"} />
                    <span className="font-medium">{t('durum', 'Durum')}:</span>
                    <span className={formData.aktifMi ? "text-success font-semibold" : "text-secondary font-semibold"}>
                      {formData.aktifMi ? t('aktif', 'Aktif') : t('pasif', 'Pasif')}
                    </span>
                  </span>
                }
                className="action-menu-switch-item"
              />
            ),
            dividerAbove: false
          },
          {
            custom: (
              <BaseSwitch
                id="actionMenuPosKomisyonTicariKartSwitch"
                checked={formData.ticariKartAyniOranMi}
                onChange={(e) => handleToggleTicariKartAyniOran(e.target.checked)}
                label={
                  <span className="flex items-center gap-8">
                    <Briefcase size={15} className={!formData.ticariKartAyniOranMi ? "text-primary" : "text-secondary"} />
                    <span className="font-medium">
                      {t('pos_ticari_kart_ayni_oran', 'Oranlar ticari kartları da kapsar')}
                    </span>
                  </span>
                }
                className="action-menu-switch-item"
              />
            ),
            dividerAbove: true
          },
          {
            label: t('yeni_taksit_satiri_ekle', 'Yeni Taksit Satırı Ekle'),
            icon: <Plus size={16} />,
            dividerAbove: true,
            onClick: () => handleAddRow(activeRateTab === 'ticari')
          }
        ]}
        headerContent={
          <div className="flex flex-col gap-16">
            {activeHeaderTab === 'genel' && (
              <DocumentHeaderPanel columns={2}>
                <DocumentHeaderField 
                  name="baslangicTarihi" 
                  label={t('gecerlilik_tarihleri', 'Geçerlilik Tarihleri (Başlangıç - Bitiş)')} 
                  required
                >
                  <DateRangeInput
                    baslangicTarihi={formData.baslangicTarihi}
                    bitisTarihi={formData.bitisTarihi}
                    onChange={(start, end) => {
                      setFormData(prev => ({
                        ...prev,
                        baslangicTarihi: start,
                        bitisTarihi: end
                      }));
                      setIsDirty(true);
                      if (errors.baslangicTarihi) {
                        setErrors(prev => ({ ...prev, baslangicTarihi: '' }));
                      }
                    }}
                    autoFocus
                  />
                </DocumentHeaderField>
                {geriDonusTuru === 2 && (
                  <div className="pos-komisyon-info-banner">
                    {t(
                      'pos_komisyon_blokeli_bilgi',
                      'Blokeli çalışma aktif: Yapılan taksit sayısı kadar parça kendi taksit/bloke günlerinde hesaba geçer; belirlenen KDV dahil kesinti oranı uygulanır.'
                    )}
                  </div>
                )}
              </DocumentHeaderPanel>
            )}

            {activeHeaderTab === 'notlar' && (
              <DocumentHeaderPanel columns={1}>
                <DocumentHeaderField 
                  name="aciklama" 
                  label={t('auto_aciklama_1bab', 'Açıklama')} 
                  fullWidth
                >
                  <BasitInput
                    type="text"
                    placeholder={t('komisyon_belgesi_aciklama_ph', 'Belgeye ait özel şartlar veya anlaşma notları...')}
                    value={formData.aciklama || ''}
                    onChange={(e: any) => handleChange('aciklama', e.target.value)}
                  />
                </DocumentHeaderField>
              </DocumentHeaderPanel>
            )}
          </div>
        }
        customDetailContent={
          <TabLayout
            tabs={rateTabs}
            activeId={activeRateTab}
            onChange={(tabId) => setActiveRateTab(tabId === 'ticari' ? 'ticari' : 'bireysel')}
            hideIfSingleTab={true}
            className="flex-1 flex flex-col min-h-0"
          />
        }
        footerContent={
          <DocumentResultPanelsGroup align="end">
            <DocumentResultPanel
              title={t('belge_ozeti', 'Belge Özeti')}
              readOnly={true}
              hideAddButton={true}
              onSave={() => {}}
              items={[
                {
                  id: 'toplamTaksit',
                  label: t('tanimli_taksit_sayisi', 'Tanımlı Taksit Sayısı'),
                  value: `${gecerliSatirlar.length} ${t('secenek', 'Seçenek')}`
                },
                {
                  id: 'tekCekimOrani',
                  label: t('tek_cekim_komisyonu', 'Tek Çekim Kesintisi'),
                  value: `% ${tekCekimOrani.toFixed(2)}`
                },
                {
                  id: 'ortalamaKesinti',
                  label: t('ortalama_kesinti_orani', 'Ortalama Kesinti'),
                  value: `% ${ortalamaKesinti.toFixed(2)}`,
                  isPrimary: true
                }
              ]}
            />
          </DocumentResultPanelsGroup>
        }
      />

      <AlertDialog
        isOpen={alertDialog.isOpen}
        onClose={() => setAlertDialog(prev => ({ ...prev, isOpen: false }))}
        type={alertDialog.type || 'confirm'}
        title={alertDialog.title}
        message={alertDialog.message}
        onConfirm={() => {
          if (alertDialog.onConfirm) alertDialog.onConfirm();
          setAlertDialog(prev => ({ ...prev, isOpen: false }));
        }}
        confirmText={t('evet_cik', 'Evet, Çık')}
        cancelText={t('auto_iptal', 'İptal')}
      />
    </>
  );
};

export default PosKomisyonBelgesiFormPage;
