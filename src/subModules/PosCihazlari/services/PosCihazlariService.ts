/**
 * @file PosCihazlariService.ts
 * @description
 * POS Tanım Kartları, geçerlilik tarih aralıklı çalışma kuralları ve Metadata Enum servis katmanı.
 */

import axios from 'axios';
import type {
  PosCihazCalismaKuraliDto,
  PosCihazDetayDto,
  PosCihazKaydetDto,
  PosCihazListeDto,
  PosMetadataEnums,
  PosTahsilatHedefTuru,
} from '../dtos/PosCihazDtos';

let cachedPosEnums: PosMetadataEnums | null = null;
let pendingEnumsPromise: Promise<PosMetadataEnums> | null = null;

export const posCihazlariService = {
  async getAll(durum: 'aktif' | 'arsiv' | 'cop' = 'aktif', hedefTuru?: PosTahsilatHedefTuru | null): Promise<PosCihazListeDto[]> {
    const params: Record<string, any> = { durum };
    if (hedefTuru) {
      params.hedefTuru = hedefTuru;
    }
    const res = await axios.get('/api/PosCihazlari', { params });
    return Array.isArray(res.data) ? res.data : (res.data?.items || []);
  },

  async getById(id: number | string): Promise<PosCihazDetayDto> {
    const res = await axios.get(`/api/PosCihazlari/${id}`);
    return res.data;
  },

  async getAktifCalismaKurali(id: number | string, tarih?: string): Promise<PosCihazCalismaKuraliDto> {
    const params = tarih ? { tarih } : undefined;
    const res = await axios.get(`/api/PosCihazlari/${id}/aktif-kural`, { params });
    return res.data;
  },

  async create(payload: PosCihazKaydetDto): Promise<PosCihazDetayDto> {
    const res = await axios.post('/api/PosCihazlari', payload);
    return res.data;
  },

  async update(id: number | string, payload: PosCihazKaydetDto): Promise<PosCihazDetayDto> {
    const res = await axios.put(`/api/PosCihazlari/${id}`, payload);
    return res.data;
  },

  async delete(id: number | string): Promise<void> {
    await axios.delete(`/api/PosCihazlari/${id}`);
  },

  async archive(id: number | string): Promise<void> {
    await axios.put(`/api/PosCihazlari/${id}/arsivle`);
  },

  async unarchive(id: number | string): Promise<void> {
    await axios.put(`/api/PosCihazlari/${id}/aktiflestir`);
  },

  async restore(id: number | string): Promise<void> {
    await axios.put(`/api/PosCihazlari/${id}/restore`);
  },

  async hardDelete(id: number | string): Promise<void> {
    await axios.delete(`/api/PosCihazlari/${id}/kalici`);
  },

  async getParaBirimleri(): Promise<any[]> {
    const res = await axios.get('/api/ParaBirimleri');
    return Array.isArray(res.data) ? res.data : [];
  },

  async getEnums(): Promise<PosMetadataEnums> {
    if (cachedPosEnums) return cachedPosEnums;
    if (!pendingEnumsPromise) {
      pendingEnumsPromise = axios
        .get('/api/Metadata/Enums')
        .then((res) => {
          cachedPosEnums = (res.data || {}) as PosMetadataEnums;
          return cachedPosEnums;
        })
        .catch(() => ({}))
        .finally(() => {
          pendingEnumsPromise = null;
        });
    }
    return pendingEnumsPromise;
  },
};

export default posCihazlariService;
