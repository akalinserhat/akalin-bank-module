/**
 * @akalin/bank_module - Modül Fabrikası (createBankModule.tsx)
 * @akalin/module_core ModuleRegistry ile tam uyumlu IModuleDefinition üretir.
 */

import React from 'react';
import { Landmark } from 'lucide-react';
import type { IModuleDefinition } from '@akalin/module_core';
import { CreateBankModuleOptions } from './types';
import {
  createRestBankAdapter,
  setGlobalBankModuleConfig,
  BankModuleProvider,
} from './adapters/BankServiceContext';

import BankalarPageComponent, { BankaCard } from './pages/BankalarPage';
import BankaSubeleriPageComponent from './pages/BankaSubeleriPage';
import { PosCihazlari, PosCihazFormPage, PosKomisyonBelgesiFormPage, PosCalismaKuraliFormPage } from './subModules/PosCihazlari';
import { bankCards, bankDocuments, bankOperations, bankReports } from './definitions/entities';

export function createBankModule(options?: CreateBankModuleOptions): IModuleDefinition {
  const id = options?.id || 'bankalar_ve_subeler_modulu';
  const appName = options?.appName || 'Webakus ERP';
  const baseRoute = (options?.baseRoute || '/bankalar').replace(/\/$/, '');
  const settingsModuleId = options?.settingsModuleId || 'BankalarVeSubeler';

  const adapter = options?.adapter || createRestBankAdapter();

  setGlobalBankModuleConfig({
    adapter,
    appName,
    baseRoute,
    onNotify: options?.onNotify,
  });

  // Lazy / Connected Sayfa Sarıcıları
  const ConnectedBankalarPage: React.FC<any> = (props) => (
    <BankModuleProvider adapter={adapter} appName={appName} baseRoute={props.baseRoute || baseRoute} onNotify={options?.onNotify}>
      <BankalarPageComponent {...props} />
    </BankModuleProvider>
  );

  const ConnectedBankaSubeleriPage: React.FC<any> = (props) => (
    <BankModuleProvider adapter={adapter} appName={appName} baseRoute={props.baseRoute || baseRoute} onNotify={options?.onNotify}>
      <BankaSubeleriPageComponent {...props} />
    </BankModuleProvider>
  );

  return {
    id,
    title: 'Bankalar & Şubeler',
    name: 'Bankalar & Şubeler',
    description:
      'TCMB resmi banka listesi ve sistemde tanımlı banka şubelerinin yönetimi ve canlı senkronizasyonu.',
    version: '1.0.0',
    permissionPrefix: 'bank',
    icon: React.createElement(Landmark, { size: 20 }),
    iconName: 'Landmark',
    order: options?.order ?? 48,
    isCore: true,
    defaultActive: true,
    routes: [
      {
        path: '/bankalar',
        element: React.createElement(ConnectedBankalarPage),
        title: 'Sistem Bankaları',
      },
      {
        path: '/bankalar/:id/subeler',
        element: React.createElement(ConnectedBankaSubeleriPage),
        title: 'Banka Şubeleri',
      },
      {
        path: '/ayarlar/bankalar',
        element: React.createElement(ConnectedBankalarPage),
        title: 'Sistem Bankaları',
      },
      {
        path: '/ayarlar/bankalar/:id/subeler',
        element: React.createElement(ConnectedBankaSubeleriPage),
        title: 'Banka Şubeleri',
      },
      {
        path: '/ayarlar/BankalarVeSubeler',
        element: React.createElement(ConnectedBankalarPage),
        title: 'Bankalar & Şubeler',
      },
      {
        path: '/ayarlar/BankalarVeSubeler/:id/subeler',
        element: React.createElement(ConnectedBankaSubeleriPage),
        title: 'Banka Şubeleri',
      },
      {
        path: '/ayarlar/sistem-ayarlari/PosCihazlari/yeni',
        element: React.createElement(PosCihazFormPage),
        title: 'Yeni POS Tanımı',
      },
      {
        path: '/ayarlar/sistem-ayarlari/PosCihazlari/yeni/cari-secim',
        element: React.createElement(PosCihazFormPage),
        title: 'Toptancı / Tedarikçi Seçimi',
      },
      {
        path: '/ayarlar/sistem-ayarlari/PosCihazlari/duzenle/:id',
        element: React.createElement(PosCihazFormPage),
        title: 'POS Tanımı Düzenle',
      },
      {
        path: '/ayarlar/sistem-ayarlari/PosCihazlari/duzenle/:id/cari-secim',
        element: React.createElement(PosCihazFormPage),
        title: 'Toptancı / Tedarikçi Seçimi',
      },
      {
        path: '/ayarlar/sistem-ayarlari/PosCihazlari/:posCihazId/komisyon-belgeleri/yeni',
        element: React.createElement(PosKomisyonBelgesiFormPage),
        title: 'Yeni POS Komisyon Belgesi',
      },
      {
        path: '/ayarlar/sistem-ayarlari/PosCihazlari/:posCihazId/komisyon-belgeleri/duzenle/:id',
        element: React.createElement(PosKomisyonBelgesiFormPage),
        title: 'POS Komisyon Belgesi Düzenle',
      },
      {
        path: '/ayarlar/sistem-ayarlari/PosCihazlari/yeni/calisma-kurallari/yeni',
        element: React.createElement(PosCalismaKuraliFormPage),
        title: 'Yeni Geçerlilik Dönemi Ekle',
      },
      {
        path: '/ayarlar/sistem-ayarlari/PosCihazlari/yeni/calisma-kurallari/duzenle/:ruleIndex',
        element: React.createElement(PosCalismaKuraliFormPage),
        title: 'Geçerlilik Dönemini Düzenle',
      },
      {
        path: '/ayarlar/sistem-ayarlari/PosCihazlari/duzenle/:posCihazId/calisma-kurallari/yeni',
        element: React.createElement(PosCalismaKuraliFormPage),
        title: 'Yeni Geçerlilik Dönemi Ekle',
      },
      {
        path: '/ayarlar/sistem-ayarlari/PosCihazlari/duzenle/:posCihazId/calisma-kurallari/duzenle/:ruleIndex',
        element: React.createElement(PosCalismaKuraliFormPage),
        title: 'Geçerlilik Dönemini Düzenle',
      },
    ],
    menuItems: options?.menuItems ?? [],
    settingsModules: [
      {
        id: settingsModuleId,
        name: 'Bankalar & Şubeler',
        desc: 'TCMB resmi banka listesi ve sistemde tanımlı banka şubelerinin yönetimi',
        icon: React.createElement(Landmark, { size: 28 }),
        order: 48,
        hasOwnLayout: true,
        component: ConnectedBankalarPage,
      },
    ],
    strictEntityRegistration: true,
    whitelistedRoutes: [
      '/bankalar',
      '/bankalar/:id/subeler',
      '/ayarlar/bankalar',
      '/ayarlar/bankalar/:id/subeler',
      '/ayarlar/BankalarVeSubeler',
      '/ayarlar/BankalarVeSubeler/:id/subeler',
      '/ayarlar/sistem-ayarlari/PosCihazlari',
      '/ayarlar/sistem-ayarlari/PosCihazlari/yeni',
      '/ayarlar/sistem-ayarlari/PosCihazlari/yeni/cari-secim',
      '/ayarlar/sistem-ayarlari/PosCihazlari/duzenle/:id',
      '/ayarlar/sistem-ayarlari/PosCihazlari/duzenle/:id/cari-secim',
      '/ayarlar/sistem-ayarlari/PosCihazlari/:posCihazId/komisyon-belgeleri/yeni',
      '/ayarlar/sistem-ayarlari/PosCihazlari/:posCihazId/komisyon-belgeleri/duzenle/:id',
      '/ayarlar/sistem-ayarlari/PosCihazlari/yeni/calisma-kurallari/yeni',
      '/ayarlar/sistem-ayarlari/PosCihazlari/yeni/calisma-kurallari/duzenle/:ruleIndex',
      '/ayarlar/sistem-ayarlari/PosCihazlari/duzenle/:posCihazId/calisma-kurallari/yeni',
      '/ayarlar/sistem-ayarlari/PosCihazlari/duzenle/:posCihazId/calisma-kurallari/duzenle/:ruleIndex'
    ],
    cards: bankCards,
    documents: bankDocuments,
    operations: bankOperations,
    reports: bankReports,
    permissions: [
      {
        key: 'bank.view',
        name: 'Bankaları ve Şubeleri Görüntüleme',
        description: 'Sistem bankalarını ve şube kayıtlarını listeleme yetkisi.',
        group: 'Banka & Finans',
      },
      {
        key: 'bank.sync',
        name: 'TCMB Banka & Şube Senkronizasyonu',
        description: "TCMB resmi web servisinden bankaları ve şubeleri senkronize etme yetkisi.",
        group: 'Banka & Finans',
      },
      {
        key: 'bank.branch_toggle',
        name: 'Şube Aktiflik Yönetimi',
        description: 'Banka şubelerini aktife veya pasife alma yetkisi.',
        group: 'Banka & Finans',
      },
    ],
    components: {
      BankalarPage: BankalarPageComponent,
      BankaSubeleriPage: BankaSubeleriPageComponent,
      BankaCard,
      PosCihazlari,
      PosCihazFormPage,
      PosKomisyonBelgesiFormPage,
    },
    promotion: {
      title: 'Banka ve Şube Yönetimi Modülü',
      subtitle: 'TCMB resmi banka ve şube entegrasyonu ile kusursuz banka hesap ve EFT yönetimi.',
      description:
        'Tüm resmi Türkiye bankalarını, EFT kodlarını ve şube kayıtlarını tek merkezden yönetin, canlı TCMB güncellemesi ile daima güncel kalın.',
      icon: 'Landmark',
      benefits: [
        'Resmi TCMB web servisleri ile tek tıkla otomatik eşitleme',
        'Tüm şubeler için hızlı arama ve filtreleme',
        'Şube bazlı aktiflik/pasiflik kontrolü',
        'Cari ve Finans modülleriyle doğrudan entegre banka seçimi',
      ],
    },
  };
}

export const BankalarVeSubelerModulu = createBankModule();
export default BankalarVeSubelerModulu;
