/**
 * @file usePosCihazActionMenu.tsx
 * @description
 * POS Cihazı kartı için BaseCardPage sağ üst ActionMenu aksiyonları (Aktif/Pasif BaseSwitch).
 * Webakus Belge ve Kart Aktiflik Durumu Mimarisi'ne tam uyumludur.
 */

import React, { useMemo } from 'react';
import { Power } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BaseSwitch, type ActionMenuItem } from '@akalin/ui';

export interface UsePosCihazActionMenuOptions {
  aktifMi: boolean;
  onAktifMiChange: (aktif: boolean) => void;
}

export const usePosCihazActionMenu = ({ aktifMi, onAktifMiChange }: UsePosCihazActionMenuOptions) => {
  const { t } = useTranslation();

  const extraDropdownActions = useMemo<ActionMenuItem[]>(
    () => [
      {
        custom: (
          <BaseSwitch
            id="actionMenuPosCihazAktifSwitch"
            checked={aktifMi}
            onChange={(e) => onAktifMiChange(e.target.checked)}
            label={
              <span className="flex items-center gap-8">
                <Power size={15} className={aktifMi ? 'text-success' : 'text-secondary'} />
                <span className="font-medium">{t('durum', 'Durum')}:</span>
                <span className={aktifMi ? 'text-success font-semibold' : 'text-secondary font-semibold'}>
                  {aktifMi ? t('aktif', 'Aktif') : t('pasif', 'Pasif')}
                </span>
              </span>
            }
            className="action-menu-switch-item"
          />
        ),
      },
    ],
    [aktifMi, onAktifMiChange, t]
  );

  return { extraDropdownActions };
};

export default usePosCihazActionMenu;
