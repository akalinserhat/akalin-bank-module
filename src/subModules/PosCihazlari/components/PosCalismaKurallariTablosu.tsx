/**
 * @file PosCalismaKurallariTablosu.tsx
 * @description
 * POS Tanım kartındaki "Çalışma ve Komisyon Kuralları (Geçerlilik Tarihli)" sekmesi.
 * BaseListPage standartlarında DataTable, ActionMenu, 3 durumlu yaşam döngüsü (Aktif, Arşiv, Çöp Kutusu),
 * UndoDeleteBar ve sağ alt köşede dairesel yüzen ekleme butonu (EkleFloatCircleButton) sunar.
 */

import React, { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { CalendarClock, Edit2, Trash2, Lock, Layers, Archive, RotateCcw } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import {
  DataTable,
  Column,
  ActionMenu,
  EkleFloatCircleButton,
  UndoDeleteBar,
  AlertDialog,
  FieldError,
  type DropdownOption,
} from '@akalin/ui';
import { normalizeDateOnly } from '../defaults/posCihazDefaultValue';
import type {
  PosCihazCalismaKuraliDto,
  PosTahsilatHedefTuru,
} from '../dtos/PosCihazDtos';

type ViewMode = 'active' | 'archive' | 'trash';

interface PendingDeletion {
  index: number;
  rowKey: string;
  name: string;
  timerId: any;
}

export interface PosCalismaKurallariTablosuProps {
  rules: PosCihazCalismaKuraliDto[];
  activeRule: PosCihazCalismaKuraliDto | null;
  tahsilatHedefTuru: PosTahsilatHedefTuru;
  geriDonusOptions: DropdownOption[];
  tahsilatYontemiOptions: DropdownOption[];
  kesintiZamaniOptions: DropdownOption[];
  errors: Record<string, string>;
  onAddRule: () => void;
  onEditRule: (index: number) => void;
  onArchiveRule: (index: number) => void;
  onUnarchiveRule: (index: number) => void;
  onSoftDeleteRule: (index: number) => void;
  onRestoreRule: (index: number) => void;
  onHardDeleteRule: (index: number) => void;
}

interface RuleTableRow extends PosCihazCalismaKuraliDto {
  __index: number;
  __rowKey: string;
}

const formatDisplayDate = (dateStr?: string | null): string => {
  const normalized = normalizeDateOnly(dateStr);
  if (!normalized) return '';
  const parts = normalized.split('-');
  if (parts.length !== 3) return normalized;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
};

const PosCalismaKurallariTablosu: React.FC<PosCalismaKurallariTablosuProps> = ({
  rules,
  activeRule,
  tahsilatHedefTuru,
  geriDonusOptions,
  tahsilatYontemiOptions,
  kesintiZamaniOptions,
  errors,
  onAddRule,
  onEditRule,
  onArchiveRule,
  onUnarchiveRule,
  onSoftDeleteRule,
  onRestoreRule,
  onHardDeleteRule,
}) => {
  const { t } = useTranslation();
  const isToptanci = tahsilatHedefTuru === 2;

  const [viewMode, setViewMode] = useState<ViewMode>('active');
  const [hiddenRowIds, setHiddenRowIds] = useState<(string | number)[]>([]);
  const [pendingDeletion, setPendingDeletion] = useState<PendingDeletion | null>(null);
  const pendingDeletionRef = useRef<PendingDeletion | null>(null);
  pendingDeletionRef.current = pendingDeletion;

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

  const commitPendingDeletion = useCallback(
    (del = pendingDeletionRef.current) => {
      if (!del) return;
      if (del.timerId) clearTimeout(del.timerId);
      setPendingDeletion(null);
      setHiddenRowIds((prev) => prev.filter((x) => x !== del.rowKey));
      onSoftDeleteRule(del.index);
      toast.success(t('pos_kural_silindi', 'Çalışma kuralı çöp kutusuna taşındı.'));
    },
    [onSoftDeleteRule, t]
  );

  const handleUndoDelete = useCallback(() => {
    const del = pendingDeletionRef.current;
    if (!del) return;
    if (del.timerId) clearTimeout(del.timerId);
    setPendingDeletion(null);
    setHiddenRowIds((prev) => prev.filter((x) => x !== del.rowKey));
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

  const activeCount = useMemo(
    () => (rules || []).filter((r) => !r.silindiMi && !r.arsivlendiMi).length,
    [rules]
  );

  const tableData = useMemo<RuleTableRow[]>(() => {
    return (rules || [])
      .map((r, idx) => ({
        ...r,
        __index: idx,
        __rowKey: r.id ? `rule-${r.id}` : `rule-idx-${idx}`,
      }))
      .filter((r) => {
        if (viewMode === 'trash') return Boolean(r.silindiMi);
        if (viewMode === 'archive') return !r.silindiMi && Boolean(r.arsivlendiMi);
        return !r.silindiMi && !r.arsivlendiMi;
      });
  }, [rules, viewMode]);

  const handleDeleteClick = useCallback(
    (row: RuleTableRow) => {
      if (viewMode === 'active' && activeCount <= 1) {
        toast.error(
          t('pos_val_en_az_bir_kural', 'En az bir aktif geçerlilik tarihli çalışma kuralı tanımlanmalıdır.')
        );
        return;
      }

      if (pendingDeletionRef.current) {
        commitPendingDeletion(pendingDeletionRef.current);
      }

      const startLabel = formatDisplayDate(row.baslangicTarihi) || '-';
      const endLabel = formatDisplayDate(row.bitisTarihi) || t('suresiz', 'Süresiz');
      const name = `${startLabel} — ${endLabel}`;

      setHiddenRowIds((prev) => [...prev, row.__rowKey]);
      const timerId = setTimeout(() => {
        commitPendingDeletion({ index: row.__index, rowKey: row.__rowKey, name, timerId: null });
      }, 4000);

      setPendingDeletion({
        index: row.__index,
        rowKey: row.__rowKey,
        name,
        timerId,
      });
    },
    [viewMode, activeCount, commitPendingDeletion, t]
  );

  const handlePermanentDeleteClick = useCallback(
    (row: RuleTableRow) => {
      const startLabel = formatDisplayDate(row.baslangicTarihi) || '-';
      const endLabel = formatDisplayDate(row.bitisTarihi) || t('suresiz', 'Süresiz');
      setAlertDialog({
        isOpen: true,
        type: 'confirm',
        title: t('kalici_silme_onayi', 'Kalıcı Olarak Sil'),
        message: t(
          'pos_kural_kalici_sil_onay',
          `"${startLabel} — ${endLabel}" dönem kuralını kalıcı olarak silmek istediğinize emin misiniz? Bu işlem geri alınamaz.`
        ),
        onConfirm: () => {
          onHardDeleteRule(row.__index);
          toast.success(t('pos_kural_kalici_silindi', 'Çalışma kuralı kalıcı olarak silindi.'));
        },
      });
    },
    [onHardDeleteRule, t]
  );

  const getOptionLabel = useCallback((options: DropdownOption[], value: number | string | undefined) => {
    const found = options.find((o) => String(o.id) === String(value));
    return found ? found.label : '-';
  }, []);

  const columns: Column<RuleTableRow>[] = useMemo(
    () => [
      {
        id: 'gecerlilikTarihi',
        header: t('pos_gecerlilik_tarih_araligi', 'Geçerlilik Tarih Aralığı'),
        accessor: 'baslangicTarihi',
        sortable: true,
        render: (row) => {
          const startLabel = formatDisplayDate(row.baslangicTarihi) || '-';
          const endLabel = formatDisplayDate(row.bitisTarihi) || t('suresiz', 'Süresiz');
          const isActiveRow = viewMode === 'active' && activeRule === rules[row.__index];

          return (
            <div className="flex items-center gap-8 flex-wrap">
              <span className="text-13 font-medium text-primary">
                {startLabel} — {endLabel}
              </span>
              {isActiveRow && (
                <span className="chip chip-success text-11 font-semibold">
                  {t('pos_yururlukte', 'Yürürlükte')}
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: 'geriDonusTuru',
        header: t('auto_geri_donus_turu_c51a', 'Geri Dönüş / Çalışma Tipi'),
        accessor: 'geriDonusTuru',
        render: (row) => {
          const label = getOptionLabel(geriDonusOptions, row.geriDonusTuru);
          const isBlokeli = Number(row.geriDonusTuru) === 2;
          return (
            <div className="flex items-center gap-6 flex-wrap">
              <span className="text-13 text-primary">{label}</span>
              {isBlokeli && (
                <span className="chip chip-neutral text-11">
                  {row.blokeGunSayisi ?? 30} {t('gun', 'gün')}
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: 'komisyonTahsilatYontemi',
        header: t('pos_komisyon_tahsilat_yontemi', 'Komisyon Tahsilat Yöntemi'),
        accessor: 'komisyonTahsilatYontemi',
        render: (row) => {
          if (isToptanci) {
            return (
              <div className="flex items-center gap-6 text-13 text-primary">
                <Lock size={13} className="text-secondary" />
                <span>{t('pos_yontem_fatura_ile', 'Fatura ile Tahsilat')}</span>
              </div>
            );
          }
          return (
            <span className="text-13 text-primary">
              {getOptionLabel(tahsilatYontemiOptions, row.komisyonTahsilatYontemi)}
            </span>
          );
        },
      },
      {
        id: 'komisyonKesintiZamani',
        header: t('pos_komisyon_kesinti_zamani', 'Kesinti / Faturalama Zamanı'),
        accessor: 'komisyonKesintiZamani',
        render: (row) => (
          <span className="text-13 text-primary">
            {getOptionLabel(kesintiZamaniOptions, row.komisyonKesintiZamani)}
          </span>
        ),
      },
      {
        id: 'aciklama',
        header: t('pos_donem_aciklama', 'Dönem Notu'),
        accessor: 'aciklama',
        render: (row) => (
          <span className="text-13 text-secondary">{row.aciklama || '-'}</span>
        ),
      },
      {
        id: 'actions',
        header: t('islemler', 'İşlemler'),
        align: 'right',
        width: '60px',
        render: (row) => {
          const actions: any[] = [];

          if (viewMode === 'trash') {
            actions.push({
              label: t('geri_yukle', 'Geri Yükle'),
              icon: <RotateCcw size={16} />,
              onClick: () => {
                onRestoreRule(row.__index);
                toast.success(t('pos_kural_geri_yuklendi', 'Çalışma kuralı geri yüklendi.'));
              },
            });
            actions.push({
              label: t('kalici_sil', 'Kalıcı Olarak Sil'),
              icon: <Trash2 size={16} />,
              danger: true,
              onClick: () => handlePermanentDeleteClick(row),
            });
          } else {
            actions.push({
              label: t('duzenle', 'Düzenle'),
              icon: <Edit2 size={16} />,
              onClick: () => onEditRule(row.__index),
            });

            if (viewMode === 'active') {
              if (activeCount > 1) {
                actions.push({
                  label: t('arsivle', 'Arşivle'),
                  icon: <Archive size={16} />,
                  onClick: () => {
                    onArchiveRule(row.__index);
                    toast.success(t('pos_kural_arsivlendi', 'Çalışma kuralı arşivlendi.'));
                  },
                });
              }
            } else if (viewMode === 'archive') {
              actions.push({
                label: t('arsivden_cikar', 'Aktifleştir'),
                icon: <Layers size={16} />,
                onClick: () => {
                  onUnarchiveRule(row.__index);
                  toast.success(t('pos_kural_aktifleştirildi', 'Çalışma kuralı aktifleştirildi.'));
                },
              });
            }

            if (viewMode !== 'active' || activeCount > 1) {
              actions.push({
                label: t('sil', 'Sil'),
                icon: <Trash2 size={16} />,
                danger: true,
                onClick: () => handleDeleteClick(row),
              });
            }
          }

          return <ActionMenu actions={actions} />;
        },
      },
    ],
    [
      t,
      viewMode,
      activeRule,
      rules,
      activeCount,
      isToptanci,
      geriDonusOptions,
      tahsilatYontemiOptions,
      kesintiZamaniOptions,
      getOptionLabel,
      onEditRule,
      onArchiveRule,
      onUnarchiveRule,
      onRestoreRule,
      handleDeleteClick,
      handlePermanentDeleteClick,
    ]
  );

  const emptyMessage = useMemo(() => {
    if (viewMode === 'trash') {
      return t('cop_kutusu_kural_bos', 'Çöp kutusunda silinmiş çalışma kuralı bulunamadı.');
    }
    if (viewMode === 'archive') {
      return t('arsiv_kural_bos', 'Arşivde çalışma kuralı bulunamadı.');
    }
    return t('pos_kural_bulunamadi', 'Henüz çalışma kuralı tanımlanmamış.');
  }, [viewMode, t]);

  return (
    <div className="surface-card p-20 rounded-16 border-glass flex flex-col flex-1 min-h-0 gap-16 relative">
      {/* Üst Başlık ve 3 Durumlu Yaşam Döngüsü (Segmented Button Group) */}
      <div className="flex items-center justify-between gap-16">
        <div className="flex-col gap-4 flex-1 min-w-0">
          <div className="flex items-center gap-8">
            <CalendarClock size={18} className="text-primary shrink-0" />
            <h3 className="m-0 text-16 font-600 text-primary">
              {t('pos_calisma_kurallari_baslik', 'Çalışma ve Komisyon Kuralları')}
            </h3>
            <span className="chip chip-neutral text-11 shrink-0">
              {t('pos_kdv_dahil_etiket', 'Oranlar KDV Dahil')}
            </span>
          </div>
          <p className="m-0 text-13 text-secondary">
            {t(
              'pos_calisma_kurallari_kisa_aciklama',
              'Geçerlilik tarihli çalışma ve KDV dahil komisyon kuralları.'
            )}
          </p>
        </div>

        {/* Segmented Filter: [Aktif] [Arşiv] [Çöp Kutusu] */}
        <div className="view-mode-segmented-track shrink-0">
          <button
            type="button"
            className={`view-mode-segment-btn ${viewMode === 'active' ? 'active mode-active' : ''}`}
            onClick={() => handleViewModeChange('active')}
            title={t('auto_aktif_kayitlar', 'Aktif Kayıtlar')}
            aria-label={t('auto_aktif_kayitlar', 'Aktif Kayıtlar')}
          >
            <Layers size={14} />
            <span className="segment-label">{t('auto_aktif_18de', 'Aktif')}</span>
          </button>
          <button
            type="button"
            className={`view-mode-segment-btn ${viewMode === 'archive' ? 'active mode-archive' : ''}`}
            onClick={() => handleViewModeChange('archive')}
            title={t('auto_arsivdekileri_goster', 'Arşivdekileri Göster')}
            aria-label={t('auto_arsivdekileri_goster', 'Arşivdekileri Göster')}
          >
            <Archive size={14} />
            <span className="segment-label">{t('auto_arsiv', 'Arşiv')}</span>
          </button>
          <button
            type="button"
            className={`view-mode-segment-btn ${viewMode === 'trash' ? 'active mode-trash' : ''}`}
            onClick={() => handleViewModeChange('trash')}
            title={t('auto_cop_kutusu', 'Çöp Kutusu')}
            aria-label={t('auto_cop_kutusu', 'Çöp Kutusu')}
          >
            <Trash2 size={14} />
            <span className="segment-label">{t('auto_cop_kutusu', 'Çöp Kutusu')}</span>
          </button>
        </div>
      </div>

      <FieldError error={errors.calismaKurallari} />

      {/* DataTable */}
      <div className="table-container flex-1">
        <DataTable
          columns={columns}
          data={tableData}
          keyExtractor={(item) => item.__rowKey}
          hiddenRowIds={hiddenRowIds}
          onRowDoubleClick={viewMode === 'trash' ? undefined : (item) => onEditRule(item.__index)}
          emptyMessage={emptyMessage}
          defaultSortField="baslangicTarihi"
          defaultSortOrder="desc"
        />
      </div>

      {/* Proje geneli yüzen ekleme butonu */}
      {viewMode === 'active' && (
        <EkleFloatCircleButton
          position="fixed-bottom-right"
          onClick={onAddRule}
          title={t('pos_yeni_donem_ekle', 'Yeni Geçerlilik Dönemi Ekle')}
        />
      )}

      {/* Undoable Deletion Bar (Geri Al Bildirimi) */}
      {pendingDeletion && (
        <UndoDeleteBar
          itemName={pendingDeletion.name}
          duration={4000}
          onUndo={handleUndoDelete}
          onDismiss={handleDismissUndo}
        />
      )}

      {/* Kalıcı Silme Onay Dialogu */}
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
        confirmText={t('evet_sil', 'Evet, Sil')}
        cancelText={t('auto_iptal', 'İptal')}
      />
    </div>
  );
};

export default PosCalismaKurallariTablosu;
