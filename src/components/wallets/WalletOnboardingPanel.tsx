import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Loader2, ShieldCheck, WalletCards } from 'lucide-react';
import { useAuthContext } from '@/context/auth-provider';
import { walletOnboardingApi, type IndividualWalletProfile, type WalletOnboardingState } from '@/lib/wallet-onboarding-api';

const labels: Record<string, string> = {
  not_activated: 'Not activated', incomplete: 'Incomplete', pending_verification: 'Pending verification',
  approved: 'Approved', action_required: 'Action required', failed: 'Failed', blocked: 'Blocked', active: 'Active',
};

const emptyProfile: IndividualWalletProfile = {
  firstName: '', lastName: '', phone: '', dateOfBirth: '', gender: 'm', bvn: '', nin: '',
  address: { line1: '', city: '', state: '', postalCode: '' },
  identity: { type: 'international_passport', number: '', issuingCountry: 'NG', issuingAuthority: '', proofOfAddressType: 'utility_bill' },
};

export default function WalletOnboardingPanel() {
  const { user } = useAuthContext();
  const [state, setState] = useState<WalletOnboardingState | null>(null);
  const [profile, setProfile] = useState<IndividualWalletProfile>({
    ...emptyProfile,
    firstName: user?.firstName || '', lastName: user?.lastName || '', phone: user?.phone || '',
  });
  const [identityFile, setIdentityFile] = useState<File | null>(null);
  const [identityBackFile, setIdentityBackFile] = useState<File | null>(null);
  const [addressFile, setAddressFile] = useState<File | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setError('');
    try { setState(await walletOnboardingApi.status()); }
    catch (e: any) { setError(e?.response?.data?.message || 'Could not load wallet status.'); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    setProfile(current => ({ ...current, firstName: current.firstName || user?.firstName || '', lastName: current.lastName || user?.lastName || '', phone: current.phone || user?.phone || '' }));
  }, [user?.firstName, user?.lastName, user?.phone]);

  const update = (key: 'firstName' | 'lastName' | 'middleName' | 'phone' | 'dateOfBirth' | 'gender' | 'bvn' | 'nin', value: string) => setProfile(current => ({ ...current, [key]: value }));
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!identityFile || !addressFile) { setError('Upload an identity document and proof of address to continue.'); return; }
    setBusy(true); setError('');
    try {
      const result = await walletOnboardingApi.activate(profile);
      if (result.status === 'pending_verification' || result.status === 'active' || result.status === 'approved') {
        setState(result); setOpen(false); return;
      }
      await walletOnboardingApi.uploadDocuments({ identity: identityFile, ...(identityBackFile ? { identityBack: identityBackFile } : {}), proofOfAddress: addressFile });
      setState(await walletOnboardingApi.submit());
      setOpen(false);
    } catch (e: any) { setError(e?.response?.data?.message || 'Could not submit wallet verification. You can retry safely.'); }
    finally { setBusy(false); }
  };

  return <section className="mt-5 rounded-2xl border bg-white p-5">
    <div className="flex items-start justify-between gap-4">
      <div className="flex items-center gap-3"><WalletCards className="text-orange-600" /><div><h2 className="font-bold">Your URA wallet</h2><p className="text-sm text-gray-500">One wallet belongs to your URA login. Setup starts only when you choose to activate it.</p></div></div>
      <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${state?.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-700'}`}>{labels[state?.status || 'not_activated']}</span>
    </div>
    {error && <p role="alert" className="mt-4 flex gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={17} className="shrink-0" />{error}</p>}
    {state?.account && <div className="mt-4 rounded-xl bg-green-50 p-4"><p className="flex items-center gap-2 text-sm font-bold text-green-900"><CheckCircle2 size={17} /> NGN receiving details</p><p className="mt-2 text-xl font-black tracking-wide text-gray-900">{state.account.accountNumber}</p><p className="mt-1 text-sm text-gray-700">{state.account.bankName} · {state.account.beneficiaryName || 'Verified beneficiary'}</p></div>}
    {state?.nextAction && <p className="mt-3 text-sm text-gray-600">{state.nextAction}</p>}
    {state && state.status !== 'active' && state.status !== 'pending_verification' && state.status !== 'blocked' && state.status !== 'failed' && !open && <button onClick={() => { setError(''); setOpen(true); }} className="mt-4 rounded-xl bg-gray-900 px-4 py-2.5 text-sm font-bold text-white">{state.status === 'action_required' || state.status === 'incomplete' ? 'Continue wallet setup' : 'Activate URA Wallet'}</button>}
    {(state?.status === 'pending_verification' || state?.status === 'approved' || state?.status === 'blocked' || state?.status === 'failed') && <button onClick={() => void refresh()} disabled={busy} className="mt-4 rounded-xl border px-4 py-2.5 text-sm font-semibold disabled:opacity-50">Refresh status</button>}
    {open && <form onSubmit={submit} className="mt-5 space-y-5 border-t pt-5">
      <div><h3 className="font-bold">Personal information</h3><p className="mt-1 text-xs text-gray-500">Use the details printed on your ID. Your account email is {user?.email || 'not set'}.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="First name" required value={profile.firstName} onChange={v => update('firstName', v)} />
          <Field label="Last name" required value={profile.lastName} onChange={v => update('lastName', v)} />
          <Field label="Middle name" value={profile.middleName || ''} onChange={v => update('middleName', v)} />
          <Field label="Phone number with country code" required value={profile.phone} onChange={v => update('phone', v)} placeholder="+234…" />
          <Field label="Date of birth" required type="date" value={profile.dateOfBirth} onChange={v => update('dateOfBirth', v)} />
          <label className="text-xs font-semibold text-gray-700">Gender<select value={profile.gender} onChange={e => update('gender', e.target.value)} className="mt-1 h-10 w-full rounded-lg border px-3 text-sm"><option value="m">Male</option><option value="f">Female</option></select></label>
          <Field label="BVN" required value={profile.bvn} onChange={v => update('bvn', v.replace(/\D/g, '').slice(0, 11))} inputMode="numeric" maxLength={11} />
          <Field label="NIN" required value={profile.nin} onChange={v => update('nin', v.replace(/\D/g, '').slice(0, 11))} inputMode="numeric" maxLength={11} />
        </div>
      </div>
      <div><h3 className="font-bold">Residential address</h3><div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="Street address" required value={profile.address.line1} onChange={v => setProfile(p => ({ ...p, address: { ...p.address, line1: v } }))} />
        <Field label="Address line 2" value={profile.address.line2 || ''} onChange={v => setProfile(p => ({ ...p, address: { ...p.address, line2: v } }))} />
        <Field label="City" required value={profile.address.city} onChange={v => setProfile(p => ({ ...p, address: { ...p.address, city: v } }))} />
        <Field label="State" required value={profile.address.state} onChange={v => setProfile(p => ({ ...p, address: { ...p.address, state: v } }))} />
        <Field label="Postal code" required value={profile.address.postalCode} onChange={v => setProfile(p => ({ ...p, address: { ...p.address, postalCode: v } }))} />
      </div></div>
      <div><h3 className="font-bold">Identification</h3><div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-semibold text-gray-700">Document type<select value={profile.identity.type} onChange={e => setProfile(p => ({ ...p, identity: { ...p.identity, type: e.target.value as IndividualWalletProfile['identity']['type'] } }))} className="mt-1 h-10 w-full rounded-lg border px-3 text-sm"><option value="international_passport">Passport</option><option value="drivers_license">Driver’s license</option><option value="national_id">National ID</option></select></label>
        <Field label="Document number" required value={profile.identity.number} onChange={v => setProfile(p => ({ ...p, identity: { ...p.identity, number: v } }))} />
        <Field label="Issue date" type="date" value={profile.identity.issueDate || ''} onChange={v => setProfile(p => ({ ...p, identity: { ...p.identity, issueDate: v } }))} />
        <Field label="Expiry date" type="date" value={profile.identity.expiryDate || ''} onChange={v => setProfile(p => ({ ...p, identity: { ...p.identity, expiryDate: v } }))} />
        <Field label="Issuing country (ISO code)" required value={profile.identity.issuingCountry} onChange={v => setProfile(p => ({ ...p, identity: { ...p.identity, issuingCountry: v.toUpperCase().slice(0, 2) } }))} />
        <Field label="Issuing authority" required value={profile.identity.issuingAuthority} onChange={v => setProfile(p => ({ ...p, identity: { ...p.identity, issuingAuthority: v } }))} />
        <label className="text-xs font-semibold text-gray-700">Proof-of-address type<select value={profile.identity.proofOfAddressType} onChange={e => setProfile(p => ({ ...p, identity: { ...p.identity, proofOfAddressType: e.target.value as 'utility_bill' | 'bank_statement' } }))} className="mt-1 h-10 w-full rounded-lg border px-3 text-sm"><option value="utility_bill">Utility bill</option><option value="bank_statement">Bank statement</option></select></label>
      </div></div>
      <div><h3 className="font-bold">Required documents</h3><p className="mt-1 text-xs text-gray-500">PDF, JPG or PNG. Files are sent to Nuvion from memory and are not saved in URA.</p><div className="mt-3 grid gap-3 sm:grid-cols-2"><FileField label="Government ID" required file={identityFile} onChange={setIdentityFile} /><FileField label="ID back (if required)" file={identityBackFile} onChange={setIdentityBackFile} /><FileField label="Proof of address dated within 3 months" required file={addressFile} onChange={setAddressFile} /></div></div>
      <p className="flex gap-2 rounded-xl bg-orange-50 p-3 text-xs text-orange-900"><ShieldCheck size={16} className="shrink-0" /> BVN, NIN and document numbers are sent securely to Nuvion and are not saved in URA. No CAC or company incorporation documents are required for this individual wallet.</p>
      <div className="flex flex-wrap gap-3"><button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? <Loader2 size={16} className="animate-spin" /> : null}{busy ? 'Sending to Nuvion…' : 'Submit for verification'}</button><button type="button" onClick={() => setOpen(false)} disabled={busy} className="rounded-xl border px-4 py-2.5 text-sm font-semibold">Cancel</button></div>
    </form>}
  </section>;
}

function Field({ label, value, onChange, required, type = 'text', placeholder, inputMode, maxLength }: { label: string; value: string; onChange: (value: string) => void; required?: boolean; type?: string; placeholder?: string; inputMode?: 'numeric' | 'text'; maxLength?: number }) {
  return <label className="text-xs font-semibold text-gray-700">{label}{required ? ' *' : ''}<input required={required} type={type} value={value} placeholder={placeholder} inputMode={inputMode} maxLength={maxLength} onChange={e => onChange(e.target.value)} className="mt-1 h-10 w-full rounded-lg border px-3 text-sm font-normal" /></label>;
}

function FileField({ label, file, onChange, required }: { label: string; file: File | null; onChange: (file: File | null) => void; required?: boolean }) {
  return <label className="text-xs font-semibold text-gray-700">{label}{required ? ' *' : ''}<input required={required && !file} type="file" accept="application/pdf,image/jpeg,image/png" onChange={e => onChange(e.target.files?.[0] || null)} className="mt-1 block w-full rounded-lg border p-2 text-xs" />{file && <span className="mt-1 block font-normal text-gray-500">{file.name}</span>}</label>;
}
