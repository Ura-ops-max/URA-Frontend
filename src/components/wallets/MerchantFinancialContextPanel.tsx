import { useEffect, useState } from 'react';
import { Building2, Loader2, Store } from 'lucide-react';
import { merchantFinancialContextApi, type NuvionBusinessCategory, type StoreFinancialContext } from '@/lib/merchant-financial-context-api';

const statusText: Record<string, string> = {
  not_configured: 'Not configured', pending_review: 'Under review', eligible: 'Provider eligibility confirmed',
  action_required: 'Action required', suspended: 'Suspended', not_started: 'Not started', incomplete: 'Incomplete',
  pending_verification: 'Pending verification', approved: 'Approved', failed: 'Failed', blocked: 'Blocked',
};

type Address = { line1: string; city: string; state: string; countryCode: string; postalCode: string };
const emptyAddress = (): Address => ({ line1: '', city: '', state: '', countryCode: 'NG', postalCode: '' });

export default function MerchantFinancialContextPanel({ businessId, mode = 'all' }: { businessId: string; mode?: 'individual' | 'company' | 'all' }) {
  const [context, setContext] = useState<StoreFinancialContext | null>(null);
  const [categories, setCategories] = useState<NuvionBusinessCategory[]>([]);
  const [subcategories, setSubcategories] = useState<NuvionBusinessCategory[]>([]);
  const [tradingName, setTradingName] = useState('');
  const [description, setDescription] = useState('');
  const [categoryCode, setCategoryCode] = useState('');
  const [subcategoryCode, setSubcategoryCode] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [legalName, setLegalName] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [incorporationDate, setIncorporationDate] = useState('');
  const [registeredAddress, setRegisteredAddress] = useState<Address>(emptyAddress());
  const [businessAddress, setBusinessAddress] = useState<Address>(emptyAddress());
  const [ownerDetails, setOwnerDetails] = useState({ firstName: '', lastName: '', dateOfBirth: '', nationality: 'NG', ownershipPercentage: '100' });
  const [officerDetails, setOfficerDetails] = useState({ firstName: '', lastName: '', title: 'Director', email: '' });
  const [documents, setDocuments] = useState<Record<string, File[]>>({});
  const [commissionReport, setCommissionReport] = useState<Awaited<ReturnType<typeof merchantFinancialContextApi.commissionReport>>['report'] | null>(null);

  const refresh = async () => {
    try {
      const [nextContext, nextCategories, nextReport] = await Promise.all([merchantFinancialContextApi.get(businessId), merchantFinancialContextApi.categories(), merchantFinancialContextApi.commissionReport(businessId).catch(() => null)]);
      setContext(nextContext);
      setCategories(nextCategories.categories);
      setCommissionReport(nextReport?.report || null);
      setTradingName(nextContext.individual.tradingName || nextContext.store.name || '');
      setDescription(nextContext.individual.description || '');
      setCategoryCode(nextContext.individual.categoryCode || '');
      setSubcategoryCode(nextContext.individual.subcategoryCode || '');
      if (nextContext.individual.consented) setConsent(true);
    } catch (requestError: any) {
      setError(requestError?.response?.data?.message || 'Could not load Nuvion business setup.');
    }
  };
  useEffect(() => { void refresh(); }, [businessId]);
  useEffect(() => {
    if (!categoryCode) { setSubcategories([]); return; }
    merchantFinancialContextApi.categories(categoryCode).then(result => setSubcategories(result.categories)).catch(() => setSubcategories([]));
  }, [categoryCode]);

  const configureIndividual = async () => {
    setBusy(true); setError(''); setMessage('');
    try {
      const result = await merchantFinancialContextApi.configureIndividual(businessId, { tradingName, description, categoryCode, ...(subcategoryCode ? { subcategoryCode } : {}), confirmMerchantConsent: true });
      setMessage(`Business details sent to Nuvion. Storefront: ${result.storefrontUrl}`);
      await refresh();
    } catch (requestError: any) { setError(requestError?.response?.data?.message || 'Could not save the business context.'); }
    finally { setBusy(false); }
  };

  const withdrawConsent = async () => {
    setBusy(true); setError(''); setMessage('');
    try {
      await merchantFinancialContextApi.configureIndividual(businessId, { tradingName, description, categoryCode, ...(subcategoryCode ? { subcategoryCode } : {}), confirmMerchantConsent: false });
      setConsent(false);
      setMessage('Merchant consent withdrawn. This store cannot receive sales into your individual wallet.');
      await refresh();
    } catch (requestError: any) { setError(requestError?.response?.data?.message || 'Could not withdraw merchant consent.'); }
    finally { setBusy(false); }
  };

  const startCompany = async () => {
    setBusy(true); setError(''); setMessage('');
    try {
      const result = await merchantFinancialContextApi.startCompany(businessId, {
        legalName, tradingName, description, categoryCode, ...(subcategoryCode ? { subcategoryCode } : {}), registrationNumber,
        registrationCountry: 'NG', incorporationDate, registeredAddress, businessAddress,
        beneficialOwners: [{ ...ownerDetails, ownershipPercentage: Number(ownerDetails.ownershipPercentage) }],
        officers: [{ firstName: officerDetails.firstName, lastName: officerDetails.lastName, title: officerDetails.title, ...(officerDetails.email ? { email: officerDetails.email } : {}) }],
      });
      setMessage(`Company verification is ${statusText[result.status] || result.status}. The existing personal wallet was not changed.`);
      await refresh();
    } catch (requestError: any) { setError(requestError?.response?.data?.message || 'Check the company details and try again.'); }
    finally { setBusy(false); }
  };

  const uploadDocs = async () => {
    setBusy(true); setError(''); setMessage('');
    try { const result = await merchantFinancialContextApi.uploadCompanyDocuments(businessId, documents); setMessage(`Company documents uploaded: ${result.uploaded.join(', ')}`); setDocuments({}); await refresh(); }
    catch (requestError: any) { setError(requestError?.response?.data?.message || 'Could not upload company documents.'); }
    finally { setBusy(false); }
  };

  const submitCompany = async () => {
    setBusy(true); setError(''); setMessage('');
    try { const result = await merchantFinancialContextApi.submitCompany(businessId); setMessage(`Company verification is ${statusText[result.status] || result.status}. The personal wallet remains separate.`); await refresh(); }
    catch (requestError: any) { setError(requestError?.response?.data?.message || 'Could not submit company verification.'); }
    finally { setBusy(false); }
  };

  const acceptCommissionTerms = async () => {
    setBusy(true); setError(''); setMessage('');
    try {
      const result = await merchantFinancialContextApi.acceptCommissionTerms(businessId);
      setMessage(`Accepted ${result.feeBps / 100}% URA commission terms. This fee is paid by the merchant and is not added to the customer checkout total.`);
      await refresh();
    } catch (requestError: any) { setError(requestError?.response?.data?.message || 'Commission terms could not be accepted yet.'); }
    finally { setBusy(false); }
  };

  const money = (kobo: number) => `₦${(kobo / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const field = (label: string, value: string, onChange: (value: string) => void, placeholder = '') => <label className="block text-xs font-semibold text-gray-700">{label}<input value={value} onChange={event => onChange(event.target.value)} placeholder={placeholder} className="mt-1 h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm font-normal" /></label>;
  const addressFields = (label: string, value: Address, update: (next: Address) => void) => <fieldset className="grid gap-2 rounded-lg border border-gray-200 p-3 sm:grid-cols-2"><legend className="px-1 text-xs font-bold">{label}</legend>{field('Street address', value.line1, line1 => update({ ...value, line1 }))}{field('City', value.city, city => update({ ...value, city }))}{field('State / province', value.state, state => update({ ...value, state }))}{field('Country code', value.countryCode, countryCode => update({ ...value, countryCode }))}{field('Postal code (if applicable)', value.postalCode, postalCode => update({ ...value, postalCode }))}</fieldset>;

  return <section className="rounded-xl border border-orange-100 bg-orange-50/40 p-4">
    <header className="flex items-start justify-between gap-3"><div className="flex gap-2">{mode === 'company' ? <Building2 size={18} className="mt-0.5 text-orange-700" /> : <Store size={18} className="mt-0.5 text-orange-700" />}<div><h3 className="text-sm font-bold">{mode === 'company' ? 'Registered company wallet' : 'URA Wallet for this store'}</h3><p className="mt-1 text-xs text-gray-600">{mode === 'company' ? 'Company verification and funds remain separate from your personal wallet.' : 'Use your existing wallet. A store does not create another financial account.'}</p></div></div><span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-gray-600">{statusText[mode === 'company' ? context?.company.status || 'not_started' : context?.individual.status || 'not_configured'] || 'Loading'}</span></header>
    {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-2 text-xs text-red-700">{error}</p>}{message && <p role="status" className="mt-3 rounded-lg bg-green-50 p-2 text-xs text-green-800">{message}</p>}
    {context && <p className="mt-3 text-xs text-gray-500">Public store link: <a className="font-semibold underline" href={context.store.storefrontUrl} target="_blank" rel="noreferrer">{context.store.storefrontUrl}</a></p>}
    {mode !== 'company' && context && <><div className="mt-4 grid gap-3 sm:grid-cols-2">
      {field('Trading name', tradingName, setTradingName)}
      <label className="block text-xs font-semibold text-gray-700">Business category<select value={categoryCode} onChange={event => { setCategoryCode(event.target.value); setSubcategoryCode(''); }} className="mt-1 h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm"> <option value="">Select a category</option>{categories.map(category => <option value={category.code} key={category.code}>{category.name}</option>)}</select></label>
      {subcategories.length > 0 && <label className="block text-xs font-semibold text-gray-700">Subcategory (if applicable)<select value={subcategoryCode} onChange={event => setSubcategoryCode(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm"><option value="">No subcategory</option>{subcategories.map(category => <option value={category.code} key={category.code}>{category.name} ({category.code})</option>)}</select></label>}
      <label className="block text-xs font-semibold text-gray-700 sm:col-span-2">Business description<textarea value={description} onChange={event => setDescription(event.target.value)} rows={2} className="mt-1 w-full rounded-lg border border-gray-200 bg-white p-3 text-sm font-normal" placeholder="Describe the products or services sold by this store" /></label>
    </div>
    <label className="mt-3 flex items-start gap-2 text-xs text-gray-600"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} className="mt-0.5" />I own or am authorised to manage this store and agree to share these business details for payment eligibility checks. Sales start only after approval.</label>
    <div className="mt-3 flex flex-wrap gap-2"><button onClick={() => void configureIndividual()} disabled={busy || !consent || !categoryCode} className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{busy && <Loader2 size={14} className="animate-spin" />}Save store details</button>{context?.individual.consented && !consent && <button onClick={() => void withdrawConsent()} disabled={busy} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700 disabled:opacity-50">Withdraw sales consent</button>}</div>
    <div className="mt-4 rounded-lg border border-gray-200 bg-white p-3">
      <h4 className="text-xs font-bold text-gray-900">Merchant sales commission</h4>
      <p className="mt-1 text-xs text-gray-600">URA charges 1.5% on verified commercial sales. For Nuvion sales, URA debits this separately from your merchant wallet after payment. For Flutterwave sales, it is included in the approved split. It is never added to the customer’s checkout total.</p>
      <p className="mt-2 text-xs text-gray-600">Status: <strong>{context.individual.commissionConsent ? 'Terms accepted' : 'Acceptance required'}</strong>{context.individual.commissionFeeBps ? ` · ${context.individual.commissionFeeBps / 100}% agreed` : ''}</p>
      {!context.individual.commissionConsent && <button onClick={() => void acceptCommissionTerms()} disabled={busy || context.individual.status !== 'eligible'} className="mt-2 rounded-lg bg-orange-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Accept 1.5% commission terms</button>}
    </div>
    {commissionReport && <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
      {[['Gross sales', commissionReport.grossSalesKobo], ['URA commission', commissionReport.uraCommissionKobo], ['Expected net earnings', commissionReport.expectedNetEarningsKobo], ['Collected', commissionReport.collectedCommissionsKobo], ['Outstanding', commissionReport.outstandingCommissionsKobo], ['Refund adjustments', commissionReport.refundAdjustmentsKobo]].map(([label, amount]) => <div key={String(label)} className="rounded-lg border border-gray-200 bg-white p-2"><p className="text-[10px] text-gray-500">{label}</p><p className="mt-1 text-xs font-bold">{money(Number(amount))}</p></div>)}
    </div>}
    </>}
    {mode === 'company' && <div className="mt-4 space-y-3 rounded-lg bg-white p-3">
      <p className="text-xs text-gray-600">Enter company information only for a registered business. This creates a separate company verification record and does not move money from your personal wallet.</p>
      {context && !context.company.enabled && <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">Company wallet setup is not available right now. You can save your store and try again later.</p>}
      <div className="grid gap-2 sm:grid-cols-2">{field('Registered legal name', legalName, setLegalName)}{field('Company registration number', registrationNumber, setRegistrationNumber)}{field('Incorporation date', incorporationDate, setIncorporationDate)}{field('Trading name', tradingName, setTradingName)}{field('Business description', description, setDescription)}{field('Business category', categoryCode, setCategoryCode)}</div>
      {addressFields('Registered office address', registeredAddress, setRegisteredAddress)}{addressFields('Operating business address', businessAddress, setBusinessAddress)}
      <fieldset className="grid gap-2 rounded-lg border border-gray-200 p-3 sm:grid-cols-2"><legend className="px-1 text-xs font-bold">Primary beneficial owner</legend>{field('First name', ownerDetails.firstName, firstName => setOwnerDetails({ ...ownerDetails, firstName }))}{field('Last name', ownerDetails.lastName, lastName => setOwnerDetails({ ...ownerDetails, lastName }))}{field('Date of birth', ownerDetails.dateOfBirth, dateOfBirth => setOwnerDetails({ ...ownerDetails, dateOfBirth }))}{field('Nationality', ownerDetails.nationality, nationality => setOwnerDetails({ ...ownerDetails, nationality }))}{field('Ownership percentage', ownerDetails.ownershipPercentage, ownershipPercentage => setOwnerDetails({ ...ownerDetails, ownershipPercentage }))}</fieldset>
      <fieldset className="grid gap-2 rounded-lg border border-gray-200 p-3 sm:grid-cols-2"><legend className="px-1 text-xs font-bold">Primary company officer</legend>{field('First name', officerDetails.firstName, firstName => setOfficerDetails({ ...officerDetails, firstName }))}{field('Last name', officerDetails.lastName, lastName => setOfficerDetails({ ...officerDetails, lastName }))}{field('Role', officerDetails.title, title => setOfficerDetails({ ...officerDetails, title }))}{field('Email (optional)', officerDetails.email, email => setOfficerDetails({ ...officerDetails, email }))}</fieldset>
      <button disabled={busy || !context?.company.enabled || !legalName || !registrationNumber || !incorporationDate || !ownerDetails.firstName || !ownerDetails.lastName || !ownerDetails.dateOfBirth || !officerDetails.firstName || !officerDetails.lastName} onClick={() => void startCompany()} className="rounded-lg border px-3 py-2 text-xs font-bold disabled:opacity-50">{busy ? 'Submitting…' : 'Start company verification'}</button>
      <div className="grid gap-2 sm:grid-cols-2">{(['company_registration', 'incorporation', 'proof_of_business_address', 'beneficial_owner_identity', 'officer_identity'] as const).map(key => <label key={key} className="block text-xs font-semibold capitalize text-gray-700">{key.replaceAll('_', ' ')}<input type="file" multiple accept="application/pdf,image/jpeg,image/png" onChange={event => setDocuments(current => ({ ...current, [key]: Array.from(event.target.files || []) }))} className="mt-1 block w-full text-xs font-normal" /></label>)}</div>
      <div className="flex flex-wrap gap-2"><button disabled={busy || !context?.company.enabled || !Object.values(documents).some(files => files.length)} onClick={() => void uploadDocs()} className="rounded-lg border px-3 py-2 text-xs font-bold disabled:opacity-50">Upload selected documents</button><button disabled={busy || !context?.company.enabled} onClick={() => void submitCompany()} className="rounded-lg bg-orange-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Submit company verification</button></div>
    </div>}
  </section>;
}
