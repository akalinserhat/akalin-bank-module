/**
 * @file PosCihazDtos.ts
 * @description
 * POS Tanım Kartları ve geçerlilik tarih aralıklı çalışma kuralları için TypeScript DTO tanımları.
 */

export type PosTahsilatHedefTuru = 1 | 2; // 1: BankaHesabi, 2: TedarikciCarisi
export type PosKanalTipi = 1 | 2 | 3 | 4; // 1: Fiziksel, 2: Sanal, 3: YnOkc, 4: OrtakPos
export type PosGeriDonusTuru = 1 | 2; // 1: ErtesiGun, 2: Blokeli
export type PosKomisyonTahsilatYontemi = 1 | 2; // 1: HesaptanKesinti, 2: FaturaIleTahsilat
export type PosKomisyonKesintiZamani = 1 | 2; // 1: HesabaGecisteAninda, 2: AySonuToplu
export type PosSecure3DType = 1 | 2 | 3; // 1: Zorunlu, 2: Opsiyonel, 3: Kapali

export interface PosMetadataEnumItem {
  value: number;
  label: string;
  name: string;
}

export interface PosMetadataEnums {
  PosTahsilatHedefTuru?: PosMetadataEnumItem[];
  PosTipi?: PosMetadataEnumItem[];
  PosGeriDonusTuru?: PosMetadataEnumItem[];
  PosKomisyonTahsilatYontemi?: PosMetadataEnumItem[];
  PosKomisyonKesintiZamani?: PosMetadataEnumItem[];
  PosSecure3DType?: PosMetadataEnumItem[];
  [key: string]: PosMetadataEnumItem[] | undefined;
}

export interface PosCihazCalismaKuraliDto {
  id?: number;
  baslangicTarihi: string; // YYYY-MM-DD veya ISO
  bitisTarihi?: string | null; // YYYY-MM-DD, boş/null ise süresiz
  geriDonusTuru: PosGeriDonusTuru;
  blokeGunSayisi?: number | null;
  komisyonTahsilatYontemi: PosKomisyonTahsilatYontemi;
  komisyonKesintiZamani: PosKomisyonKesintiZamani;
  aciklama?: string | null;
  arsivlendiMi?: boolean;
  silindiMi?: boolean;
}

export interface PosCihazListeDto {
  id: number;
  ad: string;
  tip: PosKanalTipi;
  tahsilatHedefTuru: PosTahsilatHedefTuru;
  bankaId?: number | null;
  bankaAdi?: string | null;
  bankaHesapId?: number | null;
  hesapAdi?: string | null;
  tedarikciCariId?: number | null;
  tedarikciCariUnvani?: string | null;
  paraBirimi: number;
  aktifMi: boolean;
  arsivlendiMi: boolean;
  silindiMi: boolean;
  geriDonusTuru: PosGeriDonusTuru;
  komisyonTahsilatYontemi: PosKomisyonTahsilatYontemi;
  komisyonKesintiZamani: PosKomisyonKesintiZamani;
  blokeGunSayisi?: number | null;
  aktifCalismaKurali?: PosCihazCalismaKuraliDto | null;
  calismaKuraliSayisi: number;
  aktifKomisyonBelgesiVarMi?: boolean;
  aktifKomisyonBaslangicTarihi?: string | null;
  aktifKomisyonBitisTarihi?: string | null;
  [key: string]: any;
}

export interface PosCihazDetayDto {
  id?: number;
  ad: string;
  tip: PosKanalTipi;
  tahsilatHedefTuru: PosTahsilatHedefTuru;
  bankaId?: number | string | null;
  bankaAdi?: string | null;
  bankaHesapId?: number | string | null;
  hesapAdi?: string | null;
  tedarikciCariId?: number | string | null;
  tedarikciCariUnvani?: string | null;
  paraBirimi: number | '';
  aktifMi: boolean;
  arsivlendiMi?: boolean;
  silindiMi?: boolean;
  geriDonusTuru: PosGeriDonusTuru;
  komisyonTahsilatYontemi: PosKomisyonTahsilatYontemi;
  komisyonKesintiZamani: PosKomisyonKesintiZamani;
  merchantId?: string | null;
  terminalId?: string | null;
  storeKey?: string | null;
  apiUser?: string | null;
  apiPassword?: string | null;
  secure3DType: PosSecure3DType;
  aktifCalismaKurali?: PosCihazCalismaKuraliDto | null;
  calismaKurallari: PosCihazCalismaKuraliDto[];
}

export interface PosCihazKaydetDto {
  ad: string;
  tip: PosKanalTipi;
  tahsilatHedefTuru: PosTahsilatHedefTuru;
  bankaId?: number | null;
  bankaHesapId?: number | null;
  tedarikciCariId?: number | null;
  paraBirimi: number;
  aktifMi: boolean;
  geriDonusTuru?: PosGeriDonusTuru;
  komisyonTahsilatYontemi?: PosKomisyonTahsilatYontemi;
  komisyonKesintiZamani?: PosKomisyonKesintiZamani;
  merchantId?: string | null;
  terminalId?: string | null;
  storeKey?: string | null;
  apiUser?: string | null;
  apiPassword?: string | null;
  secure3DType: PosSecure3DType;
  calismaKurallari: PosCihazCalismaKuraliDto[];
}
