import API from '@/lib/axios-client';

export interface NuvionBusinessCategory {
  code: string;
  name: string;
  parent_code?: string;
}

export interface StoreFinancialContext {
  store: { id: string; name: string; slug: string; storefrontUrl: string };
  individual: {
    tradingName?: string;
    description?: string;
    categoryCode?: string;
    subcategoryCode?: string;
    consented?: boolean;
    commissionConsent?: boolean;
    commissionFeeBps?: number;
    status: string;
    canCollect: boolean;
  };
  company: { status: string; enabled: boolean };
}

export const merchantFinancialContextApi = {
  categories: async (parentCode?: string) => (await API.get<{ success: boolean; categories: NuvionBusinessCategory[] }>('/merchant/nuvion/business-categories', { params: parentCode ? { parentCode } : {} })).data,
  get: async (businessId: string) => (await API.get<{ success: boolean } & StoreFinancialContext>(`/merchant/stores/${encodeURIComponent(businessId)}/financial-context`)).data,
  acceptCommissionTerms: async (businessId: string) => (await API.post<{ success: boolean; accepted: boolean; consentVersion: string; feeBps: number }>(`/merchant/stores/${encodeURIComponent(businessId)}/commission-consent`, { accepted: true })).data,
  commissionReport: async (businessId: string) => (await API.get<{ success: boolean; report: { grossSalesKobo: number; uraCommissionKobo: number; expectedNetEarningsKobo: number; collectedCommissionsKobo: number; outstandingCommissionsKobo: number; refundAdjustmentsKobo: number; currency: string } }>(`/merchant/stores/${encodeURIComponent(businessId)}/commission-report`)).data,
  configureIndividual: async (businessId: string, input: { tradingName: string; description: string; categoryCode: string; subcategoryCode?: string; confirmMerchantConsent: boolean }) =>
    (await API.put<{ success: boolean; status: string; storefrontUrl: string; canCollect: boolean }>(`/merchant/stores/${encodeURIComponent(businessId)}/nuvion/individual-business`, input)).data,
  startCompany: async (businessId: string, input: Record<string, unknown>) =>
    (await API.post<{ success: boolean; status: string; companyEntityLinked: boolean; personalWalletChanged: false }>(`/merchant/stores/${encodeURIComponent(businessId)}/nuvion/company`, input)).data,
  uploadCompanyDocuments: async (businessId: string, input: Record<string, File[]>) => {
    const form = new FormData();
    Object.entries(input).forEach(([key, files]) => files.forEach(file => form.append(key, file)));
    return (await API.post<{ success: boolean; uploaded: string[] }>(`/merchant/stores/${encodeURIComponent(businessId)}/nuvion/company/documents`, form)).data;
  },
  submitCompany: async (businessId: string) =>
    (await API.post<{ success: boolean; status: string; personalWalletChanged: false }>(`/merchant/stores/${encodeURIComponent(businessId)}/nuvion/company/submit`)).data,
};
