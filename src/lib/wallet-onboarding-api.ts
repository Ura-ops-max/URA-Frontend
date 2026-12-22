import API from '@/lib/axios-client';

export type WalletOnboardingStatus =
  | 'not_activated' | 'incomplete' | 'pending_verification' | 'approved'
  | 'action_required' | 'failed' | 'blocked' | 'active';

export interface WalletOnboardingState {
  status: WalletOnboardingStatus;
  nextAction?: string;
  provisioning?: boolean;
  documents?: { identity: boolean; proofOfAddress: boolean };
  account?: { accountNumber: string; bankName: string; beneficiaryName?: string; currency: 'NGN' };
}

export interface IndividualWalletProfile {
  firstName: string;
  lastName: string;
  middleName?: string;
  phone: string;
  dateOfBirth: string;
  gender: 'm' | 'f';
  bvn: string;
  nin: string;
  address: { line1: string; line2?: string; city: string; state: string; postalCode: string };
  identity: {
    type: 'international_passport' | 'drivers_license' | 'national_id';
    number: string;
    issueDate?: string;
    expiryDate?: string;
    issuingCountry: string;
    issuingAuthority: string;
    proofOfAddressType: 'utility_bill' | 'bank_statement';
  };
}

export const walletOnboardingApi = {
  async status(): Promise<WalletOnboardingState> {
    const { data } = await API.get('/wallet/onboarding');
    return data;
  },
  async activate(profile: IndividualWalletProfile): Promise<WalletOnboardingState> {
    const { data } = await API.post('/wallet/onboarding/activate', profile);
    return data;
  },
  async uploadDocuments(files: { identity: File; identityBack?: File; proofOfAddress: File }): Promise<void> {
    const form = new FormData();
    form.append('identity', files.identity);
    if (files.identityBack) form.append('identityBack', files.identityBack);
    form.append('proofOfAddress', files.proofOfAddress);
    await API.post('/wallet/onboarding/documents', form, { headers: { 'Content-Type': 'multipart/form-data' } });
  },
  async submit(): Promise<WalletOnboardingState> {
    const { data } = await API.post('/wallet/onboarding/submit');
    return data;
  },
};
