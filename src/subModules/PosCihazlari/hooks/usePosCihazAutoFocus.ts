/**
 * @file usePosCihazAutoFocus.ts
 * @description
 * POS Cihazı formu için modül-içi otomatik odaklanma (auto-focus) ve ilk hatalı alana odaklanma hook'u.
 */

import { useEffect, useCallback } from 'react';

export const usePosCihazAutoFocus = (isEditing: boolean, loading: boolean, _hedefTuru?: number) => {
  useEffect(() => {
    if (loading || isEditing) return;

    const timer = setTimeout(() => {
      const el = document.getElementById('pos-tip-secici');
      if (el) el.focus();
    }, 150);

    return () => clearTimeout(timer);
  }, [isEditing, loading]);

  const focusFirstErrorField = useCallback((validationErrors: Record<string, string>) => {
    const firstErrorField = Object.keys(validationErrors)[0];
    if (!firstErrorField) return;

    const fieldIdMap: Record<string, string> = {
      bankaId: 'pos-banka-secici',
      bankaHesapId: 'pos-banka-hesap-secici',
      tedarikciCariId: 'pos-tedarikci-cari-secici',
      ad: 'pos-ad-input',
      tip: 'pos-tip-secici',
      paraBirimi: 'pos-para-birimi-secici',
    };

    const targetElementId =
      fieldIdMap[firstErrorField] ||
      (firstErrorField.startsWith('calismaKurallari') ? 'pos-calisma-kurallari-section' : undefined);

    if (targetElementId) {
      setTimeout(() => {
        const el = document.getElementById(targetElementId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          if (typeof (el as HTMLElement).focus === 'function') {
            (el as HTMLElement).focus();
          }
        }
      }, 150);
    }
  }, []);

  return { focusFirstErrorField };
};

export default usePosCihazAutoFocus;
