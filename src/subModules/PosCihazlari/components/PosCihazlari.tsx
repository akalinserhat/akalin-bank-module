/**
 * @file PosCihazlari.tsx
 * @description
 * POS Tanımları listesi ve yönetim sayfası.
 * BaseSystemPage altyapısını kullanarak Banka ve Toptancı POS tanımlarını kartlar halinde sunar.
 * "Aktif", "Arşiv" ve "Çöp Kutusu" (3 durumlu yaşam döngüsü), "Tümü / Banka POS / Toptancı POS" hızlı hedef filtresi
 * ve UndoDeleteBar altyapısını destekler.
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CreditCard,
  Edit2,
  Trash2,
  RefreshCcw,
  Layers,
  Archive,
  RotateCcw,
  Landmark,
  Building2,
  Sparkles
} from 'lucide-react';
import {
  BaseSystemPage,
  AlertDialog,
  BaseSystemCard,
  UndoDeleteBar,
  BaseSwitch,
  PagePreferenceProvider
} from '@akalin/ui';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-hot-toast';
import axios from 'axios';
import { posCihazlariService } from '../services/PosCihazlariService';
import type { PosCihazListeDto, PosTahsilatHedefTuru } from '../dtos/PosCihazDtos';

export type PosCihazDto = PosCihazListeDto;

export interface PosCihazlariProps {
  showBackButton?: boolean;
  backRoute?: string;
  onBack?: () => void;
  headerSync?: boolean;
}

type ViewMode = 'active' | 'archive' | 'trash';
type TargetFilter = 'all' | 'banka' | 'toptanci';

interface PendingDeletion {
  id: number | string;
  name: string;
  timerId: any;
}

interface PosKampanyaliSatir {
  posCihazId: number;
  posCihazAdi: string;
  bankaAdi?: string | null;
  belgeId: number;
  satirId: number;
  taksitSayisi: number;
  bankaKesintiOrani: number;
  aciklama: string;
  ticariKartMi: boolean;
  dusukKomisyonIndirimiUygula?: boolean;
}

const POS_PREF_CODE = 'ayarlar:pos-tanimlari';

const PosCihazlariInner: React.FC<PosCihazlariProps> = ({
  showBackButton = true,
  backRoute = '/ayarlar/sistem-ayarlari',
  onBack,
  headerSync = true,
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [viewMode, setViewMode] = useState<ViewMode>('active');
  const [targetFilter, setTargetFilter] = useState<TargetFilter>('all');
  const [items, setItems] = useState<PosCihazListeDto[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [deleteTarget, setDeleteTarget] = useState<PosCihazListeDto | null>(null);

  // Undoable Deletion State & Refs
  const [pendingDeletion, setPendingDeletion] = useState<PendingDeletion | null>(null);
  const pendingDeletionRef = useRef<PendingDeletion | null>(null);
  pendingDeletionRef.current = pendingDeletion;
  const [hiddenRowIds, setHiddenRowIds] = useState<(string | number)[]>([]);

  // Kampanyalı Kart / Taksit / Oran (Backend tek otorite)
  const [kampanyaliSatir, setKampanyaliSatir] = useState<PosKampanyaliSatir | null>(null);
  const [isSavingIndirimAyar, setIsSavingIndirimAyar] = useState<boolean>(false);

  const handleToggleDusukKomisyonIndirimi = useCallback(
    async (checked: boolean) => {
      if (!kampanyaliSatir) return;
      const prevValue = Boolean(kampanyaliSatir.dusukKomisyonIndirimiUygula);
      setKampanyaliSatir((prev) =>
        prev ? { ...prev, dusukKomisyonIndirimiUygula: checked } : prev
      );
      setIsSavingIndirimAyar(true);
      try {
        await axios.put('/api/PosKomisyonBelgeleri/KampanyaliSatir/DusukKomisyonIndirimi', {
          uygula: checked
        });
      } catch (err) {
        console.error('Düşük komisyon indirimi ayarı güncellenemedi:', err);
        setKampanyaliSatir((prev) =>
          prev ? { ...prev, dusukKomisyonIndirimiUygula: prevValue } : prev
        );
        toast.error(
          t('pos_dusuk_komisyon_indirim_hata', 'Düşük komisyon indirimi ayarı güncellenemedi.')
        );
      } finally {
        setIsSavingIndirimAyar(false);
      }
    },
    [kampanyaliSatir, t]
  );

  const loadData = useCallback(
    async (mode: ViewMode = viewMode, target: TargetFilter = targetFilter) => {
      setLoading(true);
      try {
        const durumParam = mode === 'active' ? 'aktif' : mode === 'archive' ? 'arsiv' : 'cop';
        const hedefParam: PosTahsilatHedefTuru | undefined =
          target === 'banka' ? 1 : target === 'toptanci' ? 2 : undefined;
        const [data, kampanyaRes] = await Promise.all([
          posCihazlariService.getAll(durumParam, hedefParam),
          axios.get('/api/PosKomisyonBelgeleri/KampanyaliSatir').catch(() => ({ data: { kampanya: null } }))
        ]);
        setItems(data);
        setKampanyaliSatir(kampanyaRes.data?.kampanya ?? null);
      } catch (err) {
        console.error('POS tanımları yüklenemedi:', err);
        toast.error(t('pos_cihazlari_yuklenemedi', 'POS tanımları yüklenirken hata oluştu.'));
      } finally {
        setLoading(false);
      }
    },
    [viewMode, targetFilter, t]
  );

  useEffect(() => {
    loadData(viewMode, targetFilter);
  }, [viewMode, targetFilter, loadData]);

  // Bekleyen silme işlemini commit eden metot
  const commitPendingDeletion = useCallback(
    async (del = pendingDeletionRef.current) => {
      if (!del) return;
      if (del.timerId) clearTimeout(del.timerId);
      setPendingDeletion(null);

      try {
        await posCihazlariService.delete(del.id);
        toast.success(t('pos_cihaz_silindi', 'POS tanımı çöp kutusuna taşındı.'));
        setHiddenRowIds((prev) => prev.filter((x) => x !== del.id));
        loadData(viewMode, targetFilter);
      } catch (err: any) {
        console.error('Silme hatası:', err);
        setHiddenRowIds((prev) => prev.filter((x) => x !== del.id));
        toast.error(err?.response?.data?.mesaj || t('pos_cihaz_silinemedi', 'POS tanımı silinirken hata oluştu.'));
        loadData(viewMode, targetFilter);
      }
    },
    [viewMode, targetFilter, loadData, t]
  );

  // Geri al (Undo) metodu
  const handleUndoDelete = useCallback(() => {
    if (!pendingDeletionRef.current) return;
    if (pendingDeletionRef.current.timerId) clearTimeout(pendingDeletionRef.current.timerId);
    const restoredId = pendingDeletionRef.current.id;
    setPendingDeletion(null);
    setHiddenRowIds((prev) => prev.filter((x) => x !== restoredId));
    toast.success(t('auto_silme_islemi_geri_alindi', 'Silme işlemi geri alındı.'));
  }, [t]);

  const handleDismissUndo = useCallback(() => {
    commitPendingDeletion();
  }, [commitPendingDeletion]);

  useEffect(() => {
    return () => {
      if (pendingDeletionRef.current) {
        commitPendingDeletion(pendingDeletionRef.current);
      }
    };
  }, [commitPendingDeletion]);

  const handleViewModeChange = (newMode: ViewMode) => {
    if (pendingDeletionRef.current) {
      commitPendingDeletion(pendingDeletionRef.current);
    }
    setViewMode(newMode);
  };

  const onAdd = (e?: React.MouseEvent) => {
    const url = '/ayarlar/sistem-ayarlari/PosCihazlari/yeni';
    if (e && e.shiftKey) {
      window.open(url, '_blank');
    } else {
      navigate(url, { state: { returnUrl: '/ayarlar/sistem-ayarlari/Banka?kategori=pos-tanimlari' } });
    }
  };

  const onEdit = (item: PosCihazListeDto, e?: React.MouseEvent) => {
    const url = `/ayarlar/sistem-ayarlari/PosCihazlari/duzenle/${item.id}`;
    if (e && e.shiftKey) {
      window.open(url, '_blank');
    } else {
      navigate(url, { state: { returnUrl: '/ayarlar/sistem-ayarlari/Banka?kategori=pos-tanimlari' } });
    }
  };

  const handleArchive = async (item: PosCihazListeDto) => {
    try {
      await posCihazlariService.archive(item.id);
      toast.success(t('pos_cihaz_arsivlendi', 'POS tanımı başarıyla arşive alındı.'));
      loadData(viewMode, targetFilter);
    } catch (err: any) {
      console.error('Arşivleme hatası:', err);
      toast.error(err?.response?.data?.mesaj || t('auto_islem_sirasinda_hata', 'İşlem sırasında hata oluştu.'));
    }
  };

  const handleUnarchive = async (item: PosCihazListeDto) => {
    try {
      await posCihazlariService.unarchive(item.id);
      toast.success(t('pos_cihaz_aktiflestirildi', 'POS tanımı arşivden çıkarıldı ve aktifleştirildi.'));
      loadData(viewMode, targetFilter);
    } catch (err: any) {
      console.error('Aktifleştirme hatası:', err);
      toast.error(err?.response?.data?.mesaj || t('auto_islem_sirasinda_hata', 'İşlem sırasında hata oluştu.'));
    }
  };

  const handleRestore = async (item: PosCihazListeDto) => {
    try {
      await posCihazlariService.restore(item.id);
      toast.success(t('pos_cihaz_geri_yuklendi', 'POS tanımı başarıyla geri yüklendi.'));
      loadData(viewMode, targetFilter);
    } catch (err: any) {
      console.error('Geri yükleme hatası:', err);
      toast.error(err?.response?.data?.mesaj || t('auto_islem_sirasinda_hata', 'Geri yüklenirken hata oluştu.'));
    }
  };

  const handleDeleteClick = (item: PosCihazListeDto) => {
    if (viewMode === 'trash') {
      setDeleteTarget(item);
    } else {
      if (pendingDeletionRef.current) {
        commitPendingDeletion(pendingDeletionRef.current);
      }
      setHiddenRowIds((prev) => [...prev, item.id]);

      const timerId = setTimeout(() => {
        commitPendingDeletion();
      }, 4000);

      setPendingDeletion({
        id: item.id,
        name: item.ad,
        timerId,
      });
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      await posCihazlariService.hardDelete(deleteTarget.id);
      toast.success(t('pos_cihaz_kalici_silindi', 'POS tanımı kalıcı olarak silindi.'));
      setDeleteTarget(null);
      loadData(viewMode, targetFilter);
    } catch (err: any) {
      console.error('Kalıcı silme hatası:', err);
      toast.error(
        err?.response?.data?.mesaj ||
          err?.response?.data?.message ||
          t('pos_cihaz_silinemedi', 'POS tanımı silinirken bir hata oluştu.')
      );
    }
  };

  const getPosTypeName = useCallback(
    (tip?: number) => {
      switch (Number(tip)) {
        case 1:
          return t('PosTipi_Fiziksel', 'Fiziksel POS');
        case 2:
          return t('PosTipi_Sanal', 'Sanal POS');
        case 3:
          return t('pos_kanal_yazar_kasa', 'Yazar Kasa POS');
        case 4:
          return t('pos_kanal_ortak', 'Ortak POS');
        default:
          return t('diger', 'Diğer');
      }
    },
    [t]
  );

  const getRuleSummaryText = useCallback(
    (item: PosCihazListeDto) => {
      const geriDonus = item.aktifCalismaKurali?.geriDonusTuru ?? item.geriDonusTuru ?? 1;
      const blokeGun = item.aktifCalismaKurali?.blokeGunSayisi ?? item.blokeGunSayisi;
      const yontem =
        item.tahsilatHedefTuru === 2
          ? 2
          : (item.aktifCalismaKurali?.komisyonTahsilatYontemi ?? item.komisyonTahsilatYontemi ?? 1);
      const zaman = item.aktifCalismaKurali?.komisyonKesintiZamani ?? item.komisyonKesintiZamani ?? 1;

      const geriDonusLabel =
        Number(geriDonus) === 2
          ? blokeGun
            ? `${t('blokeli', 'Blokeli')} (${blokeGun}${t('gun_kisa', 'g')})`
            : t('blokeli', 'Blokeli')
          : t('ertesi_gun', 'Ertesi Gün');

      const yontemZamanLabel =
        Number(yontem) === 2
          ? Number(zaman) === 2
            ? t('pos_kart_ay_sonu_fatura', 'Ay Sonu Fatura')
            : t('pos_kart_aninda_fatura', 'İşlem Bazlı Fatura')
          : Number(zaman) === 2
            ? t('pos_kart_ay_sonu_kesinti', 'Ay Sonu Kesinti')
            : t('pos_kart_aninda_kesinti', 'Anında Kesinti');

      return `${geriDonusLabel} · ${yontemZamanLabel}`;
    },
    [t]
  );

  const [activeSearchType, setActiveSearchType] = useState<string>('Tumu');
  const [selectedKanalTipleri, setSelectedKanalTipleri] = useState<number[]>([]);

  const searchConfig = useMemo(
    () => ({
      fields: [
        { id: 'Tumu', label: t('tumu', 'Tümü'), type: 'text', category: 'search' as const, placeholder: t('ph_pos_cihazlarinda_ara', 'POS tanımlarında ara...') },
        { id: 'Ad', label: t('pos_adi', 'POS Adı'), type: 'text', category: 'search' as const },
        { id: 'Banka', label: t('banka_adi', 'Banka Adı'), type: 'text', category: 'search' as const },
        { id: 'Tedarikci', label: t('pos_tedarikci_carisi', 'Toptancı Carisi'), type: 'text', category: 'search' as const },
        {
          id: 'pos_kanal_tipi_filtre',
          label: t('pos_tipi', 'POS Kanal Tipi'),
          type: 'enum',
          category: 'filter' as const,
          iconName: 'CreditCard',
          options: [
            { id: 'tip_3', label: t('pos_kanal_yazar_kasa', 'Yazar Kasa POS') },
            { id: 'tip_2', label: t('PosTipi_Sanal', 'Sanal POS') },
            { id: 'tip_4', label: t('pos_kanal_ortak', 'Ortak POS') },
          ],
        },
      ],
      onFilterChange: ({ searchType, filterTypes }: { searchType: string; filterTypes: string[] }) => {
        setActiveSearchType(searchType);
        const tipSelections = filterTypes
          .filter((id) => id.startsWith('tip_'))
          .map((id) => Number(id.replace('tip_', '')))
          .filter((n) => !Number.isNaN(n));
        setSelectedKanalTipleri(tipSelections);
      },
    }),
    [t]
  );

  const viewModeHeaderActions = (
    <div className="view-mode-segmented-track" role="group" aria-label={t('auto_gorunum_modu', 'Görünüm Modu')}>
      <div
        role="button"
        tabIndex={0}
        className={`view-mode-segment-btn ${viewMode === 'active' ? 'active mode-active' : ''}`}
        onClick={() => handleViewModeChange('active')}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleViewModeChange('active');
          }
        }}
        title={t('auto_aktif_kayitlar', 'Aktif Kayıtlar')}
      >
        <Layers size={14} />
        <span className="segment-label">{t('auto_aktif_18de', 'Aktif')}</span>
      </div>
      <div
        role="button"
        tabIndex={0}
        className={`view-mode-segment-btn ${viewMode === 'archive' ? 'active mode-archive' : ''}`}
        onClick={() => handleViewModeChange('archive')}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleViewModeChange('archive');
          }
        }}
        title={t('auto_arsivdekileri_goster', 'Arşivdekileri Göster')}
      >
        <Archive size={14} />
        <span className="segment-label">{t('auto_arsiv', 'Arşiv')}</span>
      </div>
      <div
        role="button"
        tabIndex={0}
        className={`view-mode-segment-btn ${viewMode === 'trash' ? 'active mode-trash' : ''}`}
        onClick={() => handleViewModeChange('trash')}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleViewModeChange('trash');
          }
        }}
        title={t('auto_cop_kutusu', 'Çöp Kutusu')}
      >
        <Trash2 size={14} />
        <span className="segment-label">{t('auto_cop_kutusu', 'Çöp Kutusu')}</span>
      </div>
    </div>
  );

  const getEmptyStateTitle = (isSearching: boolean) => {
    if (isSearching) return t('eslesen_pos_bulunamadi', 'Eşleşen POS Tanımı Bulunamadı');
    if (viewMode === 'trash') return t('auto_cop_kutusu_bos', 'Çöp kutusu boş.');
    if (viewMode === 'archive') return t('auto_arsiv_bos', 'Arşivde POS tanımı bulunamadı.');
    return t('auto_henuz_pos_cihazi_ekl_e1d9', 'Henüz POS tanımı eklenmemiş.');
  };

  const getEmptyStateDesc = (isSearching: boolean, searchTerm: string) => {
    if (isSearching) {
      return t('auto_arama_kriterine_uygun_sonuc_yok', '"{{term}}" arama kriterine uygun POS tanımı bulunamadı.', { term: searchTerm });
    }
    if (viewMode === 'trash') {
      return t('auto_cop_kutusu_bos_aciklama', 'Silinmiş herhangi bir POS tanımı bulunmuyor.');
    }
    if (viewMode === 'archive') {
      return t('auto_arsiv_bos_aciklama', 'Arşivlenmiş veya pasif duruma alınmış POS tanımı bulunmuyor.');
    }
    return t('pos_yok_aciklama', 'Tahsilat işlemlerinizi yönetebilmek için yeni bir banka veya toptancı POS tanımı ekleyebilirsiniz.');
  };

  const getOranGecerlilikInfo = (item: PosCihazListeDto) => {
    if (!item.aktifKomisyonBelgesiVarMi) {
      return {
        text: t('pos_oran_tanimlanmamis', 'Oran tanımlanmamış'),
        valueClassName: 'text-danger font-medium',
        badgeText: t('pos_oran_yok', 'Oran Yok'),
        badgeVariant: 'badge-danger',
      };
    }

    if (!item.aktifKomisyonBitisTarihi) {
      return {
        text: t('suresiz', 'Süresiz'),
        valueClassName: 'text-success font-medium',
        badgeText: null as string | null,
        badgeVariant: '',
      };
    }

    const datePart = String(item.aktifKomisyonBitisTarihi).split('T')[0];
    const [year, month, day] = datePart.split('-').map(Number);
    if (!year || !month || !day) {
      return {
        text: '-',
        valueClassName: '',
        badgeText: null as string | null,
        badgeVariant: '',
      };
    }

    const endDate = new Date(year, month - 1, day);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.round((endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    const formattedDate = endDate.toLocaleDateString('tr-TR');

    if (diffDays < 0) {
      const gecenGun = Math.abs(diffDays);
      return {
        text: `${formattedDate} • ${t('pos_oran_suresi_doldu_gun', 'Süresi doldu ({{gun}} gün geçti)', { gun: gecenGun })}`,
        valueClassName: 'text-danger font-semibold',
        badgeText: t('pos_oran_suresi_doldu', 'Oran Süresi Doldu'),
        badgeVariant: 'badge-danger',
      };
    }

    if (diffDays === 0) {
      return {
        text: `${formattedDate} • ${t('pos_oran_bugun_son_gun', 'Bugün son gün')}`,
        valueClassName: 'text-warning font-semibold',
        badgeText: t('pos_oran_bugun_son_gun', 'Bugün son gün'),
        badgeVariant: 'badge-warning',
      };
    }

    const kalanText = t('pos_oran_kalan_gun', '{{gun}} gün kaldı', { gun: diffDays });
    if (diffDays <= 7) {
      return {
        text: `${formattedDate} • ${kalanText}`,
        valueClassName: 'text-warning font-semibold',
        badgeText: kalanText,
        badgeVariant: 'badge-warning',
      };
    }

    return {
      text: `${formattedDate} • ${kalanText}`,
      valueClassName: 'text-success font-medium',
      badgeText: kalanText,
      badgeVariant: 'badge-success',
    };
  };

  return (
    <BaseSystemPage
      title={t('PosTanimlari_baslik', 'POS Tanımları')}
      subtitle={t('PosCihazlari_aciklama', 'Banka ve toptancı POS cihazları ile KDV dahil komisyon anlaşmalarınızı yönetin.')}
      icon={<CreditCard size={24} />}
      baseRoute="/ayarlar/sistem-ayarlari"
      backRoute={backRoute}
      showBackButton={showBackButton}
      onBack={onBack}
      headerSync={headerSync}
      searchPlaceholder={t('ph_pos_cihazlarinda_ara', 'POS tanımlarında ara...')}
      searchConfig={searchConfig}
      onAdd={viewMode !== 'trash' ? onAdd : undefined}
      hideAddButton={viewMode === 'trash'}
      addButtonTitle={t('yeni_pos_ekle', 'Yeni POS Ekle')}
      customHeaderActions={viewModeHeaderActions}
    >
      {({ filterItems, searchTerm, isSearching }) => {
        const filteredData = filterItems(items, (item) => {
          if (activeSearchType === 'Ad') return [item.ad];
          if (activeSearchType === 'Banka') return [item.bankaAdi, item.hesapAdi];
          if (activeSearchType === 'Tedarikci') return [item.tedarikciCariUnvani];
          return [
            item.ad,
            item.bankaAdi,
            item.hesapAdi,
            item.tedarikciCariUnvani,
            getPosTypeName(item.tip),
            getRuleSummaryText(item),
          ];
        });

        const visibleData = filteredData.filter(
          (item) =>
            !hiddenRowIds.includes(item.id) &&
            (selectedKanalTipleri.length === 0 || selectedKanalTipleri.includes(Number(item.tip)))
        );

        return (
          <div className="relative fade-in flex-1 flex flex-col min-h-0">
            {!loading && visibleData.length > 0 && viewMode === 'active' && (
              <div className="pos-page-highlights-wrap">
                {!kampanyaliSatir ? (
                  <div className="pos-highlight-banner is-empty">
                    <div className="pos-highlight-empty-text">
                      <span className="pos-highlight-tonal-icon" aria-hidden="true">
                        <Sparkles size={18} />
                      </span>
                      <div className="pos-highlight-text-stack">
                        <span className="pos-highlight-overline">
                          {t('pos_highlight_card_heading', 'Kampanya Kartı')}
                        </span>
                        <span className="pos-highlight-title-muted">
                          {t(
                            'pos_highlight_empty_prompt_komisyon',
                            'Kampanyalı Kart Bulunmuyor'
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="pos-page-highlights-grid">
                    <div className="pos-highlight-banner is-selected">
                      <div className="pos-highlight-content">
                        <div className="pos-highlight-left-group">
                          <span className="pos-highlight-tonal-icon is-active" aria-hidden="true">
                            <Sparkles size={18} />
                          </span>
                          <div className="pos-highlight-text-stack">
                            <span className="pos-highlight-overline">
                              {t('pos_highlight_card_heading', 'Kampanya Kartı')}
                              {kampanyaliSatir.bankaAdi ? ` · ${kampanyaliSatir.bankaAdi}` : ''}
                            </span>
                            <strong className="pos-highlight-card-title">
                              {kampanyaliSatir.posCihazAdi}
                              {kampanyaliSatir.aciklama ? ` — ${kampanyaliSatir.aciklama}` : ''}
                            </strong>
                          </div>
                        </div>
                        <span className="pos-highlight-metrics">
                          <span className="pos-highlight-pill">
                            %{Number(kampanyaliSatir.bankaKesintiOrani || 0).toLocaleString('tr-TR', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </span>
                          <span className="pos-highlight-pill is-tonal">
                            {kampanyaliSatir.taksitSayisi <= 1
                              ? t('pos_tek_cekim', 'Tek Çekim')
                              : t('pos_taksit_sayisi', '{{count}} Taksit', {
                                  count: kampanyaliSatir.taksitSayisi,
                                })}
                          </span>
                        </span>
                      </div>
                      <div className="pos-highlight-setting-row">
                        <BaseSwitch
                          id="posDusukKomisyonIndirimiSwitch"
                          label={t('pos_dusuk_komisyon_indirimi_uygula', 'Düşük Komisyon İndirimi Uygula')}
                          checked={Boolean(kampanyaliSatir.dusukKomisyonIndirimiUygula)}
                          disabled={isSavingIndirimAyar}
                          onChange={(e) => handleToggleDusukKomisyonIndirimi(e.target.checked)}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {loading ? (
              <div className="glass-card loading-state flex flex-col items-center justify-center p-40">
                <RefreshCcw size={32} className="spinning loading-icon mb-12 text-secondary" />
                <p className="text-secondary m-0">{t('auto_yukleniyor_4deb', 'Yükleniyor...')}</p>
              </div>
            ) : visibleData.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-40">
                <div className="icon-box-large mb-16">
                  {viewMode === 'trash' ? (
                    <Trash2 size={28} />
                  ) : viewMode === 'archive' ? (
                    <Archive size={28} />
                  ) : (
                    <CreditCard size={28} />
                  )}
                </div>
                <h3 className="m-0 text-16 font-semibold text-primary mb-6">{getEmptyStateTitle(isSearching)}</h3>
                <p className="text-13 text-secondary max-w-400 m-0">{getEmptyStateDesc(isSearching, searchTerm)}</p>
              </div>
            ) : (
              <div className="grid-auto-320 gap-20 p-24 overflow-y-auto">
                {visibleData.map((item) => {
                  const isToptanci = item.tahsilatHedefTuru === 2;
                  const oranInfo = getOranGecerlilikInfo(item);
                  const cardActions = [];

                  if (viewMode === 'trash') {
                    cardActions.push({
                      label: t('auto_geri_yukle', 'Geri Yükle'),
                      icon: <RotateCcw size={15} />,
                      onClick: (e?: React.MouseEvent) => {
                        e?.stopPropagation();
                        handleRestore(item);
                      },
                    });
                    cardActions.push({
                      label: t('auto_kalici_sil', 'Kalıcı Sil'),
                      icon: <Trash2 size={15} />,
                      danger: true,
                      onClick: (e?: React.MouseEvent) => {
                        e?.stopPropagation();
                        handleDeleteClick(item);
                      },
                    });
                  } else if (viewMode === 'archive') {
                    cardActions.push({
                      label: t('auto_duzenle', 'Düzenle'),
                      icon: <Edit2 size={15} />,
                      onClick: (e?: React.MouseEvent) => {
                        e?.stopPropagation();
                        onEdit(item, e);
                      },
                    });
                    cardActions.push({
                      label: t('auto_arsivden_cikar', 'Arşivden Çıkar'),
                      icon: <RotateCcw size={15} />,
                      onClick: (e?: React.MouseEvent) => {
                        e?.stopPropagation();
                        handleUnarchive(item);
                      },
                    });
                    cardActions.push({
                      label: t('auto_sil', 'Sil'),
                      icon: <Trash2 size={15} />,
                      danger: true,
                      onClick: (e?: React.MouseEvent) => {
                        e?.stopPropagation();
                        handleDeleteClick(item);
                      },
                    });
                  } else {
                    cardActions.push({
                      label: t('auto_duzenle', 'Düzenle'),
                      icon: <Edit2 size={15} />,
                      onClick: (e?: React.MouseEvent) => {
                        e?.stopPropagation();
                        onEdit(item, e);
                      },
                    });
                    cardActions.push({
                      label: t('auto_arsive_al', 'Arşive Al'),
                      icon: <Archive size={15} />,
                      onClick: (e?: React.MouseEvent) => {
                        e?.stopPropagation();
                        handleArchive(item);
                      },
                    });
                    cardActions.push({
                      label: t('auto_sil', 'Sil'),
                      icon: <Trash2 size={15} />,
                      danger: true,
                      onClick: (e?: React.MouseEvent) => {
                        e?.stopPropagation();
                        handleDeleteClick(item);
                      },
                    });
                  }

                  const cardDetails = isToptanci
                    ? [
                        {
                          label: t('pos_tedarikci_carisi', 'Toptancı Carisi'),
                          value: item.tedarikciCariUnvani || '-',
                        },
                        ...(item.bankaAdi
                          ? [
                              {
                                label: t('banka', 'Banka'),
                                value: item.bankaAdi,
                              },
                            ]
                          : []),
                        {
                          label: t('pos_calisma_kurali_ozet', 'Çalışma Kuralı'),
                          value: getRuleSummaryText(item),
                        },
                        {
                          label: t('pos_oran_gecerlilik', 'Oran Geçerliliği'),
                          value: oranInfo.text,
                          valueClassName: oranInfo.valueClassName,
                        },
                      ]
                    : [
                        {
                          label: t('banka', 'Banka'),
                          value: item.bankaAdi || '-',
                        },
                        {
                          label: t('auto_bagli_hesap_81f4', 'Bağlı Hesap'),
                          value: item.hesapAdi || '-',
                        },
                        {
                          label: t('pos_calisma_kurali_ozet', 'Çalışma Kuralı'),
                          value: getRuleSummaryText(item),
                        },
                        {
                          label: t('pos_oran_gecerlilik', 'Oran Geçerliliği'),
                          value: oranInfo.text,
                          valueClassName: oranInfo.valueClassName,
                        },
                      ];

                  return (
                    <BaseSystemCard
                      key={item.id}
                      icon={isToptanci ? <Building2 size={24} /> : <Landmark size={24} />}
                      title={item.ad}
                      badge={
                        <div className="flex items-center gap-4 flex-wrap">
                          <span className={`badge ${isToptanci ? 'badge-warning' : 'badge-primary'} text-11`}>
                            {isToptanci ? t('pos_filtre_toptanci', 'Toptancı POS') : t('pos_filtre_banka', 'Banka POS')}
                          </span>
                          <span className="badge badge-secondary text-11">{getPosTypeName(item.tip)}</span>
                          {viewMode === 'archive' && (
                            <span className="badge badge-warning text-11">{t('auto_arsiv', 'Arşiv')}</span>
                          )}
                          {viewMode === 'trash' && (
                            <span className="badge badge-danger text-11">{t('auto_silindi', 'Silindi')}</span>
                          )}
                        </div>
                      }
                      actions={cardActions}
                      details={cardDetails}
                      status={{
                        active: viewMode === 'active' ? item.aktifMi !== false : false,
                      }}
                      onClick={viewMode !== 'trash' ? (e) => onEdit(item, e) : undefined}
                    />
                  );
                })}
              </div>
            )}

            <AlertDialog
              isOpen={!!deleteTarget}
              onClose={() => setDeleteTarget(null)}
              type="confirm"
              title={t('pos_cihaz_kalici_sil_baslik', 'POS Tanımı Kalıcı Olarak Silinecek')}
              message={t(
                'pos_cihaz_kalici_sil_onay',
                '"{{ad}}" POS tanımını kalıcı olarak silmek istediğinize emin misiniz? Bu işlem geri alınamaz.',
                { ad: deleteTarget?.ad }
              )}
              confirmText={t('auto_kalici_sil', 'Kalıcı Sil')}
              cancelText={t('auto_iptal', 'İptal')}
              onConfirm={handleDeleteConfirm}
            />

            {pendingDeletion && (
              <UndoDeleteBar
                itemName={pendingDeletion.name}
                duration={4000}
                onUndo={handleUndoDelete}
                onDismiss={handleDismissUndo}
              />
            )}
          </div>
        );
      }}
    </BaseSystemPage>
  );
};

const PosCihazlari: React.FC<PosCihazlariProps> = (props) => (
  <PagePreferenceProvider sayfaKodu={POS_PREF_CODE}>
    <PosCihazlariInner {...props} />
  </PagePreferenceProvider>
);

export default PosCihazlari;
