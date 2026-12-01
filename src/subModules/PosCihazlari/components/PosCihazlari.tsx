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
  Plus,
  RefreshCcw,
  Layers,
  Archive,
  RotateCcw,
  Landmark,
  Building2,
} from 'lucide-react';
import { BaseSystemPage, BaseButton, AlertDialog, BaseSystemCard, UndoDeleteBar } from '@akalin/ui';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-hot-toast';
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

const PosCihazlari: React.FC<PosCihazlariProps> = ({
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

  const loadData = useCallback(
    async (mode: ViewMode = viewMode, target: TargetFilter = targetFilter) => {
      setLoading(true);
      try {
        const durumParam = mode === 'active' ? 'aktif' : mode === 'archive' ? 'arsiv' : 'cop';
        const hedefParam: PosTahsilatHedefTuru | undefined =
          target === 'banka' ? 1 : target === 'toptanci' ? 2 : undefined;
        const data = await posCihazlariService.getAll(durumParam, hedefParam);
        setItems(data);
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

  const searchableFields = useMemo(
    () => [
      { id: 'Tumu', label: t('tumu', 'Tümü'), type: 'text', placeholder: t('ph_pos_cihazlarinda_ara', 'POS tanımlarında ara...') },
      { id: 'Ad', label: t('pos_adi', 'POS Adı'), type: 'text' },
      { id: 'Banka', label: t('banka_adi', 'Banka Adı'), type: 'text' },
      { id: 'Tedarikci', label: t('pos_tedarikci_carisi', 'Toptancı Carisi'), type: 'text' },
    ],
    [t]
  );

  const headerFilters = (
    <div className="pos-header-filters">
      <div className="view-mode-segmented-track" role="group" aria-label={t('pos_hedef_filtre', 'Hedef Filtresi')}>
        <div
          role="button"
          tabIndex={0}
          className={`view-mode-segment-btn ${targetFilter === 'all' ? 'active mode-active' : ''}`}
          onClick={() => setTargetFilter('all')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setTargetFilter('all');
            }
          }}
        >
          <CreditCard size={14} />
          <span className="segment-label">{t('tumu', 'Tümü')}</span>
        </div>
        <div
          role="button"
          tabIndex={0}
          className={`view-mode-segment-btn ${targetFilter === 'banka' ? 'active mode-active' : ''}`}
          onClick={() => setTargetFilter('banka')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setTargetFilter('banka');
            }
          }}
        >
          <Landmark size={14} />
          <span className="segment-label">{t('pos_filtre_banka', 'Banka POS')}</span>
        </div>
        <div
          role="button"
          tabIndex={0}
          className={`view-mode-segment-btn ${targetFilter === 'toptanci' ? 'active mode-active' : ''}`}
          onClick={() => setTargetFilter('toptanci')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setTargetFilter('toptanci');
            }
          }}
        >
          <Building2 size={14} />
          <span className="segment-label">{t('pos_filtre_toptanci', 'Toptancı POS')}</span>
        </div>
      </div>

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
      searchableFields={searchableFields}
      onAdd={viewMode !== 'trash' ? onAdd : undefined}
      hideAddButton={viewMode === 'trash'}
      addButtonTitle={t('yeni_pos_ekle', 'Yeni POS Ekle')}
      customHeaderActions={headerFilters}
    >
      {({ filterItems, searchTerm, isSearching }) => {
        const filteredData = filterItems(items, (item) => [
          item.ad,
          item.bankaAdi,
          item.hesapAdi,
          item.tedarikciCariUnvani,
          getPosTypeName(item.tip),
          getRuleSummaryText(item),
        ]);

        const visibleData = filteredData.filter((item) => !hiddenRowIds.includes(item.id));

        return (
          <div className="relative fade-in flex-1 flex flex-col min-h-0">
            {loading ? (
              <div className="glass-card loading-state flex flex-col items-center justify-center p-40">
                <RefreshCcw size={32} className="spinning loading-icon mb-12 text-secondary" />
                <p className="text-secondary m-0">{t('auto_yukleniyor_4deb', 'Yükleniyor...')}</p>
              </div>
            ) : visibleData.length === 0 ? (
              <div className="surface-card p-40 text-center flex flex-col items-center justify-center rounded-16 my-16">
                <div className="icon-box-large mb-16 bg-surface-variant">
                  {viewMode === 'trash' ? (
                    <Trash2 size={36} className="text-secondary" />
                  ) : viewMode === 'archive' ? (
                    <Archive size={36} className="text-secondary" />
                  ) : (
                    <CreditCard size={36} className="text-secondary" />
                  )}
                </div>
                <h3 className="m-0 text-16 font-semibold text-primary mb-6">{getEmptyStateTitle(isSearching)}</h3>
                <p className="text-13 text-secondary max-w-400 mb-16">{getEmptyStateDesc(isSearching, searchTerm)}</p>
                {!isSearching && viewMode === 'active' && (
                  <BaseButton
                    type="button"
                    variant="primary"
                    icon={<Plus size={16} />}
                    text={t('yeni_pos_ekle', 'Yeni POS Ekle')}
                    onClick={onAdd}
                  />
                )}
              </div>
            ) : (
              <div className="grid-auto-320 gap-20 p-24 overflow-y-auto">
                {visibleData.map((item) => {
                  const isToptanci = item.tahsilatHedefTuru === 2;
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

export default PosCihazlari;
